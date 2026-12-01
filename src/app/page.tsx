import { Suspense } from "react";
import Image from "next/image";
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

      {/* 1. Hero split editorial */}
      <section
        id="inicio"
        aria-labelledby="hero-heading"
        className="border-b border-bg-dark/15 bg-bg-primary"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          {/* Columna de mensaje editorial y CTAs hacia Tienda e Identidad */}
          <div className="space-y-7 lg:col-span-6">
            <div className="inline-flex items-center gap-2.5 border border-bg-dark/20 bg-bg-surface px-3.5 py-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-brand-ocean"
              />
              <span className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-text-primary">
                BRENKI SHOP · MANTA, ECUADOR
              </span>
            </div>

            <div className="space-y-4">
              <h1
                id="hero-heading"
                className="font-display text-4xl font-bold leading-[1.04] tracking-tight text-text-primary sm:text-5xl lg:text-6xl"
              >
                Moda urbana minimalista desde Manta para todo el Ecuador.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-text-secondary sm:text-lg">
                Prendas esenciales propias y una curaduría en evolución de ropa
                urbana y accesorios. Compra en línea con stock real, pagos
                seguros y envíos a todo el país.
              </p>
            </div>

            {/* CTAs principales de alto contraste (>= 44px de altura táctil) */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/tienda"
                className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold tracking-wide text-text-inverse transition-colors hover:bg-bg-dark-elevated"
              >
                <span>Explorar Tienda</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/#destacados"
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold tracking-wide text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse"
              >
                <span>Ver destacados</span>
              </Link>
            </div>

            {/* Tira de propuesta de valor universal para toda la tienda */}
            <dl className="grid grid-cols-3 border border-bg-dark/20 bg-bg-surface">
              <div className="border-r border-bg-dark/20 px-3.5 py-3 sm:px-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary sm:text-[11px]">
                  Envíos
                </dt>
                <dd className="mt-1 font-display text-sm font-bold text-text-primary sm:text-base">
                  Todo Ecuador
                </dd>
              </div>
              <div className="border-r border-bg-dark/20 px-3.5 py-3 sm:px-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary sm:text-[11px]">
                  Pagos
                </dt>
                <dd className="mt-1 font-display text-sm font-bold text-text-primary sm:text-base">
                  PayPhone / Banco
                </dd>
              </div>
              <div className="px-3.5 py-3 sm:px-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary sm:text-[11px]">
                  Origen
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium text-text-primary sm:text-base">
                  Manta, EC
                </dd>
              </div>
            </dl>
          </div>

          {/* Columna de imagen principal optimizada en marco limpio */}
          <div className="lg:col-span-6">
            <figure className="border border-bg-dark bg-bg-surface">
              <div className="relative overflow-hidden bg-bg-editorial/40">
                <Image
                  src="/products/oversize-pack-hero.webp"
                  alt="Colección actual de Brenki Essentials en colores blanco, beige y negro"
                  width={1200}
                  height={1006}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="h-auto w-full object-cover"
                />
              </div>
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-bg-dark px-4 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-text-primary">
                <span>BRENKI ESSENTIALS · COLECCIÓN ACTUAL</span>
                <span className="text-text-secondary">MANTA · EC</span>
              </figcaption>
            </figure>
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
