import { z } from "zod";

import { normalizeSearchText } from "@/lib/catalog/filters";
import {
  ECUADOR_PROVINCES,
  type AddressInput,
  type EcuadorProvince,
  type GuestCartItemInput,
  type ProfileUpdateInput,
} from "@/types/account";

/**
 * Mapa de provincias ecuatorianas indexadas por texto normalizado (sin tildes y en minúsculas)
 * para resolver entradas del usuario hacia el nombre oficial canónico de `ECUADOR_PROVINCES`.
 */
const CANONICAL_PROVINCE_MAP = new Map<string, EcuadorProvince>(
  ECUADOR_PROVINCES.map((province) => [
    normalizeSearchText(province),
    province,
  ]),
);

/**
 * Elimina caracteres de control ASCII (`0x00-0x1F` y `0x7F`) y colapsa espacios repetidos
 * para sanear textos ingresados en formularios de cuenta y direcciones.
 */
export function sanitizeAccountText(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Convierte errores de validación de Zod en el diccionario `fieldErrors` esperado por `ActionError`.
 */
export function extractZodFieldErrors(
  issues: z.core.$ZodIssue[],
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of issues) {
    const key =
      issue.path.length > 0 ? issue.path.map(String).join(".") : "form";
    const bucket = fieldErrors[key];
    if (bucket) {
      if (!bucket.includes(issue.message)) {
        bucket.push(issue.message);
      }
    } else {
      fieldErrors[key] = [issue.message];
    }
  }

  return fieldErrors;
}

/**
 * Normaliza un número telefónico ecuatoriano válido hacia su formato nacional compacto
 * (ej. `"+593 97 961 2674"` -> `"0979612674"`, `"05-262-1234"` -> `"052621234"`).
 */
export function normalizeEcuadorPhone(phone: string): string {
  const compact = phone.trim().replace(/[\s().-]+/g, "");

  if (/^\+?5939\d{8}$/.test(compact)) {
    return `0${compact.slice(-9)}`;
  }

  if (/^\+?593[2-7]\d{7}$/.test(compact)) {
    return `0${compact.slice(-8)}`;
  }

  return compact;
}

/**
 * Valida números telefónicos móviles y fijos del Ecuador en formato nacional o internacional (`+593`).
 * - Móviles nacionales: `09XXXXXXXX` (10 dígitos) o `+5939XXXXXXXX`.
 * - Fijos provinciales: `0[2-7]XXXXXXX` (9 dígitos, incluye Manabí `05`) o `+593[2-7]XXXXXXX`.
 */
export function isValidEcuadorPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (trimmed.length === 0 || trimmed.length > 22) {
    return false;
  }

  // Solo permite dígitos, un signo '+' opcional al inicio y separadores visuales comunes.
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) {
    return false;
  }

  const compact = trimmed.replace(/[\s().-]+/g, "");

  return (
    /^09\d{8}$/.test(compact) ||
    /^0[2-7]\d{7}$/.test(compact) ||
    /^\+?5939\d{8}$/.test(compact) ||
    /^\+?593[2-7]\d{7}$/.test(compact)
  );
}

/**
 * Valida un documento de identidad para facturación/entrega en Ecuador:
 * - Cédula ecuatoriana: exactamente 10 dígitos numéricos limpios (no todos ceros).
 * - RUC ecuatoriano: exactamente 13 dígitos numéricos terminados en código de establecimiento válido (ej. `001`).
 * - Pasaporte extranjero: alfanumérico limpio de 6 a 15 caracteres (con al menos una letra para no aceptar cédulas truncadas).
 */
export function isValidEcuadorIdOrRuc(value: string): boolean {
  const cleaned = value.trim();
  if (cleaned.length === 0 || /^0+$/.test(cleaned)) {
    return false;
  }

  // Si la entrada es estrictamente numérica, exige longitud exacta de cédula (10) o RUC (13 terminado en 001..999).
  if (/^\d+$/.test(cleaned)) {
    if (cleaned.length === 10) {
      return true;
    }

    if (cleaned.length === 13) {
      const establishmentSuffix = cleaned.slice(10);
      return establishmentSuffix !== "000";
    }

    return false;
  }

  // Permite pasaportes internacionales alfanuméricos sin bloquear compradores extranjeros reales.
  return (
    /^[A-Za-z0-9-]{6,15}$/.test(cleaned) &&
    /[A-Za-z]/.test(cleaned) &&
    !cleaned.startsWith("-") &&
    !cleaned.endsWith("-") &&
    !cleaned.includes("--")
  );
}

const optionalNullablePhoneSchema = z
  .string({ error: "El teléfono debe ser un texto válido." })
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const trimmed = sanitizeAccountText(rawValue);
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (value) => value === null || isValidEcuadorPhone(value),
    "Ingresa un número de teléfono válido de Ecuador (ej. 0991234567 o +593991234567).",
  )
  .transform((value) => (value === null ? null : normalizeEcuadorPhone(value)));

const optionalNullableIdNumberSchema = z
  .string({ error: "El documento de identidad debe ser un texto válido." })
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const trimmed = sanitizeAccountText(rawValue).toUpperCase();
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (value) => value === null || isValidEcuadorIdOrRuc(value),
    "Ingresa una cédula (10 dígitos), RUC (13 dígitos terminado en 001) o pasaporte válido.",
  );

const optionalAddressIdSchema = z
  .string()
  .optional()
  .transform((rawValue) => {
    if (rawValue === undefined) {
      return undefined;
    }
    const trimmed = rawValue.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  .pipe(
    z
      .uuid({
        error: "El identificador de la dirección no es válido.",
      })
      .optional(),
  );

const optionalNullablePostalCodeSchema = z
  .string()
  .nullable()
  .optional()
  .transform((rawValue) => {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    const trimmed = sanitizeAccountText(rawValue);
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (value) => value === null || /^[0-9A-Za-z\s-]{4,10}$/.test(value),
    "El código postal debe tener entre 4 y 10 caracteres alfanuméricos (ej. 130203).",
  );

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
 * Esquema Zod para actualizar los datos personales del perfil en `/cuenta`.
 */
export const profileUpdateSchema = z.object({
  fullName: z
    .string({ error: "Ingresa tu nombre completo." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(2, "El nombre completo debe tener al menos 2 caracteres.")
        .max(100, "El nombre completo no puede superar los 100 caracteres."),
    ),
  phone: optionalNullablePhoneSchema,
  idNumber: optionalNullableIdNumberSchema,
});

/**
 * Esquema Zod para crear o editar una dirección de entrega en Ecuador (`public.addresses`).
 * Exige `reference` mínima de 5 caracteres para garantizar entregas precisas por courier o motorizado.
 */
export const addressInputSchema = z.object({
  id: optionalAddressIdSchema,
  label: z
    .string({ error: "Ingresa una etiqueta para identificar esta dirección." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(1, "Ingresa una etiqueta para la dirección (ej. Casa, Oficina).")
        .max(40, "La etiqueta no puede superar los 40 caracteres."),
    ),
  recipientName: z
    .string({ error: "Ingresa el nombre completo de quien recibe." })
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
      error: "Ingresa el número de cédula o RUC de quien recibe.",
    })
    .transform((value) => sanitizeAccountText(value).replace(/[\s-]+/g, ""))
    .refine(
      (value) => /^\d{10}(\d{3})?$/.test(value),
      "Ingresa una cédula ecuatoriana válida (10 dígitos) o RUC (13 dígitos).",
    ),
  phone: z
    .string({ error: "Ingresa un teléfono de contacto para la entrega." })
    .transform(sanitizeAccountText)
    .refine(
      isValidEcuadorPhone,
      "Ingresa un número de teléfono válido de Ecuador (ej. 0991234567).",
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
  postalCode: optionalNullablePostalCodeSchema,
  isDefault: z.boolean().optional().default(false),
});

/**
 * Esquema Zod para validar una línea individual del carrito temporal en `localStorage` o acciones.
 */
export const guestCartItemSchema = z.object({
  variantId: z.uuid({
    error: "El identificador de la variante seleccionada no es válido.",
  }),
  quantity: z
    .number({ error: "La cantidad debe ser un número entero válido." })
    .int("La cantidad debe ser un número entero.")
    .min(1, "La cantidad mínima permitida es 1 unidad.")
    .max(50, "La cantidad máxima permitida por variante es de 50 unidades."),
});

/**
 * Esquema Zod para validar un arreglo completo de líneas del carrito temporal (máximo 50 ítems).
 */
export const guestCartArraySchema = z
  .array(guestCartItemSchema, {
    error: "El contenido del carrito temporal no tiene un formato válido.",
  })
  .max(50, "El carrito no puede superar las 50 líneas de productos.");

const uuidCheckSchema = z.uuid();

/**
 * Consolida de forma pura e idempotente las líneas del carrito invitado:
 * - Descarta entradas malformadas, con UUID inválido o con cantidades menores a 1.
 * - Suma las cantidades duplicadas de una misma `variantId` (normalizada a minúsculas).
 * - Acota cada variante a un máximo de 50 unidades y el carrito total a 50 líneas distintas.
 */
export function consolidateGuestCartItems(
  items: GuestCartItemInput[],
): GuestCartItemInput[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const quantityByVariantId = new Map<string, number>();

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== "object") {
      continue;
    }

    const rawVariantId =
      typeof rawItem.variantId === "string"
        ? rawItem.variantId.trim().toLowerCase()
        : "";
    if (!uuidCheckSchema.safeParse(rawVariantId).success) {
      continue;
    }

    if (
      typeof rawItem.quantity !== "number" ||
      !Number.isInteger(rawItem.quantity) ||
      rawItem.quantity < 1
    ) {
      continue;
    }

    const previousQuantity = quantityByVariantId.get(rawVariantId) ?? 0;
    if (previousQuantity === 0 && quantityByVariantId.size >= 50) {
      continue;
    }

    quantityByVariantId.set(
      rawVariantId,
      Math.min(50, previousQuantity + rawItem.quantity),
    );
  }

  return Array.from(
    quantityByVariantId.entries(),
    ([variantId, quantity]): GuestCartItemInput => ({
      variantId,
      quantity,
    }),
  );
}

// Verificación estática en tiempo de compilación de compatibilidad con los contratos de dominio.
type _EnsureProfileCompatible =
  z.infer<typeof profileUpdateSchema> extends ProfileUpdateInput ? true : never;
type _EnsureAddressCompatible =
  z.infer<typeof addressInputSchema> extends AddressInput ? true : never;
const _typeAssertions: [_EnsureProfileCompatible, _EnsureAddressCompatible] = [
  true,
  true,
];
void _typeAssertions;
