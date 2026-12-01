import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { getCheckoutContextAction } from "@/actions/checkout";
import { CheckoutFlow } from "@/components/checkout/checkout-flow";

export const metadata: Metadata = {
  title: "Finalizar compra | Brenki Shop",
  description:
    "Completa tu pedido de ropa oversize Brenki Shop con envío a todo el Ecuador y pago seguro en USD.",
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Esqueleto de carga accesible mientras se resuelve el contexto de checkout en servidor.
 */
function CheckoutPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Preparando tu proceso de compra"
      className="grid grid-cols-1 gap-8 lg:grid-cols-12"
    >
      <div className="space-y-6 lg:col-span-7 xl:col-span-8">
        <div className="h-72 border border-bg-dark/20 bg-bg-surface p-6" />
        <div className="h-48 border border-bg-dark/20 bg-bg-surface p-6" />
        <div className="h-44 border border-bg-dark/20 bg-bg-surface p-6" />
      </div>
      <div className="h-96 border border-bg-dark/20 bg-bg-surface p-6 lg:col-span-5 xl:col-span-4" />
      <span className="sr-only">
        Cargando tu bolsa y direcciones guardadas...
      </span>
    </div>
  );
}

/**
 * Contenido dinámico del checkout envuelto en Suspense (Next.js 16.4 cacheComponents).
 */
async function CheckoutContent() {
  const result = await getCheckoutContextAction();

  if (!result.ok) {
    // Si no hay sesión activa, redirige al inicio de sesión preservando el destino
    redirect("/login?next=/checkout");
  }

  const context = result.data;

  if (context.cart.items.length === 0) {
    return (
      <section
        aria-labelledby="empty-checkout-heading"
        className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10 sm:py-20"
      >
        <div className="flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-primary">
          <ShoppingBag
            className="h-7 w-7 text-text-primary"
            aria-hidden="true"
          />
        </div>

        <h2
          id="empty-checkout-heading"
          className="mt-5 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl"
        >
          Tu bolsa está vacía
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary sm:text-base">
          Agrega al menos una prenda oversize a tu bolsa antes de pasar por el
          checkout.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/tienda"
            className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>Explorar catálogo en Tienda</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/cuenta/pedidos"
            className="inline-flex min-h-12 items-center justify-center border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-primary"
          >
            Ver mis pedidos
          </Link>
        </div>
      </section>
    );
  }

  return <CheckoutFlow context={context} />;
}

/**
 * Página oficial de finalización de compra (`/checkout`).
 */
export default function CheckoutPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8 border-b border-bg-dark pb-5">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-ocean">
          CHECKOUT SEGURO · MADE IN ECUADOR
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
          Finalizar compra
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Confirma tu dirección de entrega en Ecuador, aplica tu cupón si tienes
          uno y selecciona tu método de pago en USD.
        </p>
      </header>

      <Suspense fallback={<CheckoutPageSkeleton />}>
        <CheckoutContent />
      </Suspense>
    </main>
  );
}
