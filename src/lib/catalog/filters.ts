import { z } from "zod";

import type {
  CatalogBrand,
  CatalogCategory,
  CatalogColorSwatch,
  CatalogFacets,
  CatalogFilterParams,
  CatalogProductDetail,
  CatalogProductSummary,
  CatalogSortOption,
} from "@/types/catalog";
import type { ClothingSize } from "@/types/domain";

/**
 * Orden canónico de tallas para visualización consistente en tarjetas y facetas.
 */
export const CLOTHING_SIZE_ORDER: readonly ClothingSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "UNICA",
];

/**
 * Imagen de respaldo local servida desde `public/` cuando una ruta de almacenamiento
 * está vacía o cuando no existe URL base de Supabase configurada en entornos de CI.
 */
const FALLBACK_PRODUCT_IMAGE_PATH = "/brand/brenki-basics-hero.webp";

/**
 * Expresión regular estricta para slugs públicos seguros (minúsculas, números y guiones internos).
 */
export const SAFE_CATALOG_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const clothingSizeSchema = z.enum(["XS", "S", "M", "L", "XL", "XXL", "UNICA"]);

const catalogSortSchema = z.enum([
  "featured",
  "newest",
  "price_asc",
  "price_desc",
]);

const slugParamSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(SAFE_CATALOG_SLUG_REGEX);

const searchQuerySchema = z.string().min(1).max(80);

const colorParamSchema = z
  .string()
  .min(1)
  .max(40)
  .refine(
    (value) => !/[<>'"`;]/.test(value),
    "El filtro de color contiene caracteres no permitidos.",
  );

const priceDollarsSchema = z.number().finite().min(0).max(10_000);

/**
 * Elimina caracteres de control ASCII (`0x00-0x1F` y `0x7F`) y colapsa espacios múltiples
 * para sanear entradas provenientes de parámetros de URL públicos.
 */
function sanitizePlainInput(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extrae el primer valor escalar de un parámetro de `searchParams` de Next.js.
 */
function getFirstParamValue(
  value: string | string[] | undefined,
): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value) && value.length > 0) {
    return value[0];
  }

  return undefined;
}

/**
 * Normaliza cadenas para búsquedas y comparaciones insensibles a mayúsculas,
 * tildes y diacríticos del español (ej. `"Café"` -> `"cafe"`, `"Básica"` -> `"basica"`).
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parsea un monto en dólares desde query string a número finito con máximo 2 decimales.
 * Retorna `undefined` si está vacío, no es numérico o queda fuera de `[0, 10000]`.
 */
function parsePriceDollarsParam(rawValue: string | undefined): number | undefined {
  if (rawValue === undefined) {
    return undefined;
  }

  const trimmed = rawValue.trim();
  if (trimmed === "") {
    return undefined;
  }

  const numericValue = Number(trimmed);
  const parsed = priceDollarsSchema.safeParse(numericValue);
  if (!parsed.success) {
    return undefined;
  }

  // Redondea a centésimas para evitar residuos de coma flotante y normaliza -0 a 0.
  const rounded = Math.round(parsed.data * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Valida y sanea con Zod los parámetros crudos de URL (`searchParams`) de `/tienda`.
 * Si un parámetro individual es inválido o malformado, se descarta de forma segura
 * sin interrumpir el renderizado ni perder el resto de filtros válidos.
 */
export function parseCatalogSearchParams(
  rawSearchParams?: Record<string, string | string[] | undefined>,
): CatalogFilterParams {
  if (!rawSearchParams) {
    return {
      inStockOnly: false,
      sort: "featured",
    };
  }

  // 1. Búsqueda libre `q`: sin caracteres de control, recortada y acotada a 80 caracteres.
  const rawQuery = getFirstParamValue(rawSearchParams.q);
  let q: string | undefined;
  if (rawQuery !== undefined) {
    const cleanedQuery = sanitizePlainInput(rawQuery).slice(0, 80).trim();
    const parsedQuery = searchQuerySchema.safeParse(cleanedQuery);
    if (parsedQuery.success) {
      q = parsedQuery.data;
    }
  }

  // 2. Categoría y marca: slugs estrictos `[a-z0-9-]+` sin guiones extremos ni dobles.
  const rawCategory = getFirstParamValue(rawSearchParams.category);
  const parsedCategory =
    rawCategory !== undefined
      ? slugParamSchema.safeParse(rawCategory)
      : undefined;
  const category = parsedCategory?.success ? parsedCategory.data : undefined;

  const rawBrand = getFirstParamValue(rawSearchParams.brand);
  const parsedBrand =
    rawBrand !== undefined ? slugParamSchema.safeParse(rawBrand) : undefined;
  const brand = parsedBrand?.success ? parsedBrand.data : undefined;

  // 3. Talla: normalizada a mayúsculas contra `ClothingSize`.
  const rawSize = getFirstParamValue(rawSearchParams.size);
  const parsedSize =
    rawSize !== undefined
      ? clothingSizeSchema.safeParse(rawSize.trim().toUpperCase())
      : undefined;
  const size = parsedSize?.success ? parsedSize.data : undefined;

  // 4. Color: texto limpio de máximo 40 caracteres sin etiquetas ni delimitadores peligrosos.
  const rawColor = getFirstParamValue(rawSearchParams.color);
  let color: string | undefined;
  if (rawColor !== undefined) {
    const cleanedColor = sanitizePlainInput(rawColor);
    const parsedColor = colorParamSchema.safeParse(cleanedColor);
    if (parsedColor.success) {
      color = parsedColor.data;
    }
  }

  // 5. Rango de precios en USD (admite nombres canónicos y alias cortos de formularios GET).
  const rawMinPrice = getFirstParamValue(
    rawSearchParams.minPriceDollars ?? rawSearchParams.minPrice,
  );
  const rawMaxPrice = getFirstParamValue(
    rawSearchParams.maxPriceDollars ?? rawSearchParams.maxPrice,
  );

  let minPriceDollars = parsePriceDollarsParam(rawMinPrice);
  let maxPriceDollars = parsePriceDollarsParam(rawMaxPrice);

  // Si el usuario ingresó el rango invertido (`min > max`), se intercambian amigablemente.
  if (
    minPriceDollars !== undefined &&
    maxPriceDollars !== undefined &&
    minPriceDollars > maxPriceDollars
  ) {
    [minPriceDollars, maxPriceDollars] = [maxPriceDollars, minPriceDollars];
  }

  // 6. Solo productos/variantes con stock disponible (`"true"` o `"1"`).
  const rawInStock = getFirstParamValue(
    rawSearchParams.inStockOnly ?? rawSearchParams.inStock,
  );
  const normalizedInStock = rawInStock?.trim().toLowerCase();
  const inStockOnly = normalizedInStock === "true" || normalizedInStock === "1";

  // 7. Ordenamiento con respaldo seguro a `"featured"`.
  const rawSort = getFirstParamValue(rawSearchParams.sort);
  const parsedSort =
    rawSort !== undefined
      ? catalogSortSchema.safeParse(rawSort.trim())
      : undefined;
  const sort: CatalogSortOption = parsedSort?.success
    ? parsedSort.data
    : "featured";

  const result: CatalogFilterParams = {
    inStockOnly,
    sort,
  };

  if (q !== undefined) {
    result.q = q;
  }
  if (category !== undefined) {
    result.category = category;
  }
  if (brand !== undefined) {
    result.brand = brand;
  }
  if (size !== undefined) {
    result.size = size;
  }
  if (color !== undefined) {
    result.color = color;
  }
  if (minPriceDollars !== undefined) {
    result.minPriceDollars = minPriceDollars;
  }
  if (maxPriceDollars !== undefined) {
    result.maxPriceDollars = maxPriceDollars;
  }

  return result;
}

/**
 * Construye una cadena de consulta (`""` o `"?..."`) limpia y determinística para `/tienda`,
 * omitiendo valores vacíos, `undefined` y opciones por defecto (`inStockOnly: false`, `sort: "featured"`).
 */
export function buildCatalogFilterQueryString(
  filters: Partial<CatalogFilterParams>,
): string {
  const params = new URLSearchParams();

  const cleanedQ =
    filters.q !== undefined ? sanitizePlainInput(filters.q) : "";
  if (cleanedQ.length > 0) {
    params.set("q", cleanedQ.slice(0, 80).trim());
  }

  const cleanedCategory = filters.category?.trim().toLowerCase();
  if (cleanedCategory && SAFE_CATALOG_SLUG_REGEX.test(cleanedCategory)) {
    params.set("category", cleanedCategory);
  }

  const cleanedBrand = filters.brand?.trim().toLowerCase();
  if (cleanedBrand && SAFE_CATALOG_SLUG_REGEX.test(cleanedBrand)) {
    params.set("brand", cleanedBrand);
  }

  if (filters.size !== undefined) {
    const parsedSize = clothingSizeSchema.safeParse(
      filters.size.trim().toUpperCase(),
    );
    if (parsedSize.success) {
      params.set("size", parsedSize.data);
    }
  }

  const cleanedColor =
    filters.color !== undefined ? sanitizePlainInput(filters.color) : "";
  if (cleanedColor.length > 0 && colorParamSchema.safeParse(cleanedColor).success) {
    params.set("color", cleanedColor);
  }

  let minPrice =
    filters.minPriceDollars !== undefined &&
    priceDollarsSchema.safeParse(filters.minPriceDollars).success
      ? Math.round(filters.minPriceDollars * 100) / 100
      : undefined;

  let maxPrice =
    filters.maxPriceDollars !== undefined &&
    priceDollarsSchema.safeParse(filters.maxPriceDollars).success
      ? Math.round(filters.maxPriceDollars * 100) / 100
      : undefined;

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  if (minPrice !== undefined) {
    params.set("minPriceDollars", String(minPrice === 0 ? 0 : minPrice));
  }

  if (maxPrice !== undefined) {
    params.set("maxPriceDollars", String(maxPrice === 0 ? 0 : maxPrice));
  }

  if (filters.inStockOnly === true) {
    params.set("inStockOnly", "true");
  }

  if (
    filters.sort !== undefined &&
    filters.sort !== "featured" &&
    catalogSortSchema.safeParse(filters.sort).success
  ) {
    params.set("sort", filters.sort);
  }

  const serialized = params.toString();
  return serialized.length > 0 ? `?${serialized}` : "";
}

/**
 * Verifica que una URL pertenezca exclusivamente a un subdominio HTTPS legítimo de Supabase
 * (`https://*.supabase.co`), alineado con `images.remotePatterns` y `img-src` en `next.config.ts`.
 * Previene errores 500 en SSR de `next/image`, vectores SSRF y bloqueos de CSP ante URLs arbitrarias.
 */
function isAuthorizedSupabaseImageOrigin(parsedUrl: URL): boolean {
  if (parsedUrl.protocol !== "https:") {
    return false;
  }

  if (
    parsedUrl.username !== "" ||
    parsedUrl.password !== "" ||
    parsedUrl.port !== ""
  ) {
    return false;
  }

  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.supabase\.co$/i.test(
    parsedUrl.hostname,
  );
}

/**
 * Resuelve una ruta almacenada en `product_images.storage_path` hacia una URL segura para `next/image`.
 * - Rutas locales en `public/` (`/...` sin `//`, `\` ni `..`) se retornan limpias.
 * - URLs absolutas solo se aceptan si provienen de `https://*.supabase.co`; cualquier otro dominio o esquema
 *   degrada de forma segura a `FALLBACK_PRODUCT_IMAGE_PATH` (`/brand/brenki-basics-hero.webp`).
 * - Rutas relativas dentro del bucket `product-images` se convierten a la URL pública de Supabase Storage
 *   únicamente cuando la URL base corresponde a un origen autorizado `https://*.supabase.co`.
 */
export function resolveProductImageUrl(
  storagePath: string,
  supabaseUrl?: string,
): string {
  const trimmedPath = storagePath.trim();
  if (
    trimmedPath.length === 0 ||
    /[\u0000-\u001F\u007F]/.test(trimmedPath) ||
    trimmedPath.includes("\\")
  ) {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  // Asset local en `public/` (rechazando URLs relativas a protocolo `//dominio-externo` y saltos `..`).
  if (trimmedPath.startsWith("/") && !trimmedPath.startsWith("//")) {
    if (trimmedPath.includes("..")) {
      return FALLBACK_PRODUCT_IMAGE_PATH;
    }
    return trimmedPath;
  }

  // URL absoluta explícita: solo se autoriza HTTPS bajo `*.supabase.co` sin traversal.
  if (trimmedPath.startsWith("https://")) {
    try {
      const parsedUrl = new URL(trimmedPath);
      if (
        !isAuthorizedSupabaseImageOrigin(parsedUrl) ||
        parsedUrl.pathname.includes("..")
      ) {
        return FALLBACK_PRODUCT_IMAGE_PATH;
      }
      return parsedUrl.toString();
    } catch {
      return FALLBACK_PRODUCT_IMAGE_PATH;
    }
  }

  // Rechaza `http://`, esquemas peligrosos (`javascript:`, `data:`) o rutas relativas a protocolo `//`.
  if (
    trimmedPath.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmedPath)
  ) {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  const candidateBaseUrl = (
    supabaseUrl ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).trim();

  if (candidateBaseUrl.length === 0) {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  let authorizedOrigin: string;
  try {
    const parsedBase = new URL(candidateBaseUrl);
    if (!isAuthorizedSupabaseImageOrigin(parsedBase)) {
      return FALLBACK_PRODUCT_IMAGE_PATH;
    }
    authorizedOrigin = parsedBase.origin;
  } catch {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  const relativePath = trimmedPath.replace(/^\/+/, "");
  const rawSegments = relativePath.split("/");
  if (rawSegments.some((segment) => segment === "..")) {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  const segments = rawSegments.filter(
    (segment) => segment.length > 0 && segment !== ".",
  );

  if (segments.length === 0) {
    return FALLBACK_PRODUCT_IMAGE_PATH;
  }

  const encodedSegments = segments
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `${authorizedOrigin}/storage/v1/object/public/product-images/${encodedSegments}`;
}

/**
 * Proyecta un `CatalogProductDetail` a `CatalogProductSummary` omitiendo arreglos pesados
 * (`variants`, `images`, `careInstructions`, `sizeGuide`) para optimizar el payload del listado.
 */
export function toCatalogProductSummary(
  product: CatalogProductDetail,
): CatalogProductSummary {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    composition: product.composition,
    basePriceCents: product.basePriceCents,
    compareAtPriceCents: product.compareAtPriceCents,
    minEffectivePriceCents: product.minEffectivePriceCents,
    isFeatured: product.isFeatured,
    totalStock: product.totalStock,
    inStock: product.inStock,
    brand: product.brand,
    category: product.category,
    primaryImage: product.primaryImage,
    secondaryImage: product.secondaryImage,
    colors: product.colors,
    availableSizes: product.availableSizes,
    createdAt: product.createdAt,
  };
}

/**
 * Compara dos fechas ISO de forma descendente (más reciente primero) con respaldo lexicográfico.
 */
function compareCreatedAtDesc(firstIso: string, secondIso: string): number {
  const firstTimestamp = Date.parse(firstIso);
  const secondTimestamp = Date.parse(secondIso);

  if (Number.isFinite(firstTimestamp) && Number.isFinite(secondTimestamp)) {
    if (secondTimestamp !== firstTimestamp) {
      return secondTimestamp - firstTimestamp;
    }
  } else if (secondIso !== firstIso) {
    return secondIso.localeCompare(firstIso);
  }

  return 0;
}

/**
 * Filtra y ordena en memoria los productos activos del catálogo con precisión a nivel de variante.
 *
 * Regla clave de negocio:
 * Cuando se combinan `color`, `size` y/o `inStockOnly`, la coincidencia se evalúa sobre la
 * intersección exacta de variantes activas (`Color × Talla × Stock > 0`), evitando falsos positivos
 * donde un producto tiene el color en otra talla agotada.
 */
export function filterAndSortCatalogProducts(
  products: CatalogProductDetail[],
  filters: CatalogFilterParams,
): CatalogProductSummary[] {
  const normalizedQueryTokens =
    filters.q !== undefined
      ? normalizeSearchText(filters.q)
          .split(" ")
          .filter((token) => token.length > 0)
      : [];

  const normalizedFilterColor =
    filters.color !== undefined
      ? normalizeSearchText(filters.color)
      : undefined;

  const minPriceCents =
    filters.minPriceDollars !== undefined
      ? Math.round(filters.minPriceDollars * 100)
      : undefined;

  const maxPriceCents =
    filters.maxPriceDollars !== undefined
      ? Math.round(filters.maxPriceDollars * 100)
      : undefined;

  const hasVariantConstraint =
    filters.size !== undefined ||
    normalizedFilterColor !== undefined ||
    filters.inStockOnly;

  const matchedProducts = products.filter((product) => {
    // 1. Filtro por categoría exacta (slug).
    if (
      filters.category !== undefined &&
      product.category.slug !== filters.category
    ) {
      return false;
    }

    // 2. Filtro por marca exacta (slug).
    if (filters.brand !== undefined && product.brand.slug !== filters.brand) {
      return false;
    }

    // 3. Filtro por disponibilidad general rápida.
    if (filters.inStockOnly && !product.inStock) {
      return false;
    }

    // 4. Filtro por rango de precios en centavos enteros USD.
    if (
      minPriceCents !== undefined &&
      product.minEffectivePriceCents < minPriceCents
    ) {
      return false;
    }

    if (
      maxPriceCents !== undefined &&
      product.minEffectivePriceCents > maxPriceCents
    ) {
      return false;
    }

    const activeVariants = product.variants.filter(
      (variant) => variant.isActive,
    );

    // 5. Intersección exacta sobre variantes activas (`size` + `color` + `inStockOnly`).
    if (hasVariantConstraint) {
      const hasMatchingVariant = activeVariants.some((variant) => {
        if (filters.size !== undefined && variant.size !== filters.size) {
          return false;
        }

        if (
          normalizedFilterColor !== undefined &&
          normalizeSearchText(variant.colorName) !== normalizedFilterColor
        ) {
          return false;
        }

        if (filters.inStockOnly && variant.stockQuantity <= 0) {
          return false;
        }

        return true;
      });

      if (!hasMatchingVariant) {
        return false;
      }
    }

    // 6. Búsqueda textual insensible a mayúsculas y tildes sobre campos clave y SKUs activos.
    if (normalizedQueryTokens.length > 0) {
      const searchableParts = [
        product.name,
        product.description ?? "",
        product.composition ?? "",
        product.brand.name,
        product.category.name,
        ...product.colors.map((swatch) => swatch.colorName),
        ...activeVariants.map((variant) => variant.colorName),
        ...activeVariants.map((variant) => variant.sku),
      ];

      const normalizedDocument = normalizeSearchText(searchableParts.join(" "));
      const matchesAllTokens = normalizedQueryTokens.every((token) =>
        normalizedDocument.includes(token),
      );

      if (!matchesAllTokens) {
        return false;
      }
    }

    return true;
  });

  const sortedProducts = [...matchedProducts].sort((first, second) => {
    switch (filters.sort) {
      case "featured": {
        if (first.isFeatured !== second.isFeatured) {
          return Number(second.isFeatured) - Number(first.isFeatured);
        }
        if (first.inStock !== second.inStock) {
          return Number(second.inStock) - Number(first.inStock);
        }
        const dateDiff = compareCreatedAtDesc(
          first.createdAt,
          second.createdAt,
        );
        if (dateDiff !== 0) {
          return dateDiff;
        }
        return first.name.localeCompare(second.name, "es");
      }

      case "newest": {
        const dateDiff = compareCreatedAtDesc(
          first.createdAt,
          second.createdAt,
        );
        if (dateDiff !== 0) {
          return dateDiff;
        }
        return first.name.localeCompare(second.name, "es");
      }

      case "price_asc": {
        if (first.minEffectivePriceCents !== second.minEffectivePriceCents) {
          return first.minEffectivePriceCents - second.minEffectivePriceCents;
        }
        const dateDiff = compareCreatedAtDesc(
          first.createdAt,
          second.createdAt,
        );
        if (dateDiff !== 0) {
          return dateDiff;
        }
        return first.name.localeCompare(second.name, "es");
      }

      case "price_desc": {
        if (first.minEffectivePriceCents !== second.minEffectivePriceCents) {
          return second.minEffectivePriceCents - first.minEffectivePriceCents;
        }
        const dateDiff = compareCreatedAtDesc(
          first.createdAt,
          second.createdAt,
        );
        if (dateDiff !== 0) {
          return dateDiff;
        }
        return first.name.localeCompare(second.name, "es");
      }
    }
  });

  return sortedProducts.map(toCatalogProductSummary);
}

/**
 * Extrae las facetas globales del catálogo activo (categorías, marcas, colores con stock
 * acumulado, tallas en orden estándar y límites mínimo/máximo de precio en centavos USD).
 */
export function extractCatalogFacets(
  products: CatalogProductDetail[],
  categories: CatalogCategory[],
  brands: CatalogBrand[],
): CatalogFacets {
  const sortedCategories = [...categories].sort((first, second) => {
    if (first.sortOrder !== second.sortOrder) {
      return first.sortOrder - second.sortOrder;
    }
    return first.name.localeCompare(second.name, "es");
  });

  const sortedBrands = [...brands].sort((first, second) =>
    first.name.localeCompare(second.name, "es"),
  );

  const colorMap = new Map<string, CatalogColorSwatch>();
  const presentSizes = new Set<ClothingSize>();

  let minCatalogPriceCents = Number.POSITIVE_INFINITY;
  let maxCatalogPriceCents = 0;

  for (const product of products) {
    if (product.minEffectivePriceCents < minCatalogPriceCents) {
      minCatalogPriceCents = product.minEffectivePriceCents;
    }
    if (product.minEffectivePriceCents > maxCatalogPriceCents) {
      maxCatalogPriceCents = product.minEffectivePriceCents;
    }

    for (const variant of product.variants) {
      if (!variant.isActive) {
        continue;
      }

      presentSizes.add(variant.size);

      if (variant.effectivePriceCents < minCatalogPriceCents) {
        minCatalogPriceCents = variant.effectivePriceCents;
      }
      if (variant.effectivePriceCents > maxCatalogPriceCents) {
        maxCatalogPriceCents = variant.effectivePriceCents;
      }

      const colorKey = normalizeSearchText(variant.colorName);
      const existingSwatch = colorMap.get(colorKey);

      if (existingSwatch) {
        existingSwatch.availableStock += variant.stockQuantity;
      } else {
        colorMap.set(colorKey, {
          colorName: variant.colorName,
          colorHex: variant.colorHex,
          availableStock: variant.stockQuantity,
        });
      }
    }
  }

  const orderedSizes = CLOTHING_SIZE_ORDER.filter((size) =>
    presentSizes.has(size),
  );

  return {
    categories: sortedCategories,
    brands: sortedBrands,
    colors: Array.from(colorMap.values()),
    sizes: orderedSizes,
    minCatalogPriceCents: Number.isFinite(minCatalogPriceCents)
      ? minCatalogPriceCents
      : 0,
    maxCatalogPriceCents: products.length > 0 ? maxCatalogPriceCents : 0,
  };
}
