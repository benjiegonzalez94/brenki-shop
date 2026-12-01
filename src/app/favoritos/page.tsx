import type { Metadata } from "next";
import Link from "next/link";
import { FavoritesCollection } from "@/components/store/favorites-collection";

export const metadata: Metadata = {
  title: "Mis Favoritos",
  description:
    "Prendas oversize guardadas en tu lista de favoritos de Brenki Shop.",
  robots: { index: false, follow: false },
};

/**
 * Página híbrida `/favoritos` accesible tanto para invitados como para usuarios con cuenta.
 */
export default function FavoritesPage() {
  return (
    <div className="bg-bg-primary pb-16 sm:pb-24">
      <section
        aria-labelledby="favorites-page-heading"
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
                Favoritos
              </li>
            </ol>
          </nav>

          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
            SELECCIÓN GUARDADA · BRENKI SHOP
          </p>
          <h1
            id="favorites-page-heading"
            className="mt-1 font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
          >
            Mis Prendas Favoritas
          </h1>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <FavoritesCollection syncNextPath="/cuenta/favoritos" />
      </div>
    </div>
  );
}
