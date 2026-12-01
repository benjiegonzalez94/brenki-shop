import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getPublicEnv, getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { confirmPayPhonePayment } from "@/lib/payments/payphone";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

const uuidSchema = z.uuid();

/**
 * Construye una redirección segura hacia la página de confirmación del pedido o `/cuenta/pedidos`.
 */
function buildRedirectResponse(
  request: NextRequest,
  orderId: string | null,
  queryParam: "paid=1" | "payment_error=1",
): NextResponse {
  const origin = request.nextUrl.origin;
  const targetPath = orderId
    ? `/checkout/confirmacion/${encodeURIComponent(orderId)}?${queryParam}`
    : `/cuenta/pedidos?${queryParam}`;

  return NextResponse.redirect(new URL(targetPath, origin));
}

/**
 * Crea un cliente servidor con privilegios `service_role` exclusivamente para conciliar
 * el estado financiero del pedido tras verificación autoritativa con PayPhone V2.
 */
function createServiceRoleClient() {
  const { NEXT_PUBLIC_SUPABASE_URL } = getPublicEnv();
  const { SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  return createSupabaseAdminClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}

/**
 * Route Handler de retorno desde la pasarela hospedada PayPhone Ecuador.
 * Verifica la transacción directamente contra `/api/button/V2/Confirm`, concilia
 * `order_number === clientTransactionId` y `amountCents === order.total_cents`,
 * y actualiza el pedido de forma idempotente antes de redirigir al cliente.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const searchParams = request.nextUrl.searchParams;
  const rawOrderId = searchParams.get("orderId")?.trim() ?? "";
  const parsedOrderId = uuidSchema.safeParse(rawOrderId);
  const safeOrderId = parsedOrderId.success ? parsedOrderId.data : null;

  const rawTransactionId = searchParams.get("id")?.trim() ?? "";
  const clientTransactionId =
    searchParams.get("clientTransactionId")?.trim() ?? "";

  const parsedTransactionId = Number.parseInt(rawTransactionId, 10);

  if (
    !safeOrderId ||
    !Number.isSafeInteger(parsedTransactionId) ||
    parsedTransactionId <= 0 ||
    clientTransactionId.length === 0 ||
    !isSupabaseConfigured()
  ) {
    return buildRedirectResponse(request, safeOrderId, "payment_error=1");
  }

  try {
    // 1. Confirma la transacción de forma autoritativa con el servidor de PayPhone Ecuador.
    const confirmation = await confirmPayPhonePayment({
      id: parsedTransactionId,
      clientTransactionId,
    });

    if (!confirmation.ok || !confirmation.approved) {
      return buildRedirectResponse(request, safeOrderId, "payment_error=1");
    }

    // 2. Obtiene la sesión actual (si existe cookie) y consulta el pedido con cliente servidor.
    const sessionClient = await createClient();
    const {
      data: { user },
    } = await sessionClient.auth.getUser();

    const adminClient = createServiceRoleClient();
    const { data: order, error: orderError } = await adminClient
      .from("orders")
      .select(
        "id, user_id, order_number, total_cents, status, payment_status, payment_method",
      )
      .eq("id", safeOrderId)
      .maybeSingle();

    if (orderError || !order) {
      return buildRedirectResponse(request, safeOrderId, "payment_error=1");
    }

    // 3. Verifica propiedad o coincidencia exacta de `order_number` y monto cobrado en centavos.
    const belongsToSessionUser = user !== null && order.user_id === user.id;
    const matchesClientTx = order.order_number === clientTransactionId;
    const matchesAmount = confirmation.amountCents === order.total_cents;

    if (
      !matchesClientTx ||
      !matchesAmount ||
      (user !== null && !belongsToSessionUser)
    ) {
      return buildRedirectResponse(request, safeOrderId, "payment_error=1");
    }

    // 4. Actualización idempotente: si ya estaba pagado, redirige con éxito sin sobrescribir estados posteriores.
    if (order.payment_status === "approved" || order.status === "paid") {
      return buildRedirectResponse(request, safeOrderId, "paid=1");
    }

    const { error: updateError } = await adminClient
      .from("orders")
      .update({
        status: "paid",
        payment_status: "approved",
        payment_reference:
          confirmation.authorizationCode ?? String(parsedTransactionId),
      })
      .eq("id", safeOrderId)
      .in("status", ["pending_payment", "awaiting_verification"]);

    if (updateError) {
      return buildRedirectResponse(request, safeOrderId, "payment_error=1");
    }

    return buildRedirectResponse(request, safeOrderId, "paid=1");
  } catch {
    return buildRedirectResponse(request, safeOrderId, "payment_error=1");
  }
}
