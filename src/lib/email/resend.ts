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
