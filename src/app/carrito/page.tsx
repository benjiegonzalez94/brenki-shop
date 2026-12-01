import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CartPageView } from "@/components/store/cart-page-view";
import { getPublicStoreSettings } from "@/lib/catalog/queries";

export const metadata: Metadata = {
  title: "Mi Bolsa de Compras",
  description:
    "Revisa tus prendas oversize seleccionadas, calcula tarifas de envío a Manta, Manabí o el resto del Ecuador y finaliza tu pedido en Brenki Shop.",
  robots: { index: false, follow: false },
};

async function CartDynamicSection() {
  const settings = await getPublicStoreSettings();

  return (
    <CartPageView
      whatsappEnabled={settings.whatsappEnabled}
      whatsappPhone={settings.whatsapp}
      shippingRates={settings.shippingRatesCents}
      freeShippingThresholdCents={settings.freeShippingThresholdCents}
    />
  );
}

/**
 * Página `/carrito` de Brenki Shop.
 * Renderiza el encabezado editorial instantáneo y transmite la configuración tarifaria vigente dentro de `<Suspense>`.
 */
export default function CartPage() {
  return (
    <div className="bg-bg-primary pb-16 sm:pb-24">
      <section
        aria-labelledby="cart-page-heading"
        className="border-b border-bg-dark/15 bg-bg-surface"
      >
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <nav aria-label="Ruta de navegación" className="mb-3">
            <ol className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-text-secondary">
              <li>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-ocean"
                >
                  Inicio
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link
                  href="/tienda"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-ocean"
                >
                  Tienda
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-text-primary">
                Bolsa de compras
              </li>
            </ol>
          </nav>

          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
            BOLSA OFICIAL · ENVÍOS A TODO EL ECUADOR
          </p>
          <h1
            id="cart-page-heading"
            className="mt-1 font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
          >
            Mi Bolsa Brenki
          </h1>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <div
              role="status"
              aria-label="Cargando bolsa de compras"
              className="h-72 border border-bg-dark/20 bg-bg-surface p-6"
            >
              <span className="sr-only">Cargando detalles de envío...</span>
            </div>
          }
        >
          <CartDynamicSection />
        </Suspense>
      </div>
    </div>
  );
}
