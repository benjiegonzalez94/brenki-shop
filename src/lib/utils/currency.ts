import type { DiscountType } from "@/types/domain";

/**
 * Formateador reutilizable para dólares estadounidenses (moneda oficial de Ecuador).
 * Garantiza formato estándar `$25.00` y separador de miles `$1,234.56`.
 */
const USD_FORMATTER = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Parámetros de entrada para el cálculo seguro de totales de un pedido en centavos USD.
 */
export interface OrderTotalsInput {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxRatePercent: number;
  pricesIncludeTax: boolean;
}

/**
 * Desglose contable inmutable del pedido en centavos enteros USD.
 * Cumple siempre el invariante: `taxableBaseCents + taxCents + shippingCents === totalCents`.
 */
export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  taxableBaseCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

/**
 * Límite máximo seguro en centavos USD (`90_071_992_547_409` centavos ≈ $900 mil millones USD).
 * Garantiza matemáticamente que ninguna multiplicación intermedia por hasta `100`
 * (descuentos porcentuales o desglose de IVA) supere `Number.MAX_SAFE_INTEGER`.
 */
export const MAX_SAFE_CENTS = Math.floor(Number.MAX_SAFE_INTEGER / 100);

/**
 * Valida que un monto en centavos sea un entero seguro no negativo dentro de `MAX_SAFE_CENTS`
 * y normaliza `-0` a `0` para impedir errores de punto flotante o desbordamientos silenciosos.
 */
function normalizeNonNegativeSafeCents(
  value: number,
  fieldName: string,
): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_SAFE_CENTS) {
    throw new RangeError(
      `El campo "${fieldName}" debe ser un entero seguro entre 0 y ${MAX_SAFE_CENTS}.`,
    );
  }

  return value === 0 ? 0 : value;
}

/**
 * Formatea un monto expresado en centavos enteros USD a cadena legible (ej. `2500` -> `"$25.00"`).
 * Exige enteros seguros para evitar mostrar imprecisiones derivadas de flotantes.
 *
 * @throws {RangeError} Si `cents` no es un entero seguro finito.
 */
export function formatUsdFromCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(
      "El monto en centavos debe ser un número entero seguro.",
    );
  }

  // Normaliza -0 a 0 para evitar el artefacto visual "-$0.00".
  const normalizedCents = cents === 0 ? 0 : cents;
  return USD_FORMATTER.format(normalizedCents / 100);
}

/**
 * Calcula el descuento aplicable en centavos enteros USD según el tipo de promoción.
 * Regla de seguridad financiera: el descuento nunca puede ser negativo ni superar `subtotalCents`.
 *
 * @throws {RangeError} Si los montos son negativos, exceden `MAX_SAFE_CENTS`, son inválidos o un porcentaje excede 100%.
 */
export function calculateDiscountCents(
  subtotalCents: number,
  discountType: DiscountType,
  discountValue: number,
): number {
  const normalizedSubtotalCents = normalizeNonNegativeSafeCents(
    subtotalCents,
    "subtotalCents",
  );

  if (!Number.isFinite(discountValue) || discountValue < 0) {
    throw new RangeError(
      "El valor del descuento debe ser un número finito mayor o igual a 0.",
    );
  }

  const normalizedDiscountValue = discountValue === 0 ? 0 : discountValue;

  switch (discountType) {
    case "free_shipping":
      // El envío gratis bonifica la tarifa de envío, no el subtotal de prendas.
      return 0;

    case "bundle_price":
      // Los packs por cantidad se calculan por línea de carrito en el servidor.
      return 0;

    case "percentage": {
      if (normalizedDiscountValue > 100) {
        throw new RangeError(
          "El porcentaje de descuento no puede superar el 100%.",
        );
      }

      if (normalizedSubtotalCents === 0 || normalizedDiscountValue === 0) {
        return 0;
      }

      const rawDiscount = Math.round(
        (normalizedSubtotalCents * normalizedDiscountValue) / 100,
      );
      return Math.min(normalizedSubtotalCents, Math.max(0, rawDiscount));
    }

    case "fixed_cents": {
      if (!Number.isSafeInteger(normalizedDiscountValue)) {
        throw new RangeError(
          "El descuento fijo en centavos debe ser un número entero seguro.",
        );
      }

      // Tope estricto al subtotal para impedir totales negativos en checkout.
      return Math.min(normalizedSubtotalCents, normalizedDiscountValue);
    }

    default: {
      const exhaustiveCheck: never = discountType;
      throw new RangeError(
        `Tipo de descuento no soportado: ${String(exhaustiveCheck)}.`,
      );
    }
  }
}

/**
 * Recalcula en el servidor el desglose oficial de un pedido en centavos enteros USD
 * soportando el esquema tributario de Ecuador (0% RIMPE o 15% IVA general, incluido o excluido).
 *
 * Invariante garantizado: `taxableBaseCents + taxCents + shippingCents === totalCents`.
 *
 * @throws {RangeError} Si algún parámetro monetario o porcentaje de IVA está fuera de rango seguro.
 */
export function calculateOrderTotals({
  subtotalCents,
  discountCents,
  shippingCents,
  taxRatePercent,
  pricesIncludeTax,
}: OrderTotalsInput): OrderTotals {
  const safeSubtotalCents = normalizeNonNegativeSafeCents(
    subtotalCents,
    "subtotalCents",
  );
  const safeDiscountCents = normalizeNonNegativeSafeCents(
    discountCents,
    "discountCents",
  );
  const safeShippingCents = normalizeNonNegativeSafeCents(
    shippingCents,
    "shippingCents",
  );

  if (
    !Number.isFinite(taxRatePercent) ||
    taxRatePercent < 0 ||
    taxRatePercent > 100
  ) {
    throw new RangeError(
      "El porcentaje de IVA debe ser un número finito entre 0 y 100.",
    );
  }

  const safeTaxRatePercent = taxRatePercent === 0 ? 0 : taxRatePercent;

  // Defensa adicional: acota el descuento para evitar saldos negativos por datos inconsistentes.
  const effectiveDiscountCents = Math.min(safeSubtotalCents, safeDiscountCents);
  const netMerchandiseCents = safeSubtotalCents - effectiveDiscountCents;

  let taxableBaseCents: number;
  let taxCents: number;
  let totalCents: number;

  if (safeTaxRatePercent === 0) {
    taxableBaseCents = netMerchandiseCents;
    taxCents = 0;
    totalCents = netMerchandiseCents + safeShippingCents;
  } else if (pricesIncludeTax) {
    // Desglose de IVA incluido: calcula la base redondeada y deriva el impuesto por diferencia
    // para que `taxableBaseCents + taxCents` coincida al centavo exacto con el precio mostrado.
    taxableBaseCents = Math.round(
      (netMerchandiseCents * 100) / (100 + safeTaxRatePercent),
    );
    taxCents = netMerchandiseCents - taxableBaseCents;
    totalCents = netMerchandiseCents + safeShippingCents;
  } else {
    // Cálculo de IVA excluido: el impuesto se suma sobre la mercadería neta después del descuento.
    taxableBaseCents = netMerchandiseCents;
    taxCents = Math.round((taxableBaseCents * safeTaxRatePercent) / 100);
    totalCents = taxableBaseCents + taxCents + safeShippingCents;
  }

  if (!Number.isSafeInteger(totalCents)) {
    throw new RangeError(
      "El total calculado excede el rango seguro de enteros en JavaScript.",
    );
  }

  return {
    subtotalCents: safeSubtotalCents,
    discountCents: effectiveDiscountCents,
    taxableBaseCents,
    shippingCents: safeShippingCents,
    taxCents,
    totalCents,
  };
}

/**
 * Normaliza un número telefónico de Ecuador al formato internacional `593...`
 * requerido por `https://wa.me/` y valida su estructura.
 *
 * Acepta formatos frecuentes en Ecuador:
 * - Celular local: `0979612674` -> `593979612674`
 * - Celular sin cero inicial: `979612674` -> `593979612674`
 * - Internacional: `+593 97 961 2674` o `5930979612674` -> `593979612674`
 * - Fijo Ecuador: `052621234` -> `59352621234`
 *
 * @throws {Error} Si el número contiene caracteres no permitidos o no corresponde a Ecuador.
 */
function normalizeEcuadorPhone(phoneEcuador: string): string {
  const trimmed = phoneEcuador.trim();

  // Solo admite dígitos, separadores telefónicos estándar y un prefijo internacional `+` opcional.
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) {
    throw new Error(
      "Número de teléfono de Ecuador inválido para generar enlace de WhatsApp.",
    );
  }

  const hasPlusPrefix = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  // El prefijo internacional `+` solo es válido con código de país Ecuador (`+593`).
  if (hasPlusPrefix && !digits.startsWith("593")) {
    throw new Error(
      "Número de teléfono de Ecuador inválido para generar enlace de WhatsApp.",
    );
  }

  let normalized = digits;

  if (/^09\d{8}$/.test(digits)) {
    normalized = `593${digits.slice(1)}`;
  } else if (/^9\d{8}$/.test(digits)) {
    normalized = `593${digits}`;
  } else if (/^59309\d{8}$/.test(digits)) {
    // Corrige el error común de escribir el 0 local después del prefijo de país +593.
    normalized = `593${digits.slice(4)}`;
  } else if (/^0[2-7]\d{7}$/.test(digits)) {
    normalized = `593${digits.slice(1)}`;
  } else if (/^5930[2-7]\d{7}$/.test(digits)) {
    normalized = `593${digits.slice(4)}`;
  }

  if (!/^593(?:9\d{8}|[2-7]\d{7})$/.test(normalized)) {
    throw new Error(
      "Número de teléfono de Ecuador inválido para generar enlace de WhatsApp.",
    );
  }

  return normalized;
}

/**
 * Construye una URL oficial `https://wa.me/` para soporte o seguimiento de pedidos en Ecuador.
 * Normaliza teléfonos locales (`0979612674` -> `593979612674`) y codifica el mensaje de forma segura.
 *
 * @throws {Error} Si el número telefónico de Ecuador es inválido.
 */
export function buildWhatsAppUrl(
  phoneEcuador: string,
  message: string,
): string {
  const normalizedPhone = normalizeEcuadorPhone(phoneEcuador);
  const trimmedMessage = message.trim();

  if (trimmedMessage.length === 0) {
    return `https://wa.me/${normalizedPhone}`;
  }

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(trimmedMessage)}`;
}
