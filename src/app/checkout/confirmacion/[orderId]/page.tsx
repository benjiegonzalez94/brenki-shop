import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, ArrowRight } from "lucide-react";
import { getOrderConfirmationAction } from "@/actions/checkout";
import { OrderConfirmationView } from "@/components/checkout/order-confirmation-view";

export const metadata: Metadata = {
  title: "Confirmación de pedido | Brenki Shop",
  description:
    "Resumen oficial de tu pedido confirmado en Brenki Shop Ecuador e instrucciones de pago.",
  robots: {
    index: false,
    follow: false,
  },
};

interface OrderConfirmationPageProps {
  params: Promise<{ orderId: string }>;
}

/**
 * Esqueleto de carga accesible para la confirmación de pedido.
 */
function ConfirmationSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando confirmación de tu pedido"
      className="space-y-6"
    >
      <div className="h-40 border border-bg-dark/20 bg-bg-surface p-6" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-72 border border-bg-dark/20 bg-bg-surface p-6 lg:col-span-7" />
        <div className="h-72 border border-bg-dark/20 bg-bg-surface p-6 lg:col-span-5" />
      </div>
      <span className="sr-only">Cargando detalle oficial de tu orden...</span>
    </div>
  );
}

/**
 * Contenido dinámico de la confirmación envuelto en Suspense (Next.js 16.4 cacheComponents).
 */
async function OrderConfirmationContent({
  params,
}: OrderConfirmationPageProps) {
  const { orderId } = await params;
  const result = await getOrderConfirmationAction(orderId);

  if (!result.ok) {
    return (
      <section
        aria-labelledby="order-not-found-heading"
        className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10"
      >
        <div className="flex h-14 w-14 items-center justify-center border border-brand-flame-text/40 bg-bg-primary text-brand-flame-text">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1
          id="order-not-found-heading"
          className="mt-4 font-display text-2xl font-bold text-text-primary"
        >
          No pudimos mostrar este pedido
        </h1>

        <p className="mt-2 max-w-md text-sm text-text-secondary">
          {result.error.message ||
            "Verifica que hayas iniciado sesión con la cuenta que realizó la compra."}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/cuenta/pedidos"
            className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>Ir a mis pedidos</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/tienda"
            className="inline-flex min-h-12 items-center justify-center border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-primary"
          >
            Volver a la tienda
          </Link>
        </div>
      </section>
    );
  }

  return <OrderConfirmationView data={result.data} />;
}

/**
 * Página oficial de confirmación de pedido (`/checkout/confirmacion/[orderId]`).
 */
export default function OrderConfirmationPage({
  params,
}: OrderConfirmationPageProps) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Suspense fallback={<ConfirmationSkeleton />}>
        <OrderConfirmationContent params={params} />
      </Suspense>
    </main>
  );
}
