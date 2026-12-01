"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { resolveProductImageUrl } from "@/lib/catalog/filters";
import { requireAdmin } from "@/lib/supabase/admin-guard";
import {
  adminBrandSchema,
  adminCategorySchema,
  adminProductSchema,
  adminStockAdjustSchema,
  adminVariantSchema,
} from "@/lib/validators/admin";
import type {
  AdminBrandItem,
  AdminCategoryItem,
  AdminDashboardMetrics,
  AdminInventoryLogItem,
  AdminProductImageItem,
  AdminProductItem,
  AdminVariantItem,
} from "@/types/admin";
import type {
  ActionResult,
  ClothingSize,
  InventoryLogReason,
  OrderStatus,
  PaymentStatus,
} from "@/types/domain";

const uuidSchema = z.string().uuid("El identificador proporcionado no es válido.");

const reorderProductImagesSchema = z.object({
  productId: z.string().uuid("El producto seleccionado no es válido."),
  orderedImageIds: z
    .array(z.string().uuid("El identificador de la imagen no es válido."))
    .min(1, "Debes enviar al menos una imagen para ordenar."),
});

const addProductImageSchema = z.object({
  productId: z.string().uuid("El producto seleccionado no es válido."),
  storagePath: z
    .string()
    .trim()
    .min(1, "La ruta de almacenamiento de la imagen es obligatoria.")
    .max(500, "La ruta de la imagen es demasiado larga."),
  altText: z
    .string()
    .trim()
    .min(2, "El texto alternativo debe tener al menos 2 caracteres.")
    .max(200, "El texto alternativo no puede superar los 200 caracteres."),
  colorName: z
    .string()
    .trim()
    .max(60, "El nombre del color no puede superar los 60 caracteres.")
    .nullable()
    .optional(),
  isPrimary: z.boolean().optional(),
});

/**
 * Revalida la caché del catálogo público y las rutas administrativas afectadas.
 */
function revalidateCatalogAndAdmin(): void {
  revalidateTag("catalog", "max");
  revalidatePath("/");
  revalidatePath("/tienda");
  revalidatePath("/admin");
  revalidatePath("/admin/productos");
  revalidatePath("/admin/inventario");
}

/**
 * Extrae el campo `recipientName` desde el snapshot JSON de dirección de envío.
 */
function extractRecipientName(snapshot: unknown): string {
  if (
    snapshot &&
    typeof snapshot === "object" &&
    "recipientName" in snapshot &&
    typeof (snapshot as Record<string, unknown>).recipientName === "string"
  ) {
    return String((snapshot as Record<string, unknown>).recipientName);
  }
  if (
    snapshot &&
    typeof snapshot === "object" &&
    "recipient_name" in snapshot &&
    typeof (snapshot as Record<string, unknown>).recipient_name === "string"
  ) {
    return String((snapshot as Record<string, unknown>).recipient_name);
  }
  return "Cliente Brenki";
}

/**
 * Obtiene las métricas ejecutivas del Dashboard principal `/admin`.
 */
export async function getAdminDashboardAction(): Promise<
  ActionResult<AdminDashboardMetrics>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { supabase } = guard.data;

  try {
    const [ordersRes, productsRes, variantsRes] = await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, order_number, status, payment_status, total_cents, shipping_address_snapshot, created_at",
        )
        .order("created_at", { ascending: false }),
      supabase.from("products").select("id, name, is_active"),
      supabase
        .from("product_variants")
        .select(
          "id, product_id, sku, color_name, color_hex, size, stock_quantity, low_stock_threshold, is_active",
        ),
    ]);

    if (ordersRes.error || productsRes.error || variantsRes.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudieron cargar las métricas del panel administrativo.",
        },
      };
    }

    const orders = ordersRes.data ?? [];
    const products = productsRes.data ?? [];
    const variants = variantsRes.data ?? [];

    const productNameById = new Map<string, string>();
    let activeProductsCount = 0;
    for (const product of products) {
      productNameById.set(product.id, product.name);
      if (product.is_active) {
        activeProductsCount += 1;
      }
    }

    let paidRevenueCents = 0;
    let pendingOrdersCount = 0;

    for (const order of orders) {
      if (order.payment_status === "approved" && order.status !== "cancelled") {
        paidRevenueCents += order.total_cents;
      }
      if (
        order.status === "pending_payment" ||
        order.status === "awaiting_verification" ||
        order.status === "paid" ||
        order.status === "preparing"
      ) {
        pendingOrdersCount += 1;
      }
    }

    let totalStockUnits = 0;
    const lowStockAlerts: AdminDashboardMetrics["lowStockAlerts"] = [];

    for (const variant of variants) {
      if (!variant.is_active) continue;
      totalStockUnits += variant.stock_quantity;
      if (variant.stock_quantity <= variant.low_stock_threshold) {
        lowStockAlerts.push({
          variantId: variant.id,
          productName: productNameById.get(variant.product_id) ?? "Producto",
          sku: variant.sku,
          colorName: variant.color_name,
          colorHex: variant.color_hex,
          size: variant.size,
          stockQuantity: variant.stock_quantity,
          lowStockThreshold: variant.low_stock_threshold,
        });
      }
    }

    lowStockAlerts.sort((a, b) => a.stockQuantity - b.stockQuantity);

    const recentOrders: AdminDashboardMetrics["recentOrders"] = orders
      .slice(0, 8)
      .map((order) => ({
        id: order.id,
        orderNumber: order.order_number,
        customerName: extractRecipientName(order.shipping_address_snapshot),
        status: order.status as OrderStatus,
        paymentStatus: order.payment_status as PaymentStatus,
        totalCents: order.total_cents,
        createdAt: order.created_at,
      }));

    return {
      ok: true,
      data: {
        paidRevenueCents,
        pendingOrdersCount,
        totalOrdersCount: orders.length,
        activeProductsCount,
        totalStockUnits,
        lowStockVariantsCount: lowStockAlerts.length,
        lowStockAlerts: lowStockAlerts.slice(0, 10),
        recentOrders,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un error inesperado al calcular las métricas.",
      },
    };
  }
}

/**
 * Obtiene el catálogo completo (productos, variantes, imágenes, marcas y categorías) para `/admin/productos`.
 */
export async function getAdminCatalogDataAction(): Promise<
  ActionResult<{
    products: AdminProductItem[];
    brands: AdminBrandItem[];
    categories: AdminCategoryItem[];
  }>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { supabase } = guard.data;

  try {
    const [brandsRes, categoriesRes, productsRes, variantsRes, imagesRes] =
      await Promise.all([
        supabase.from("brands").select("*").order("name", { ascending: true }),
        supabase
          .from("categories")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("products")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("product_variants")
          .select("*")
          .order("sku", { ascending: true }),
        supabase
          .from("product_images")
          .select("*")
          .order("is_primary", { ascending: false })
          .order("sort_order", { ascending: true }),
      ]);

    if (
      brandsRes.error ||
      categoriesRes.error ||
      productsRes.error ||
      variantsRes.error ||
      imagesRes.error
    ) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudo cargar el catálogo administrativo.",
        },
      };
    }

    const brands: AdminBrandItem[] = (brandsRes.data ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      description: b.description,
      logoUrl: b.logo_url,
      isActive: b.is_active,
    }));

    const categories: AdminCategoryItem[] = (categoriesRes.data ?? []).map(
      (c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        sortOrder: c.sort_order,
        isActive: c.is_active,
      }),
    );

    const brandNameById = new Map(brands.map((b) => [b.id, b.name]));
    const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
    const productNameById = new Map(
      (productsRes.data ?? []).map((p) => [p.id, p.name]),
    );

    const variantsByProduct = new Map<string, AdminVariantItem[]>();
    for (const v of variantsRes.data ?? []) {
      const list = variantsByProduct.get(v.product_id) ?? [];
      list.push({
        id: v.id,
        productId: v.product_id,
        productName: productNameById.get(v.product_id) ?? "Producto",
        sku: v.sku,
        colorName: v.color_name,
        colorHex: v.color_hex,
        size: v.size as ClothingSize,
        stockQuantity: v.stock_quantity,
        lowStockThreshold: v.low_stock_threshold,
        priceOverrideCents: v.price_override_cents,
        isActive: v.is_active,
      });
      variantsByProduct.set(v.product_id, list);
    }

    const imagesByProduct = new Map<string, AdminProductImageItem[]>();
    for (const img of imagesRes.data ?? []) {
      const list = imagesByProduct.get(img.product_id) ?? [];
      list.push({
        id: img.id,
        productId: img.product_id,
        colorName: img.color_name,
        storagePath: img.storage_path,
        resolvedUrl: resolveProductImageUrl(img.storage_path),
        altText: img.alt_text,
        sortOrder: img.sort_order,
        isPrimary: img.is_primary,
      });
      imagesByProduct.set(img.product_id, list);
    }

    const products: AdminProductItem[] = (productsRes.data ?? []).map((p) => {
      const productVariants = variantsByProduct.get(p.id) ?? [];
      const totalStock = productVariants.reduce(
        (sum, v) => sum + (v.isActive ? v.stockQuantity : 0),
        0,
      );

      return {
        id: p.id,
        brandId: p.brand_id,
        brandName: brandNameById.get(p.brand_id) ?? "Sin marca",
        categoryId: p.category_id,
        categoryName: categoryNameById.get(p.category_id) ?? "Sin categoría",
        name: p.name,
        slug: p.slug,
        description: p.description,
        composition: p.composition,
        basePriceCents: p.base_price_cents,
        compareAtPriceCents: p.compare_at_price_cents,
        isFeatured: p.is_featured,
        isActive: p.is_active,
        totalStock,
        variants: productVariants,
        images: imagesByProduct.get(p.id) ?? [],
        createdAt: p.created_at,
      };
    });

    return {
      ok: true,
      data: {
        products,
        brands,
        categories,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un error inesperado al consultar el catálogo.",
      },
    };
  }
}

/**
 * Crea o actualiza un producto en `public.products`.
 */
export async function saveAdminProductAction(
  input: unknown,
): Promise<ActionResult<{ productId: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminProductSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos del producto no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const { supabase } = guard.data;

  const payload = {
    brand_id: data.brandId,
    category_id: data.categoryId,
    name: data.name,
    slug: data.slug,
    description: data.description || null,
    composition: data.composition || null,
    base_price_cents: data.basePriceCents,
    compare_at_price_cents: data.compareAtPriceCents ?? null,
    is_featured: data.isFeatured,
    is_active: data.isActive,
  };

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("products")
      .update(payload)
      .eq("id", data.id)
      .select("id")
      .single();

    if (error || !updated) {
      if (error?.code === "23505") {
        return {
          ok: false,
          error: {
            code: "CONFLICT",
            message: "Ya existe otro producto registrado con ese slug.",
          },
        };
      }
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudo actualizar el producto.",
        },
      };
    }

    revalidateCatalogAndAdmin();
    return { ok: true, data: { productId: updated.id } };
  }

  const { data: inserted, error } = await supabase
    .from("products")
    .insert(payload)
    .select("id")
    .single();

  if (error || !inserted) {
    if (error?.code === "23505") {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Ya existe un producto registrado con ese slug.",
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo crear el producto.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: { productId: inserted.id } };
}

/**
 * Activa o desactiva rápidamente un producto en el catálogo público.
 */
export async function toggleProductActiveAction(
  productId: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  if (!uuidSchema.safeParse(productId).success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del producto no es válido.",
      },
    };
  }

  const { error } = await guard.data.supabase
    .from("products")
    .update({ is_active: Boolean(isActive) })
    .eq("id", productId);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo cambiar el estado del producto.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}

/**
 * Crea o actualiza una variante de producto (`public.product_variants`).
 */
export async function saveAdminVariantAction(
  input: unknown,
): Promise<ActionResult<{ variantId: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminVariantSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de la variante no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const { supabase } = guard.data;

  const payload = {
    product_id: data.productId,
    sku: data.sku,
    color_name: data.colorName,
    color_hex: data.colorHex,
    size: data.size,
    stock_quantity: data.stockQuantity,
    low_stock_threshold: data.lowStockThreshold,
    price_override_cents: data.priceOverrideCents ?? null,
    is_active: data.isActive,
  };

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("product_variants")
      .update(payload)
      .eq("id", data.id)
      .select("id")
      .single();

    if (error || !updated) {
      if (error?.code === "23505") {
        return {
          ok: false,
          error: {
            code: "CONFLICT",
            message:
              "Ya existe una variante con ese SKU o combinación de color y talla.",
          },
        };
      }
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudo actualizar la variante.",
        },
      };
    }

    revalidateCatalogAndAdmin();
    return { ok: true, data: { variantId: updated.id } };
  }

  const { data: inserted, error } = await supabase
    .from("product_variants")
    .insert(payload)
    .select("id")
    .single();

  if (error || !inserted) {
    if (error?.code === "23505") {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message:
            "Ya existe una variante con ese SKU o combinación de color y talla.",
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo crear la variante.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: { variantId: inserted.id } };
}

/**
 * Ejecuta un ajuste atómico y auditable de stock mediante el RPC `adjust_variant_stock`.
 */
export async function adjustVariantStockAction(
  input: unknown,
): Promise<ActionResult<{ newStock: number }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminStockAdjustSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos del ajuste de stock no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const { variantId, delta, reason, notes } = parsed.data;
  const { data: newStock, error } = await guard.data.supabase.rpc(
    "adjust_variant_stock",
    {
      p_variant_id: variantId,
      p_delta: delta,
      p_reason: reason,
      p_notes: notes ?? undefined,
    },
  );

  if (error || typeof newStock !== "number") {
    const isInsufficient =
      error?.message?.toLowerCase().includes("stock") ||
      error?.message?.toLowerCase().includes("negativ");

    return {
      ok: false,
      error: {
        code: isInsufficient ? "INSUFFICIENT_STOCK" : "INTERNAL_ERROR",
        message: isInsufficient
          ? "El ajuste solicitado dejaría el stock por debajo de cero."
          : "No se pudo registrar el ajuste de inventario.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: { newStock } };
}

/**
 * Obtiene el listado completo de variantes y los últimos 100 movimientos de `inventory_logs`.
 */
export async function getAdminInventoryDataAction(): Promise<
  ActionResult<{
    variants: AdminVariantItem[];
    logs: AdminInventoryLogItem[];
  }>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { supabase } = guard.data;

  try {
    const [productsRes, variantsRes, logsRes] = await Promise.all([
      supabase.from("products").select("id, name"),
      supabase
        .from("product_variants")
        .select("*")
        .order("stock_quantity", { ascending: true })
        .order("sku", { ascending: true }),
      supabase
        .from("inventory_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (productsRes.error || variantsRes.error || logsRes.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudo cargar la información de inventario.",
        },
      };
    }

    const productNameById = new Map(
      (productsRes.data ?? []).map((p) => [p.id, p.name]),
    );

    const variants: AdminVariantItem[] = (variantsRes.data ?? []).map((v) => ({
      id: v.id,
      productId: v.product_id,
      productName: productNameById.get(v.product_id) ?? "Producto",
      sku: v.sku,
      colorName: v.color_name,
      colorHex: v.color_hex,
      size: v.size as ClothingSize,
      stockQuantity: v.stock_quantity,
      lowStockThreshold: v.low_stock_threshold,
      priceOverrideCents: v.price_override_cents,
      isActive: v.is_active,
    }));

    const variantById = new Map(variants.map((v) => [v.id, v]));

    const logs: AdminInventoryLogItem[] = (logsRes.data ?? []).map((log) => {
      const variant = variantById.get(log.variant_id);
      return {
        id: log.id,
        variantId: log.variant_id,
        sku: variant?.sku ?? "N/A",
        productName: variant?.productName ?? "Producto",
        colorName: variant?.colorName ?? "-",
        size: variant?.size ?? "-",
        delta: log.delta,
        stockAfter: log.stock_after,
        reason: log.reason as InventoryLogReason,
        notes: log.notes,
        createdAt: log.created_at,
      };
    });

    return {
      ok: true,
      data: {
        variants,
        logs,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un error inesperado al consultar el inventario.",
      },
    };
  }
}

/**
 * Registra una nueva imagen asociada a un producto en `public.product_images`.
 * Si `isPrimary` es verdadero, desmarca previamente las demás imágenes principales del producto.
 */
export async function addProductImageRecordAction(input: {
  productId: string;
  storagePath: string;
  altText: string;
  colorName?: string | null;
  isPrimary?: boolean;
}): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = addProductImageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de la imagen no son válidos.",
      },
    };
  }

  const { productId, storagePath, altText, colorName, isPrimary } = parsed.data;
  const { supabase } = guard.data;

  if (isPrimary) {
    await supabase
      .from("product_images")
      .update({ is_primary: false })
      .eq("product_id", productId);
  }

  const { error } = await supabase.from("product_images").insert({
    product_id: productId,
    storage_path: storagePath,
    alt_text: altText,
    color_name: colorName || null,
    is_primary: Boolean(isPrimary),
  });

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo registrar la imagen del producto.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}

/**
 * Elimina un registro de imagen en `public.product_images`.
 */
export async function deleteProductImageAction(
  imageId: string,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  if (!uuidSchema.safeParse(imageId).success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador de la imagen no es válido.",
      },
    };
  }

  const { error } = await guard.data.supabase
    .from("product_images")
    .delete()
    .eq("id", imageId);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo eliminar la imagen del producto.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}

/**
 * Persiste el nuevo orden de imágenes de un producto (`sort_order` 0..N-1).
 * La imagen en la posición 0 se marca automáticamente como principal (`is_primary = true`)
 * para reflejarse tanto en la previsualización del catálogo como en la galería del producto.
 */
export async function reorderProductImagesAction(input: {
  productId: string;
  orderedImageIds: string[];
}): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = reorderProductImagesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "El orden de imágenes proporcionado no es válido.",
      },
    };
  }

  const { productId, orderedImageIds } = parsed.data;
  const uniqueIds = Array.from(new Set(orderedImageIds));
  if (uniqueIds.length !== orderedImageIds.length) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "La lista de imágenes contiene identificadores duplicados.",
      },
    };
  }

  const { supabase } = guard.data;

  // Verifica que todas las imágenes pertenezcan al producto solicitado
  const { data: existingImages, error: fetchError } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", productId);

  if (fetchError || !existingImages) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo verificar la galería actual del producto.",
      },
    };
  }

  const existingIdSet = new Set(existingImages.map((img) => img.id));
  const allBelongToProduct = uniqueIds.every((id) => existingIdSet.has(id));
  if (!allBelongToProduct) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Alguna de las imágenes no pertenece a este producto.",
      },
    };
  }

  // Actualiza `sort_order` e `is_primary` (solo la primera queda como portada principal)
  const updateResults = await Promise.all(
    uniqueIds.map((imageId, index) =>
      supabase
        .from("product_images")
        .update({
          sort_order: index,
          is_primary: index === 0,
        })
        .eq("id", imageId)
        .eq("product_id", productId),
    ),
  );

  const failedUpdate = updateResults.find((result) => result.error);
  if (failedUpdate?.error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo guardar el nuevo orden de las imágenes.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}

/**
 * Crea o actualiza una marca en `public.brands`.
 */
export async function saveAdminBrandAction(
  input: unknown,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminBrandSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de la marca no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const payload = {
    name: data.name,
    slug: data.slug,
    description: data.description || null,
    is_active: data.isActive,
  };

  const query = data.id
    ? guard.data.supabase.from("brands").update(payload).eq("id", data.id)
    : guard.data.supabase.from("brands").insert(payload);

  const { error } = await query;

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Ya existe una marca registrada con ese slug.",
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo guardar la marca.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}

/**
 * Crea o actualiza una categoría en `public.categories`.
 */
export async function saveAdminCategoryAction(
  input: unknown,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de la categoría no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const payload = {
    name: data.name,
    slug: data.slug,
    description: data.description || null,
    sort_order: data.sortOrder,
    is_active: data.isActive,
  };

  const query = data.id
    ? guard.data.supabase.from("categories").update(payload).eq("id", data.id)
    : guard.data.supabase.from("categories").insert(payload);

  const { error } = await query;

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Ya existe una categoría registrada con ese slug.",
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo guardar la categoría.",
      },
    };
  }

  revalidateCatalogAndAdmin();
  return { ok: true, data: null };
}
