"use client";

import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import {
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";
import { buildCatalogFilterQueryString } from "@/lib/catalog/filters";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type {
  CatalogFacets,
  CatalogFilterParams,
  CatalogSortOption,
} from "@/types/catalog";
import type { ClothingSize } from "@/types/domain";

export interface CatalogFiltersProps {
  /** Facetas activas extraídas del catálogo público para poblar los selectores. */
  facets: CatalogFacets;
  /** Parámetros de filtrado actualmente aplicados desde la URL. */
  appliedFilters: CatalogFilterParams;
  /** Número total de productos que coinciden con la búsqueda actual. */
  totalCount: number;
  /** Contenido principal del listado (cuadrícula de tarjetas o estado vacío). */
  children?: ReactNode;
}

const SORT_OPTIONS: readonly { value: CatalogSortOption; label: string }[] = [
  { value: "featured", label: "Destacados" },
  { value: "newest", label: "Más recientes" },
  { value: "price_asc", label: "Precio: menor a mayor" },
  { value: "price_desc", label: "Precio: mayor a menor" },
];

interface ActiveFilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

/**
 * Construye una ruta `/tienda` limpia independientemente de si el helper retorna `?` inicial o no.
 */
function buildStoreCatalogHref(nextFilters: Partial<CatalogFilterParams>): string {
  const rawQuery = buildCatalogFilterQueryString(nextFilters).trim();
  if (!rawQuery || rawQuery === "?") {
    return "/tienda";
  }
  return rawQuery.startsWith("?") ? `/tienda${rawQuery}` : `/tienda?${rawQuery}`;
}

interface SearchKeywordFormProps {
  initialQuery: string;
  isPending: boolean;
  onApplyQuery: (query: string | undefined) => void;
}

/**
 * Formulario accesible de búsqueda por palabra clave en el catálogo.
 */
function SearchKeywordForm({
  initialQuery,
  isPending,
  onApplyQuery,
}: SearchKeywordFormProps) {
  const inputId = useId();
  const [draftQuery, setDraftQuery] = useState(initialQuery);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = draftQuery.trim();
    onApplyQuery(cleaned.length > 0 ? cleaned : undefined);
  }

  function handleClear() {
    setDraftQuery("");
    onApplyQuery(undefined);
  }

  return (
    <form
      role="search"
      aria-label="Buscar prendas en el catálogo"
      onSubmit={handleSubmit}
      className="flex w-full items-stretch sm:max-w-md"
    >
      <label htmlFor={inputId} className="sr-only">
        Buscar por nombre de prenda, color o tejido
      </label>

      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-secondary"
        />
        <input
          id={inputId}
          type="search"
          name="q"
          value={draftQuery}
          onChange={(event) => setDraftQuery(event.target.value)}
          placeholder="Buscar camiseta, color o tejido..."
          autoComplete="off"
          className="min-h-11 w-full border border-bg-dark/30 bg-bg-primary py-2 pr-11 pl-10 text-sm text-text-primary placeholder:text-text-secondary focus:border-brand-ocean"
        />

        {draftQuery.length > 0 ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Borrar texto de búsqueda"
            className="absolute top-0 right-0 inline-flex h-11 w-11 items-center justify-center text-text-secondary transition-colors hover:text-text-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-11 shrink-0 items-center justify-center border border-l-0 border-bg-dark bg-bg-dark px-4 text-xs font-semibold uppercase tracking-[0.12em] text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:opacity-60"
      >
        Buscar
      </button>
    </form>
  );
}

interface PriceRangeFormProps {
  initialMin?: number;
  initialMax?: number;
  minCatalogPriceCents: number;
  maxCatalogPriceCents: number;
  isPending: boolean;
  onApplyPriceRange: (minDollars?: number, maxDollars?: number) => void;
}

/**
 * Formulario de rango de precios en USD con validación accesible de límites.
 */
function PriceRangeForm({
  initialMin,
  initialMax,
  minCatalogPriceCents,
  maxCatalogPriceCents,
  isPending,
  onApplyPriceRange,
}: PriceRangeFormProps) {
  const minInputId = useId();
  const maxInputId = useId();
  const errorId = useId();

  const [minText, setMinText] = useState(
    initialMin !== undefined ? String(initialMin) : "",
  );
  const [maxText, setMaxText] = useState(
    initialMax !== undefined ? String(initialMax) : "",
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const minPlaceholder = String(Math.floor(minCatalogPriceCents / 100));
  const maxPlaceholder = String(Math.ceil(maxCatalogPriceCents / 100));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedMin = minText.trim();
    const trimmedMax = maxText.trim();

    const parsedMin =
      trimmedMin.length > 0 ? Number.parseFloat(trimmedMin) : undefined;
    const parsedMax =
      trimmedMax.length > 0 ? Number.parseFloat(trimmedMax) : undefined;

    if (
      (parsedMin !== undefined && (!Number.isFinite(parsedMin) || parsedMin < 0)) ||
      (parsedMax !== undefined && (!Number.isFinite(parsedMax) || parsedMax < 0))
    ) {
      setValidationError("Ingresa montos válidos en dólares mayores o iguales a 0.");
      return;
    }

    if (
      parsedMin !== undefined &&
      parsedMax !== undefined &&
      parsedMin > parsedMax
    ) {
      setValidationError(
        "El precio mínimo no puede ser mayor que el precio máximo.",
      );
      return;
    }

    setValidationError(null);
    onApplyPriceRange(parsedMin, parsedMax);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <p className="font-mono text-[11px] text-text-secondary">
        Rango en tienda: {formatUsdFromCents(minCatalogPriceCents)} —{" "}
        {formatUsdFromCents(maxCatalogPriceCents)}
      </p>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor={minInputId}
            className="mb-1 block font-mono text-[11px] uppercase tracking-[0.1em] text-text-secondary"
          >
            Mín (USD)
          </label>
          <input
            id={minInputId}
            name="minPriceDollars"
            type="number"
            inputMode="decimal"
            min={0}
            step="1"
            value={minText}
            onChange={(event) => {
              setMinText(event.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder={minPlaceholder}
            aria-invalid={validationError ? true : undefined}
            aria-describedby={validationError ? errorId : undefined}
            className="min-h-11 w-full border border-bg-dark/30 bg-bg-primary px-3 font-mono text-sm text-text-primary placeholder:text-text-secondary focus:border-brand-ocean"
          />
        </div>

        <div>
          <label
            htmlFor={maxInputId}
            className="mb-1 block font-mono text-[11px] uppercase tracking-[0.1em] text-text-secondary"
          >
            Máx (USD)
          </label>
          <input
            id={maxInputId}
            name="maxPriceDollars"
            type="number"
            inputMode="decimal"
            min={0}
            step="1"
            value={maxText}
            onChange={(event) => {
              setMaxText(event.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder={maxPlaceholder}
            aria-invalid={validationError ? true : undefined}
            aria-describedby={validationError ? errorId : undefined}
            className="min-h-11 w-full border border-bg-dark/30 bg-bg-primary px-3 font-mono text-sm text-text-primary placeholder:text-text-secondary focus:border-brand-ocean"
          />
        </div>
      </div>

      {/* Texto de error con token #C83E1F verificando contraste AA >= 4.5:1 sobre blanco */}
      {validationError ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium leading-relaxed text-brand-flame-text"
        >
          {validationError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-11 w-full items-center justify-center border border-bg-dark bg-bg-surface px-4 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse disabled:opacity-60"
      >
        Aplicar rango
      </button>
    </form>
  );
}

/**
 * Sistema completo de filtrado, búsqueda y ordenamiento del catálogo Brenki Shop.
 * Opera mediante parámetros URL compartibles (`/tienda?...`), barra lateral sticky en escritorio
 * y panel modal accesible en móvil con soporte de teclado y anuncio `aria-live`.
 */
export function CatalogFilters({
  facets,
  appliedFilters,
  totalCount,
  children,
}: CatalogFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const sortSelectId = useId();
  const mobileSortSelectId = useId();
  const mobileDialogTitleId = useId();

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDialogRef = useRef<HTMLDivElement>(null);

  // Gestión de teclado (Escape + ciclo de foco Tab) y bloqueo de scroll cuando el drawer móvil está abierto
  useEffect(() => {
    if (!isMobileDrawerOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileCloseButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsMobileDrawerOpen(false);
        mobileTriggerRef.current?.focus();
        return;
      }

      if (event.key === "Tab" && mobileDialogRef.current) {
        const focusableElements =
          mobileDialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );

        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        const activeElement = document.activeElement;

        if (!mobileDialogRef.current.contains(activeElement)) {
          event.preventDefault();
          firstElement.focus();
          return;
        }

        if (event.shiftKey && activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        } else if (!event.shiftKey && activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileDrawerOpen]);

  function closeMobileDrawerAndRestoreFocus() {
    setIsMobileDrawerOpen(false);
    mobileTriggerRef.current?.focus();
  }

  /**
   * Actualiza los filtros fusionando los cambios sobre los parámetros actuales y navegando sin recarga completa.
   */
  function updateFilters(patch: Partial<CatalogFilterParams>) {
    const mergedFilters: CatalogFilterParams = {
      ...appliedFilters,
      ...patch,
    };

    const nextHref = buildStoreCatalogHref(mergedFilters);
    startTransition(() => {
      router.push(nextHref, { scroll: false });
    });
  }

  /**
   * Restablece todos los filtros activos volviendo al listado limpio de la tienda.
   * Si se invoca desde el diálogo móvil, restaura el foco al botón disparador.
   */
  function clearAllFilters() {
    const shouldRestoreMobileFocus = isMobileDrawerOpen;
    setIsMobileDrawerOpen(false);
    if (shouldRestoreMobileFocus) {
      mobileTriggerRef.current?.focus();
    }
    startTransition(() => {
      router.push("/tienda", { scroll: false });
    });
  }

  // Construcción de etiquetas legibles para los chips de filtros activos
  const activeCategoryName = facets.categories.find(
    (cat) => cat.slug === appliedFilters.category,
  )?.name;

  const activeBrandName = facets.brands.find(
    (brand) => brand.slug === appliedFilters.brand,
  )?.name;

  const activeChips: ActiveFilterChip[] = [];

  if (appliedFilters.q) {
    activeChips.push({
      id: "q",
      label: `Búsqueda: "${appliedFilters.q}"`,
      onRemove: () => updateFilters({ q: undefined }),
    });
  }

  if (appliedFilters.category) {
    activeChips.push({
      id: "category",
      label: `Categoría: ${activeCategoryName ?? appliedFilters.category}`,
      onRemove: () => updateFilters({ category: undefined }),
    });
  }

  if (appliedFilters.brand) {
    activeChips.push({
      id: "brand",
      label: `Marca: ${activeBrandName ?? appliedFilters.brand}`,
      onRemove: () => updateFilters({ brand: undefined }),
    });
  }

  if (appliedFilters.size) {
    activeChips.push({
      id: "size",
      label: `Talla: ${appliedFilters.size === "UNICA" ? "ÚNICA" : appliedFilters.size}`,
      onRemove: () => updateFilters({ size: undefined }),
    });
  }

  if (appliedFilters.color) {
    activeChips.push({
      id: "color",
      label: `Color: ${appliedFilters.color}`,
      onRemove: () => updateFilters({ color: undefined }),
    });
  }

  if (
    appliedFilters.minPriceDollars !== undefined ||
    appliedFilters.maxPriceDollars !== undefined
  ) {
    const minLabel =
      appliedFilters.minPriceDollars !== undefined
        ? `$${appliedFilters.minPriceDollars}`
        : "$0";
    const maxLabel =
      appliedFilters.maxPriceDollars !== undefined
        ? `$${appliedFilters.maxPriceDollars}`
        : "Sin tope";
    activeChips.push({
      id: "price",
      label: `Precio: ${minLabel} – ${maxLabel}`,
      onRemove: () =>
        updateFilters({
          minPriceDollars: undefined,
          maxPriceDollars: undefined,
        }),
    });
  }

  if (appliedFilters.inStockOnly) {
    activeChips.push({
      id: "inStockOnly",
      label: "Solo disponibles en stock",
      onRemove: () => updateFilters({ inStockOnly: false }),
    });
  }

  const activeFilterCount = activeChips.length;

  /**
   * Renderiza los bloques de facetas reutilizados tanto en la barra lateral desktop como en el drawer móvil.
   */
  function renderFilterControls(contextPrefix: "desktop" | "mobile") {
    const stockCheckboxId = `${contextPrefix}-in-stock-only`;

    return (
      <div className="space-y-6">
        {/* 1. Disponibilidad inmediata */}
        <div className="border-b border-bg-dark/15 pb-5">
          <label
            htmlFor={stockCheckboxId}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3"
          >
            <span className="text-sm font-semibold text-text-primary">
              Solo productos en stock
            </span>
            <input
              id={stockCheckboxId}
              type="checkbox"
              checked={appliedFilters.inStockOnly}
              onChange={(event) =>
                updateFilters({ inStockOnly: event.target.checked })
              }
              className="h-5 w-5 accent-brand-ocean"
            />
          </label>
        </div>

        {/* 2. Categoría */}
        {facets.categories.length > 0 ? (
          <fieldset className="space-y-2.5 border-b border-bg-dark/15 pb-5">
            <legend className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
              Categoría
            </legend>

            <div className="flex flex-col gap-1 pt-1">
              <button
                type="button"
                aria-pressed={!appliedFilters.category}
                onClick={() => updateFilters({ category: undefined })}
                className={cn(
                  "flex min-h-11 items-center justify-between px-3 text-left text-sm transition-colors",
                  !appliedFilters.category
                    ? "bg-bg-dark font-semibold text-text-inverse"
                    : "text-text-primary hover:bg-bg-primary",
                )}
              >
                <span>Todas las categorías</span>
              </button>

              {facets.categories.map((category) => {
                const isSelected = appliedFilters.category === category.slug;
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      updateFilters({
                        category: isSelected ? undefined : category.slug,
                      })
                    }
                    className={cn(
                      "flex min-h-11 items-center justify-between px-3 text-left text-sm transition-colors",
                      isSelected
                        ? "bg-bg-dark font-semibold text-text-inverse"
                        : "text-text-primary hover:bg-bg-primary",
                    )}
                  >
                    <span>{category.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {/* 3. Marca */}
        {facets.brands.length > 0 ? (
          <fieldset className="space-y-2.5 border-b border-bg-dark/15 pb-5">
            <legend className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
              Marca
            </legend>

            <div className="flex flex-col gap-1 pt-1">
              <button
                type="button"
                aria-pressed={!appliedFilters.brand}
                onClick={() => updateFilters({ brand: undefined })}
                className={cn(
                  "flex min-h-11 items-center justify-between px-3 text-left text-sm transition-colors",
                  !appliedFilters.brand
                    ? "bg-bg-dark font-semibold text-text-inverse"
                    : "text-text-primary hover:bg-bg-primary",
                )}
              >
                <span>Todas las marcas</span>
              </button>

              {facets.brands.map((brand) => {
                const isSelected = appliedFilters.brand === brand.slug;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      updateFilters({
                        brand: isSelected ? undefined : brand.slug,
                      })
                    }
                    className={cn(
                      "flex min-h-11 items-center justify-between px-3 text-left text-sm transition-colors",
                      isSelected
                        ? "bg-bg-dark font-semibold text-text-inverse"
                        : "text-text-primary hover:bg-bg-primary",
                    )}
                  >
                    <span>{brand.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {/* 4. Talla (targets táctiles >= 44x44px) */}
        {facets.sizes.length > 0 ? (
          <fieldset className="space-y-2.5 border-b border-bg-dark/15 pb-5">
            <legend className="flex w-full items-center justify-between font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
              <span>Talla</span>
              {appliedFilters.size ? (
                <span className="text-brand-ocean">
                  {appliedFilters.size === "UNICA"
                    ? "ÚNICA"
                    : appliedFilters.size}
                </span>
              ) : null}
            </legend>

            <div className="grid grid-cols-3 gap-2 pt-1 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
              {facets.sizes.map((sizeOption: ClothingSize) => {
                const isSelected = appliedFilters.size === sizeOption;
                const sizeLabel =
                  sizeOption === "UNICA" ? "ÚNICA" : sizeOption;

                return (
                  <button
                    key={sizeOption}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Filtrar por talla ${sizeLabel}`}
                    onClick={() =>
                      updateFilters({
                        size: isSelected ? undefined : sizeOption,
                      })
                    }
                    className={cn(
                      "inline-flex min-h-11 min-w-11 items-center justify-center border px-2 font-mono text-xs font-semibold transition-colors",
                      sizeOption === "UNICA" ? "col-span-2" : undefined,
                      isSelected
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

        {/* 5. Color con contraste dinámico WCAG 2.1 AA */}
        {facets.colors.length > 0 ? (
          <fieldset className="space-y-2.5 border-b border-bg-dark/15 pb-5">
            <legend className="flex w-full items-center justify-between font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
              <span>Color</span>
              {appliedFilters.color ? (
                <span className="font-sans text-xs font-medium capitalize text-text-secondary">
                  {appliedFilters.color}
                </span>
              ) : null}
            </legend>

            <div className="flex flex-wrap gap-2 pt-1">
              {facets.colors.map((swatch) => {
                const safeHex = normalizeHexColor(swatch.colorHex);
                const isLight = isLightColorSwatch(safeHex);
                const useDarkInk = shouldUseDarkContrastInk(safeHex);
                const isSelected =
                  appliedFilters.color?.toLowerCase() ===
                  swatch.colorName.toLowerCase();

                return (
                  <button
                    key={swatch.colorName}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Filtrar por color ${swatch.colorName}`}
                    title={swatch.colorName}
                    onClick={() =>
                      updateFilters({
                        color: isSelected ? undefined : swatch.colorName,
                      })
                    }
                    className={cn(
                      "inline-flex min-h-11 min-w-11 items-center justify-center border transition-transform hover:scale-105",
                      isSelected
                        ? "border-brand-ocean ring-2 ring-brand-ocean ring-offset-2 ring-offset-bg-surface"
                        : "border-transparent hover:border-bg-dark/30",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center border",
                        isLight ? "border-bg-dark/50" : "border-bg-dark/25",
                      )}
                      style={{ backgroundColor: safeHex }}
                    >
                      {isSelected ? (
                        <Check
                          aria-hidden="true"
                          className={cn(
                            "h-4 w-4 stroke-[2.5]",
                            useDarkInk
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

        {/* 6. Rango de precios en USD */}
        <div className="space-y-2.5">
          <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
            Precio en USD
          </h3>

          <PriceRangeForm
            key={`${contextPrefix}-${appliedFilters.minPriceDollars ?? ""}-${appliedFilters.maxPriceDollars ?? ""}`}
            initialMin={appliedFilters.minPriceDollars}
            initialMax={appliedFilters.maxPriceDollars}
            minCatalogPriceCents={facets.minCatalogPriceCents}
            maxCatalogPriceCents={facets.maxCatalogPriceCents}
            isPending={isPending}
            onApplyPriceRange={(minPriceDollars, maxPriceDollars) =>
              updateFilters({ minPriceDollars, maxPriceDollars })
            }
          />
        </div>
      </div>
    );
  }

  const resultsStatusText = isPending
    ? "Actualizando resultados del catálogo..."
    : `${totalCount} ${totalCount === 1 ? "producto encontrado" : "productos encontrados"}${
        activeFilterCount > 0
          ? ` con ${activeFilterCount} ${activeFilterCount === 1 ? "filtro activo" : "filtros activos"}`
          : ""
      }`;

  return (
    <div className="space-y-6">
      {/* Barra superior: buscador, conteo accesible aria-live, botón móvil y selector de ordenamiento */}
      <div className="border border-bg-dark/15 bg-bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchKeywordForm
            key={appliedFilters.q ?? ""}
            initialQuery={appliedFilters.q ?? ""}
            isPending={isPending}
            onApplyQuery={(q) => updateFilters({ q })}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            {/* Región aria-live montada permanentemente para lectores de pantalla */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="flex items-center gap-2 font-mono text-xs text-text-secondary"
            >
              {isPending ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-brand-ocean"
                  aria-hidden="true"
                />
              ) : null}
              <span>{resultsStatusText}</span>
            </div>

            <div className="flex w-full items-center gap-2.5 sm:w-auto">
              {/* Botón disparador del panel de filtros en pantallas móviles/tablets */}
              <button
                ref={mobileTriggerRef}
                type="button"
                aria-expanded={isMobileDrawerOpen}
                aria-controls="mobile-catalog-filters-dialog"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-4 text-xs font-semibold uppercase tracking-[0.12em] text-text-primary transition-colors hover:bg-bg-dark hover:text-text-inverse sm:flex-initial lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filtrar y ordenar</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center bg-brand-ocean px-1.5 font-mono text-[11px] font-bold text-bg-surface">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {/* Selector de ordenamiento en escritorio y tablet */}
              <div className="hidden items-center gap-2 sm:flex">
                <label
                  htmlFor={sortSelectId}
                  className="font-mono text-xs uppercase tracking-[0.12em] text-text-secondary"
                >
                  Ordenar:
                </label>
                <select
                  id={sortSelectId}
                  name="sort"
                  value={appliedFilters.sort}
                  onChange={(event) =>
                    updateFilters({
                      sort: event.target.value as CatalogSortOption,
                    })
                  }
                  className="min-h-11 border border-bg-dark/30 bg-bg-primary px-3 text-sm font-medium text-text-primary focus:border-brand-ocean"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Tira de chips con filtros aplicados y acción rápida de limpieza */}
        {activeChips.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-bg-dark/15 pt-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
              Filtros activos:
            </span>

            {activeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onRemove}
                aria-label={`Quitar filtro ${chip.label}`}
                className="inline-flex min-h-11 items-center gap-1.5 border border-bg-dark/30 bg-bg-primary px-3.5 py-2 text-xs font-medium text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-editorial/60"
              >
                <span>{chip.label}</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}

            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex min-h-11 items-center px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-brand-ocean underline underline-offset-4 transition-colors hover:text-text-primary"
            >
              Limpiar filtros
            </button>
          </div>
        ) : null}
      </div>

      {/* Cuerpo principal: barra lateral sticky en escritorio + cuadrícula de resultados */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <aside
          aria-label="Filtros del catálogo"
          className="hidden border border-bg-dark/15 bg-bg-surface p-5 lg:sticky lg:top-24 lg:col-span-3 lg:block"
        >
          <div className="mb-5 flex items-center justify-between border-b border-bg-dark/15 pb-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-text-primary">
              Filtros
            </h2>
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex min-h-11 items-center px-2 font-mono text-[11px] font-medium text-brand-ocean underline underline-offset-4 hover:text-text-primary"
              >
                Limpiar ({activeFilterCount})
              </button>
            ) : null}
          </div>

          {renderFilterControls("desktop")}
        </aside>

        {children ? (
          <div
            className={cn(
              "lg:col-span-9",
              isPending ? "opacity-65 transition-opacity" : undefined,
            )}
          >
            {children}
          </div>
        ) : null}
      </div>

      {/* Drawer modal accesible para móvil y pantallas pequeñas */}
      {isMobileDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          {/* Fondo semitransparente para cerrar al tocar fuera */}
          <div
            aria-hidden="true"
            onClick={closeMobileDrawerAndRestoreFocus}
            className="fixed inset-0 bg-bg-dark/60 backdrop-blur-[1px]"
          />

          <div
            ref={mobileDialogRef}
            id="mobile-catalog-filters-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={mobileDialogTitleId}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-bg-dark bg-bg-surface shadow-2xl"
          >
            {/* Cabecera del diálogo móvil */}
            <div className="flex items-center justify-between border-b border-bg-dark/15 px-5 py-4">
              <div>
                <h2
                  id={mobileDialogTitleId}
                  className="font-display text-lg font-bold tracking-tight text-text-primary"
                >
                  Filtrar y ordenar
                </h2>
                <p className="font-mono text-[11px] text-text-secondary">
                  {totalCount}{" "}
                  {totalCount === 1 ? "prenda disponible" : "prendas disponibles"}
                </p>
              </div>

              <button
                ref={mobileCloseButtonRef}
                type="button"
                onClick={closeMobileDrawerAndRestoreFocus}
                aria-label="Cerrar panel de filtros"
                className="inline-flex h-11 w-11 items-center justify-center border border-bg-dark/20 text-text-primary transition-colors hover:bg-bg-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Contenido desplazable del drawer */}
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {/* Selector de ordenamiento incluido en móvil */}
              <div className="space-y-2 border-b border-bg-dark/15 pb-5">
                <label
                  htmlFor={mobileSortSelectId}
                  className="block font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
                >
                  Ordenar por
                </label>
                <select
                  id={mobileSortSelectId}
                  name="sort"
                  value={appliedFilters.sort}
                  onChange={(event) =>
                    updateFilters({
                      sort: event.target.value as CatalogSortOption,
                    })
                  }
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-primary px-3 text-sm font-medium text-text-primary focus:border-brand-ocean"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {renderFilterControls("mobile")}
            </div>

            {/* Pie fijo del drawer móvil con acciones de limpieza y confirmación */}
            <div className="grid grid-cols-2 gap-3 border-t border-bg-dark/15 bg-bg-primary p-4">
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex min-h-12 items-center justify-center border border-bg-dark bg-bg-surface px-4 text-xs font-semibold uppercase tracking-[0.12em] text-text-primary transition-colors hover:bg-bg-editorial/60"
              >
                Limpiar todo
              </button>

              <button
                type="button"
                onClick={closeMobileDrawerAndRestoreFocus}
                className="inline-flex min-h-12 items-center justify-center bg-bg-dark px-4 text-xs font-semibold uppercase tracking-[0.12em] text-text-inverse transition-colors hover:bg-bg-dark-elevated"
              >
                Ver resultados ({totalCount})
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
