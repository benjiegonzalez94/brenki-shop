import { buildWhatsAppUrl, formatUsdFromCents } from "@/lib/utils/currency";
import type { CartSnapshot } from "@/types/account";
import type { ShippingZone } from "@/types/domain";

/** Teléfono oficial de respaldo de Brenki Shop en Manta, Ecuador. */
export const DEFAULT_BRENKI_WHATSAPP_PHONE = "0979612674";

const SHIPPING_ZONE_LABELS: Record<ShippingZone, string> = {
  manta: "Manta (Entrega local)",
  manabi: "Provincia de Manabí",
  national: "Resto del Ecuador (Servientrega / Courier)",
};

/**
 * Formatea el código interno de talla para lectura natural en español.
 */
export function formatClothingSizeLabel(size: string): string {
  return size === "UNICA" ? "ÚNICA" : size;
}

/**
 * Construye de forma segura un enlace oficial de WhatsApp con respaldo automático
 * al número principal de Brenki si el teléfono configurado tuviera formato inválido.
 */
export function buildSafeBrenkiWhatsAppUrl(
  phone: string | undefined,
  message: string,
): string {
  const candidate = phone?.trim() || DEFAULT_BRENKI_WHATSAPP_PHONE;
  try {
    return buildWhatsAppUrl(candidate, message);
  } catch {
    return buildWhatsAppUrl(DEFAULT_BRENKI_WHATSAPP_PHONE, message);
  }
}

export interface CartWhatsAppSummaryOptions {
  cart: CartSnapshot;
  phone?: string;
  shippingZone?: ShippingZone;
  shippingCents?: number;
}

/**
 * Genera el enlace de pedido directo por WhatsApp con el desglose exacto de prendas,
 * colores, tallas, códigos SKU y montos en dólares USD.
 */
export function buildCartWhatsAppOrderUrl({
  cart,
  phone,
  shippingZone,
  shippingCents,
}: CartWhatsAppSummaryOptions): string {
  if (cart.items.length === 0) {
    return buildSafeBrenkiWhatsAppUrl(
      phone,
      "Hola Brenki, quiero información para realizar un pedido de prendas oversize.",
    );
  }

  const itemLines = cart.items.map(
    (item) =>
      `• ${item.quantity} × ${item.productName} (${item.colorName}, Talla ${formatClothingSizeLabel(item.size)}, SKU: ${item.sku}) — ${formatUsdFromCents(item.lineTotalCents)}`,
  );

  const summaryLines: string[] = [
    "Hola Brenki, quiero finalizar mi pedido con las siguientes prendas:",
    "",
    ...itemLines,
    "",
    `Subtotal prendas (${cart.totalQuantity} ${cart.totalQuantity === 1 ? "artículo" : "artículos"}): ${formatUsdFromCents(cart.subtotalCents)} USD`,
  ];

  if (shippingZone && typeof shippingCents === "number") {
    const shippingText =
      shippingCents === 0 ? "GRATIS" : `${formatUsdFromCents(shippingCents)} USD`;
    const estimatedTotalCents = cart.subtotalCents + shippingCents;

    summaryLines.push(
      `Envío estimado (${SHIPPING_ZONE_LABELS[shippingZone]}): ${shippingText}`,
      `Total estimado: ${formatUsdFromCents(estimatedTotalCents)} USD`,
    );
  } else if (cart.remainingForFreeShippingCents === 0 && cart.subtotalCents > 0) {
    summaryLines.push("Envío: ¡Califica para envío GRATIS a todo el Ecuador!");
  }

  return buildSafeBrenkiWhatsAppUrl(phone, summaryLines.join("\n"));
}
