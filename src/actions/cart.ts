"use server";

import { z } from "zod";

import {
  normalizeSearchText,
  resolveProductImageUrl,
} from "@/lib/catalog/filters";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  consolidateGuestCartItems,
  extractZodFieldErrors,
  guestCartItemSchema,
} from "@/lib/validators/account";
import type {
  CartItemDetail,
  CartSnapshot,
  GuestCartItemInput,
} from "@/types/account";
import type { Database } from "@/types/database.types";
import type { ActionResult, ClothingSize } from "@/types/domain";

/**
 * Umbral de envío gratuito de respaldo ($60.00 USD = 6000 centavos), alineado con `store_settings`.
 */
const DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS = 6000;

const uuidSchema = z.uuid({
  error: "El identificador de la variante no es válido.",
});

const clothingSizeSchema = z.enum(["XS", "S", "M", "L", "XL", "XXL", "UNICA"]);

const shippingThresholdSchema = z.object({
  free_shipping_threshold_cents: z.number().int().min(0).max(100_000_000).optional(),
});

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
>;

type ProductRow = Pick<
  Database["public"]["Tables"]["products"]["Row"],
  | "id"
  | "brand_id"
  | "category_id"
  | "name"
  | "slug"
  | "base_price_cents"
  | "is_active"
>;

type BrandRow = Pick<
  Database["public"]["Tables"]["brands"]["Row"],
  "id" | "name" | "is_active"
>;

type CategoryRow = Pick<
  Database["public"]["Tables"]["categories"]["Row"],
  "id" | "is_active"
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
 * Construye una instantánea vacía del carrito preservando el umbral oficial de envío gratuito.
 */
function createEmptyCartSnapshot(
  freeShippingThresholdCents = DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS,
): CartSnapshot {
  const safeThreshold = Math.max(0, Math.trunc(freeShippingThresholdCents));
  return {
    items: [],
    subtotalCents: 0,
    totalQuantity: 0,
    freeShippingThresholdCents: safeThreshold,
    remainingForFreeShippingCents: safeThreshold,
  };
}

/**
 * Extrae de forma segura el umbral de envío gratis en centavos desde `store_settings.shipping_rates`.
 */
function parseFreeShippingThresholdCents(rawValue: unknown): number {
  const parsed = shippingThresholdSchema.safeParse(rawValue);
  if (
    parsed.success &&
    parsed.data.free_shipping_threshold_cents !== undefined
  ) {
    return parsed.data.free_shipping_threshold_cents;
  }
  return DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS;
}

/**
 * Selecciona la mejor imagen para una variante priorizando coincidencia por color,
 * luego imagen principal (`is_primary`) y finalmente orden de galería (`sort_order`).
 */
function pickBestVariantImage(
  images: ImageRow[],
  variantColorName: string,
): ImageRow | null {
  if (images.length === 0) {
    return null;
  }

  const sortedImages = [...images].sort((first, second) => {
    if (first.is_primary !== second.is_primary) {
      return Number(second.is_primary) - Number(first.is_primary);
    }
    if (first.sort_order !== second.sort_order) {
      return first.sort_order - second.sort_order;
    }
    return first.created_at.localeCompare(second.created_at);
  });

  const normalizedVariantColor = normalizeSearchText(variantColorName);
  const matchingColorImage = sortedImages.find(
    (image) =>
      image.color_name !== null &&
      normalizeSearchText(image.color_name) === normalizedVariantColor,
  );

  return matchingColorImage ?? sortedImages[0] ?? null;
}

/**
 * Verifica que una variante y toda su jerarquía comercial (producto, marca y categoría)
 * se encuentren activas antes de permitir agregar o fusionar unidades en el carrito.
 */
async function fetchActiveVariantEligibility(
  supabase: Awaited<ReturnType<typeof createClient>>,
  variantIds: string[],
): Promise<Map<string, VariantRow>> {
  const eligibleMap = new Map<string, VariantRow>();
  if (variantIds.length === 0) {
    return eligibleMap;
  }

  const { data: variants, error: variantsError } = await supabase
    .from("product_variants")
    .select(
      "id, product_id, sku, color_name, color_hex, size, stock_quantity, low_stock_threshold, price_override_cents, is_active",
    )
    .in("id", variantIds)
    .eq("is_active", true);

  if (variantsError || !variants || variants.length === 0) {
    return eligibleMap;
  }

  const productIds = Array.from(
    new Set(variants.map((variant) => variant.product_id)),
  );
  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, brand_id, category_id, name, slug, base_price_cents, is_active")
    .in("id", productIds)
    .eq("is_active", true);

  if (productsError || !products || products.length === 0) {
    return eligibleMap;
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
      .select("id, name, is_active")
      .in("id", brandIds)
      .eq("is_active", true),
    supabase
      .from("categories")
      .select("id, is_active")
      .in("id", categoryIds)
      .eq("is_active", true),
  ]);

  const activeBrandIds = new Set(
    (brandsResult.data ?? []).map((brand) => brand.id),
  );
  const activeCategoryIds = new Set(
    (categoriesResult.data ?? []).map((category) => category.id),
  );

  const activeProductIds = new Set(
    products
      .filter(
        (product) =>
          product.is_active &&
          activeBrandIds.has(product.brand_id) &&
          activeCategoryIds.has(product.category_id),
      )
      .map((product) => product.id),
  );

  for (const variant of variants) {
    if (variant.is_active && activeProductIds.has(variant.product_id)) {
      eligibleMap.set(variant.id, variant);
    }
  }

  return eligibleMap;
}

/**
 * Obtiene y recalcula íntegramente en servidor el estado actual del carrito en centavos USD.
 * - Usuario autenticado: lee exclusivamente sus filas en `public.cart_items` ignorando `guestItems`.
 * - Visitante invitado: consolida y valida `guestItems` contra precios e inventario reales en servidor.
 */
export async function getCartSnapshotAction(
  guestItems?: GuestCartItemInput[],
): Promise<ActionResult<CartSnapshot>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: true,
      data: createEmptyCartSnapshot(),
    };
  }

  try {
    const supabase = await createClient();
    const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    let requestedLines: GuestCartItemInput[] = [];

    if (user) {
      const { data: persistedRows, error: cartError } = await supabase
        .from("cart_items")
        .select("variant_id, quantity, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });

      if (cartError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message:
              "No pudimos cargar tu bolsa de compras en este momento. Inténtalo nuevamente.",
          },
        };
      }

      requestedLines = (persistedRows ?? []).map((row) => ({
        variantId: row.variant_id,
        quantity: row.quantity,
      }));
    } else {
      requestedLines = consolidateGuestCartItems(
        Array.isArray(guestItems) ? guestItems : [],
      );
    }

    const { data: shippingSettingRow } = await supabase
      .from("store_settings")
      .select("value")
      .eq("is_public", true)
      .eq("key", "shipping_rates")
      .maybeSingle();

    const freeShippingThresholdCents = parseFreeShippingThresholdCents(
      shippingSettingRow?.value,
    );

    if (requestedLines.length === 0) {
      return {
        ok: true,
        data: createEmptyCartSnapshot(freeShippingThresholdCents),
      };
    }

    const variantIds = Array.from(
      new Set(requestedLines.map((line) => line.variantId)),
    );

    const { data: variantRows, error: variantsError } = await supabase
      .from("product_variants")
      .select(
        "id, product_id, sku, color_name, color_hex, size, stock_quantity, low_stock_threshold, price_override_cents, is_active",
      )
      .in("id", variantIds);

    if (variantsError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos verificar la disponibilidad de los artículos en tu bolsa.",
        },
      };
    }

    const variants = (variantRows ?? []) as VariantRow[];
    if (variants.length === 0) {
      return {
        ok: true,
        data: createEmptyCartSnapshot(freeShippingThresholdCents),
      };
    }

    const productIds = Array.from(
      new Set(variants.map((variant) => variant.product_id)),
    );

    const [productsResult, imagesResult] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, brand_id, category_id, name, slug, base_price_cents, is_active",
        )
        .in("id", productIds),
      supabase
        .from("product_images")
        .select(
          "id, product_id, color_name, storage_path, alt_text, sort_order, is_primary, created_at",
        )
        .in("product_id", productIds),
    ]);

    if (productsResult.error || imagesResult.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos consultar la información actualizada de los productos en tu bolsa.",
        },
      };
    }

    const products = (productsResult.data ?? []) as ProductRow[];
    if (products.length === 0) {
      return {
        ok: true,
        data: createEmptyCartSnapshot(freeShippingThresholdCents),
      };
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
        .select("id, name, is_active")
        .in("id", brandIds),
      supabase
        .from("categories")
        .select("id, is_active")
        .in("id", categoryIds),
    ]);

    const variantById = new Map<string, VariantRow>(
      variants.map((variant) => [variant.id, variant]),
    );
    const productById = new Map<string, ProductRow>(
      products.map((product) => [product.id, product]),
    );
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

    const imagesByProductId = new Map<string, ImageRow[]>();
    for (const imageRow of (imagesResult.data ?? []) as ImageRow[]) {
      const bucket = imagesByProductId.get(imageRow.product_id);
      if (bucket) {
        bucket.push(imageRow);
      } else {
        imagesByProductId.set(imageRow.product_id, [imageRow]);
      }
    }

    const items: CartItemDetail[] = [];
    const clampedDbUpdates: Array<{ variantId: string; quantity: number }> = [];

    for (const line of requestedLines) {
      const variant = variantById.get(line.variantId);
      if (!variant) {
        continue;
      }

      const product = productById.get(variant.product_id);
      if (!product) {
        continue;
      }

      const brand = brandById.get(product.brand_id);
      const category = categoryById.get(product.category_id);
      if (!brand || !category) {
        continue;
      }

      const parsedSize = clothingSizeSchema.safeParse(variant.size);
      if (!parsedSize.success) {
        continue;
      }

      const size: ClothingSize = parsedSize.data;
      const stockQuantity = Math.max(0, Math.trunc(variant.stock_quantity));
      const lowStockThreshold = Math.max(
        0,
        Math.trunc(variant.low_stock_threshold),
      );
      const boundedRequestedQuantity = Math.min(
        50,
        Math.max(1, Math.trunc(line.quantity)),
      );

      // Si hay stock disponible pero menor a la cantidad solicitada, se acota al stock real.
      const effectiveQuantity =
        stockQuantity > 0
          ? Math.min(boundedRequestedQuantity, stockQuantity)
          : boundedRequestedQuantity;

      if (user && stockQuantity > 0 && effectiveQuantity !== line.quantity) {
        clampedDbUpdates.push({
          variantId: variant.id,
          quantity: effectiveQuantity,
        });
      }

      const isAvailable =
        variant.is_active &&
        product.is_active &&
        brand.is_active &&
        category.is_active &&
        stockQuantity > 0;

      const unitPriceCents = Math.max(
        0,
        Math.trunc(variant.price_override_cents ?? product.base_price_cents),
      );
      const lineTotalCents = unitPriceCents * effectiveQuantity;

      const selectedImage = pickBestVariantImage(
        imagesByProductId.get(product.id) ?? [],
        variant.color_name,
      );

      const imageUrl = resolveProductImageUrl(
        selectedImage?.storage_path ?? "",
        NEXT_PUBLIC_SUPABASE_URL,
      );
      const imageAlt =
        selectedImage?.alt_text ?? `${product.name} - ${variant.color_name}`;

      items.push({
        variantId: variant.id,
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        brandName: brand.name,
        sku: variant.sku,
        colorName: variant.color_name,
        colorHex: variant.color_hex,
        size,
        unitPriceCents,
        quantity: effectiveQuantity,
        lineTotalCents,
        stockQuantity,
        lowStockThreshold,
        imageUrl,
        imageAlt,
        isAvailable,
      });
    }

    // Sincroniza en segundo plano las cantidades acotadas en BD cuando el stock disponible bajó.
    if (user && clampedDbUpdates.length > 0) {
      await Promise.all(
        clampedDbUpdates.map((entry) =>
          supabase
            .from("cart_items")
            .update({ quantity: entry.quantity })
            .eq("user_id", user.id)
            .eq("variant_id", entry.variantId),
        ),
      );
    }

    let subtotalCents = 0;
    let totalQuantity = 0;

    for (const item of items) {
      totalQuantity += item.quantity;
      if (item.isAvailable) {
        subtotalCents += item.lineTotalCents;
      }
    }

    // Evalúa promociones automáticas de pack (code IS NULL, discount_type = 'bundle_price')
    let autoDiscountCents = 0;
    let autoPromoLabel: string | null = null;

    if (subtotalCents > 0) {
      const { data: autoBundles } = await supabase
        .from("promotions")
        .select(
          "name, discount_value, bundle_quantity, applies_to_product_id, min_order_cents, max_uses, current_uses, starts_at, ends_at",
        )
        .eq("is_active", true)
        .is("code", null)
        .eq("discount_type", "bundle_price");

      const nowMs = Date.now();
      for (const bundle of autoBundles ?? []) {
        if (bundle.starts_at && Date.parse(bundle.starts_at) > nowMs) continue;
        if (bundle.ends_at && Date.parse(bundle.ends_at) < nowMs) continue;
        if (
          bundle.max_uses !== null &&
          bundle.current_uses >= bundle.max_uses
        ) {
          continue;
        }
        if (subtotalCents < bundle.min_order_cents) continue;
        if (!bundle.bundle_quantity || bundle.bundle_quantity < 2) continue;

        const eligibleItems = items.filter(
          (item) =>
            item.isAvailable &&
            (bundle.applies_to_product_id === null ||
              item.productId === bundle.applies_to_product_id),
        );
        const eligibleQty = eligibleItems.reduce(
          (acc, item) => acc + item.quantity,
          0,
        );
        const eligibleSubtotal = eligibleItems.reduce(
          (acc, item) => acc + item.lineTotalCents,
          0,
        );
        const packs = Math.floor(eligibleQty / bundle.bundle_quantity);

        if (packs >= 1 && eligibleQty > 0) {
          const normalPacksTotal = Math.round(
            packs * bundle.bundle_quantity * (eligibleSubtotal / eligibleQty),
          );
          const candidateDiscount = Math.min(
            eligibleSubtotal,
            Math.max(0, normalPacksTotal - packs * bundle.discount_value),
          );
          if (candidateDiscount > autoDiscountCents) {
            autoDiscountCents = candidateDiscount;
            autoPromoLabel =
              packs > 1 ? `${bundle.name} (×${packs})` : bundle.name;
          }
        }
      }
    }

    const netSubtotalCents = Math.max(0, subtotalCents - autoDiscountCents);
    const remainingForFreeShippingCents =
      freeShippingThresholdCents > 0
        ? Math.max(0, freeShippingThresholdCents - netSubtotalCents)
        : 0;

    return {
      ok: true,
      data: {
        items,
        subtotalCents,
        autoDiscountCents,
        autoPromoLabel,
        totalQuantity,
        freeShippingThresholdCents,
        remainingForFreeShippingCents,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al actualizar tu bolsa de compras. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Crea o actualiza una línea en `public.cart_items` para el usuario autenticado,
 * verificando estado activo y stock suficiente en servidor antes de persistir.
 */
export async function upsertCartItemAction(input: {
  variantId: string;
  quantity: number;
}): Promise<ActionResult<CartSnapshot>> {
  const parsed = guestCartItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "La cantidad o variante seleccionada no es válida.",
        fieldErrors: extractZodFieldErrors(parsed.error.issues),
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El carrito persistente no está disponible en este entorno.",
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
            "Debes iniciar sesión para guardar artículos en tu cuenta.",
        },
      };
    }

    const eligibleVariants = await fetchActiveVariantEligibility(supabase, [
      parsed.data.variantId,
    ]);
    const variant = eligibleVariants.get(parsed.data.variantId);

    if (!variant) {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message:
            "La variante seleccionada ya no se encuentra disponible en el catálogo.",
        },
      };
    }

    if (variant.stock_quantity <= 0) {
      return {
        ok: false,
        error: {
          code: "INSUFFICIENT_STOCK",
          message: "Esta prenda y talla se encuentran agotadas temporalmente.",
        },
      };
    }

    if (variant.stock_quantity < parsed.data.quantity) {
      return {
        ok: false,
        error: {
          code: "INSUFFICIENT_STOCK",
          message: `Solo quedan ${variant.stock_quantity} unidades disponibles de esta variante.`,
        },
      };
    }

    const { error: upsertError } = await supabase.from("cart_items").upsert(
      {
        user_id: user.id,
        variant_id: parsed.data.variantId,
        quantity: parsed.data.quantity,
      },
      { onConflict: "user_id,variant_id" },
    );

    if (upsertError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos guardar el artículo en tu bolsa de compras. Inténtalo nuevamente.",
        },
      };
    }

    return getCartSnapshotAction();
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al actualizar tu bolsa de compras. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Elimina una variante específica del carrito persistente del usuario autenticado.
 */
export async function removeCartItemAction(
  variantId: string,
): Promise<ActionResult<CartSnapshot>> {
  const parsedVariantId = uuidSchema.safeParse(variantId);
  if (!parsedVariantId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del artículo a eliminar no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El carrito persistente no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para modificar tu bolsa guardada.",
        },
      };
    }

    const { error: deleteError } = await supabase
      .from("cart_items")
      .delete()
      .eq("user_id", user.id)
      .eq("variant_id", parsedVariantId.data);

    if (deleteError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos retirar el artículo de tu bolsa en este momento.",
        },
      };
    }

    return getCartSnapshotAction();
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al retirar el artículo de tu bolsa.",
      },
    };
  }
}

/**
 * Vacía todas las líneas del carrito persistente pertenecientes al usuario autenticado.
 */
export async function clearCartAction(): Promise<ActionResult<CartSnapshot>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El carrito persistente no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para vaciar tu bolsa guardada.",
        },
      };
    }

    const { error: clearError } = await supabase
      .from("cart_items")
      .delete()
      .eq("user_id", user.id);

    if (clearError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos vaciar tu bolsa en este momento.",
        },
      };
    }

    return getCartSnapshotAction();
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al vaciar tu bolsa de compras.",
      },
    };
  }
}

/**
 * Fusiona las líneas del carrito invitado (`localStorage`) con las existentes en `public.cart_items`
 * tras iniciar sesión, respetando el tope de `Math.min(50, variant.stock_quantity)` y descartando
 * variantes inactivas o sin inventario disponible.
 */
export async function mergeGuestCartAction(
  guestItems: GuestCartItemInput[],
): Promise<ActionResult<CartSnapshot>> {
  if (!Array.isArray(guestItems)) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El formato de la bolsa temporal a sincronizar no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de sincronización del carrito no está disponible en este entorno.",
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
            "Debes iniciar sesión para sincronizar tu bolsa de compras.",
        },
      };
    }

    const consolidatedGuest = consolidateGuestCartItems(guestItems);
    if (consolidatedGuest.length === 0) {
      return getCartSnapshotAction();
    }

    const guestVariantIds = consolidatedGuest.map((item) => item.variantId);

    const [existingCartResult, eligibleVariants] = await Promise.all([
      supabase
        .from("cart_items")
        .select("variant_id, quantity")
        .eq("user_id", user.id),
      fetchActiveVariantEligibility(supabase, guestVariantIds),
    ]);

    if (existingCartResult.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos sincronizar tu bolsa temporal con tu cuenta. Inténtalo nuevamente.",
        },
      };
    }

    const existingQuantityByVariant = new Map<string, number>(
      (existingCartResult.data ?? []).map((row) => [
        row.variant_id,
        row.quantity,
      ]),
    );

    const rowsToUpsert: Database["public"]["Tables"]["cart_items"]["Insert"][] =
      [];

    for (const guestItem of consolidatedGuest) {
      const variant = eligibleVariants.get(guestItem.variantId);
      if (!variant || variant.stock_quantity <= 0) {
        continue;
      }

      const existingQuantity =
        existingQuantityByVariant.get(guestItem.variantId) ?? 0;
      const maxAllowed = Math.min(50, variant.stock_quantity);
      const mergedQuantity = Math.min(
        maxAllowed,
        existingQuantity + guestItem.quantity,
      );

      if (mergedQuantity >= 1) {
        rowsToUpsert.push({
          user_id: user.id,
          variant_id: guestItem.variantId,
          quantity: mergedQuantity,
        });
      }
    }

    if (rowsToUpsert.length > 0) {
      const { error: upsertError } = await supabase
        .from("cart_items")
        .upsert(rowsToUpsert, { onConflict: "user_id,variant_id" });

      if (upsertError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message:
              "No pudimos guardar los artículos sincronizados en tu cuenta.",
          },
        };
      }
    }

    return getCartSnapshotAction();
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al sincronizar tu bolsa de compras.",
      },
    };
  }
}
