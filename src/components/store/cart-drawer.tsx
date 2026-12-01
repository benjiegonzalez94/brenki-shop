"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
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

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export interface CartDrawerProps {
  /** Indica si la comunicación y pedidos por WhatsApp están habilitados en la tienda. */
  whatsappEnabled?: boolean;
  /** Número oficial de WhatsApp de la tienda. */
  whatsappPhone?: string;
}

/**
 * Cajón lateral derecho accesible para la bolsa de compras Brenki Shop.
 * Incluye trampa de foco por teclado, cierre con Escape y clic exterior,
 * barra de progreso hacia envío gratis nacional y resumen directo a WhatsApp.
 */
export function CartDrawer({
  whatsappEnabled = false,
  whatsappPhone = "",
}: CartDrawerProps) {
  const {
    cart,
    isCartOpen,
    closeCart,
    isMutatingCart,
    cartErrorMessage,
    clearCartError,
    setItemQuantity,
    removeFromCart,
    user,
  } = useShopSession();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Bloquea el scroll del documento principal y gestiona foco/teclado mientras el drawer está abierto
  useEffect(() => {
    if (!isCartOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Enfoca el botón de cierre al abrir el diálogo modal
    const focusFrame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCart();
        return;
      }

      if (event.key !== "Tab") return;

      const container = dialogRef.current;
      if (!container) return;

      const focusableElements = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);

      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === firstElement || !container.contains(activeElement)) {
          event.preventDefault();
          lastElement.focus();
        }
      } else if (
        activeElement === lastElement ||
        !container.contains(activeElement)
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isCartOpen, closeCart]);

  const thresholdCents = Math.max(1, cart.freeShippingThresholdCents || 6000);
  const progressPercentage = Math.min(
    100,
    Math.round((cart.subtotalCents / thresholdCents) * 100),
  );
  const hasFreeShipping =
    cart.subtotalCents > 0 && cart.remainingForFreeShippingCents <= 0;

  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const whatsappOrderHref = showWhatsApp
    ? buildCartWhatsAppOrderUrl({ cart, phone: normalizedWhatsappPhone })
    : null;

  return (
    <>
      {/* Región aria-live montada permanentemente para anunciar cambios de bolsa */}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {cart.totalQuantity === 0
          ? "Tu bolsa de compras está vacía."
          : `Bolsa de compras actualizada: ${cart.totalQuantity} ${
              cart.totalQuantity === 1 ? "artículo" : "artículos"
            }, subtotal ${formatUsdFromCents(cart.subtotalCents)}.`}
      </p>

      {isCartOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Fondo semitransparente clicable para cerrar el drawer */}
          <div
            aria-hidden="true"
            onClick={closeCart}
            className="fixed inset-0 bg-bg-dark/60 backdrop-blur-[1px] transition-opacity"
          />

          {/* Contenedor semántico del diálogo lateral */}
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-heading"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-bg-dark bg-bg-surface shadow-2xl"
          >
            {/* Encabezado estilo etiqueta técnica Brenki */}
            <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-text-secondary">
                  BOLSA OFICIAL · MANTA, ECUADOR
                </p>
                <h2
                  id="cart-drawer-heading"
                  className="truncate font-display text-lg font-bold tracking-tight text-text-primary sm:text-xl"
                >
                  Mi Bolsa ({cart.totalQuantity})
                </h2>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeCart}
                aria-label="Cerrar bolsa de compras"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-bg-dark/25 bg-bg-surface text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-editorial/50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Barra de progreso hacia envío gratuito nacional */}
            <div className="border-b border-bg-dark/15 bg-bg-editorial/45 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-2 text-xs font-medium text-text-primary">
                <Truck
                  className="h-4 w-4 shrink-0 text-brand-ocean"
                  aria-hidden="true"
                />
                <span>
                  {hasFreeShipping ? (
                    <strong>¡Tienes envío gratis a todo el Ecuador!</strong>
                  ) : (
                    <>
                      Te faltan{" "}
                      <strong className="font-mono font-bold">
                        {formatUsdFromCents(cart.remainingForFreeShippingCents)}
                      </strong>{" "}
                      para envío gratis en Ecuador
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
                className="mt-2 h-2 w-full overflow-hidden border border-bg-dark/25 bg-bg-surface"
              >
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    hasFreeShipping ? "bg-bg-dark" : "bg-brand-ocean",
                  )}
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
            </div>

            {/* Aviso accesible de error o límite de stock si ocurre durante una mutación */}
            {cartErrorMessage ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 border-b border-brand-flame-text/35 bg-bg-primary px-4 py-2.5 text-xs text-brand-flame-text sm:px-6"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{cartErrorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={clearCartError}
                  aria-label="Ocultar aviso de stock"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center text-text-primary hover:bg-bg-dark/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {/* Cuerpo desplazable: listado de prendas o estado vacío */}
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
              {cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                  <div className="flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-primary">
                    <ShoppingBag
                      className="h-7 w-7 text-text-primary"
                      aria-hidden="true"
                    />
                  </div>

                  <h3 className="mt-4 font-display text-xl font-bold text-text-primary">
                    Tu bolsa está vacía
                  </h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-text-secondary">
                    Explora nuestro catálogo de prendas esenciales, moda urbana
                    y accesorios con envíos a todo el Ecuador.
                  </p>

                  <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
                    <Link
                      href="/tienda"
                      onClick={closeCart}
                      className="inline-flex min-h-12 items-center justify-center bg-bg-dark px-5 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
                    >
                      Explorar tienda
                    </Link>

                    <Link
                      href={user ? "/cuenta/favoritos" : "/favoritos"}
                      onClick={closeCart}
                      className="inline-flex min-h-11 items-center justify-center gap-2 border border-bg-dark/30 bg-bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
                    >
                      <Heart className="h-4 w-4" aria-hidden="true" />
                      <span>Ver mis prendas favoritas</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <ul
                  aria-label="Prendas en tu bolsa de compras"
                  className="divide-y divide-bg-dark/15"
                >
                  {cart.items.map((item) => {
                    const safeHex = normalizeHexColor(item.colorHex);
                    const isLightSwatch = isLightColorSwatch(safeHex);
                    const darkInkFallback = shouldUseDarkContrastInk(safeHex);
                    const sizeLabel = formatClothingSizeLabel(item.size);
                    const maxAllowed = Math.min(
                      10,
                      Math.max(1, item.stockQuantity),
                    );
                    const isLowStock =
                      item.isAvailable &&
                      item.stockQuantity <= item.lowStockThreshold;

                    return (
                      <li key={item.variantId} className="py-4 first:pt-0">
                        <div className="flex gap-3.5">
                          {/* Miniatura 4:5 enlazada al producto */}
                          <Link
                            href={`/producto/${item.productSlug}`}
                            onClick={closeCart}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden border border-bg-dark/20 bg-bg-editorial/35"
                          >
                            {item.imageUrl ? (
                              <Image
                                src={item.imageUrl}
                                alt={item.imageAlt || item.productName}
                                fill
                                sizes="80px"
                                className="object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-full w-full items-center justify-center p-2"
                                style={{ backgroundColor: safeHex }}
                              >
                                <BrandLogo
                                  variant="flame"
                                  tone={darkInkFallback ? "dark" : "light"}
                                  decorative
                                  sizes="32px"
                                  className="h-7 w-auto opacity-90"
                                />
                              </div>
                            )}
                          </Link>

                          {/* Datos técnicos, precio y controles táctiles */}
                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  href={`/producto/${item.productSlug}`}
                                  onClick={closeCart}
                                  className="font-display text-sm font-bold leading-snug text-text-primary transition-colors hover:text-brand-ocean"
                                >
                                  {item.productName}
                                </Link>

                                <span className="shrink-0 font-mono text-sm font-bold text-text-primary">
                                  {formatUsdFromCents(item.lineTotalCents)}
                                </span>
                              </div>

                              {/* Color swatch + Talla + SKU */}
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-text-secondary">
                                <span className="inline-flex items-center gap-1.5 text-text-primary">
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      "inline-block h-3 w-3 border",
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
                                <span>SKU {item.sku}</span>
                              </div>

                              <p className="font-mono text-[11px] text-text-secondary">
                                Unitario: {formatUsdFromCents(item.unitPriceCents)}
                              </p>

                              {!item.isAvailable ? (
                                <p className="font-mono text-[11px] font-semibold text-brand-flame-text">
                                  Agotado temporalmente
                                </p>
                              ) : isLowStock ? (
                                <p className="font-mono text-[11px] font-medium text-brand-flame-text">
                                  Quedan {item.stockQuantity} en stock
                                </p>
                              ) : null}
                            </div>

                            {/* Controles +/- (44x44px) y botón eliminar (44x44px) */}
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <div
                                role="group"
                                aria-label={`Cantidad para ${item.productName} talla ${sizeLabel}`}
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
                                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>

                                <span className="inline-flex h-11 min-w-9 items-center justify-center border-x border-bg-dark/20 px-2 font-mono text-xs font-semibold text-text-primary">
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
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={isMutatingCart}
                                onClick={() => void removeFromCart(item.variantId)}
                                aria-label={`Eliminar ${item.productName} (${item.colorName}, talla ${sizeLabel}) de la bolsa`}
                                className="inline-flex h-11 w-11 items-center justify-center border border-transparent text-text-secondary transition-colors hover:border-brand-flame-text/35 hover:bg-bg-primary hover:text-brand-flame-text disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Pie fijo con subtotal en USD, acceso a /carrito y pedido directo por WhatsApp */}
            {cart.items.length > 0 ? (
              <div className="space-y-3 border-t border-bg-dark bg-bg-primary p-4 sm:px-6 sm:py-5">
                {!user ? (
                  <p className="text-xs text-text-secondary">
                    ¿Quieres guardar tu bolsa en todos tus dispositivos?{" "}
                    <Link
                      href="/login?next=/carrito"
                      onClick={closeCart}
                      className="font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
                    >
                      Inicia sesión
                    </Link>
                    .
                  </p>
                ) : null}

                {(cart.autoDiscountCents ?? 0) > 0 ? (
                  <div className="space-y-1.5 border-b border-bg-dark/15 pb-2.5">
                    <div className="flex items-baseline justify-between gap-2 font-mono text-xs text-text-secondary">
                      <span>
                        Subtotal ({cart.totalQuantity}{" "}
                        {cart.totalQuantity === 1 ? "prenda" : "prendas"})
                      </span>
                      <span>{formatUsdFromCents(cart.subtotalCents)}</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 font-mono text-xs font-semibold text-brand-ocean">
                      <span>{cart.autoPromoLabel ?? "Descuento pack"}</span>
                      <span>
                        -{formatUsdFromCents(cart.autoDiscountCents ?? 0)}
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-text-secondary">
                    {(cart.autoDiscountCents ?? 0) > 0
                      ? "Total con promo"
                      : `Subtotal (${cart.totalQuantity} ${cart.totalQuantity === 1 ? "prenda" : "prendas"})`}
                  </span>
                  <span className="font-mono text-xl font-bold text-text-primary">
                    {formatUsdFromCents(
                      Math.max(
                        0,
                        cart.subtotalCents - (cart.autoDiscountCents ?? 0),
                      ),
                    )}
                  </span>
                </div>

                <p className="font-mono text-[11px] text-text-secondary">
                  {hasFreeShipping
                    ? "Envío nacional GRATIS incluido por superar el mínimo."
                    : "Tarifas de envío: Manta $2.00 · Manabí $4.00 · Nacional $6.00."}
                </p>

                <div className="flex flex-col gap-2.5 pt-1">
                  <Link
                    href="/checkout"
                    onClick={closeCart}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-5 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
                  >
                    <span>Finalizar compra</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>

                  <Link
                    href="/carrito"
                    onClick={closeCart}
                    className="inline-flex min-h-11 w-full items-center justify-center border border-bg-dark bg-bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-editorial/45"
                  >
                    Ver bolsa completa y calcular envío
                  </Link>

                  {showWhatsApp && whatsappOrderHref ? (
                    <a
                      href={whatsappOrderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-bg-dark/30 bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
                    >
                      <MessageCircle
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Pedido rápido por WhatsApp</span>
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
