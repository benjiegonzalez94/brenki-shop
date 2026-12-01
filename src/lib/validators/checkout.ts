import { z } from "zod";

import { normalizeSearchText } from "@/lib/catalog/filters";
import {
  isValidEcuadorPhone,
  normalizeEcuadorPhone,
  sanitizeAccountText,
} from "@/lib/validators/account";
import { ECUADOR_PROVINCES, type EcuadorProvince } from "@/types/account";
import type { PlaceOrderInput } from "@/types/checkout";

/**
 * Mapa de provincias ecuatorianas indexadas por texto normalizado (sin tildes ni mayúsculas)
 * para resolver la entrada del cliente hacia el nombre oficial en `ECUADOR_PROVINCES`.
 */
const CANONICAL_PROVINCE_MAP = new Map<string, EcuadorProvince>(
  ECUADOR_PROVINCES.map((province) => [
    normalizeSearchText(province),
    province,
  ]),
);

/**
 * Zonas tarifarias de envío soportadas en Ecuador.
 */
export const shippingZoneSchema = z.enum(["manta", "manabi", "national"], {
  error: "Selecciona una zona de envío válida (Manta, Manabí o Nacional).",
});

/**
 * Métodos de pago habilitados en el checkout de Brenki Shop.
 */
export const paymentMethodSchema = z.enum(["payphone", "bank_transfer"], {
  error:
    "Selecciona un método de pago válido (PayPhone o Transferencia bancaria).",
});

/**
 * Valida y normaliza un código de cupón opcional a mayúsculas limpias.
 * Retorna `null` cuando el campo viene vacío o solo con espacios.
 */
export const optionalCouponCodeSchema = z
  .string({ error: "El código de cupón debe ser un texto válido." })
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const cleaned = sanitizeAccountText(rawValue).toUpperCase();
    return cleaned.length === 0 ? null : cleaned;
  })
  .refine(
    (value) => value === null || /^[A-Z0-9_-]{3,40}$/.test(value),
    "El código de cupón solo puede contener letras, números, guiones y tener entre 3 y 40 caracteres.",
  );

/**
 * Valida notas opcionales del cliente para el despacho (máximo 400 caracteres).
 */
const optionalCustomerNotesSchema = z
  .string({ error: "Las notas de entrega deben ser un texto válido." })
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const cleaned = sanitizeAccountText(rawValue);
    return cleaned.length === 0 ? null : cleaned;
  })
  .refine(
    (value) => value === null || value.length <= 400,
    "Las notas de entrega no pueden superar los 400 caracteres.",
  );

/**
 * Valida código postal opcional de entrega en Ecuador.
 */
const optionalPostalCodeSchema = z
  .string({ error: "El código postal debe ser un texto válido." })
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const cleaned = sanitizeAccountText(rawValue);
    return cleaned.length === 0 ? null : cleaned;
  })
  .refine(
    (value) => value === null || /^[0-9A-Za-z\s-]{4,10}$/.test(value),
    "El código postal debe tener entre 4 y 10 caracteres alfanuméricos.",
  );

/**
 * Valida y normaliza el nombre de provincia ecuatoriana.
 */
const ecuadorProvinceSchema = z
  .string({ error: "Selecciona una provincia de entrega." })
  .transform(sanitizeAccountText)
  .refine(
    (value) => CANONICAL_PROVINCE_MAP.has(normalizeSearchText(value)),
    "Selecciona una provincia válida del Ecuador.",
  )
  .transform(
    (value): EcuadorProvince =>
      CANONICAL_PROVINCE_MAP.get(normalizeSearchText(value)) ?? "Manabí",
  );

/**
 * Esquema Zod para la dirección de envío dentro del payload del checkout.
 * Exige teléfono ecuatoriano válido y referencia de al menos 5 caracteres.
 */
export const checkoutShippingAddressSchema = z.object({
  recipientName: z
    .string({ error: "Ingresa el nombre completo de quien recibe el pedido." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(2, "El nombre del destinatario debe tener al menos 2 caracteres.")
        .max(
          100,
          "El nombre del destinatario no puede superar los 100 caracteres.",
        ),
    ),
  recipientIdNumber: z
    .string({
      error: "Ingresa el número de cédula o RUC de quien recibe el pedido.",
    })
    .transform((value) => sanitizeAccountText(value).replace(/[\s-]+/g, ""))
    .refine(
      (value) => /^\d{10}(\d{3})?$/.test(value),
      "Ingresa una cédula ecuatoriana válida (10 dígitos) o RUC (13 dígitos).",
    ),
  phone: z
    .string({ error: "Ingresa un teléfono de contacto válido para la entrega." })
    .transform(sanitizeAccountText)
    .refine(
      isValidEcuadorPhone,
      "Ingresa un número de teléfono válido de Ecuador (ej. 0991234567 o +593991234567).",
    )
    .transform(normalizeEcuadorPhone),
  province: ecuadorProvinceSchema,
  city: z
    .string({ error: "Ingresa la ciudad o cantón de entrega." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(2, "La ciudad debe tener al menos 2 caracteres.")
        .max(80, "La ciudad no puede superar los 80 caracteres."),
    ),
  streetAddress: z
    .string({ error: "Ingresa la calle principal, numeración y transversal." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(5, "La dirección de calle debe tener al menos 5 caracteres.")
        .max(180, "La dirección de calle no puede superar los 180 caracteres."),
    ),
  reference: z
    .string({
      error: "Ingresa una referencia clara para facilitar la entrega.",
    })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(
          5,
          "La referencia de ubicación es obligatoria y debe tener al menos 5 caracteres.",
        )
        .max(200, "La referencia no puede superar los 200 caracteres."),
    ),
  postalCode: optionalPostalCodeSchema,
});

/**
 * Esquema Zod principal para crear una orden atómica desde `/checkout`.
 * Nunca acepta precios ni totales desde el navegador; el servidor los recalcula.
 */
export const placeOrderSchema = z.object({
  shippingZone: shippingZoneSchema,
  shippingAddress: checkoutShippingAddressSchema,
  paymentMethod: paymentMethodSchema,
  couponCode: optionalCouponCodeSchema,
  customerNotes: optionalCustomerNotesSchema,
  saveAddressToBook: z.boolean().optional().default(false),
});

/**
 * Esquema Zod para previsualizar totales de checkout en el servidor (envío, cupón e IVA).
 */
export const checkoutPreviewSchema = z.object({
  shippingZone: shippingZoneSchema,
  couponCode: optionalCouponCodeSchema,
});

/**
 * Valida la ruta relativa de un comprobante de transferencia bancaria en `payment-proofs`.
 * Bloquea saltos de directorio (`..`), barras iniciales (`/`), dobles barras (`//`) y caracteres de control.
 */
export const proofPathSchema = z
  .string({ error: "La ruta del comprobante bancario es obligatoria." })
  .trim()
  .min(5, "La ruta del comprobante bancario no es válida.")
  .max(300, "La ruta del comprobante bancario supera el límite permitido.")
  .refine(
    (value) => !/[\u0000-\u001F\u007F\\]/.test(value),
    "La ruta del comprobante contiene caracteres no permitidos.",
  )
  .refine(
    (value) =>
      !value.includes("..") && !value.startsWith("/") && !value.includes("//"),
    "La ruta del comprobante debe ser una ruta relativa limpia.",
  )
  .refine(
    (value) => /^[A-Za-z0-9._/-]+$/.test(value) && value.includes("/"),
    "La ruta del comprobante no tiene un formato de archivo válido.",
  );

// Verificación estática en tiempo de compilación contra el contrato `PlaceOrderInput`.
type _EnsurePlaceOrderCompatible =
  z.infer<typeof placeOrderSchema> extends PlaceOrderInput ? true : never;
const _typeAssertion: _EnsurePlaceOrderCompatible = true;
void _typeAssertion;
