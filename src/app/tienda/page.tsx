import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw, Sparkles } from "lucide-react";
import { CatalogFilters } from "@/components/store/catalog-filters";
import { CatalogGridSkeleton } from "@/components/store/catalog-skeleton";
import { ProductCard } from "@/components/store/product-card";
import { getCatalogSearchResults } from "@/lib/catalog/queries";

export const metadata: Metadata = {
  title: "Tienda",
  description:
    "Explora el catálogo oficial de Brenki Shop: camisetas oversize con cuello reforzado, ropa urbana minimalista y accesorios desde Manta con envíos a todo el Ecuador.",
};

interface StoreCatalogPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Sección dinámica del catálogo envuelta en `<Suspense>` para cumplir
 * con `cacheComponents: true` en Next.js 16.4 sin bloquear el App Shell estático.
 */
async function CatalogResultsSection({ searchParams }: StoreCatalogPageProps) {
  const rawParams = await searchParams;
  const result = await getCatalogSearchResults(rawParams);

  return (
    <CatalogFilters
      facets={result.facets}
      appliedFilters={result.appliedFilters}
      totalCount={result.totalCount}
    >
      {result.products.length > 0 ? (
        <section aria-labelledby="catalog-results-heading">
          <h2 id="catalog-results-heading" className="sr-only">
            Prendas disponibles en el catálogo
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {result.products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                preloadImage={index < 3}
              />
            ))}
          </div>
        </section>
      ) : (
        /* Estado vacío editorial minimalista cuando los filtros no arrojan coincidencias */
        <section
          aria-labelledby="empty-catalog-heading"
          className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10 sm:py-20"
        >
          <span className="inline-flex items-center gap-2 border border-bg-dark/25 bg-bg-editorial/60 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SIN COINCIDENCIAS EXACTAS</span>
          </span>

          <h2
            id="empty-catalog-heading"
            className="mt-4 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl"
          >
            No encontramos prendas con esa combinación de filtros.
          </h2>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary sm:text-base">
            Prueba quitando alguno de los filtros de talla, color o rango de
            precio para explorar todas las prendas disponibles en Brenki Shop.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/tienda"
              className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Limpiar filtros y ver todo</span>
            </Link>

            <Link
              href="/"
              className="inline-flex min-h-12 items-center justify-center border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-primary"
            >
              Volver al inicio
            </Link>
          </div>
        </section>
      )}
    </CatalogFilters>
  );
}

/**
 * Página pública `/tienda` del catálogo oficial de Brenki Shop.
 * Renderiza el encabezado editorial instantáneo en el App Shell y transmite
 * los resultados filtrados desde Supabase dentro de una frontera `<Suspense>`.
 */
export default function StoreCatalogPage({
  searchParams,
}: StoreCatalogPageProps) {
  return (
    <div className="bg-bg-primary pb-16 sm:pb-24">
      {/* Encabezado editorial prerenderizado instantáneamente */}
      <section
        aria-labelledby="store-catalog-heading"
        className="border-b border-bg-dark/15 bg-bg-surface"
      >
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <nav aria-label="Ruta de navegación" className="mb-4">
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
                Tienda
              </li>
            </ol>
          </nav>

          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                CATÁLOGO OFICIAL · MADE IN ECUADOR
              </p>
              <h1
                id="store-catalog-heading"
                className="font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl lg:text-5xl"
              >
                Tienda Brenki
              </h1>
            </div>

            <p className="max-w-md text-sm leading-relaxed text-text-secondary sm:text-base">
              Prendas oversize estructuradas con cuello reforzado y mezcla 80/20
              algodón-poliéster. Envíos seguros desde Manta a todo el Ecuador.
            </p>
          </div>
        </div>
      </section>

      {/* Contenedor dinámico de filtros y resultados en streaming */}
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <Suspense fallback={<CatalogGridSkeleton />}>
          <CatalogResultsSection searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
