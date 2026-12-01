import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { createPublicServerClient } from "@/lib/supabase/public";
import type {
  CareInstructionItem,
  CatalogBrand,
  CatalogCategory,
  CatalogColorSwatch,
  CatalogImage,
  CatalogProductDetail,
  CatalogProductSummary,
  CatalogSearchResult,
  CatalogVariant,
  PublicStoreSettings,
  SizeGuideRow,
} from "@/types/catalog";
import type { Database, Json } from "@/types/database.types";
import type { ClothingSize } from "@/types/domain";

import {
  buildCatalogFilterQueryString,
  CLOTHING_SIZE_ORDER,
  extractCatalogFacets,
  filterAndSortCatalogProducts,
  normalizeSearchText,
  parseCatalogSearchParams,
  resolveProductImageUrl,
  SAFE_CATALOG_SLUG_REGEX,
} from "./filters";

export { buildCatalogFilterQueryString, parseCatalogSearchParams };

type BrandRow = Pick<
  Database["public"]["Tables"]["brands"]["Row"],
  "id" | "name" | "slug" | "description" | "logo_url"
>;

type CategoryRow = Pick<
  Database["public"]["Tables"]["categories"]["Row"],
  "id" | "parent_id" | "name" | "slug" | "description" | "sort_order"
>;

type ProductRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  | "id"
  | "brand_id"
  | "category_id"
  | "name"
  | "slug"
  | "description"
  | "composition"
  | "care_instructions"
  | "size_guide"
  | "base_price_cents"
  | "compare_at_price_cents"
  | "is_featured"
  | "created_at"
>;

type VariantRow = Pick<
  Database["public"]["Tables"]["product_variants"]["Row"],
  | "id"
  | "product_id"
  | "sku"
  | "color_name"
  | "color_hex"
  | "size"
  | "stock_quantity"
  | "low_stock_threshold"
  | "price_override_cents"
  | "is_active"
  | "created_at"
>;

type ImageRow = Pick<
  Database["public"]["Tables"]["product_images"]["Row"],
  | "id"
  | "product_id"
  | "color_name"
  | "storage_path"
  | "alt_text"
  | "sort_order"
  | "is_primary"
  | "created_at"
>;

interface CatalogSnapshot {
  products: CatalogProductDetail[];
  categories: CatalogCategory[];
  brands: CatalogBrand[];
}

/**
 * Configuración pública de respaldo alineada con los valores oficiales de Brenki Shop (Manta, Ecuador).
 * Garantiza que `next build` en CI o fallos temporales de red nunca interrumpan el renderizado público.
 */
const DEFAULT_PUBLIC_STORE_SETTINGS: PublicStoreSettings = {
  storeName: "Brenki",
  city: "Manta, Manabí, Ecuador",
  whatsappEnabled: false,
  whatsapp: "",
  contactEmail: "",
  instagram: "@brenki.ec",
  instagramUrl: "https://www.instagram.com/brenki.ec",
  originBadge: "MADE IN ECUADOR",
  announcementEnabled: true,
  announcementText:
    "Envíos desde Manta a todo el Ecuador · Envío gratis desde $60.00",
  freeShippingThresholdCents: 6000,
  shippingRatesCents: {
    manta: 200,
    manabi: 400,
    national: 600,
  },
};

/**
 * Esquema estricto para el segmento dinámico `/producto/[slug]`.
 * Exige formato canónico exacto (`[a-z0-9]` con guiones internos simples, sin espacios,
 * mayúsculas ni caracteres codificados `%`) para responder 404 limpio en rutas inválidas.
 */
const safeProductSlugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(SAFE_CATALOG_SLUG_REGEX);

const uuidSchema = z.uuid();

const clothingSizeSchema = z.enum(["XS", "S", "M", "L", "XL", "XXL", "UNICA"]);

const careInstructionItemSchema = z.object({
  code: z.string().trim().min(1),
  icon: z.string().trim().min(1),
  label: z.string().trim().min(1),
});

const sizeGuideRowSchema = z.object({
  size: z.string().trim().min(1),
  chest_width_cm: z.number().finite().positive(),
  length_cm: z.number().finite().positive(),
  shoulder_cm: z.number().finite().positive(),
  sleeve_cm: z.number().finite().positive(),
  fit_note: z.string().trim().min(1).optional(),
});

const storeInfoValueSchema = z.object({
  name: z.string().trim().min(1).optional(),
  city: z.string().trim().min(1).optional(),
  whatsapp_enabled: z.boolean().optional(),
  whatsapp: z.string().trim().optional(),
  instagram: z.string().trim().min(1).optional(),
  instagram_url: z
    .url({ protocol: /^https?$/ })
    .optional(),
  origin_badge: z.string().trim().min(1).optional(),
  announcement_bar: z
    .object({
      enabled: z.boolean().optional(),
      text: z.string().trim().optional(),
    })
    .optional(),
  contact_email: z.string().trim().optional(),
});

const nonNegativeCentsSchema = z.number().int().min(0).max(100_000_000);

const shippingRatesValueSchema = z.object({
  manta: nonNegativeCentsSchema.optional(),
  manabi: nonNegativeCentsSchema.optional(),
  national: nonNegativeCentsSchema.optional(),
  free_shipping_threshold_cents: nonNegativeCentsSchema.optional(),
});

/**
 * Clona `DEFAULT_PUBLIC_STORE_SETTINGS` para impedir mutaciones accidentales del objeto base.
 */
function createDefaultStoreSettings(): PublicStoreSettings {
  return {
    ...DEFAULT_PUBLIC_STORE_SETTINGS,
    shippingRatesCents: {
      ...DEFAULT_PUBLIC_STORE_SETTINGS.shippingRatesCents,
    },
  };
}

/**
 * Normaliza un límite de paginación/sección a un entero seguro dentro de `[1, 24]`.
 */
function normalizeSectionLimit(limit: number | undefined, fallback: number): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return fallback;
  }

  return Math.min(24, Math.max(1, Math.trunc(limit)));
}

/**
 * Parsea de forma resiliente el campo JSONB `products.care_instructions` usando Zod,
 * descartando entradas corruptas sin derribar la vista de detalle del producto.
 */
function parseCareInstructionsJson(rawValue: Json): CareInstructionItem[] {
  if (!Array.isArray(rawValue)) {
    return [];
  }

  const parsedItems: CareInstructionItem[] = [];
  for (const rawItem of rawValue) {
    const parsed = careInstructionItemSchema.safeParse(rawItem);
    if (parsed.success) {
      parsedItems.push(parsed.data);
    }
  }

  return parsedItems;
}

/**
 * Parsea de forma resiliente el campo JSONB `products.size_guide` usando Zod.
 */
function parseSizeGuideJson(rawValue: Json): SizeGuideRow[] {
  if (!Array.isArray(rawValue)) {
    return [];
  }

  const parsedRows: SizeGuideRow[] = [];
  for (const rawRow of rawValue) {
    const parsed = sizeGuideRowSchema.safeParse(rawRow);
    if (parsed.success) {
      parsedRows.push(parsed.data);
    }
  }

  return parsedRows;
}

/**
 * Transforma una fila de `brands` hacia el contrato público `CatalogBrand`.
 */
function mapBrandRow(row: BrandRow, supabaseUrl: string): CatalogBrand {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    logoUrl: row.logo_url
      ? resolveProductImageUrl(row.logo_url, supabaseUrl)
      : null,
  };
}

/**
 * Transforma una fila de `categories` hacia el contrato público `CatalogCategory`.
 */
function mapCategoryRow(row: CategoryRow): CatalogCategory {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sortOrder: row.sort_order,
    parentId: row.parent_id,
  };
}

/**
 * Ensambla un `CatalogProductDetail` calculando precios efectivos en centavos enteros USD,
 * inventario total, tallas disponibles, swatches de color e imágenes ordenadas.
 */
function hydrateCatalogProductDetail(
  productRow: ProductRow,
  brand: CatalogBrand,
  category: CatalogCategory,
  variantRows: VariantRow[],
  imageRows: ImageRow[],
  supabaseUrl: string,
): CatalogProductDetail {
  const colorOrderMap = new Map<string, number>();
  const validVariants: CatalogVariant[] = [];

  for (const row of variantRows) {
    if (!row.is_active) {
      continue;
    }

    const parsedSize = clothingSizeSchema.safeParse(row.size);
    if (!parsedSize.success) {
      continue;
    }

    const colorKey = normalizeSearchText(row.color_name);
    if (!colorOrderMap.has(colorKey)) {
      colorOrderMap.set(colorKey, colorOrderMap.size);
    }

    const effectivePriceCents =
      row.price_override_cents !== null
        ? row.price_override_cents
        : productRow.base_price_cents;

    validVariants.push({
      id: row.id,
      sku: row.sku,
      colorName: row.color_name,
      colorHex: row.color_hex,
      size: parsedSize.data,
      stockQuantity: Math.max(0, row.stock_quantity),
      lowStockThreshold: Math.max(0, row.low_stock_threshold),
      effectivePriceCents,
      priceOverrideCents: row.price_override_cents,
      isActive: true,
    });
  }

  // Conserva el orden curado de colores y ordena las tallas según la escala textil estándar.
  validVariants.sort((first, second) => {
    const firstColorIndex =
      colorOrderMap.get(normalizeSearchText(first.colorName)) ?? 0;
    const secondColorIndex =
      colorOrderMap.get(normalizeSearchText(second.colorName)) ?? 0;

    if (firstColorIndex !== secondColorIndex) {
      return firstColorIndex - secondColorIndex;
    }

    return (
      CLOTHING_SIZE_ORDER.indexOf(first.size) -
      CLOTHING_SIZE_ORDER.indexOf(second.size)
    );
  });

  const colorSwatchesMap = new Map<string, CatalogColorSwatch>();
  const inStockSizes = new Set<ClothingSize>();
  let totalStock = 0;
  let minEffectivePriceCents =
    validVariants.length > 0
      ? Number.POSITIVE_INFINITY
      : productRow.base_price_cents;

  for (const variant of validVariants) {
    totalStock += variant.stockQuantity;

    if (variant.stockQuantity > 0) {
      inStockSizes.add(variant.size);
    }

    if (variant.effectivePriceCents < minEffectivePriceCents) {
      minEffectivePriceCents = variant.effectivePriceCents;
    }

    const colorKey = normalizeSearchText(variant.colorName);
    const existingSwatch = colorSwatchesMap.get(colorKey);

    if (existingSwatch) {
      existingSwatch.availableStock += variant.stockQuantity;
    } else {
      colorSwatchesMap.set(colorKey, {
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        availableStock: variant.stockQuantity,
      });
    }
  }

  const orderedAvailableSizes = CLOTHING_SIZE_ORDER.filter((size) =>
    inStockSizes.has(size),
  );

  const sortedImageRows = [...imageRows].sort((first, second) => {
    if (first.is_primary !== second.is_primary) {
      return Number(second.is_primary) - Number(first.is_primary);
    }
    if (first.sort_order !== second.sort_order) {
      return first.sort_order - second.sort_order;
    }
    return first.created_at.localeCompare(second.created_at);
  });

  const images: CatalogImage[] = sortedImageRows.map((row) => ({
    id: row.id,
    url: resolveProductImageUrl(row.storage_path, supabaseUrl),
    altText: row.alt_text,
    colorName: row.color_name,
    sortOrder: row.sort_order,
    isPrimary: row.is_primary,
  }));

  const primaryImage =
    images.find((image) => image.isPrimary) ?? images[0] ?? null;

  const secondaryImage =
    primaryImage !== null
      ? (images.find((image) => image.id !== primaryImage.id) ?? null)
      : null;

  return {
    id: productRow.id,
    slug: productRow.slug,
    name: productRow.name,
    description: productRow.description,
    composition: productRow.composition,
    basePriceCents: productRow.base_price_cents,
    compareAtPriceCents: productRow.compare_at_price_cents,
    minEffectivePriceCents: Number.isFinite(minEffectivePriceCents)
      ? minEffectivePriceCents
      : productRow.base_price_cents,
    isFeatured: productRow.is_featured,
    totalStock,
    inStock: totalStock > 0,
    brand: {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
    },
    category: {
      id: category.id,
      name: category.name,
      slug: category.slug,
    },
    primaryImage,
    secondaryImage,
    colors: Array.from(colorSwatchesMap.values()),
    availableSizes: orderedAvailableSizes,
    createdAt: productRow.created_at,
    careInstructions: parseCareInstructionsJson(productRow.care_instructions),
    sizeGuide: parseSizeGuideJson(productRow.size_guide),
    images,
    variants: validVariants,
  };
}

/**
 * Obtiene y cachea una instantánea completa del catálogo público activo.
 * Se revalida cada pocos minutos o bajo demanda con `revalidateTag('catalog')` / `updateTag('catalog')`.
 */
async function fetchActiveCatalogSnapshotCached(): Promise<CatalogSnapshot> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");

  if (!isSupabaseConfigured()) {
    return {
      products: [],
      categories: [],
      brands: [],
    };
  }

  const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();
  const supabase = createPublicServerClient();

  const [
    brandsResult,
    categoriesResult,
    productsResult,
    variantsResult,
    imagesResult,
  ] = await Promise.all([
    supabase
      .from("brands")
      .select("id, name, slug, description, logo_url")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("categories")
      .select("id, parent_id, name, slug, description, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select(
        "id, brand_id, category_id, name, slug, description, composition, care_instructions, size_guide, base_price_cents, compare_at_price_cents, is_featured, created_at",
      )
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("product_variants")
      .select(
        "id, product_id, sku, color_name, color_hex, size, stock_quantity, low_stock_threshold, price_override_cents, is_active, created_at",
      )
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("product_images")
      .select(
        "id, product_id, color_name, storage_path, alt_text, sort_order, is_primary, created_at",
      )
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (
    brandsResult.error ||
    categoriesResult.error ||
    productsResult.error ||
    variantsResult.error ||
    imagesResult.error
  ) {
    console.error(
      "[Catálogo] Error al consultar instantánea pública en Supabase.",
    );
    return {
      products: [],
      categories: [],
      brands: [],
    };
  }

  const brands = (brandsResult.data ?? []).map((row) =>
    mapBrandRow(row, NEXT_PUBLIC_SUPABASE_URL),
  );
  const categories = (categoriesResult.data ?? []).map(mapCategoryRow);

  const brandById = new Map(brands.map((brand) => [brand.id, brand]));
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );

  const variantsByProductId = new Map<string, VariantRow[]>();
  for (const variantRow of variantsResult.data ?? []) {
    const bucket = variantsByProductId.get(variantRow.product_id);
    if (bucket) {
      bucket.push(variantRow);
    } else {
      variantsByProductId.set(variantRow.product_id, [variantRow]);
    }
  }

  const imagesByProductId = new Map<string, ImageRow[]>();
  for (const imageRow of imagesResult.data ?? []) {
    const bucket = imagesByProductId.get(imageRow.product_id);
    if (bucket) {
      bucket.push(imageRow);
    } else {
      imagesByProductId.set(imageRow.product_id, [imageRow]);
    }
  }

  const hydratedProducts: CatalogProductDetail[] = [];

  for (const productRow of productsResult.data ?? []) {
    const brand = brandById.get(productRow.brand_id);
    const category = categoryById.get(productRow.category_id);

    // Excluye productos asociados a marcas o categorías desactivadas administrativamente.
    if (!brand || !category) {
      continue;
    }

    hydratedProducts.push(
      hydrateCatalogProductDetail(
        productRow,
        brand,
        category,
        variantsByProductId.get(productRow.id) ?? [],
        imagesByProductId.get(productRow.id) ?? [],
        NEXT_PUBLIC_SUPABASE_URL,
      ),
    );
  }

  return {
    products: hydratedProducts,
    categories,
    brands,
  };
}

/**
 * Consulta cacheada de vida corta (`seconds`) para el detalle e inventario exacto de un producto.
 */
async function fetchProductDetailBySlugCached(
  cleanSlug: string,
): Promise<CatalogProductDetail | null> {
  "use cache";
  cacheLife("seconds");
  cacheTag("catalog", `product-${cleanSlug}`);

  if (!isSupabaseConfigured()) {
    return null;
  }

  const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();
  const supabase = createPublicServerClient();

  const { data: productRow, error: productError } = await supabase
    .from("products")
    .select(
      "id, brand_id, category_id, name, slug, description, composition, care_instructions, size_guide, base_price_cents, compare_at_price_cents, is_featured, created_at",
    )
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (productError || !productRow) {
    if (productError) {
      console.error(
        `[Catálogo] Error al consultar detalle del producto (${cleanSlug}).`,
      );
    }
    return null;
  }

  const [brandResult, categoryResult, variantsResult, imagesResult] =
    await Promise.all([
      supabase
        .from("brands")
        .select("id, name, slug, description, logo_url")
        .eq("id", productRow.brand_id)
        .eq("is_active", true)
        .maybeSingle(),
      supabase
        .from("categories")
        .select("id, parent_id, name, slug, description, sort_order")
        .eq("id", productRow.category_id)
        .eq("is_active", true)
        .maybeSingle(),
      supabase
        .from("product_variants")
        .select(
          "id, product_id, sku, color_name, color_hex, size, stock_quantity, low_stock_threshold, price_override_cents, is_active, created_at",
        )
        .eq("product_id", productRow.id)
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("product_images")
        .select(
          "id, product_id, color_name, storage_path, alt_text, sort_order, is_primary, created_at",
        )
        .eq("product_id", productRow.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  if (
    brandResult.error ||
    categoryResult.error ||
    variantsResult.error ||
    imagesResult.error ||
    !brandResult.data ||
    !categoryResult.data
  ) {
    return null;
  }

  const brand = mapBrandRow(brandResult.data, NEXT_PUBLIC_SUPABASE_URL);
  const category = mapCategoryRow(categoryResult.data);

  return hydrateCatalogProductDetail(
    productRow,
    brand,
    category,
    variantsResult.data ?? [],
    imagesResult.data ?? [],
    NEXT_PUBLIC_SUPABASE_URL,
  );
}

/**
 * Consulta cacheada para los parámetros públicos de `store_settings`.
 */
async function fetchPublicStoreSettingsCached(): Promise<PublicStoreSettings> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", "store-settings");

  const fallback = createDefaultStoreSettings();

  if (!isSupabaseConfigured()) {
    return fallback;
  }

  const supabase = createPublicServerClient();
  const { data, error } = await supabase
    .from("store_settings")
    .select("key, value")
    .eq("is_public", true)
    .in("key", ["store_info", "shipping_rates"]);

  if (error || !data) {
    if (error) {
      console.error(
        "[Catálogo] Error al consultar store_settings públicos en Supabase.",
      );
    }
    return fallback;
  }

  const settingsByKey = new Map(data.map((entry) => [entry.key, entry.value]));

  const parsedStoreInfo = storeInfoValueSchema.safeParse(
    settingsByKey.get("store_info"),
  );
  const parsedShippingRates = shippingRatesValueSchema.safeParse(
    settingsByKey.get("shipping_rates"),
  );

  const storeInfo = parsedStoreInfo.success ? parsedStoreInfo.data : undefined;
  const shippingRates = parsedShippingRates.success
    ? parsedShippingRates.data
    : undefined;

  const whatsapp = storeInfo?.whatsapp ?? "";
  const whatsappEnabled = Boolean(
    storeInfo?.whatsapp_enabled && whatsapp.trim().length > 0,
  );

  return {
    storeName: storeInfo?.name ?? fallback.storeName,
    city: storeInfo?.city ?? fallback.city,
    whatsappEnabled,
    whatsapp,
    contactEmail: storeInfo?.contact_email ?? fallback.contactEmail,
    instagram: storeInfo?.instagram ?? fallback.instagram,
    instagramUrl: storeInfo?.instagram_url ?? fallback.instagramUrl,
    originBadge: storeInfo?.origin_badge ?? fallback.originBadge,
    announcementEnabled:
      storeInfo?.announcement_bar?.enabled ?? fallback.announcementEnabled,
    announcementText:
      storeInfo?.announcement_bar?.text &&
      storeInfo.announcement_bar.text.length > 0
        ? storeInfo.announcement_bar.text
        : fallback.announcementText,
    freeShippingThresholdCents:
      shippingRates?.free_shipping_threshold_cents ??
      fallback.freeShippingThresholdCents,
    shippingRatesCents: {
      manta: shippingRates?.manta ?? fallback.shippingRatesCents.manta,
      manabi: shippingRates?.manabi ?? fallback.shippingRatesCents.manabi,
      national: shippingRates?.national ?? fallback.shippingRatesCents.national,
    },
  };
}

/**
 * Resuelve la búsqueda, filtrado por facetas y ordenamiento para la página pública `/tienda`.
 * Si Supabase no está configurado (ej. compilación en CI), retorna una respuesta vacía válida.
 */
export async function getCatalogSearchResults(
  rawSearchParams?: Record<string, string | string[] | undefined>,
): Promise<CatalogSearchResult> {
  const appliedFilters = parseCatalogSearchParams(rawSearchParams);

  if (!isSupabaseConfigured()) {
    return {
      products: [],
      totalCount: 0,
      appliedFilters,
      facets: {
        categories: [],
        brands: [],
        colors: [],
        sizes: [],
        minCatalogPriceCents: 0,
        maxCatalogPriceCents: 0,
      },
    };
  }

  const snapshot = await fetchActiveCatalogSnapshotCached();
  const facets = extractCatalogFacets(
    snapshot.products,
    snapshot.categories,
    snapshot.brands,
  );
  const products = filterAndSortCatalogProducts(
    snapshot.products,
    appliedFilters,
  );

  return {
    products,
    totalCount: products.length,
    appliedFilters,
    facets,
  };
}

/**
 * Obtiene el detalle completo y el stock vigente de un producto activo a partir de su `slug`.
 * Valida estrictamente el formato del `slug` antes de abrir caché o consultar PostgreSQL.
 */
export async function getProductDetailBySlug(
  slug: string,
): Promise<CatalogProductDetail | null> {
  const parsedSlug = safeProductSlugSchema.safeParse(slug);
  if (!parsedSlug.success || !isSupabaseConfigured()) {
    return null;
  }

  return fetchProductDetailBySlugCached(parsedSlug.data);
}

/**
 * Obtiene los productos destacados activos para la portada o secciones promocionales.
 */
export async function getFeaturedProducts(
  limit = 4,
): Promise<CatalogProductSummary[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const safeLimit = normalizeSectionLimit(limit, 4);
  const snapshot = await fetchActiveCatalogSnapshotCached();

  const featuredDetails = snapshot.products.filter(
    (product) => product.isFeatured,
  );

  const sortedSummaries = filterAndSortCatalogProducts(featuredDetails, {
    inStockOnly: false,
    sort: "featured",
  });

  return sortedSummaries.slice(0, safeLimit);
}

/**
 * Obtiene sugerencias de productos relacionados excluyendo el producto actual,
 * priorizando la misma categoría y completando con otros esenciales activos si existen menos de `limit`.
 */
export async function getRelatedProducts(
  productId: string,
  categoryId: string,
  limit = 4,
): Promise<CatalogProductSummary[]> {
  if (
    !uuidSchema.safeParse(productId).success ||
    !uuidSchema.safeParse(categoryId).success ||
    !isSupabaseConfigured()
  ) {
    return [];
  }

  const safeLimit = normalizeSectionLimit(limit, 4);
  const snapshot = await fetchActiveCatalogSnapshotCached();

  const otherActiveProducts = snapshot.products.filter(
    (product) => product.id !== productId,
  );

  const sameCategoryProducts = filterAndSortCatalogProducts(
    otherActiveProducts.filter((product) => product.category.id === categoryId),
    {
      inStockOnly: false,
      sort: "featured",
    },
  );

  if (sameCategoryProducts.length >= safeLimit) {
    return sameCategoryProducts.slice(0, safeLimit);
  }

  const fallbackProducts = filterAndSortCatalogProducts(
    otherActiveProducts.filter((product) => product.category.id !== categoryId),
    {
      inStockOnly: false,
      sort: "featured",
    },
  );

  return [...sameCategoryProducts, ...fallbackProducts].slice(0, safeLimit);
}

/**
 * Obtiene la configuración comercial pública (contacto, barra de anuncios y tarifas de envío).
 */
export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  if (!isSupabaseConfigured()) {
    return createDefaultStoreSettings();
  }

  return fetchPublicStoreSettingsCached();
}
