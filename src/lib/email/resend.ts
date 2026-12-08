import { formatUsdFromCents } from "@/lib/utils/currency";
import type { PaymentMethod } from "@/types/domain";

const RESEND_API_URL = "https://api.resend.com/emails";

/**
 * Escapa caracteres especiales HTML para evitar inyección en plantillas de correo transaccional.
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Construye una plantilla HTML minimalista alineada con la identidad editorial de Brenki Shop.
 */
function buildOrderConfirmationHtml(params: {
  customerName: string;
  orderNumber: string;
  formattedTotal: string;
  paymentMethod: PaymentMethod;
}): string {
  const safeName = escapeHtml(params.customerName);
  const safeOrderNumber = escapeHtml(params.orderNumber);
  const safeTotal = escapeHtml(params.formattedTotal);
  const paymentLabel =
    params.paymentMethod === "payphone"
      ? "PayPhone (Tarjeta / App)"
      : "Transferencia bancaria Ecuador";
  const nextStepText =
    params.paymentMethod === "payphone"
      ? "Si aún no completaste el pago en PayPhone, puedes retomarlo desde el enlace de confirmación de tu pedido."
      : "Realiza la transferencia por el monto exacto y sube tu comprobante desde la confirmación de tu pedido para agilizar la verificación.";

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Confirmación de pedido ${safeOrderNumber} — Brenki Shop</title>
  </head>
  <body style="margin:0;padding:0;background-color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e5e5;padding:32px;">
            <tr>
              <td style="padding-bottom:24px;border-bottom:1px solid #e5e5e5;">
                <p style="margin:0;font-size:12px;letter-spacing:0.22em;text-transform:uppercase;font-weight:700;color:#111111;">
                  BRENKI SHOP · MANTA, ECUADOR
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding-top:24px;">
                <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:600;color:#111111;">
                  ¡Gracias por tu pedido, ${safeName}!
                </h1>
                <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#525252;">
                  Hemos registrado tu orden en Brenki Shop y reservado tus prendas en inventario.
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fafafa;border:1px solid #e5e5e5;padding:16px;margin-bottom:20px;">
                  <tr>
                    <td style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#737373;padding-bottom:6px;">
                      Número de pedido
                    </td>
                    <td align="right" style="font-size:14px;font-weight:600;color:#111111;padding-bottom:6px;">
                      ${safeOrderNumber}
                    </td>
                  </tr>
                  <tr>
                    <td style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#737373;padding-bottom:6px;">
                      Método de pago
                    </td>
                    <td align="right" style="font-size:14px;color:#111111;padding-bottom:6px;">
                      ${paymentLabel}
                    </td>
                  </tr>
                  <tr>
                    <td style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#737373;padding-top:6px;border-top:1px solid #e5e5e5;">
                      Total del pedido
                    </td>
                    <td align="right" style="font-size:16px;font-weight:700;color:#111111;padding-top:6px;border-top:1px solid #e5e5e5;">
                      ${safeTotal}
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 24px 0;font-size:13px;line-height:1.6;color:#525252;">
                  ${nextStepText}
                </p>
                <p style="margin:0;font-size:12px;color:#737373;border-top:1px solid #e5e5e5;padding-top:16px;">
                  Brenki · Ropa Urbana &amp; Oversize · Made in Ecuador
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Envía el correo transaccional de confirmación de pedido a través de Resend.
 * Es resiliente por diseño: si `RESEND_API_KEY` o `RESEND_FROM_EMAIL` no están configuradas
 * o la API externa falla, finaliza silenciosamente sin interrumpir jamás el flujo de checkout.
 */
export async function sendOrderConfirmationEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  totalCents: number;
  paymentMethod: PaymentMethod;
}): Promise<void> {
  if (typeof window !== "undefined") {
    return;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  const recipient = params.to.trim();

  if (apiKey.length === 0 || fromEmail.length === 0 || recipient.length === 0) {
    return;
  }

  try {
    const formattedTotal = formatUsdFromCents(params.totalCents);
    const html = buildOrderConfirmationHtml({
      customerName: params.customerName.trim() || "Cliente Brenki",
      orderNumber: params.orderNumber,
      formattedTotal,
      paymentMethod: params.paymentMethod,
    });

    await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        subject: `Confirmación de tu pedido ${params.orderNumber} — Brenki Shop`,
        html,
      }),
      cache: "no-store",
    });
  } catch {
    // El envío de correo es complementario: nunca debe abortar ni degradar una orden ya creada.
  }
}

/**
 * Envía una alerta por correo electrónico al administrador cuando ingresa un nuevo pedido.
 * Incluye resumen de prendas y datos completos de envío (Servientrega / entrega local).
 * Es resiliente por diseño: nunca interrumpe el flujo de checkout si Resend no está configurado.
 */
export async function sendAdminNewOrderEmail(params: {
  to: string;
  orderNumber: string;
  totalCents: number;
  paymentMethod: PaymentMethod;
  customerEmail: string;
  shippingAddress: {
    recipientName: string;
    recipientIdNumber: string;
    phone: string;
    province: string;
    city: string;
    streetAddress: string;
    reference: string;
  };
  items: Array<{
    productName: string;
    colorName: string;
    size: string;
    quantity: number;
    lineTotalCents: number;
  }>;
  adminOrdersUrl: string;
}): Promise<void> {
  if (typeof window !== "undefined") {
    return;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  const recipient = params.to.trim();

  if (apiKey.length === 0 || fromEmail.length === 0 || recipient.length === 0) {
    return;
  }

  try {
    const formattedTotal = formatUsdFromCents(params.totalCents);
    const paymentLabel =
      params.paymentMethod === "payphone"
        ? "PayPhone Ecuador"
        : "Transferencia Bancaria";

    const itemsRowsHtml = params.items
      .map(
        (item) =>
          `<tr>
            <td style="padding:8px 0;border-bottom:1px solid #e0e0e0;font-size:13px;color:#0d0d0d;">
              ${escapeHtml(item.productName)} (${escapeHtml(item.colorName)} · Talla ${escapeHtml(item.size)}) × ${item.quantity}
            </td>
            <td style="padding:8px 0;border-bottom:1px solid #e0e0e0;font-size:13px;font-family:monospace;text-align:right;color:#0d0d0d;">
              ${escapeHtml(formatUsdFromCents(item.lineTotalCents))}
            </td>
          </tr>`,
      )
      .join("");

    const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#f2f2f2;font-family:Arial,Helvetica,sans-serif;color:#0d0d0d;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #0d0d0d;">
      <tr>
        <td style="padding:20px 24px;background-color:#0d0d0d;color:#f2f2f2;">
          <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#d9cdbf;">NUEVO PEDIDO EN BRENKI SHOP</p>
          <h1 style="margin:6px 0 0;font-size:22px;font-weight:700;">Orden ${escapeHtml(params.orderNumber)} · ${escapeHtml(formattedTotal)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px;font-size:14px;"><strong>Método de pago:</strong> ${escapeHtml(paymentLabel)}</p>
          <p style="margin:0 0 16px;font-size:14px;"><strong>Correo del cliente:</strong> ${escapeHtml(params.customerEmail || "No registrado")}</p>

          <div style="padding:14px;background-color:#fafafa;border:1px solid #e0e0e0;margin-bottom:18px;">
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#595959;font-weight:700;">Datos de envío (Servientrega / Local)</p>
            <p style="margin:0 0 4px;font-size:13px;"><strong>Nombre:</strong> ${escapeHtml(params.shippingAddress.recipientName)}</p>
            <p style="margin:0 0 4px;font-size:13px;"><strong>Cédula / RUC:</strong> ${escapeHtml(params.shippingAddress.recipientIdNumber)}</p>
            <p style="margin:0 0 4px;font-size:13px;"><strong>Teléfono:</strong> ${escapeHtml(params.shippingAddress.phone)}</p>
            <p style="margin:0 0 4px;font-size:13px;"><strong>Ciudad / Provincia:</strong> ${escapeHtml(params.shippingAddress.city)}, ${escapeHtml(params.shippingAddress.province)}</p>
            <p style="margin:0 0 4px;font-size:13px;"><strong>Dirección:</strong> ${escapeHtml(params.shippingAddress.streetAddress)}</p>
            <p style="margin:0;font-size:13px;"><strong>Referencia:</strong> ${escapeHtml(params.shippingAddress.reference)}</p>
          </div>

          <p style="margin:0 0 8px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#595959;font-weight:700;">Prendas solicitadas</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
            ${itemsRowsHtml}
          </table>

          <a href="${escapeHtml(params.adminOrdersUrl)}" style="display:inline-block;padding:12px 20px;background-color:#0d0d0d;color:#f2f2f2;text-decoration:none;font-size:13px;font-weight:700;">
            Ver pedido en Panel Admin
          </a>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        subject: `Nuevo pedido ${params.orderNumber} (${formattedTotal}) — Brenki Shop`,
        html,
      }),
      cache: "no-store",
    });
  } catch {
    // Nunca interrumpe el checkout si el servicio de correo falla.
  }
}
