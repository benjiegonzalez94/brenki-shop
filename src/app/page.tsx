import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  CreditCard,
  MessageCircle,
  Truck,
  UserCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { InstagramIcon } from "@/components/shared/instagram-icon";
import { CampaignCarousel } from "@/components/store/campaign-carousel";
import { FeaturedProductsSkeleton } from "@/components/store/catalog-skeleton";
import { ProductCard } from "@/components/store/product-card";
import {
  getFeaturedProducts,
  getPublicStoreSettings,
} from "@/lib/catalog/queries";
import { buildWhatsAppUrl } from "@/lib/utils/currency";

/** Pilares operativos y de marca que respaldan la experiencia Brenki Shop. */
const BRAND_PILLARS = [
  {
    code: "01",
    title: "Diseño en Manta, Ecuador",
    description:
      "Nacemos frente al Pacífico con una estética limpia y atemporal. Cada prenda lleva el sello Made in Ecuador con control de confección local.",
    icon: Compass,
  },
  {
    code: "02",
    title: "Envíos a todo el Ecuador",
    description:
      "Despachamos desde Manabí hacia Costa, Sierra, Oriente y Galápagos con empaque protegido y número de guía rastreable.",
    icon: Truck,
  },
  {
    code: "03",
    title: "Pagos seguros y flexibles",
    description:
      "Compra con confianza mediante PayPhone o Transferencia Bancaria en Ecuador con confirmación directa y comprobante claro.",
    icon: CreditCard,
  },
  {
    code: "04",
    title: "Compras con perfil y seguimiento",
    description:
      "Una experiencia pensada para escalar: perfil de cliente, historial de pedidos, lista de favoritos y estado en tiempo real.",
    icon: UserCheck,
  },
] as const;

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
 * Articula el carrusel de campañas, el Hero general de la tienda,
 * la vitrina de Destacados en vivo desde Supabase, los pilares de identidad y la visión de marca.
 */
export default async function HomePage() {
  const settings = await getPublicStoreSettings();
  const normalizedWhatsappPhone = settings.whatsapp.trim();
  const showWhatsApp = Boolean(
    settings.whatsappEnabled && normalizedWhatsappPhone,
  );
  const visionWhatsAppUrl = showWhatsApp
    ? buildWhatsAppUrl(
        normalizedWhatsappPhone,
        "Hola Brenki, quiero conocer los próximos drops y disponibilidad",
      )
    : null;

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
                href="/#identidad"
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold tracking-wide text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse"
              >
                <span>Cómo compramos</span>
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

      {/* 3. Sección Identidad & Experiencia (escalable a cualquier línea o marca) */}
      <section
        id="identidad"
        aria-labelledby="identity-heading"
        className="border-b border-bg-dark/15 bg-bg-primary py-16 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
              02 / IDENTIDAD &amp; EXPERIENCIA
            </p>
            <h2
              id="identity-heading"
              className="font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
            >
              Transparencia, origen local y compra segura en cada pedido.
            </h2>
            <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
              Cada producto del catálogo detalla su propia composición, guía de
              medidas y cuidados específicos dentro de su ficha individual.
            </p>
          </div>

          {/* Pilares de marca en cuadrícula editorial de 4 columnas */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BRAND_PILLARS.map((pillar) => {
              const IconComponent = pillar.icon;
              return (
                <article
                  key={pillar.code}
                  className="flex flex-col justify-between gap-4 border border-bg-dark/20 bg-bg-surface p-5 transition-colors hover:border-bg-dark"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium tracking-[0.16em] text-brand-ocean">
                      {pillar.code}
                    </span>
                    <IconComponent
                      className="h-5 w-5 text-text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold tracking-tight text-text-primary">
                      {pillar.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-text-secondary">
                      {pillar.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Banda editorial arena (#D9CDBF) — Visión de tienda y contacto directo */}
      <section
        id="vision"
        aria-labelledby="vision-heading"
        className="bg-bg-editorial py-16 text-text-primary sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 border border-bg-dark bg-bg-editorial p-6 sm:p-10 lg:grid-cols-12 lg:p-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="flex items-center gap-3">
                <BrandLogo
                  variant="round"
                  tone="dark"
                  decorative
                  sizes="40px"
                  className="h-10 w-10"
                />
                <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-text-primary">
                  03 / VISIÓN BRENKI SHOP
                </p>
              </div>

              <h2
                id="vision-heading"
                className="font-display text-3xl font-bold leading-tight tracking-tight text-text-primary sm:text-4xl"
              >
                Esenciales propios hoy. Ropa urbana, marcas y accesorios curados
                mañana.
              </h2>

              <p className="max-w-2xl text-sm leading-relaxed text-bg-dark-elevated sm:text-base">
                Brenki nace con nuestra línea Essentials diseñada en Manta, pero
                construimos esta tienda para evolucionar contigo: próximamente
                sumaremos nuevas cápsulas de ropa, accesorios y piezas
                seleccionadas de marcas afines, todo en un solo lugar.
              </p>
            </div>

            <div className="flex flex-col gap-3 lg:col-span-4">
              {showWhatsApp && visionWhatsAppUrl ? (
                <a
                  href={visionWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Hablar por WhatsApp</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : null}

              <a
                href="https://instagram.com/brenki.ec"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-bg-dark bg-bg-surface/65 px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse"
              >
                <InstagramIcon className="h-4 w-4" />
                <span>Seguir a @brenki.ec</span>
              </a>

              {showWhatsApp ? (
                <p className="text-center font-mono text-[11px] uppercase tracking-[0.14em] text-bg-dark-elevated">
                  WhatsApp oficial: {normalizedWhatsappPhone} · Manta, EC
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
