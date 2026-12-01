import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import {
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";
import { FavoriteToggleButton } from "@/components/store/favorite-toggle-button";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { CatalogProductSummary } from "@/types/catalog";

export interface ProductCardProps {
  /** Resumen normalizado del producto proveniente del catálogo público. */
  product: CatalogProductSummary;
  /** Precarga la imagen cuando la tarjeta está en la primera fila sobre el pliegue. */
  preloadImage?: boolean;
}

const MAX_VISIBLE_SWATCHES = 7;

/**
 * Tarjeta editorial minimalista de producto para listados (`/tienda`) y vitrinas destacadas.
 * Cumple contraste WCAG 2.1 AA en insignias de estado, precios tabulares y muestras de color.
 */
export function ProductCard({
  product,
  preloadImage = false,
}: ProductCardProps) {
  const displayPriceCents = product.minEffectivePriceCents;
  const hasDiscount =
    product.compareAtPriceCents !== null &&
    product.compareAtPriceCents > product.basePriceCents &&
    product.compareAtPriceCents > displayPriceCents;

  const discountPercentage =
    hasDiscount && product.compareAtPriceCents
      ? Math.max(
          1,
          Math.round(
            ((product.compareAtPriceCents - displayPriceCents) /
              product.compareAtPriceCents) *
              100,
          ),
        )
      : 0;

  const primarySwatchHex = normalizeHexColor(
    product.colors[0]?.colorHex ?? "#D9CDBF",
  );
  const darkInkOnFallback = shouldUseDarkContrastInk(primarySwatchHex);

  const visibleColors = product.colors.slice(0, MAX_VISIBLE_SWATCHES);
  const remainingColorsCount = Math.max(
    0,
    product.colors.length - visibleColors.length,
  );

  const formattedSizes =
    product.availableSizes.length > 0
      ? product.availableSizes
          .map((size) => (size === "UNICA" ? "ÚNICA" : size))
          .join(" · ")
      : "SIN TALLAS DISPONIBLES";

  const productHref = `/producto/${product.slug}`;

  return (
    <article className="group relative flex h-full flex-col border border-bg-dark/15 bg-bg-surface transition-colors hover:border-bg-dark">
      {/* Marco vertical 4:5 con insignias editoriales, botón de favoritos e imagen optimizada */}
      <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-bg-dark/15 bg-bg-editorial/35">
        {/* Insignia superior con jerarquía clara: Agotado > Descuento > Destacado (con margen derecho para no chocar con favoritos) */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex max-w-[calc(100%-4.25rem)] flex-wrap gap-1.5">
          {!product.inStock ? (
            <span className="border border-bg-dark bg-bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-primary">
              AGOTADO
            </span>
          ) : hasDiscount ? (
            <span className="bg-brand-flame px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-bg-dark">
              OFERTA -{discountPercentage}%
            </span>
          ) : product.isFeatured ? (
            <span className="bg-bg-dark px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-text-inverse">
              DESTACADO
            </span>
          ) : null}
        </div>

        {/* Botón independiente de favoritos (fuera de Link para cumplir HTML5 y WCAG 4.1.2) */}
        <FavoriteToggleButton
          productId={product.id}
          productName={product.name}
          className="absolute top-2.5 right-2.5 z-10"
        />

        {/* Enlace visual sobre la imagen excluido del orden de tabulación para evitar doble foco */}
        <Link
          href={productHref}
          tabIndex={-1}
          aria-hidden="true"
          className="block h-full w-full"
        >
          {product.primaryImage ? (
            <>
              <Image
                src={product.primaryImage.url}
                alt={product.primaryImage.altText || product.name}
                fill
                preload={preloadImage}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className={cn(
                  "object-cover transition-transform duration-300 group-hover:scale-[1.03]",
                  product.secondaryImage ? "group-hover:opacity-0" : undefined,
                  !product.inStock ? "opacity-80" : undefined,
                )}
              />
              {product.secondaryImage ? (
                <Image
                  src={product.secondaryImage.url}
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
              ) : null}
            </>
          ) : (
            /* Respaldo cromático editorial cuando el producto aún no tiene fotografía cargada */
            <div
              className="flex h-full w-full flex-col justify-between p-5"
              style={{ backgroundColor: primarySwatchHex }}
            >
              <span
                className={cn(
                  "self-start border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]",
                  darkInkOnFallback
                    ? "border-bg-dark/35 bg-bg-surface/80 text-text-primary"
                    : "border-text-inverse/35 bg-bg-dark/55 text-text-inverse",
                )}
              >
                {product.brand.name}
              </span>

              <div className="flex flex-col items-center justify-center gap-2 text-center">
                <BrandLogo
                  variant="flame"
                  tone={darkInkOnFallback ? "dark" : "light"}
                  decorative
                  sizes="64px"
                  className="h-14 w-auto opacity-90"
                />
                <span
                  className={cn(
                    "font-mono text-[11px] uppercase tracking-[0.18em]",
                    darkInkOnFallback
                      ? "text-text-primary/85"
                      : "text-text-inverse/85",
                  )}
                >
                  MADE IN ECUADOR
                </span>
              </div>

              <span
                className={cn(
                  "border-t pt-2 font-mono text-[10px] uppercase tracking-[0.14em]",
                  darkInkOnFallback
                    ? "border-bg-dark/25 text-text-primary"
                    : "border-text-inverse/25 text-text-inverse",
                )}
              >
                {product.category.name}
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Información técnica, enlace accesible principal, precio, colores y tallas */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
            {product.category.name} · {product.brand.name}
          </p>

          <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-text-primary">
            <Link
              href={productHref}
              className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-brand-ocean focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ocean"
            >
              {product.name}
            </Link>
          </h3>

          {/* Bloque de precios en USD con formato tabular */}
          <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
            {product.minEffectivePriceCents < product.basePriceCents ? (
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-text-secondary">
                Desde
              </span>
            ) : null}

            <span className="font-mono text-base font-semibold text-text-primary">
              {formatUsdFromCents(displayPriceCents)}
            </span>

            {hasDiscount && product.compareAtPriceCents !== null ? (
              <span className="font-mono text-xs text-text-secondary">
                <span className="sr-only">Precio anterior: </span>
                <del>{formatUsdFromCents(product.compareAtPriceCents)}</del>
              </span>
            ) : null}
          </div>
        </div>

        {/* Pie técnico de tarjeta: muestras de color WCAG 1.4.11 y tallas disponibles */}
        <div className="space-y-2.5 border-t border-bg-dark/15 pt-3">
          {visibleColors.length > 0 ? (
            <div className="flex items-center justify-between gap-2">
              <ul
                aria-label={`Colores disponibles (${product.colors.length})`}
                className="flex flex-wrap items-center gap-1.5"
              >
                {visibleColors.map((swatch) => {
                  const safeHex = normalizeHexColor(swatch.colorHex);
                  const isLight = isLightColorSwatch(safeHex);
                  const isOutOfStock = swatch.availableStock <= 0;

                  return (
                    <li
                      key={swatch.colorName}
                      title={
                        isOutOfStock
                          ? `${swatch.colorName} (agotado)`
                          : swatch.colorName
                      }
                      className="relative inline-flex items-center justify-center"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "block h-4 w-4 border",
                          isLight ? "border-bg-dark/50" : "border-bg-dark/25",
                          isOutOfStock ? "opacity-40" : undefined,
                        )}
                        style={{ backgroundColor: safeHex }}
                      />
                      <span className="sr-only">
                        {swatch.colorName}
                        {isOutOfStock ? " (agotado)" : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {remainingColorsCount > 0 ? (
                <span className="font-mono text-[11px] font-medium text-text-secondary">
                  +{remainingColorsCount}
                  <span className="sr-only"> colores más</span>
                </span>
              ) : null}
            </div>
          ) : null}

          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-secondary">
            <span className="sr-only">Tallas disponibles: </span>
            {formattedSizes}
          </p>
        </div>
      </div>
    </article>
  );
}
