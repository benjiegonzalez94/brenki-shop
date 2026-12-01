"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  LogIn,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { BrandLogo } from "@/components/shared/brand-logo";
import {
  buildCartWhatsAppOrderUrl,
  formatClothingSizeLabel,
} from "@/components/store/cart-whatsapp";
import {
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { PublicStoreSettings } from "@/types/catalog";
import type { ShippingZone } from "@/types/domain";

export interface CartPageViewProps {
  /** Indica si la comunicación y pedidos por WhatsApp están habilitados en la tienda. */
  whatsappEnabled: boolean;
  /** Teléfono oficial de WhatsApp Ecuador desde `store_settings`. */
  whatsappPhone: string;
  /** Tarifas por zona geográfica en centavos USD. */
  shippingRates: PublicStoreSettings["shippingRatesCents"];
  /** Umbral de envío gratis configurado en centavos USD. */
  freeShippingThresholdCents: number;
}

interface ShippingZoneOption {
  zone: ShippingZone;
  title: string;
  subtitle: string;
}

const SHIPPING_ZONE_OPTIONS: readonly ShippingZoneOption[] = [
  {
    zone: "manta",
    title: "Manta (Entrega local)",
    subtitle: "Coordinación directa en la ciudad de Manta",
  },
  {
    zone: "manabi",
    title: "Provincia de Manabí",
    subtitle: "Portoviejo, Montecristi, Jaramijó, Chone y cantones",
  },
  {
    zone: "national",
    title: "Resto del Ecuador",
    subtitle: "Envío nacional asegurado por Servientrega / Courier",
  },
];

/**
 * Vista interactiva completa de `/carrito`.
 * Permite ajustar cantidades, estimar tarifas de envío por zona en Ecuador,
 * sincronizar bolsa iniciando sesión y enviar pedido desglosado por WhatsApp.
 */
export function CartPageView({
  whatsappEnabled,
  whatsappPhone,
  shippingRates,
  freeShippingThresholdCents,
}: CartPageViewProps) {
  const {
    user,
    isLoadingSession,
    cart,
    isMutatingCart,
    cartErrorMessage,
    setItemQuantity,
    removeFromCart,
    clearCart,
  } = useShopSession();

  const [selectedZone, setSelectedZone] = useState<ShippingZone>("manta");
  const [confirmingClear, setConfirmingClear] = useState(false);

  const effectiveThreshold =
    cart.freeShippingThresholdCents > 0
      ? cart.freeShippingThresholdCents
      : freeShippingThresholdCents;

  const qualifiesForFreeShipping =
    effectiveThreshold > 0 && cart.subtotalCents >= effectiveThreshold;

  const remainingForFreeShippingCents = Math.max(
    0,
    effectiveThreshold - cart.subtotalCents,
  );

  const progressPercentage = Math.min(
    100,
    Math.round((cart.subtotalCents / Math.max(1, effectiveThreshold)) * 100),
  );

  const baseZoneRateCents = shippingRates[selectedZone];
  const estimatedShippingCents =
    cart.items.length === 0
      ? 0
      : qualifiesForFreeShipping
        ? 0
        : baseZoneRateCents;

  const autoDiscountCents = cart.autoDiscountCents ?? 0;
  const netSubtotalCents = Math.max(0, cart.subtotalCents - autoDiscountCents);
  const estimatedTotalCents = netSubtotalCents + estimatedShippingCents;

  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const whatsappOrderHref = showWhatsApp
    ? buildCartWhatsAppOrderUrl({
        cart,
        phone: normalizedWhatsappPhone,
        shippingZone: selectedZone,
        shippingCents: estimatedShippingCents,
      })
    : null;

  if (isLoadingSession && cart.items.length === 0) {
    return (
      <div
        role="status"
        aria-label="Cargando tu bolsa de compras"
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        <div className="space-y-4 border border-bg-dark/20 bg-bg-surface p-6 lg:col-span-8">
          <div className="h-5 w-48 bg-bg-editorial/60" />
          <div className="h-28 w-full bg-bg-primary" />
          <div className="h-28 w-full bg-bg-primary" />
        </div>
        <div className="h-80 border border-bg-dark/20 bg-bg-surface p-6 lg:col-span-4" />
        <span className="sr-only">Verificando inventario de tu bolsa...</span>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <section
        aria-labelledby="empty-cart-heading"
        className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10 sm:py-20"
      >
        <div className="flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-primary">
          <ShoppingBag
            className="h-7 w-7 text-text-primary"
            aria-hidden="true"
          />
        </div>

        <h2
          id="empty-cart-heading"
          className="mt-5 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl"
        >
          Tu bolsa de compras está vacía
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary sm:text-base">
          Aún no has agregado prendas oversize a tu bolsa. Explora nuestros
          colores esenciales y ediciones hechas en Manta, Ecuador.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/tienda"
            className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>Explorar catálogo en Tienda</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          {!user ? (
            <Link
              href="/login?next=/carrito"
              className="inline-flex min-h-12 items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-primary"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar sesión</span>
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Columna izquierda: Barra de envío gratis + Lista detallada de prendas */}
      <div className="space-y-6 lg:col-span-7 xl:col-span-8">
        {/* Progreso hacia envío gratis */}
        <div className="border border-bg-dark bg-bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2.5 text-sm text-text-primary">
            <Truck
              className="h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
            <span>
              {qualifiesForFreeShipping ? (
                <strong>
                  ¡Felicidades! Tienes envío GRATIS a cualquier provincia del
                  Ecuador.
                </strong>
              ) : (
                <>
                  Te faltan{" "}
                  <strong className="font-mono font-bold">
                    {formatUsdFromCents(remainingForFreeShippingCents)}
                  </strong>{" "}
                  para desbloquear{" "}
                  <strong>envío gratis en todo el Ecuador</strong> (desde{" "}
                  {formatUsdFromCents(effectiveThreshold)}).
                </>
              )}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Progreso hacia envío gratis en Ecuador"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercentage}
            className="mt-3 h-2.5 w-full overflow-hidden border border-bg-dark/25 bg-bg-primary"
          >
            <div
              className={cn(
                "h-full transition-all duration-300",
                qualifiesForFreeShipping ? "bg-bg-dark" : "bg-brand-ocean",
              )}
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

        {/* Región permanente aria-live para errores de stock o avisos */}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={cn(cartErrorMessage ? "block" : "sr-only")}
        >
          {cartErrorMessage ? (
            <div className="flex items-start gap-2.5 border border-brand-flame-text/45 bg-bg-surface p-4 text-sm font-medium text-brand-flame-text">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{cartErrorMessage}</span>
            </div>
          ) : null}
        </div>

        {/* Lista de prendas */}
        <section
          aria-labelledby="cart-items-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
            <h2
              id="cart-items-heading"
              className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
            >
              PRENDAS SELECCIONADAS ({cart.totalQuantity})
            </h2>

            {!confirmingClear ? (
              <button
                type="button"
                disabled={isMutatingCart}
                onClick={() => setConfirmingClear(true)}
                className="inline-flex min-h-11 items-center px-2 font-mono text-xs font-medium text-text-secondary underline underline-offset-4 transition-colors hover:text-brand-flame-text disabled:opacity-50"
              >
                Vaciar bolsa
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-text-primary">
                  ¿Vaciar todo?
                </span>
                <button
                  type="button"
                  disabled={isMutatingCart}
                  onClick={() => {
                    setConfirmingClear(false);
                    void clearCart();
                  }}
                  className="inline-flex min-h-11 items-center border border-brand-flame-text bg-bg-surface px-3 font-mono text-xs font-semibold text-brand-flame-text hover:bg-bg-primary"
                >
                  Sí, vaciar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  className="inline-flex min-h-11 items-center border border-bg-dark/30 bg-bg-surface px-3 font-mono text-xs font-medium text-text-primary hover:bg-bg-primary"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <ul className="divide-y divide-bg-dark/15 p-4 sm:p-6">
            {cart.items.map((item) => {
              const safeHex = normalizeHexColor(item.colorHex);
              const isLightSwatch = isLightColorSwatch(safeHex);
              const darkInkFallback = shouldUseDarkContrastInk(safeHex);
              const sizeLabel = formatClothingSizeLabel(item.size);
              const maxAllowed = Math.min(10, Math.max(1, item.stockQuantity));
              const isLowStock =
                item.isAvailable && item.stockQuantity <= item.lowStockThreshold;

              return (
                <li
                  key={item.variantId}
                  className="py-5 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {/* Miniatura 4:5 */}
                    <Link
                      href={`/producto/${item.productSlug}`}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="relative aspect-[4/5] w-24 shrink-0 overflow-hidden border border-bg-dark/20 bg-bg-editorial/35 sm:w-28"
                    >
                      {item.imageUrl ? (
                        <Image
                          src={item.imageUrl}
                          alt={item.imageAlt || item.productName}
                          fill
                          sizes="112px"
                          className="object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center p-3"
                          style={{ backgroundColor: safeHex }}
                        >
                          <BrandLogo
                            variant="flame"
                            tone={darkInkFallback ? "dark" : "light"}
                            decorative
                            sizes="40px"
                            className="h-9 w-auto opacity-90"
                          />
                        </div>
                      )}
                    </Link>

                    {/* Detalle técnico y controles */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                        <div className="space-y-1.5">
                          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
                            {item.brandName} · SKU {item.sku}
                          </p>
                          <h3 className="font-display text-lg font-bold leading-snug text-text-primary">
                            <Link
                              href={`/producto/${item.productSlug}`}
                              className="transition-colors hover:text-brand-ocean"
                            >
                              {item.productName}
                            </Link>
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-text-secondary">
                            <span className="inline-flex items-center gap-1.5 text-text-primary">
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "inline-block h-3.5 w-3.5 border",
                                  isLightSwatch
                                    ? "border-bg-dark/55"
                                    : "border-bg-dark/25",
                                )}
                                style={{ backgroundColor: safeHex }}
                              />
                              <span>{item.colorName}</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Talla {sizeLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatUsdFromCents(item.unitPriceCents)} c/u
                            </span>
                          </div>

                          {!item.isAvailable ? (
                            <p className="font-mono text-xs font-semibold text-brand-flame-text">
                              Esta variante se agotó temporalmente.
                            </p>
                          ) : isLowStock ? (
                            <p className="font-mono text-xs font-medium text-brand-flame-text">
                              ¡Últimas {item.stockQuantity} unidades en stock!
                            </p>
                          ) : null}
                        </div>

                        <div className="text-left font-mono sm:text-right">
                          <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
                            Total línea
                          </span>
                          <span className="text-lg font-bold text-text-primary">
                            {formatUsdFromCents(item.lineTotalCents)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-bg-dark/10 pt-3">
                        <div
                          role="group"
                          aria-label={`Cantidad para ${item.productName}`}
                          className="inline-flex items-center border border-bg-dark/30 bg-bg-surface"
                        >
                          <button
                            type="button"
                            disabled={isMutatingCart}
                            onClick={() =>
                              void setItemQuantity(
                                item.variantId,
                                item.quantity - 1,
                              )
                            }
                            aria-label={`Disminuir cantidad de ${item.productName}`}
                            className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <span className="inline-flex h-11 min-w-11 items-center justify-center border-x border-bg-dark/20 px-3 font-mono text-sm font-semibold text-text-primary">
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            disabled={
                              isMutatingCart ||
                              !item.isAvailable ||
                              item.quantity >= maxAllowed
                            }
                            onClick={() =>
                              void setItemQuantity(
                                item.variantId,
                                item.quantity + 1,
                              )
                            }
                            aria-label={`Aumentar cantidad de ${item.productName}`}
                            className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isMutatingCart}
                          onClick={() => void removeFromCart(item.variantId)}
                          aria-label={`Quitar ${item.productName} talla ${sizeLabel} de la bolsa`}
                          className="inline-flex min-h-11 items-center gap-1.5 border border-transparent px-3 font-mono text-xs font-medium text-text-secondary transition-colors hover:border-brand-flame-text/35 hover:bg-bg-primary hover:text-brand-flame-text disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Columna derecha: Selector estimativo de zona de envío + Resumen total USD */}
      <aside
        aria-labelledby="cart-summary-heading"
        className="space-y-5 border border-bg-dark bg-bg-surface p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4"
      >
        <div className="border-b border-bg-dark/15 pb-4">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-ocean">
            RESUMEN DE COMPRA · USD
          </p>
          <h2
            id="cart-summary-heading"
            className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary"
          >
            Total estimado
          </h2>
        </div>

        {/* Selector accesible de zona tarifaria de envío en Ecuador */}
        <fieldset className="space-y-2.5">
          <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-text-primary">
            Zona de entrega en Ecuador
          </legend>

          <div className="space-y-2">
            {SHIPPING_ZONE_OPTIONS.map((option) => {
              const isSelected = selectedZone === option.zone;
              const optionRateCents = qualifiesForFreeShipping
                ? 0
                : shippingRates[option.zone];

              return (
                <label
                  key={option.zone}
                  htmlFor={`shipping-zone-${option.zone}`}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-start justify-between gap-3 border p-3 transition-colors",
                    isSelected
                      ? "border-brand-ocean bg-bg-primary"
                      : "border-bg-dark/20 bg-bg-surface hover:border-bg-dark/50",
                  )}
                >
                  <span className="flex items-start gap-2.5">
                    <input
                      id={`shipping-zone-${option.zone}`}
                      type="radio"
                      name="shippingZone"
                      value={option.zone}
                      checked={isSelected}
                      onChange={() => setSelectedZone(option.zone)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-brand-ocean"
                    />
                    <span>
                      <span className="block text-xs font-semibold text-text-primary sm:text-sm">
                        {option.title}
                      </span>
                      <span className="block text-[11px] text-text-secondary">
                        {option.subtitle}
                      </span>
                    </span>
                  </span>

                  <span className="shrink-0 font-mono text-xs font-bold text-text-primary">
                    {optionRateCents === 0
                      ? "GRATIS"
                      : formatUsdFromCents(optionRateCents)}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Desglose financiero exacto en dólares USD */}
        <dl className="space-y-2.5 border-y border-bg-dark/15 py-4 font-mono text-sm">
          <div className="flex items-center justify-between text-text-secondary">
            <dt>
              Subtotal ({cart.totalQuantity}{" "}
              {cart.totalQuantity === 1 ? "prenda" : "prendas"})
            </dt>
            <dd className="font-semibold text-text-primary">
              {formatUsdFromCents(cart.subtotalCents)}
            </dd>
          </div>

          {autoDiscountCents > 0 ? (
            <div className="flex items-center justify-between font-semibold text-brand-ocean">
              <dt>{cart.autoPromoLabel ?? "Descuento pack"}</dt>
              <dd>-{formatUsdFromCents(autoDiscountCents)}</dd>
            </div>
          ) : null}

          <div className="flex items-center justify-between text-text-secondary">
            <dt>Envío estimado</dt>
            <dd className="font-semibold text-text-primary">
              {estimatedShippingCents === 0
                ? "GRATIS"
                : formatUsdFromCents(estimatedShippingCents)}
            </dd>
          </div>

          <div className="flex items-baseline justify-between border-t border-bg-dark/15 pt-3 text-base font-bold text-text-primary">
            <dt className="font-sans">Total estimado (USD)</dt>
            <dd className="text-xl">{formatUsdFromCents(estimatedTotalCents)}</dd>
          </div>
        </dl>

        {/* Invitación para guardar bolsa si compra como invitado */}
        {!user ? (
          <div className="space-y-2.5 border border-bg-dark/20 bg-bg-editorial/45 p-3.5">
            <p className="text-xs leading-relaxed text-text-primary">
              <strong>¿Compras sin cuenta?</strong> Inicia sesión para guardar tu
              bolsa en la nube y elegir tus direcciones guardadas en Ecuador.
            </p>
            <Link
              href="/login?next=/carrito"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-primary"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar sesión y sincronizar bolsa</span>
            </Link>
          </div>
        ) : null}

        {/* CTA primario hacia /checkout y opción secundaria rápida por WhatsApp */}
        <div className="space-y-2.5">
          <Link
            href="/checkout"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-5 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>
              Ir a finalizar compra · {formatUsdFromCents(estimatedTotalCents)}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>

          {showWhatsApp && whatsappOrderHref ? (
            <a
              href={whatsappOrderHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-editorial/45"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pedido rápido por WhatsApp</span>
            </a>
          ) : null}

          <Link
            href="/tienda"
            className="inline-flex min-h-11 w-full items-center justify-center border border-bg-dark/30 bg-bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
          >
            Seguir explorando prendas
          </Link>
        </div>

        <p className="font-mono text-[11px] leading-relaxed text-text-secondary">
          Aceptamos transferencia bancaria nacional (Banco Pichincha / Guayaquil)
          y pagos con tarjeta desde Manta para todo el Ecuador.
        </p>
      </aside>
    </div>
  );
}
