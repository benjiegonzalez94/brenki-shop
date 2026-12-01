"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Check,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { BrandLogo } from "@/components/shared/brand-logo";
import {
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";
import { cn } from "@/lib/utils/cn";
import { buildWhatsAppUrl, formatUsdFromCents } from "@/lib/utils/currency";
import type {
  CatalogImage,
  CatalogProductDetail,
  CatalogVariant,
  PublicStoreSettings,
} from "@/types/catalog";
import type { ClothingSize } from "@/types/domain";

export interface ProductDetailInteractiveProps {
  /** Ficha completa del producto con imágenes, variantes e inventario en vivo. */
  product: CatalogProductDetail;
  /** Indica si la comunicación y pedidos por WhatsApp están habilitados en la tienda. */
  whatsappEnabled: boolean;
  /** Teléfono oficial de WhatsApp Ecuador obtenido desde `store_settings`. */
  whatsappPhone: string;
  /** Tarifas de envío por zona en centavos USD. */
  shippingRates: PublicStoreSettings["shippingRatesCents"];
  /** Umbral en centavos USD a partir del cual el envío nacional es gratuito. */
  freeShippingThresholdCents: number;
}

const CANONICAL_SIZE_ORDER: readonly ClothingSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "UNICA",
];

const DEFAULT_BRENKI_PHONE = "0979612674";

type FeedbackBannerState =
  | { type: "bag"; tone: "success" | "error"; message: string }
  | { type: "wishlist"; tone: "success" | "error"; message: string }
  | null;

/**
 * Genera una URL segura de WhatsApp usando el teléfono configurado o el respaldo oficial Brenki.
 */
function createSafeWhatsAppHref(phone: string, message: string): string {
  try {
    return buildWhatsAppUrl(phone || DEFAULT_BRENKI_PHONE, message);
  } catch {
    return buildWhatsAppUrl(DEFAULT_BRENKI_PHONE, message);
  }
}

/**
 * Formatea el código de talla para lectura amigable en interfaz española.
 */
function formatSizeDisplay(size: string): string {
  return size === "UNICA" ? "ÚNICA" : size;
}

/**
 * Vista interactiva del detalle de producto (`/producto/[slug]`).
 * Conecta galería por color, selector de variantes en tiempo real (`Color × Talla`),
 * SKU e inventario real, pedido directo por WhatsApp y guía de tallas oversize en cm.
 */
export function ProductDetailInteractive({
  product,
  whatsappEnabled,
  whatsappPhone,
  shippingRates,
  freeShippingThresholdCents,
}: ProductDetailInteractiveProps) {
  const activeVariants = useMemo(
    () => product.variants.filter((variant) => variant.isActive),
    [product.variants],
  );

  // Selección inicial inteligente: prioriza variante en stock (idealmente talla M si existe)
  const initialVariant = useMemo<CatalogVariant | undefined>(() => {
    const inStockM = activeVariants.find(
      (variant) => variant.stockQuantity > 0 && variant.size === "M",
    );
    if (inStockM) return inStockM;

    const firstInStock = activeVariants.find(
      (variant) => variant.stockQuantity > 0,
    );
    return firstInStock ?? activeVariants[0];
  }, [activeVariants]);

  const [selectedColorName, setSelectedColorName] = useState<string>(
    initialVariant?.colorName ?? product.colors[0]?.colorName ?? "",
  );
  const [selectedSize, setSelectedSize] = useState<ClothingSize>(
    initialVariant?.size ?? product.availableSizes[0] ?? "M",
  );
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [feedbackBanner, setFeedbackBanner] =
    useState<FeedbackBannerState>(null);
  const [isSavingFavorite, setIsSavingFavorite] = useState<boolean>(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState<boolean>(false);
  const addToBagButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isSizeGuideOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsSizeGuideOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSizeGuideOpen]);

  const {
    addToCart,
    openCart,
    isMutatingCart,
    isFavorite,
    toggleFavorite,
  } = useShopSession();

  const isSavedInFavorites = isFavorite(product.id);

  // Lista ordenada de todas las tallas presentes en las variantes activas del producto
  const orderedSizes = useMemo<ClothingSize[]>(() => {
    const presentSizes = new Set<ClothingSize>(
      activeVariants.map((variant) => variant.size),
    );
    if (presentSizes.size === 0) {
      return [...product.availableSizes];
    }
    return CANONICAL_SIZE_ORDER.filter((size) => presentSizes.has(size));
  }, [activeVariants, product.availableSizes]);

  // Variantes disponibles para el color seleccionado actualmente
  const variantsForSelectedColor = useMemo(
    () =>
      activeVariants.filter(
        (variant) =>
          variant.colorName.toLowerCase() === selectedColorName.toLowerCase(),
      ),
    [activeVariants, selectedColorName],
  );

  // Variante exacta seleccionada (Color × Talla) y talla efectiva sincronizada
  const activeVariant = useMemo<CatalogVariant | undefined>(() => {
    const exactMatch = variantsForSelectedColor.find(
      (variant) => variant.size === selectedSize,
    );
    return exactMatch ?? variantsForSelectedColor[0] ?? activeVariants[0];
  }, [activeVariants, selectedSize, variantsForSelectedColor]);

  const effectiveSelectedSize: ClothingSize =
    activeVariant?.size ?? selectedSize;

  const selectedColorSwatch = useMemo(
    () =>
      product.colors.find(
        (color) =>
          color.colorName.toLowerCase() === selectedColorName.toLowerCase(),
      ),
    [product.colors, selectedColorName],
  );

  const activeColorHex = normalizeHexColor(
    activeVariant?.colorHex ?? selectedColorSwatch?.colorHex ?? "#0D0D0D",
  );
  const useDarkInkOnFallback = shouldUseDarkContrastInk(activeColorHex);

  // Galería filtrada por color seleccionado con respaldo a imágenes generales del producto
  const galleryImages = useMemo<CatalogImage[]>(() => {
    if (product.images.length === 0) return [];

    const colorSpecificImages = product.images.filter(
      (img) =>
        img.colorName !== null &&
        img.colorName.toLowerCase() === selectedColorName.toLowerCase(),
    );
    const generalImages = product.images.filter((img) => img.colorName === null);

    if (colorSpecificImages.length > 0) {
      return [...colorSpecificImages, ...generalImages];
    }
    if (generalImages.length > 0) {
      return generalImages;
    }
    return product.images;
  }, [product.images, selectedColorName]);

  const currentMainImage = useMemo<CatalogImage | null>(() => {
    if (galleryImages.length === 0) return null;
    if (selectedImageId) {
      const found = galleryImages.find((img) => img.id === selectedImageId);
      if (found) return found;
    }
    return galleryImages[0];
  }, [galleryImages, selectedImageId]);

  // Cálculos de inventario, tope de cantidad y precios en centavos enteros
  const stockQuantity = activeVariant?.stockQuantity ?? 0;
  const lowStockThreshold = activeVariant?.lowStockThreshold ?? 5;
  const isAvailable = Boolean(activeVariant && stockQuantity > 0);
  const isLowStock = isAvailable && stockQuantity <= lowStockThreshold;

  const maxAllowedQuantity = isAvailable ? Math.min(10, stockQuantity) : 1;
  const safeQuantity = Math.min(Math.max(1, quantity), maxAllowedQuantity);

  const unitPriceCents =
    activeVariant?.effectivePriceCents ?? product.minEffectivePriceCents;
  const lineTotalCents = unitPriceCents * safeQuantity;

  const hasCompareDiscount =
    product.compareAtPriceCents !== null &&
    product.compareAtPriceCents > unitPriceCents;

  const qualifiesForFreeShipping =
    freeShippingThresholdCents > 0 &&
    lineTotalCents >= freeShippingThresholdCents;

  // Mensaje prellenado exacto para pedido inmediato por WhatsApp (solo si está habilitado)
  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const whatsappMessage = isAvailable
    ? `Hola Brenki, quiero pedir ahora:\n• Producto: ${product.name}\n• SKU: ${activeVariant?.sku ?? "N/D"}\n• Color: ${selectedColorName}\n• Talla: ${formatSizeDisplay(effectiveSelectedSize)}\n• Cantidad: ${safeQuantity}\n• Total prendas: ${formatUsdFromCents(lineTotalCents)} USD`
    : `Hola Brenki, quisiera consultar próxima reposición de ${product.name} en color ${selectedColorName}, talla ${formatSizeDisplay(effectiveSelectedSize)} (SKU: ${activeVariant?.sku ?? "N/D"}).`;

  const whatsappOrderUrl = showWhatsApp
    ? createSafeWhatsAppHref(normalizedWhatsappPhone, whatsappMessage)
    : null;

  /**
   * Cambia el color activo preservando la talla actual si tiene stock o eligiendo la primera disponible.
   */
  function handleColorSelect(nextColorName: string) {
    setSelectedColorName(nextColorName);
    setSelectedImageId(null);
    setFeedbackBanner(null);

    const nextColorVariants = activeVariants.filter(
      (variant) =>
        variant.colorName.toLowerCase() === nextColorName.toLowerCase(),
    );

    const sameSizeInStock = nextColorVariants.find(
      (variant) => variant.size === selectedSize && variant.stockQuantity > 0,
    );

    if (sameSizeInStock) {
      setQuantity((prev) =>
        Math.min(prev, Math.min(10, sameSizeInStock.stockQuantity)),
      );
      return;
    }

    const firstAvailableInColor =
      nextColorVariants.find((variant) => variant.stockQuantity > 0) ??
      nextColorVariants[0];

    if (firstAvailableInColor) {
      setSelectedSize(firstAvailableInColor.size);
      const nextMax =
        firstAvailableInColor.stockQuantity > 0
          ? Math.min(10, firstAvailableInColor.stockQuantity)
          : 1;
      setQuantity((prev) => Math.min(prev, nextMax));
    }
  }

  /**
   * Selecciona una talla disponible y ajusta la cantidad máxima según su stock real.
   */
  function handleSizeSelect(nextSize: ClothingSize) {
    setSelectedSize(nextSize);
    setFeedbackBanner(null);

    const targetVariant = variantsForSelectedColor.find(
      (variant) => variant.size === nextSize,
    );
    if (targetVariant && targetVariant.stockQuantity > 0) {
      setQuantity((prev) =>
        Math.min(prev, Math.min(10, targetVariant.stockQuantity)),
      );
    } else {
      setQuantity(1);
    }
  }

  async function handleAddToBag() {
    if (!isAvailable || !activeVariant || isMutatingCart) return;

    const result = await addToCart(activeVariant.id, safeQuantity);

    if (!result.ok) {
      setFeedbackBanner({
        type: "bag",
        tone: "error",
        message: result.error.message,
      });
      return;
    }

    setFeedbackBanner({
      type: "bag",
      tone: "success",
      message: `Agregado a tu bolsa: ${safeQuantity} × ${product.name} (${selectedColorName}, talla ${formatSizeDisplay(effectiveSelectedSize)}, SKU ${activeVariant.sku}).`,
    });

    // Asegura que el botón disparador tenga el foco antes de abrir el CartDrawer para restaurarlo al cerrar
    addToBagButtonRef.current?.focus();
    openCart();
  }

  async function handleToggleWishlist() {
    if (isSavingFavorite) return;
    setIsSavingFavorite(true);
    try {
      const result = await toggleFavorite(product.id);
      if (!result.ok) {
        setFeedbackBanner({
          type: "wishlist",
          tone: "error",
          message: result.error.message,
        });
        return;
      }

      setFeedbackBanner({
        type: "wishlist",
        tone: "success",
        message: result.data.isFavorite
          ? `"${product.name}" se guardó en tu lista de favoritos.`
          : `"${product.name}" se quitó de tu lista de favoritos.`,
      });
    } finally {
      setIsSavingFavorite(false);
    }
  }

  const hasFitNotesInGuide = product.sizeGuide.some((row) =>
    Boolean(row.fit_note && row.fit_note.trim().length > 0),
  );

  return (
    <div className="space-y-12">
      {/* Bloque superior interactivo: Galería 4:5 + Configuración de variante */}
      <div className="grid grid-cols-1 border border-bg-dark bg-bg-surface lg:grid-cols-12">
        {/* Columna izquierda: Galería principal y miniaturas táctiles >= 44x44px */}
        <div className="flex flex-col justify-between border-b border-bg-dark p-4 sm:p-6 lg:col-span-6 lg:border-r lg:border-b-0 lg:p-8">
          <div className="space-y-4">
            <div className="relative aspect-[4/5] w-full overflow-hidden border border-bg-dark/20 bg-bg-editorial/35">
              {/* Insignias sobre la galería */}
              <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap gap-1.5">
                {!isAvailable ? (
                  <span className="border border-bg-dark bg-bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-primary">
                    AGOTADO
                  </span>
                ) : hasCompareDiscount && product.compareAtPriceCents ? (
                  <span className="bg-brand-flame px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-bg-dark">
                    OFERTA -
                    {Math.max(
                      1,
                      Math.round(
                        ((product.compareAtPriceCents - unitPriceCents) /
                          product.compareAtPriceCents) *
                          100,
                      ),
                    )}
                    %
                  </span>
                ) : product.isFeatured ? (
                  <span className="bg-bg-dark px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-text-inverse">
                    DESTACADO
                  </span>
                ) : null}
              </div>

              {currentMainImage ? (
                <Image
                  key={currentMainImage.id}
                  src={currentMainImage.url}
                  alt={
                    currentMainImage.altText ||
                    `${product.name} — Color ${selectedColorName}`
                  }
                  fill
                  preload
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              ) : (
                /* Muestra cromática editorial en vivo cuando no hay fotos cargadas para el color */
                <div
                  className="flex h-full w-full flex-col justify-between p-6 transition-colors duration-200 sm:p-8"
                  style={{ backgroundColor: activeColorHex }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "border px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em]",
                        useDarkInkOnFallback
                          ? "border-bg-dark/40 bg-bg-surface/85 text-text-primary"
                          : "border-text-inverse/35 bg-bg-dark/60 text-text-inverse",
                      )}
                    >
                      {product.brand.name} · {selectedColorName}
                    </span>

                    <span
                      className={cn(
                        "font-mono text-xs font-medium",
                        useDarkInkOnFallback
                          ? "text-text-primary"
                          : "text-text-inverse",
                      )}
                    >
                      {activeColorHex}
                    </span>
                  </div>

                  <div className="my-8 flex flex-col items-center justify-center gap-3 text-center">
                    <BrandLogo
                      variant="flame"
                      tone={useDarkInkOnFallback ? "dark" : "light"}
                      decorative
                      sizes="96px"
                      className="h-20 w-auto opacity-90 sm:h-24"
                    />
                    <p
                      className={cn(
                        "font-display text-2xl font-bold tracking-tight sm:text-3xl",
                        useDarkInkOnFallback
                          ? "text-text-primary"
                          : "text-text-inverse",
                      )}
                    >
                      {selectedColorName}
                    </p>
                  </div>

                  <div
                    className={cn(
                      "flex items-center justify-between border-t pt-3 font-mono text-[11px] uppercase tracking-[0.14em]",
                      useDarkInkOnFallback
                        ? "border-bg-dark/25 text-text-primary"
                        : "border-text-inverse/30 text-text-inverse",
                    )}
                  >
                    <span>SKU {activeVariant?.sku ?? "BRENKI"}</span>
                    <span>TALLA {formatSizeDisplay(effectiveSelectedSize)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Tira de miniaturas táctiles (>= 44x44px) */}
            {galleryImages.length > 1 ? (
              <div
                role="group"
                aria-label="Vistas disponibles del producto"
                className="flex flex-wrap gap-2.5"
              >
                {galleryImages.map((image, index) => {
                  const isCurrent = currentMainImage?.id === image.id;
                  return (
                    <button
                      key={image.id}
                      type="button"
                      aria-pressed={isCurrent}
                      aria-label={`Ver imagen ${index + 1} de ${galleryImages.length}${
                        image.colorName ? ` (${image.colorName})` : ""
                      }`}
                      onClick={() => setSelectedImageId(image.id)}
                      className={cn(
                        "relative h-18 w-15 shrink-0 overflow-hidden border bg-bg-editorial/30 transition-all",
                        isCurrent
                          ? "border-brand-ocean ring-2 ring-brand-ocean ring-offset-2 ring-offset-bg-surface"
                          : "border-bg-dark/25 opacity-80 hover:border-bg-dark hover:opacity-100",
                      )}
                    >
                      <Image
                        src={image.url}
                        alt=""
                        aria-hidden="true"
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Tira inferior de referencia técnica rápida */}
          <div className="mt-6 grid grid-cols-2 divide-x divide-bg-dark/20 border border-bg-dark/20 bg-bg-primary font-mono text-xs">
            <div className="px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
                SKU Oficial
              </span>
              <span className="font-semibold text-text-primary">
                {activeVariant?.sku ?? "SIN-SKU"}
              </span>
            </div>
            <div className="px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
                {product.composition ? "Composición" : "Marca"}
              </span>
              <span className="font-semibold text-text-primary">
                {product.composition ?? product.brand.name}
              </span>
            </div>
          </div>
        </div>

        {/* Columna derecha: Información, selectores Color/Talla/Cantidad y CTAs */}
        <div className="flex flex-col justify-between gap-6 p-4 sm:p-6 lg:col-span-6 lg:p-8">
          <div className="space-y-6">
            {/* Encabezado, precio exacto y estado de stock */}
            <div className="space-y-3 border-b border-bg-dark/15 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-brand-ocean">
                  {product.category.name} · {product.brand.name}
                </p>
                <span className="border border-bg-dark/25 bg-bg-primary px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-text-primary">
                  MADE IN ECUADOR
                </span>
              </div>

              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-text-primary sm:text-3xl lg:text-4xl">
                {product.name}
              </h1>

              {/* Precio efectivo de la variante y estado de inventario en tiempo real */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-2xl font-bold text-text-primary sm:text-3xl">
                    {formatUsdFromCents(unitPriceCents)}
                  </span>

                  {hasCompareDiscount && product.compareAtPriceCents !== null ? (
                    <span className="font-mono text-sm text-text-secondary">
                      <span className="sr-only">Precio anterior: </span>
                      <del>{formatUsdFromCents(product.compareAtPriceCents)}</del>
                    </span>
                  ) : null}
                </div>

                {/* Indicador semántico de inventario */}
                <div aria-live="polite" className="font-mono text-xs">
                  {!isAvailable ? (
                    <span className="inline-flex items-center gap-1.5 border border-brand-flame-text/40 bg-bg-primary px-2.5 py-1 font-semibold uppercase tracking-[0.12em] text-brand-flame-text">
                      Agotado
                    </span>
                  ) : isLowStock ? (
                    <span className="inline-flex items-center gap-1.5 border border-brand-flame-text/45 bg-bg-surface px-2.5 py-1 font-semibold text-brand-flame-text">
                      ¡Últimas {stockQuantity}{" "}
                      {stockQuantity === 1 ? "unidad" : "unidades"}!
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 border border-bg-dark/25 bg-bg-primary px-2.5 py-1 font-medium text-text-primary">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-brand-ocean"
                      />
                      <span>Disponible</span>
                    </span>
                  )}
                </div>
              </div>

              {product.description ? (
                <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
                  {product.description}
                </p>
              ) : null}
            </div>

            {/* 1. Selector accesible de Color (swatches de 44x44px) */}
            {product.colors.length > 0 ? (
              <fieldset className="space-y-3">
                <legend className="flex w-full items-center justify-between text-sm font-medium text-text-primary">
                  <span>
                    Color:{" "}
                    <strong className="font-semibold text-text-primary">
                      {selectedColorName}
                    </strong>
                  </span>
                  <span className="font-mono text-xs text-text-secondary">
                    {activeColorHex}
                  </span>
                </legend>

                <div className="flex flex-wrap gap-2.5">
                  {product.colors.map((color) => {
                    const safeHex = normalizeHexColor(color.colorHex);
                    const isLight = isLightColorSwatch(safeHex);
                    const useDarkCheck = shouldUseDarkContrastInk(safeHex);
                    const isSelected =
                      color.colorName.toLowerCase() ===
                      selectedColorName.toLowerCase();
                    const isColorDepleted = color.availableStock <= 0;

                    return (
                      <button
                        key={color.colorName}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`Color ${color.colorName}${
                          isColorDepleted ? " (agotado)" : ""
                        }`}
                        title={
                          isColorDepleted
                            ? `${color.colorName} (agotado)`
                            : color.colorName
                        }
                        onClick={() => handleColorSelect(color.colorName)}
                        className={cn(
                          "relative flex h-11 w-11 items-center justify-center border transition-transform hover:scale-105",
                          isSelected
                            ? "border-brand-ocean ring-2 ring-brand-ocean ring-offset-2 ring-offset-bg-surface"
                            : "border-transparent hover:border-bg-dark/30",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 items-center justify-center border",
                            isLight
                              ? "border-bg-dark/50"
                              : "border-bg-dark/25",
                            isColorDepleted && !isSelected
                              ? "opacity-40"
                              : undefined,
                          )}
                          style={{ backgroundColor: safeHex }}
                        >
                          {isSelected ? (
                            <Check
                              aria-hidden="true"
                              className={cn(
                                "h-4 w-4 stroke-[2.5]",
                                useDarkCheck
                                  ? "text-text-primary"
                                  : "text-text-inverse",
                              )}
                            />
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {/* 2. Selector accesible de Talla conectado en vivo a product.variants */}
            {orderedSizes.length > 0 ? (
              <fieldset className="space-y-3">
                <div className="flex w-full items-center justify-between gap-2">
                  <legend className="text-sm font-medium text-text-primary">
                    Talla:{" "}
                    <strong className="font-mono font-semibold">
                      {formatSizeDisplay(effectiveSelectedSize)}
                    </strong>
                  </legend>

                  {product.sizeGuide.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setIsSizeGuideOpen(true)}
                      className="inline-flex min-h-11 items-center gap-1.5 font-mono text-xs font-medium text-brand-ocean underline underline-offset-4 hover:text-text-primary"
                    >
                      <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ver guía en cm</span>
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-4 gap-2 sm:max-w-sm">
                  {orderedSizes.map((sizeOption) => {
                    const variantForSize = variantsForSelectedColor.find(
                      (variant) => variant.size === sizeOption,
                    );
                    const sizeStock = variantForSize?.stockQuantity ?? 0;
                    const isSizeOutOfStock = sizeStock <= 0;
                    const isSelected = effectiveSelectedSize === sizeOption;
                    const sizeLabel = formatSizeDisplay(sizeOption);

                    return (
                      <button
                        key={sizeOption}
                        type="button"
                        disabled={isSizeOutOfStock}
                        aria-pressed={isSelected}
                        aria-label={
                          isSizeOutOfStock
                            ? `Talla ${sizeLabel} — Agotado`
                            : `Seleccionar talla ${sizeLabel}`
                        }
                        onClick={() => handleSizeSelect(sizeOption)}
                        className={cn(
                          "inline-flex min-h-11 min-w-11 items-center justify-center border px-2 font-mono text-sm font-semibold transition-colors",
                          sizeOption === "UNICA" ? "col-span-2" : undefined,
                          isSizeOutOfStock
                            ? cn(
                                "cursor-not-allowed bg-bg-primary text-text-secondary line-through opacity-75",
                                isSelected
                                  ? "border-bg-dark ring-1 ring-bg-dark"
                                  : "border-bg-dark/15",
                              )
                            : isSelected
                              ? "border-bg-dark bg-bg-dark text-text-inverse"
                              : "border-bg-dark/30 bg-bg-surface text-text-primary hover:border-bg-dark hover:bg-bg-primary",
                        )}
                      >
                        {sizeLabel}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {/* 3. Selector de cantidad con botones táctiles de 44x44px */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-bg-dark/15 pt-5">
              <div className="space-y-1">
                <span
                  id="quantity-selector-label"
                  className="block text-sm font-medium text-text-primary"
                >
                  Cantidad
                </span>
                <span className="block font-mono text-[11px] text-text-secondary">
                  {isAvailable
                    ? `Máx. ${maxAllowedQuantity} por pedido`
                    : "Sin unidades disponibles"}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div
                  role="group"
                  aria-labelledby="quantity-selector-label"
                  className="inline-flex items-center border border-bg-dark/35 bg-bg-surface"
                >
                  <button
                    type="button"
                    disabled={!isAvailable || safeQuantity <= 1}
                    onClick={() =>
                      setQuantity((prev) => Math.max(1, prev - 1))
                    }
                    aria-label="Disminuir cantidad"
                    className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-primary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span
                    aria-live="polite"
                    className="inline-flex h-11 min-w-12 items-center justify-center border-x border-bg-dark/20 px-3 font-mono text-sm font-semibold text-text-primary"
                  >
                    {safeQuantity}
                  </span>

                  <button
                    type="button"
                    disabled={!isAvailable || safeQuantity >= maxAllowedQuantity}
                    onClick={() =>
                      setQuantity((prev) =>
                        Math.min(maxAllowedQuantity, prev + 1),
                      )
                    }
                    aria-label="Aumentar cantidad"
                    className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-primary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {safeQuantity > 1 && isAvailable ? (
                  <div className="text-right font-mono">
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-text-secondary">
                      Subtotal
                    </span>
                    <span className="text-sm font-bold text-text-primary">
                      {formatUsdFromCents(lineTotalCents)}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* 4. Botonera principal + región permanente aria-live="polite" */}
          <div className="space-y-3 border-t border-bg-dark/15 pt-5">
            {/* Anuncio accesible para lectores de pantalla al cambiar variante */}
            <p className="sr-only" aria-live="polite">
              Variante activa: {product.name}, color {selectedColorName}, talla{" "}
              {formatSizeDisplay(effectiveSelectedSize)}, SKU {activeVariant?.sku ?? "N/D"},{" "}
              precio {formatUsdFromCents(unitPriceCents)},{" "}
              {isAvailable ? "disponible en inventario" : "agotado"}.
            </p>

            <button
              ref={addToBagButtonRef}
              type="button"
              disabled={!isAvailable || isMutatingCart}
              onClick={() => void handleAddToBag()}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 bg-bg-dark px-6 py-3 text-sm font-semibold tracking-wide text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:bg-bg-dark/35"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {!isAvailable
                  ? "Variante agotada temporalmente"
                  : isMutatingCart
                    ? "Agregando a la bolsa..."
                    : `Agregar a la bolsa · ${formatUsdFromCents(lineTotalCents)}`}
              </span>
            </button>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              {showWhatsApp && whatsappOrderUrl ? (
                <a
                  href={whatsappOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 border border-brand-ocean bg-brand-ocean px-5 py-3 text-sm font-semibold text-bg-surface transition-opacity hover:opacity-90 sm:col-span-8"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isAvailable
                      ? `Pedir ahora por WhatsApp · ${formatUsdFromCents(lineTotalCents)}`
                      : "Consultar reposición por WhatsApp"}
                  </span>
                </a>
              ) : null}

              <button
                type="button"
                disabled={isSavingFavorite}
                aria-pressed={isSavedInFavorites}
                onClick={() => void handleToggleWishlist()}
                className={cn(
                  "inline-flex min-h-12 items-center justify-center gap-2 border px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-60",
                  showWhatsApp ? "sm:col-span-4" : "sm:col-span-12",
                  isSavedInFavorites
                    ? "border-bg-dark bg-bg-editorial text-text-primary"
                    : "border-bg-dark/35 bg-bg-surface text-text-primary hover:border-bg-dark hover:bg-bg-primary",
                )}
              >
                <Heart
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isSavedInFavorites
                      ? "fill-current text-brand-flame-text"
                      : undefined,
                  )}
                  aria-hidden="true"
                />
                <span>
                  {isSavedInFavorites ? "Guardado" : "Guardar en favoritos"}
                </span>
              </button>
            </div>

            {/* Región aria-live montada permanentemente para confirmaciones de bolsa y favoritos */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={cn(
                feedbackBanner
                  ? feedbackBanner.tone === "error"
                    ? "border border-brand-flame-text/45 bg-bg-surface p-3.5 text-xs font-medium leading-relaxed text-brand-flame-text sm:text-sm"
                    : "border border-bg-dark bg-bg-editorial/65 p-3.5 text-xs leading-relaxed text-text-primary sm:text-sm"
                  : "sr-only",
              )}
            >
              {feedbackBanner ? feedbackBanner.message : null}
            </div>

            {/* Indicador dinámico de tarifas y envío gratis en Ecuador */}
            <div className="flex items-start gap-2.5 border border-bg-dark/15 bg-bg-primary p-3.5 text-xs leading-relaxed text-text-secondary">
              <Truck
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-text-primary">
                  {qualifiesForFreeShipping
                    ? "¡Envío nacional GRATIS aplicado a este monto!"
                    : `Envío gratis en todo el Ecuador desde ${formatUsdFromCents(freeShippingThresholdCents)}`}
                </p>
                <p className="font-mono text-[11px]">
                  Tarifas estándar: Manta{" "}
                  {formatUsdFromCents(shippingRates.manta)} · Manabí{" "}
                  {formatUsdFromCents(shippingRates.manabi)} · Nacional{" "}
                  {formatUsdFromCents(shippingRates.national)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Guía de Tallas Oversize en centímetros con fila activa resaltada */}
      {/* Modal superpuesto accesible para la guía de tallas en cm */}
      {isSizeGuideOpen && product.sizeGuide.length > 0 ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-bg-dark/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-guide-modal-heading"
          onClick={() => setIsSizeGuideOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-3xl overflow-y-auto border border-bg-dark bg-bg-surface p-5 shadow-2xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4 border-b border-bg-dark/15 pb-4">
              <div>
                <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-ocean">
                  MEDIDAS PLANAS DE LA PRENDA
                </p>
                <h2
                  id="size-guide-modal-heading"
                  className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary"
                >
                  Guía de tallas (en cm)
                </h2>
                <p className="mt-1 font-mono text-xs text-text-secondary">
                  Talla seleccionada:{" "}
                  <strong className="text-text-primary">
                    {formatSizeDisplay(effectiveSelectedSize)}
                  </strong>{" "}
                  (tolerancia textil ±1.5 cm)
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsSizeGuideOpen(false)}
                aria-label="Cerrar guía de tallas"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-bg-dark/25 bg-bg-primary text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto border border-bg-dark/25">
              <table className="w-full min-w-[520px] border-collapse text-left font-mono text-xs sm:text-sm">
                <caption className="sr-only">
                  Tabla de medidas en centímetros para {product.name}, resaltando
                  la talla seleccionada {formatSizeDisplay(effectiveSelectedSize)}.
                </caption>
                <thead>
                  <tr className="border-b border-bg-dark bg-bg-primary text-[11px] uppercase tracking-[0.14em] text-text-primary">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Talla
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Pecho (cm)
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Largo (cm)
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Hombro (cm)
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Manga (cm)
                    </th>
                    {hasFitNotesInGuide ? (
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Caída / Ajuste
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-bg-dark/15">
                  {product.sizeGuide.map((row) => {
                    const isRowHighlighted =
                      row.size.trim().toUpperCase() ===
                      effectiveSelectedSize.trim().toUpperCase();

                    return (
                      <tr
                        key={row.size}
                        className={cn(
                          "transition-colors",
                          isRowHighlighted
                            ? "bg-bg-editorial/70 font-semibold text-text-primary"
                            : "bg-bg-surface text-text-secondary hover:bg-bg-primary/60",
                        )}
                      >
                        <th
                          scope="row"
                          className="px-4 py-3.5 font-semibold text-text-primary"
                        >
                          <span className="inline-flex items-center gap-2">
                            <span>{formatSizeDisplay(row.size)}</span>
                            {isRowHighlighted ? (
                              <span className="bg-bg-dark px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-text-inverse">
                                Seleccionada
                              </span>
                            ) : null}
                          </span>
                        </th>
                        <td className="px-4 py-3.5">{row.chest_width_cm} cm</td>
                        <td className="px-4 py-3.5">{row.length_cm} cm</td>
                        <td className="px-4 py-3.5">{row.shoulder_cm} cm</td>
                        <td className="px-4 py-3.5">{row.sleeve_cm} cm</td>
                        {hasFitNotesInGuide ? (
                          <td className="px-4 py-3.5 font-sans text-xs">
                            {row.fit_note ?? "Corte estándar"}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Barra fija inferior en vista móvil para mantener "Agregar a la bolsa" siempre visible */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-bg-dark bg-bg-surface/95 px-4 py-3 shadow-[0_-4px_16px_rgba(13,13,13,0.12)] backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-[11px] uppercase tracking-[0.12em] text-text-secondary">
              {selectedColorName} · Talla{" "}
              {formatSizeDisplay(effectiveSelectedSize)}
            </p>
            <p className="font-mono text-sm font-bold text-text-primary">
              {formatUsdFromCents(lineTotalCents)}
            </p>
          </div>

          <button
            type="button"
            disabled={!isAvailable || isMutatingCart}
            onClick={handleAddToBag}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 bg-bg-dark px-5 py-2.5 text-xs font-semibold tracking-wide text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:bg-bg-dark/40"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>
              {!isAvailable
                ? "Sin stock"
                : isMutatingCart
                  ? "Agregando..."
                  : "Agregar a la bolsa"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
