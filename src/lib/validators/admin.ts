import { z } from "zod";

import { SAFE_CATALOG_SLUG_REGEX } from "@/lib/catalog/filters";
import type { AdminStoreSettingsBundle } from "@/types/admin";

/**
 * Expresión regular estricta para códigos hexadecimales de color (`#RRGGBB`).
 */
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

/**
 * Expresión regular para códigos de cupón promocional (letras, números, guiones y guion bajo).
 */
const PROMO_CODE_REGEX = /^[A-Z0-9_-]{3,40}$/;

/**
 * Convierte un texto arbitrario en un slug URL limpio, en minúsculas y sin tildes.
 * Ejemplo: `"Camiseta Oversize Básica"` -> `"camiseta-oversize-basica"`.
 */
export function slugifyText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/**
 * Esquema Zod para creación y edición de productos desde `/admin/productos`.
 * Todos los precios se validan como enteros en centavos USD para evitar errores de punto flotante.
 */
export const adminProductSchema = z
  .object({
    id: z.string().uuid("El identificador del producto no es válido.").optional(),
    brandId: z.string().uuid("Selecciona una marca válida."),
    categoryId: z.string().uuid("Selecciona una categoría válida."),
    name: z
      .string()
      .trim()
      .min(2, "El nombre del producto debe tener al menos 2 caracteres.")
      .max(160, "El nombre del producto no puede superar los 160 caracteres."),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, "El slug debe tener al menos 2 caracteres.")
      .max(140, "El slug no puede superar los 140 caracteres.")
      .regex(
        SAFE_CATALOG_SLUG_REGEX,
        "El slug solo puede contener letras minúsculas, números y guiones internos.",
      ),
    description: z
      .string()
      .trim()
      .max(2000, "La descripción no puede superar los 2000 caracteres.")
      .nullable()
      .optional(),
    composition: z
      .string()
      .trim()
      .max(300, "La composición no puede superar los 300 caracteres.")
      .nullable()
      .optional(),
    basePriceCents: z
      .number()
      .int("El precio base debe ser un número entero en centavos.")
      .min(0, "El precio base no puede ser negativo.")
      .max(10_000_000, "El precio base excede el límite permitido."),
    compareAtPriceCents: z
      .number()
      .int("El precio de comparación debe ser un número entero en centavos.")
      .min(0, "El precio de comparación no puede ser negativo.")
      .max(10_000_000, "El precio de comparación excede el límite permitido.")
      .nullable()
      .optional(),
    isFeatured: z.boolean(),
    isActive: z.boolean(),
  })
  .refine(
    (data) =>
      data.compareAtPriceCents === null ||
      data.compareAtPriceCents === undefined ||
      data.compareAtPriceCents >= data.basePriceCents,
    {
      message:
        "El precio anterior (comparación) debe ser mayor o igual al precio base.",
      path: ["compareAtPriceCents"],
    },
  );

/**
 * Esquema Zod para creación y edición de variantes (SKU, color, talla y stock).
 */
export const adminVariantSchema = z.object({
  id: z.string().uuid("El identificador de la variante no es válido.").optional(),
  productId: z.string().uuid("El producto asociado no es válido."),
  sku: z
    .string()
    .trim()
    .min(2, "El SKU debe tener al menos 2 caracteres.")
    .max(64, "El SKU no puede superar los 64 caracteres.")
    .transform((value) => value.toUpperCase()),
  colorName: z
    .string()
    .trim()
    .min(2, "El nombre del color debe tener al menos 2 caracteres.")
    .max(60, "El nombre del color no puede superar los 60 caracteres."),
  colorHex: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "El color debe tener formato hexadecimal #RRGGBB."),
  size: z.enum(["XS", "S", "M", "L", "XL", "XXL", "UNICA"], {
    message: "Selecciona una talla válida.",
  }),
  stockQuantity: z
    .number()
    .int("El stock debe ser un número entero.")
    .min(0, "El stock no puede ser negativo.")
    .max(100_000, "El stock excede el límite permitido."),
  lowStockThreshold: z
    .number()
    .int("El umbral de stock bajo debe ser un número entero.")
    .min(0, "El umbral de stock bajo no puede ser negativo.")
    .max(10_000, "El umbral de stock bajo excede el límite permitido."),
  priceOverrideCents: z
    .number()
    .int("El precio específico debe ser un número entero en centavos.")
    .min(0, "El precio específico no puede ser negativo.")
    .max(10_000_000, "El precio específico excede el límite permitido.")
    .nullable()
    .optional(),
  isActive: z.boolean(),
});

/**
 * Esquema Zod para ajustes rápidos y auditables de inventario vía RPC `adjust_variant_stock`.
 */
export const adminStockAdjustSchema = z.object({
  variantId: z.string().uuid("Selecciona una variante válida."),
  delta: z
    .number()
    .int("El ajuste de stock debe ser un número entero.")
    .min(-500, "El ajuste mínimo por operación es de -500 unidades.")
    .max(500, "El ajuste máximo por operación es de +500 unidades.")
    .refine((value) => value !== 0, "El ajuste de stock no puede ser cero."),
  reason: z.enum(["admin_restock", "admin_adjustment"], {
    message: "Selecciona un motivo de ajuste válido.",
  }),
  notes: z
    .string()
    .trim()
    .max(300, "Las notas no pueden superar los 300 caracteres.")
    .nullable()
    .optional(),
});

/**
 * Esquema Zod para promociones y cupones de descuento desde `/admin/promociones`.
 * Normaliza códigos a mayúsculas y valida consistencia entre tipo de descuento, monto y fechas.
 */
export const adminPromotionSchema = z
  .object({
    id: z.string().uuid("El identificador de la promoción no es válido.").optional(),
    name: z
      .string()
      .trim()
      .min(2, "El nombre de la promoción debe tener al menos 2 caracteres.")
      .max(120, "El nombre de la promoción no puede superar los 120 caracteres."),
    code: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value.toUpperCase()))
      .nullable()
      .optional()
      .refine(
        (value) =>
          value === null || value === undefined || PROMO_CODE_REGEX.test(value),
        "El código debe tener entre 3 y 40 caracteres (letras, números, guiones o guion bajo).",
      ),
    description: z
      .string()
      .trim()
      .max(500, "La descripción no puede superar los 500 caracteres.")
      .nullable()
      .optional(),
    discountType: z.enum(
      ["percentage", "fixed_cents", "free_shipping", "bundle_price"],
      {
        message: "Selecciona un tipo de descuento válido.",
      },
    ),
    discountValue: z
      .number()
      .int("El valor de descuento debe ser un número entero.")
      .min(0, "El valor de descuento no puede ser negativo."),
    bundleQuantity: z
      .number()
      .int("La cantidad del pack debe ser un número entero.")
      .min(2, "Un pack promocional debe requerir al menos 2 unidades.")
      .max(50, "La cantidad del pack no puede superar 50 unidades.")
      .nullable()
      .optional(),
    appliesToProductId: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value))
      .nullable()
      .optional()
      .refine(
        (value) =>
          value === null ||
          value === undefined ||
          z.string().uuid().safeParse(value).success,
        "El producto seleccionado para la promoción no es válido.",
      ),
    minOrderCents: z
      .number()
      .int("El pedido mínimo debe ser un número entero en centavos.")
      .min(0, "El pedido mínimo no puede ser negativo.")
      .max(10_000_000, "El pedido mínimo excede el límite permitido."),
    maxUses: z
      .number()
      .int("El límite total de usos debe ser un número entero.")
      .min(1, "El límite total de usos debe ser al menos 1.")
      .nullable()
      .optional(),
    perUserLimit: z
      .number()
      .int("El límite por usuario debe ser un número entero.")
      .min(1, "El límite por usuario debe ser al menos 1.")
      .max(1000, "El límite por usuario excede el máximo permitido."),
    startsAt: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value))
      .nullable()
      .optional(),
    endsAt: z
      .string()
      .trim()
      .transform((value) => (value.length === 0 ? null : value))
      .nullable()
      .optional(),
    isActive: z.boolean(),
  })
  .refine(
    (data) => {
      if (data.discountType === "percentage") {
        return data.discountValue >= 1 && data.discountValue <= 100;
      }
      return true;
    },
    {
      message: "El descuento porcentual debe estar entre 1% y 100%.",
      path: ["discountValue"],
    },
  )
  .refine(
    (data) => {
      if (data.discountType === "fixed_cents") {
        return data.discountValue > 0;
      }
      return true;
    },
    {
      message: "El descuento fijo en centavos debe ser mayor a 0.",
      path: ["discountValue"],
    },
  )
  .refine(
    (data) => {
      if (data.discountType === "bundle_price") {
        return (
          data.discountValue > 0 &&
          data.bundleQuantity !== null &&
          data.bundleQuantity !== undefined &&
          data.bundleQuantity >= 2
        );
      }
      return true;
    },
    {
      message:
        "Para un pack promocional debes indicar al menos 2 unidades y un precio total mayor a $0.",
      path: ["bundleQuantity"],
    },
  )
  .refine(
    (data) => {
      if (!data.startsAt || !data.endsAt) {
        return true;
      }
      const startTime = Date.parse(data.startsAt);
      const endTime = Date.parse(data.endsAt);
      if (Number.isNaN(startTime) || Number.isNaN(endTime)) {
        return false;
      }
      return endTime > startTime;
    },
    {
      message:
        "La fecha de finalización debe ser posterior a la fecha de inicio.",
      path: ["endsAt"],
    },
  );

/**
 * Esquema Zod para actualización operativa de pedidos desde `/admin/pedidos`.
 */
export const adminOrderUpdateSchema = z.object({
  orderId: z.string().uuid("El identificador del pedido no es válido."),
  status: z.enum(
    [
      "pending_payment",
      "awaiting_verification",
      "paid",
      "preparing",
      "shipped",
      "delivered",
      "cancelled",
    ],
    {
      message: "Selecciona un estado de pedido válido.",
    },
  ),
  paymentStatus: z.enum(
    ["pending", "in_review", "approved", "rejected", "refunded"],
    {
      message: "Selecciona un estado de pago válido.",
    },
  ),
  shippingCarrier: z
    .string()
    .trim()
    .max(120, "La transportadora no puede superar los 120 caracteres.")
    .nullable()
    .optional(),
  trackingNumber: z
    .string()
    .trim()
    .max(120, "El número de guía no puede superar los 120 caracteres.")
    .nullable()
    .optional(),
  adminNotes: z
    .string()
    .trim()
    .max(1000, "Las notas internas no pueden superar los 1000 caracteres.")
    .nullable()
    .optional(),
});

/**
 * Esquema Zod para creación y edición de marcas.
 */
export const adminBrandSchema = z.object({
  id: z.string().uuid("El identificador de la marca no es válido.").optional(),
  name: z
    .string()
    .trim()
    .min(2, "El nombre de la marca debe tener al menos 2 caracteres.")
    .max(100, "El nombre de la marca no puede superar los 100 caracteres."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "El slug debe tener al menos 2 caracteres.")
    .max(100, "El slug no puede superar los 100 caracteres.")
    .regex(
      SAFE_CATALOG_SLUG_REGEX,
      "El slug solo puede contener letras minúsculas, números y guiones internos.",
    ),
  description: z
    .string()
    .trim()
    .max(500, "La descripción no puede superar los 500 caracteres.")
    .nullable()
    .optional(),
  isActive: z.boolean(),
});

/**
 * Esquema Zod para creación y edición de categorías.
 */
export const adminCategorySchema = z.object({
  id: z.string().uuid("El identificador de la categoría no es válido.").optional(),
  name: z
    .string()
    .trim()
    .min(2, "El nombre de la categoría debe tener al menos 2 caracteres.")
    .max(100, "El nombre de la categoría no puede superar los 100 caracteres."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "El slug debe tener al menos 2 caracteres.")
    .max(100, "El slug no puede superar los 100 caracteres.")
    .regex(
      SAFE_CATALOG_SLUG_REGEX,
      "El slug solo puede contener letras minúsculas, números y guiones internos.",
    ),
  description: z
    .string()
    .trim()
    .max(500, "La descripción no puede superar los 500 caracteres.")
    .nullable()
    .optional(),
  sortOrder: z
    .number()
    .int("El orden debe ser un número entero.")
    .min(0, "El orden no puede ser negativo.")
    .max(9999, "El orden excede el límite permitido."),
  isActive: z.boolean(),
});

/**
 * Esquema Zod para la configuración global editable desde `/admin/configuracion`.
 * Mantiene alineación estricta con `AdminStoreSettingsBundle`.
 */
export const adminStoreSettingsSchema: z.ZodType<AdminStoreSettingsBundle> =
  z
    .object({
      announcementEnabled: z.boolean(),
      announcementText: z
        .string()
        .trim()
        .max(240, "El texto del anuncio no puede superar los 240 caracteres."),
      whatsappEnabled: z.boolean(),
      whatsapp: z
        .string()
        .trim()
        .max(25, "El número de WhatsApp es demasiado largo."),
      contactEmail: z
        .string()
        .trim()
        .max(160, "El correo electrónico de contacto es demasiado largo.")
        .refine(
          (value) =>
            value.length === 0 || z.email().safeParse(value).success,
          "Ingresa un correo electrónico de contacto válido.",
        )
        .default(""),
      orderEmailNotificationsEnabled: z.boolean().default(false),
      orderNotificationEmail: z
        .string()
        .trim()
        .max(160, "El correo de notificaciones es demasiado largo.")
        .refine(
          (value) =>
            value.length === 0 || z.email().safeParse(value).success,
          "Ingresa un correo electrónico válido para recibir avisos de pedidos.",
        )
        .default(""),
      instagram: z
        .string()
        .trim()
        .min(2, "Ingresa un usuario de Instagram válido.")
        .max(80, "El usuario de Instagram es demasiado largo."),
      shippingMantaCents: z
        .number()
        .int("La tarifa de envío Manta debe ser un entero en centavos.")
        .min(0, "La tarifa de envío no puede ser negativa.")
        .max(500_000, "La tarifa de envío excede el límite permitido."),
      shippingManabiCents: z
        .number()
        .int("La tarifa de envío Manabí debe ser un entero en centavos.")
        .min(0, "La tarifa de envío no puede ser negativa.")
        .max(500_000, "La tarifa de envío excede el límite permitido."),
      shippingNationalCents: z
        .number()
        .int("La tarifa de envío nacional debe ser un entero en centavos.")
        .min(0, "La tarifa de envío no puede ser negativa.")
        .max(500_000, "La tarifa de envío excede el límite permitido."),
      freeShippingThresholdCents: z
        .number()
        .int("El umbral de envío gratis debe ser un entero en centavos.")
        .min(0, "El umbral de envío gratis no puede ser negativo.")
        .max(5_000_000, "El umbral de envío gratis excede el límite permitido."),
      taxRatePercent: z
        .number()
        .min(0, "El porcentaje de IVA no puede ser menor a 0%.")
        .max(100, "El porcentaje de IVA no puede superar 100%."),
      pricesIncludeTax: z.boolean(),
      bankInstructions: z
        .string()
        .trim()
        .min(5, "Ingresa las instrucciones para transferencias bancarias.")
        .max(1000, "Las instrucciones bancarias no pueden superar los 1000 caracteres."),
      bankName: z
        .string()
        .trim()
        .min(2, "Ingresa el nombre del banco.")
        .max(120, "El nombre del banco no puede superar los 120 caracteres."),
      bankAccountType: z
        .string()
        .trim()
        .min(2, "Ingresa el tipo de cuenta bancaria.")
        .max(80, "El tipo de cuenta no puede superar los 80 caracteres."),
      bankAccountNumber: z
        .string()
        .trim()
        .min(4, "Ingresa el número de cuenta bancaria.")
        .max(40, "El número de cuenta no puede superar los 40 caracteres."),
      bankHolderName: z
        .string()
        .trim()
        .min(2, "Ingresa el nombre del titular de la cuenta.")
        .max(140, "El nombre del titular no puede superar los 140 caracteres."),
      bankHolderId: z
        .string()
        .trim()
        .min(10, "Ingresa la cédula o RUC del titular (mínimo 10 dígitos).")
        .max(20, "La cédula o RUC no puede superar los 20 caracteres."),
    })
    .refine((data) => !data.whatsappEnabled || data.whatsapp.length >= 7, {
      message:
        "Ingresa un número de WhatsApp válido (mínimo 7 caracteres) cuando WhatsApp está activado.",
      path: ["whatsapp"],
    })
    .refine(
      (data) =>
        !data.orderEmailNotificationsEnabled ||
        data.orderNotificationEmail.length > 0,
      {
        message:
          "Ingresa un correo electrónico destino cuando las notificaciones de pedidos están activadas.",
        path: ["orderNotificationEmail"],
      },
    );
