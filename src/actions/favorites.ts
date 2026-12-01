"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  CLOTHING_SIZE_ORDER,
  normalizeSearchText,
  resolveProductImageUrl,
} from "@/lib/catalog/filters";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type {
  CatalogColorSwatch,
  CatalogImage,
  CatalogProductSummary,
} from "@/types/catalog";
import type { Database } from "@/types/database.types";
import type { ActionResult, ClothingSize } from "@/types/domain";

const uuidSchema = z.uuid({
  error: "El identificador del producto no es válido.",
});

const clothingSizeSchema = z.enum(["XS", "S", "M", "L", "XL", "XXL", "UNICA"]);

type ProductRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  | "id"
  | "brand_id"
  | "category_id"
  | "name"
  | "slug"
  | "description"
  | "composition"
  | "base_price_cents"
  | "compare_at_price_cents"
  | "is_featured"
  | "is_active"
  | "created_at"
>;

type BrandRow = Pick<
  Database["public"]["Tables"]["brands"]["Row"],
  "id" | "name" | "slug" | "is_active"
>;

type CategoryRow = Pick<
  Database["public"]["Tables"]["categories"]["Row"],
  "id" | "name" | "slug" | "is_active"
>;

type VariantRow = Pick<
  Database["public"]["Tables"]["product_variants"]["Row"],
  | "id"
  | "product_id"
  | "color_name"
  | "color_hex"
  | "size"
  | "stock_quantity"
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

/**
 * Sanea y deduplica un arreglo de identificadores de producto conservando solo UUIDs válidos (máximo 50).
 */
function sanitizeUniqueProductIds(rawProductIds: unknown): string[] {
  if (!Array.isArray(rawProductIds)) {
    return [];
  }

  const seen = new Set<string>();
  const validIds: string[] = [];

  for (const candidate of rawProductIds) {
    if (typeof candidate !== "string") {
      continue;
    }

    const normalized = candidate.trim().toLowerCase();
    if (!uuidSchema.safeParse(normalized).success || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    validIds.push(normalized);

    if (validIds.length >= 50) {
      break;
    }
  }

  return validIds;
}

/**
 * Consulta la lista ordenada (`created_at DESC`) de `product_id` guardados en favoritos por un usuario.
 */
async function queryUserFavoriteIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string[]> {
  const { data } = await supabase
    .from("favorites")
    .select("product_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((row) => row.product_id);
}

/**
 * Ensambla un `CatalogProductSummary` verificado en servidor a partir de sus filas relacionales.
 */
function buildProductSummary(
  product: ProductRow,
  brand: BrandRow,
  category: CategoryRow,
  variantRows: VariantRow[],
  imageRows: ImageRow[],
  supabaseUrl: string,
): CatalogProductSummary {
  const colorSwatchesMap = new Map<string, CatalogColorSwatch>();
  const inStockSizes = new Set<ClothingSize>();
  let totalStock = 0;
  let minEffectivePriceCents = Number.POSITIVE_INFINITY;
  let activeVariantCount = 0;

  for (const variant of variantRows) {
    if (!variant.is_active) {
      continue;
    }

    const parsedSize = clothingSizeSchema.safeParse(variant.size);
    if (!parsedSize.success) {
      continue;
    }

    activeVariantCount += 1;
    const stock = Math.max(0, Math.trunc(variant.stock_quantity));
    totalStock += stock;

    if (stock > 0) {
      inStockSizes.add(parsedSize.data);
    }

    const effectivePriceCents =
      variant.price_override_cents !== null
        ? variant.price_override_cents
        : product.base_price_cents;

    if (effectivePriceCents < minEffectivePriceCents) {
      minEffectivePriceCents = effectivePriceCents;
    }

    const colorKey = normalizeSearchText(variant.color_name);
    const existingSwatch = colorSwatchesMap.get(colorKey);
    if (existingSwatch) {
      existingSwatch.availableStock += stock;
    } else {
      colorSwatchesMap.set(colorKey, {
        colorName: variant.color_name,
        colorHex: variant.color_hex,
        availableStock: stock,
      });
    }
  }

  const orderedSizes = CLOTHING_SIZE_ORDER.filter((size) =>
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
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    composition: product.composition,
    basePriceCents: product.base_price_cents,
    compareAtPriceCents: product.compare_at_price_cents,
    minEffectivePriceCents:
      activeVariantCount > 0 && Number.isFinite(minEffectivePriceCents)
        ? minEffectivePriceCents
        : product.base_price_cents,
    isFeatured: product.is_featured,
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
    availableSizes: orderedSizes,
    createdAt: product.created_at,
  };
}

/**
 * Obtiene los identificadores de productos marcados como favoritos por el usuario autenticado.
 * Si no hay sesión activa o Supabase no está configurado, retorna un arreglo vacío.
 */
export async function getFavoriteIdsAction(): Promise<ActionResult<string[]>> {
  if (!isSupabaseConfigured()) {
    return { ok: true, data: [] };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: true, data: [] };
    }

    const favoriteIds = await queryUserFavoriteIds(supabase, user.id);
    return { ok: true, data: favoriteIds };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No pudimos cargar tu lista de favoritos en este momento.",
      },
    };
  }
}

/**
 * Hidrata las tarjetas de productos favoritos (`CatalogProductSummary[]`):
 * - Usuario autenticado: consulta sus favoritos persistidos en `public.favorites`.
 * - Visitante invitado: utiliza únicamente los UUIDs válidos enviados en `guestProductIds`.
 */
export async function getFavoriteProductsAction(
  guestProductIds?: string[],
): Promise<ActionResult<CatalogProductSummary[]>> {
  if (!isSupabaseConfigured()) {
    return { ok: true, data: [] };
  }

  try {
    const supabase = await createClient();
    const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const targetProductIds = user
      ? await queryUserFavoriteIds(supabase, user.id)
      : sanitizeUniqueProductIds(guestProductIds);

    if (targetProductIds.length === 0) {
      return { ok: true, data: [] };
    }

    const [productsResult, variantsResult, imagesResult] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, brand_id, category_id, name, slug, description, composition, base_price_cents, compare_at_price_cents, is_featured, is_active, created_at",
        )
        .in("id", targetProductIds)
        .eq("is_active", true),
      supabase
        .from("product_variants")
        .select(
          "id, product_id, color_name, color_hex, size, stock_quantity, price_override_cents, is_active, created_at",
        )
        .in("product_id", targetProductIds)
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("product_images")
        .select(
          "id, product_id, color_name, storage_path, alt_text, sort_order, is_primary, created_at",
        )
        .in("product_id", targetProductIds)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (productsResult.error || variantsResult.error || imagesResult.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos cargar los detalles de tus prendas favoritas en este momento.",
        },
      };
    }

    const products = (productsResult.data ?? []) as ProductRow[];
    if (products.length === 0) {
      return { ok: true, data: [] };
    }

    const brandIds = Array.from(
      new Set(products.map((product) => product.brand_id)),
    );
    const categoryIds = Array.from(
      new Set(products.map((product) => product.category_id)),
    );

    const [brandsResult, categoriesResult] = await Promise.all([
      supabase
        .from("brands")
        .select("id, name, slug, is_active")
        .in("id", brandIds)
        .eq("is_active", true),
      supabase
        .from("categories")
        .select("id, name, slug, is_active")
        .in("id", categoryIds)
        .eq("is_active", true),
    ]);

    const brandById = new Map<string, BrandRow>(
      ((brandsResult.data ?? []) as BrandRow[]).map((brand) => [
        brand.id,
        brand,
      ]),
    );
    const categoryById = new Map<string, CategoryRow>(
      ((categoriesResult.data ?? []) as CategoryRow[]).map((category) => [
        category.id,
        category,
      ]),
    );
    const productById = new Map<string, ProductRow>(
      products.map((product) => [product.id, product]),
    );

    const variantsByProductId = new Map<string, VariantRow[]>();
    for (const variant of (variantsResult.data ?? []) as VariantRow[]) {
      const bucket = variantsByProductId.get(variant.product_id);
      if (bucket) {
        bucket.push(variant);
      } else {
        variantsByProductId.set(variant.product_id, [variant]);
      }
    }

    const imagesByProductId = new Map<string, ImageRow[]>();
    for (const image of (imagesResult.data ?? []) as ImageRow[]) {
      const bucket = imagesByProductId.get(image.product_id);
      if (bucket) {
        bucket.push(image);
      } else {
        imagesByProductId.set(image.product_id, [image]);
      }
    }

    const orderedSummaries: CatalogProductSummary[] = [];

    for (const productId of targetProductIds) {
      const product = productById.get(productId);
      if (!product || !product.is_active) {
        continue;
      }

      const brand = brandById.get(product.brand_id);
      const category = categoryById.get(product.category_id);
      if (!brand || !category) {
        continue;
      }

      orderedSummaries.push(
        buildProductSummary(
          product,
          brand,
          category,
          variantsByProductId.get(product.id) ?? [],
          imagesByProductId.get(product.id) ?? [],
          NEXT_PUBLIC_SUPABASE_URL,
        ),
      );
    }

    return { ok: true, data: orderedSummaries };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al cargar tus prendas favoritas.",
      },
    };
  }
}

/**
 * Alterna (agrega o elimina) un producto en la lista de favoritos del usuario autenticado.
 */
export async function toggleFavoriteAction(
  productId: string,
): Promise<ActionResult<{ isFavorite: boolean; favoriteIds: string[] }>> {
  const parsedProductId = uuidSchema.safeParse(productId);
  if (!parsedProductId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del producto seleccionado no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "La función de favoritos sincronizados no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message:
            "Debes iniciar sesión para guardar favoritos en tu cuenta.",
        },
      };
    }

    const targetProductId = parsedProductId.data;

    const { data: existingFavorite, error: checkError } = await supabase
      .from("favorites")
      .select("product_id")
      .eq("user_id", user.id)
      .eq("product_id", targetProductId)
      .maybeSingle();

    if (checkError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos actualizar tu lista de favoritos.",
        },
      };
    }

    let isFavorite = false;

    if (existingFavorite) {
      const { error: deleteError } = await supabase
        .from("favorites")
        .delete()
        .eq("user_id", user.id)
        .eq("product_id", targetProductId);

      if (deleteError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos quitar la prenda de tus favoritos.",
          },
        };
      }

      isFavorite = false;
    } else {
      const { data: activeProduct } = await supabase
        .from("products")
        .select("id")
        .eq("id", targetProductId)
        .eq("is_active", true)
        .maybeSingle();

      if (!activeProduct) {
        return {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: "Esta prenda ya no se encuentra disponible en el catálogo.",
          },
        };
      }

      const { error: insertError } = await supabase.from("favorites").upsert(
        {
          user_id: user.id,
          product_id: targetProductId,
        },
        { onConflict: "user_id,product_id", ignoreDuplicates: true },
      );

      if (insertError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos guardar la prenda en tus favoritos.",
          },
        };
      }

      isFavorite = true;
    }

    revalidatePath("/cuenta/favoritos");
    const favoriteIds = await queryUserFavoriteIds(supabase, user.id);

    return {
      ok: true,
      data: {
        isFavorite,
        favoriteIds,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al actualizar tus favoritos.",
      },
    };
  }
}

/**
 * Fusiona los favoritos guardados como invitado en `localStorage` hacia `public.favorites`
 * tras iniciar sesión, ignorando duplicados o productos inexistentes.
 */
export async function mergeGuestFavoritesAction(
  guestProductIds: string[],
): Promise<ActionResult<string[]>> {
  if (!Array.isArray(guestProductIds)) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El formato de la lista temporal de favoritos no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de favoritos no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para sincronizar tus favoritos.",
        },
      };
    }

    const cleanGuestIds = sanitizeUniqueProductIds(guestProductIds);

    if (cleanGuestIds.length > 0) {
      const { data: activeProducts } = await supabase
        .from("products")
        .select("id")
        .in("id", cleanGuestIds)
        .eq("is_active", true);

      const validRows: Database["public"]["Tables"]["favorites"]["Insert"][] = (
        activeProducts ?? []
      ).map((product) => ({
        user_id: user.id,
        product_id: product.id,
      }));

      if (validRows.length > 0) {
        const { error: upsertError } = await supabase
          .from("favorites")
          .upsert(validRows, {
            onConflict: "user_id,product_id",
            ignoreDuplicates: true,
          });

        if (upsertError) {
          return {
            ok: false,
            error: {
              code: "INTERNAL_ERROR",
              message:
                "No pudimos sincronizar tus favoritos temporales con tu cuenta.",
            },
          };
        }

        revalidatePath("/cuenta/favoritos");
      }
    }

    const favoriteIds = await queryUserFavoriteIds(supabase, user.id);
    return { ok: true, data: favoriteIds };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al sincronizar tus favoritos.",
      },
    };
  }
}
