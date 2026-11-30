import Link from "next/link";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";

/**
 * Vista 404 editorial minimalista para slugs de producto inexistentes o inactivos.
 */
export default function ProductNotFoundPage() {
  return (
    <section
      aria-labelledby="product-not-found-heading"
      className="mx-auto flex max-w-3xl flex-col items-center px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8"
    >
      <div className="w-full border border-bg-dark bg-bg-surface p-8 sm:p-12">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-editorial/55">
          <BrandLogo
            variant="flame"
            tone="dark"
            decorative
            sizes="40px"
            className="h-9 w-auto"
          />
        </div>

        <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-brand-ocean">
          ERROR 404 · PRENDA NO ENCONTRADA
        </p>

        <h1
          id="product-not-found-heading"
          className="mt-3 font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
        >
          Esta prenda ya no está disponible o el enlace cambió.
        </h1>

        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-text-secondary sm:text-base">
          Es posible que pertenezca a una cápsula agotada o que la dirección web
          tenga algún error de escritura. Explora las prendas activas en nuestra
          tienda oficial.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/tienda"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated sm:w-auto"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Ir a la Tienda Brenki</span>
          </Link>

          <Link
            href="/"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-primary sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver al inicio</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
