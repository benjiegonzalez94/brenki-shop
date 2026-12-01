import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CreditCard, ShieldCheck, Truck } from "lucide-react";
import { BrenkiCareLabel } from "@/components/store/brenki-care-label";
import { ProductDetailSkeleton } from "@/components/store/catalog-skeleton";
import { ProductCard } from "@/components/store/product-card";
import { ProductDetailInteractive } from "@/components/store/product-detail-interactive";
import {
  getProductDetailBySlug,
  getPublicStoreSettings,
  getRelatedProducts,
} from "@/lib/catalog/queries";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { ClothingSize } from "@/types/domain";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Metadatos dinámicos SEO por producto para buscadores y previsualizaciones sociales.
 */
export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductDetailBySlug(slug);

  if (!product) {
    return {
      title: "Prenda no encontrada",
      description:
        "La prenda solicitada no se encuentra disponible en el catálogo actual de Brenki Shop.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const description =
    product.description ??
    `${product.name} — Diseño ${product.brand.name} disponible en Brenki Shop (Manta, Ecuador) con envíos seguros a todo el país.`;

  return {
    title: product.name,
    description,
    openGraph: {
      title: `${product.name} | BRENKI`,
      description,
      images: product.primaryImage
        ? [
            {
              url: product.primaryImage.url,
              alt: product.primaryImage.altText || product.name,
            },
          ]
        : ["/brand/brenki-basics-hero.webp"],
    },
  };
}

/**
 * Componente servidor asíncrono envuelto en `<Suspense>` para consultar el producto,
 * la configuración oficial de tienda y las prendas relacionadas sin bloquear el App Shell.
 */
async function ProductDetailContent({ params }: ProductDetailPageProps) {
  const { slug } = await params;

  const [product, settings] = await Promise.all([
    getProductDetailBySlug(slug),
    getPublicStoreSettings(),
  ]);

  if (!product) {
    notFound();
  }

  const relatedProducts = await getRelatedProducts(
    product.id,
    product.category.id,
    4,
  );

  const defaultCareSize: ClothingSize = product.availableSizes.includes("M")
    ? "M"
    : (product.availableSizes[0] ?? "M");

  const categoryFilterHref = `/tienda?category=${encodeURIComponent(product.category.slug)}`;

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:space-y-16">
      {/* 1. Migas de pan semánticas: Inicio -> Tienda -> Categoría -> Producto */}
      <nav aria-label="Ruta de navegación">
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
          <li>
            <Link
              href={categoryFilterHref}
              className="inline-flex min-h-11 items-center transition-colors hover:text-brand-ocean"
            >
              {product.category.name}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li
            aria-current="page"
            className="font-semibold text-text-primary"
          >
            {product.name}
          </li>
        </ol>
      </nav>

      {/* 2. Panel interactivo de galería, variantes Color x Talla, SKU, WhatsApp y Guía de Tallas */}
      <ProductDetailInteractive
        product={product}
        whatsappEnabled={settings.whatsappEnabled}
        whatsappPhone={settings.whatsapp}
        shippingRates={settings.shippingRatesCents}
        freeShippingThresholdCents={settings.freeShippingThresholdCents}
      />

      {/* 3. Ficha técnica textil (solo si el producto tiene composición o cuidados) + Logística y pagos */}
      <section
        aria-labelledby="technical-specs-heading"
        className="border-t border-bg-dark/15 pt-12 sm:pt-14"
      >
        {(() => {
          const hasCareLabel =
            Boolean(product.composition?.trim()) ||
            product.careInstructions.length > 0;

          return (
            <>
              <div className="mb-8 max-w-2xl space-y-2">
                <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                  {hasCareLabel
                    ? "ESPECIFICACIÓN TEXTIL & LOGÍSTICA ECUADOR"
                    : "LOGÍSTICA & PAGOS ECUADOR"}
                </p>
                <h2
                  id="technical-specs-heading"
                  className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl"
                >
                  {hasCareLabel
                    ? "Etiqueta oficial de cuidado, envíos y métodos de pago"
                    : "Tarifas de envío y métodos de pago"}
                </h2>
              </div>

              <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
                {/* Etiqueta oficial del producto (solo cuando aplica composición/cuidados) */}
                {hasCareLabel && (
                  <div className="space-y-3 lg:col-span-6">
                    <BrenkiCareLabel
                      size={defaultCareSize}
                      availableSizes={product.availableSizes}
                      careInstructions={product.careInstructions}
                      composition={product.composition ?? ""}
                      origin={settings.originBadge || "MADE IN ECUADOR"}
                      tone="light"
                    />
                    <p className="font-mono text-xs leading-relaxed text-text-secondary">
                      Seguir las instrucciones de cuidado conserva el tono, el
                      tejido y la forma original de esta prenda.
                    </p>
                  </div>
                )}

                {/* Resumen de tarifas de envío en Ecuador y métodos de pago */}
                <div
                  className={
                    hasCareLabel
                      ? "space-y-5 lg:col-span-6"
                      : "grid grid-cols-1 gap-5 lg:col-span-12 lg:grid-cols-2"
                  }
                >
            {/* Tarjeta de envíos por zona */}
            <article className="border border-bg-dark/25 bg-bg-surface p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-bg-dark/15 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <Truck
                    className="h-5 w-5 text-brand-ocean"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-lg font-bold tracking-tight text-text-primary">
                    Tarifas de envío en Ecuador
                  </h3>
                </div>
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
                  DESDE {settings.city.toUpperCase()}
                </span>
              </div>

              <dl className="divide-y divide-bg-dark/15 font-mono text-xs sm:text-sm">
                <div className="flex items-center justify-between py-3">
                  <dt className="font-sans text-text-primary">
                    Manta (entrega local)
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {formatUsdFromCents(settings.shippingRatesCents.manta)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="font-sans text-text-primary">
                    Provincia de Manabí
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {formatUsdFromCents(settings.shippingRatesCents.manabi)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="font-sans text-text-primary">
                    Resto del país (Costa, Sierra, Oriente y Galápagos)
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {formatUsdFromCents(settings.shippingRatesCents.national)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 border border-bg-dark/20 bg-bg-editorial/65 px-3.5 py-2.5 font-mono text-xs font-medium text-text-primary">
                Envío nacional GRATIS en pedidos desde{" "}
                <strong>
                  {formatUsdFromCents(settings.freeShippingThresholdCents)}
                </strong>
                .
              </div>
            </article>

            {/* Tarjeta de pagos seguros */}
            <article className="border border-bg-dark/25 bg-bg-surface p-5 sm:p-6">
              <div className="flex items-center gap-2.5 border-b border-bg-dark/15 pb-3.5">
                <CreditCard
                  className="h-5 w-5 text-brand-ocean"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-bold tracking-tight text-text-primary">
                  Pagos seguros en dólares (USD)
                </h3>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="border border-bg-dark/20 bg-bg-primary p-3.5">
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-text-primary">
                    PayPhone Ecuador
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Tarjetas Visa, Mastercard y saldo PayPhone con acreditación
                    segura.
                  </p>
                </div>

                <div className="border border-bg-dark/20 bg-bg-primary p-3.5">
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-text-primary">
                    Transferencia Bancaria
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Transferencia directa en bancos nacionales con validación de
                    comprobante.
                  </p>
                </div>
              </div>

              <p className="mt-3.5 flex items-center gap-2 text-xs text-text-secondary">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-brand-ocean"
                  aria-hidden="true"
                />
                <span>
                  Todos tus pedidos incluyen empaque protegido y guía de
                  rastreo.
                </span>
              </p>
              </article>
                </div>
              </div>
            </>
          );
        })()}
      </section>

      {/* 4. Cuadrícula de productos relacionados cuando existen más prendas */}
      {relatedProducts.length > 0 ? (
        <section
          aria-labelledby="related-products-heading"
          className="border-t border-bg-dark/15 pt-12 sm:pt-14"
        >
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                COMPLETA TU ROTACIÓN
              </p>
              <h2
                id="related-products-heading"
                className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl"
              >
                Prendas relacionadas
              </h2>
            </div>

            <Link
              href={categoryFilterHref}
              className="inline-flex min-h-11 items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-text-primary underline underline-offset-4 transition-colors hover:text-brand-ocean"
            >
              <span>Ver más en {product.category.name}</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((related) => (
              <ProductCard key={related.id} product={related} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * Ruta pública `/producto/[slug]` de Brenki Shop.
 * Mantiene compatibilidad total con `cacheComponents: true` delegando la resolución
 * de `params` y las consultas asíncronas dentro de `<Suspense>`.
 */
export default function ProductDetailPage({ params }: ProductDetailPageProps) {
  return (
    <div className="bg-bg-primary pb-12 sm:pb-20">
      <Suspense fallback={<ProductDetailSkeleton />}>
        <ProductDetailContent params={params} />
      </Suspense>
    </div>
  );
}
