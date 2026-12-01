import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountNav } from "@/components/account/account-nav";

export const metadata: Metadata = {
  title: "Mi Cuenta",
  description:
    "Panel personal de cliente en Brenki Shop: perfil, libreta de direcciones en Ecuador, historial de pedidos y favoritos sincronizados.",
  robots: { index: false, follow: false },
};

export interface AccountLayoutProps {
  children: ReactNode;
}

/**
 * Layout síncrono del panel privado `/cuenta`.
 * Mantiene el encabezado y la barra de pestañas en el App Shell instantáneo
 * mientras cada subruta transmite sus datos autenticados dentro de `<Suspense>`.
 */
export default function AccountLayout({ children }: AccountLayoutProps) {
  return (
    <div className="bg-bg-primary pb-16 sm:pb-24">
      <section
        aria-labelledby="account-portal-heading"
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
              <li aria-current="page" className="font-semibold text-text-primary">
                Mi Cuenta
              </li>
            </ol>
          </nav>

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                ESPACIO CLIENTE · BRENKI SHOP ECUADOR
              </p>
              <h1
                id="account-portal-heading"
                className="mt-1 font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
              >
                Mi Cuenta Brenki
              </h1>
            </div>

            <Link
              href="/tienda"
              className="inline-flex min-h-11 items-center font-mono text-xs font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
            >
              Ir al catálogo de prendas →
            </Link>
          </div>

          <AccountNav />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  );
}
