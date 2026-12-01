import { z } from "zod";

const DEFAULT_PAYPHONE_API_URL = "https://pay.payphonetodoesposible.com";

const payPhonePrepareResponseSchema = z.object({
  payWithCard: z.url({ protocol: /^https$/ }),
});

const payPhoneConfirmResponseSchema = z.object({
  transactionStatus: z.string(),
  amount: z.number().int().nonnegative(),
  authorizationCode: z.string().nullable().optional(),
});

/**
 * Obtiene y valida las credenciales exclusivas de servidor para PayPhone Ecuador.
 * Retorna `null` si se ejecuta en navegador o si faltan variables obligatorias.
 */
function readPayPhoneConfig(): {
  token: string;
  storeId: string;
  apiUrl: string;
} | null {
  if (typeof window !== "undefined") {
    return null;
  }

  const token = process.env.PAYPHONE_TOKEN?.trim() ?? "";
  const storeId = process.env.PAYPHONE_STORE_ID?.trim() ?? "";
  if (token.length === 0 || storeId.length === 0) {
    return null;
  }

  const rawApiUrl =
    process.env.PAYPHONE_API_URL?.trim() || DEFAULT_PAYPHONE_API_URL;
  const apiUrl = rawApiUrl.replace(/\/+$/, "");

  return { token, storeId, apiUrl };
}

/**
 * Indica si PayPhone Ecuador está configurado con token y tienda válidos en el servidor.
 * Nunca expone valores de secretos al cliente.
 */
export function isPayPhoneConfigured(): boolean {
  return readPayPhoneConfig() !== null;
}

/**
 * Solicita a PayPhone Ecuador la preparación de un botón de pago hospedado (PCI-DSS SAQ-A).
 * Brenki Shop nunca captura ni almacena datos de tarjetas bancarias.
 */
export async function preparePayPhonePayment(params: {
  amountCents: number;
  taxCents: number;
  clientTransactionId: string;
  responseUrl: string;
  cancellationUrl: string;
}): Promise<{ ok: true; payWithCard: string } | { ok: false; message: string }> {
  const config = readPayPhoneConfig();
  if (!config) {
    return {
      ok: false,
      message:
        "PayPhone no está configurado en este momento. Puedes completar tu pedido mediante transferencia bancaria.",
    };
  }

  const safeAmount = Math.max(0, Math.trunc(params.amountCents));
  const safeTax = Math.max(0, Math.min(safeAmount, Math.trunc(params.taxCents)));
  const amountWithTax = safeTax > 0 ? safeAmount - safeTax : 0;
  const amountWithoutTax = safeTax > 0 ? 0 : safeAmount;

  try {
    const response = await fetch(`${config.apiUrl}/api/button/Prepare`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: safeAmount,
        amountWithoutTax,
        amountWithTax,
        tax: safeTax,
        service: 0,
        tip: 0,
        currency: "USD",
        storeId: config.storeId,
        clientTransactionId: params.clientTransactionId,
        responseUrl: params.responseUrl,
        cancellationUrl: params.cancellationUrl,
        reference: `Pedido ${params.clientTransactionId} - Brenki Shop`,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        message:
          "No pudimos iniciar la pasarela de pago PayPhone en este momento. Tu pedido fue guardado y puedes retomarlo.",
      };
    }

    const rawBody: unknown = await response.json();
    const parsed = payPhonePrepareResponseSchema.safeParse(rawBody);

    if (!parsed.success) {
      return {
        ok: false,
        message:
          "Recibimos una respuesta inesperada de PayPhone. Inténtalo nuevamente o usa transferencia bancaria.",
      };
    }

    return {
      ok: true,
      payWithCard: parsed.data.payWithCard,
    };
  } catch {
    return {
      ok: false,
      message:
        "No logramos conectar con PayPhone Ecuador. Verifica tu conexión o completa el pago por transferencia.",
    };
  }
}

/**
 * Confirma de forma autoritativa en servidor una transacción devuelta por PayPhone V2.
 * Verifica estado `"Approved"` y retorna el monto cobrado en centavos para conciliación estricta.
 */
export async function confirmPayPhonePayment(params: {
  id: number;
  clientTransactionId: string;
}): Promise<
  | {
      ok: true;
      approved: boolean;
      amountCents: number;
      authorizationCode: string | null;
    }
  | { ok: false; message: string }
> {
  const config = readPayPhoneConfig();
  if (!config) {
    return {
      ok: false,
      message: "La pasarela PayPhone no está configurada en el servidor.",
    };
  }

  try {
    const response = await fetch(`${config.apiUrl}/api/button/V2/Confirm`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: Math.trunc(params.id),
        clientTransactionId: params.clientTransactionId,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        message:
          "No pudimos verificar el estado del pago con PayPhone en este momento.",
      };
    }

    const rawBody: unknown = await response.json();
    const parsed = payPhoneConfirmResponseSchema.safeParse(rawBody);

    if (!parsed.success) {
      return {
        ok: false,
        message:
          "La confirmación de PayPhone no devolvió un formato válido.",
      };
    }

    return {
      ok: true,
      approved: parsed.data.transactionStatus === "Approved",
      amountCents: parsed.data.amount,
      authorizationCode: parsed.data.authorizationCode ?? null,
    };
  } catch {
    return {
      ok: false,
      message:
        "Error de red al confirmar la transacción con PayPhone Ecuador.",
    };
  }
}
