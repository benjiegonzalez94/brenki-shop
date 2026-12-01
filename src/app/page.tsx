import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CampaignCarousel } from "@/components/store/campaign-carousel";
import { FeaturedProductsSkeleton } from "@/components/store/catalog-skeleton";
import { ProductCard } from "@/components/store/product-card";
import { getFeaturedProducts } from "@/lib/catalog/queries";

/**
 * Subcomponente servidor envuelto en `<Suspense>` que consulta los productos destacados
 * en tiempo real desde Supabase sin bloquear la prerenderización del App Shell de inicio.
 */
async function FeaturedStoreProducts() {
  const featuredProducts = await getFeaturedProducts(4);

  if (featuredProducts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-between gap-4 border border-bg-dark/20 bg-bg-primary p-6 text-center sm:flex-row sm:p-8 sm:text-left">
        <div className="space-y-1">
          <p className="font-display text-lg font-bold text-text-primary">
            Catálogo oficial Brenki Shop activo
          </p>
          <p className="text-sm text-text-secondary">
            Explora todas las tallas y colores disponibles directamente en
            nuestra tienda en línea.
          </p>
        </div>
        <Link
          href="/tienda"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 bg-bg-dark px-6 py-2.5 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
        >
          <span>Ir al catálogo</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {featuredProducts.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

/**
 * Página de portada editorial minimalista de Brenki Shop.
 * Articula el carrusel de campañas, el Hero general de la tienda
 * y la vitrina de Destacados en vivo desde Supabase.
 */
export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* 0. Carrusel editorial oficial de campañas Brenki Essentials (3 cortes) */}
      <CampaignCarousel />

      {/* 1. Banda editorial compacta (optimizada para móvil y acceso rápido al catálogo) */}
      <section
        id="inicio"
        aria-labelledby="hero-heading"
        className="border-b border-bg-dark/15 bg-bg-primary"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-12">
          {/* Mensaje principal compacto */}
          <div className="space-y-3 lg:col-span-7">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-ocean">
              BRENKI SHOP · MANTA, ECUADOR
            </p>
            <h1
              id="hero-heading"
              className="font-display text-2xl font-bold leading-tight tracking-tight text-text-primary sm:text-4xl"
            >
              Moda urbana minimalista con envíos a todo el Ecuador.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
              Prendas esenciales y moda urbana con stock real y pagos seguros
              desde Manta.
            </p>
          </div>

          {/* CTAs y resumen rápido de compra */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/tienda"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 bg-bg-dark px-6 py-2.5 text-sm font-semibold tracking-wide text-text-inverse transition-colors hover:bg-bg-dark-elevated sm:flex-none"
              >
                <span>Explorar Tienda</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/#destacados"
                className="inline-flex min-h-11 flex-1 items-center justify-center border border-bg-dark bg-bg-surface px-5 py-2.5 text-sm font-semibold tracking-wide text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse sm:flex-none"
              >
                <span>Ver destacados</span>
              </Link>
            </div>

            <dl className="grid grid-cols-3 border border-bg-dark/20 bg-bg-surface">
              <div className="border-r border-bg-dark/20 px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-secondary">
                  Envíos
                </dt>
                <dd className="mt-0.5 font-display text-xs font-bold text-text-primary sm:text-sm">
                  Todo Ecuador
                </dd>
              </div>
              <div className="border-r border-bg-dark/20 px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-secondary">
                  Pagos
                </dt>
                <dd className="mt-0.5 font-display text-xs font-bold text-text-primary sm:text-sm">
                  Banco / PayPhone
                </dd>
              </div>
              <div className="px-3 py-2">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-secondary">
                  Origen
                </dt>
                <dd className="mt-0.5 font-mono text-xs font-medium text-text-primary sm:text-sm">
                  Manta, EC
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* 2. Sección Destacados en Tienda conectada al catálogo real de Supabase */}
      <section
        id="destacados"
        aria-labelledby="featured-store-heading"
        className="border-b border-bg-dark/15 bg-bg-surface py-16 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                01 / CATÁLOGO EN VIVO
              </p>
              <h2
                id="featured-store-heading"
                className="font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
              >
                Destacados en Tienda
              </h2>
            </div>

            <Link
              href="/tienda"
              className="inline-flex min-h-11 items-center gap-2 self-start border border-bg-dark bg-bg-primary px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse md:self-auto"
            >
              <span>Ver todo el catálogo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <Suspense fallback={<FeaturedProductsSkeleton />}>
            <FeaturedStoreProducts />
          </Suspense>
        </div>
      </section>
    </div>
  );
}
