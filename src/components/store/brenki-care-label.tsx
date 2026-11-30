import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils/cn";
import type { CareInstructionItem } from "@/types/catalog";
import type { ClothingSize } from "@/types/domain";

/** Tallas oficiales estándar de la línea inicial Brenki Basics. */
export type GarmentSize = "S" | "M" | "L" | "XL";

const DEFAULT_AVAILABLE_SIZES: readonly ClothingSize[] = ["S", "M", "L", "XL"];

const DEFAULT_CARE_INSTRUCTIONS: readonly CareInstructionItem[] = [
  { code: "WASH_30", icon: "wash-30", label: "Lavar máx. 30°C" },
  { code: "NO_BLEACH", icon: "no-bleach", label: "Sin blanqueador" },
  { code: "TUMBLE_LOW", icon: "tumble-low", label: "Secadora baja" },
  { code: "NO_IRON", icon: "no-iron", label: "No planchar" },
];

export interface BrenkiCareLabelProps {
  /** Talla resaltada en el bloque inferior de la ficha técnica (alias principal). */
  size?: ClothingSize;
  /** Talla resaltada (alias mantenido por compatibilidad con bloques editoriales). */
  selectedSize?: ClothingSize;
  /** Lista personalizada de tallas disponibles del producto. */
  availableSizes?: readonly ClothingSize[];
  /** Instrucciones dinámicas de cuidado textil provenientes del catálogo. */
  careInstructions?: readonly CareInstructionItem[];
  /** Variante visual: etiqueta clara sobre fondo claro o versión oscura sobre oscuro. */
  tone?: "light" | "dark";
  /** Composición textil principal de la prenda. */
  composition?: string;
  /** Texto del sello de procedencia. */
  origin?: string;
  /** Clases CSS adicionales para el contenedor raíz. */
  className?: string;
}

/**
 * Ícono vectorial ISO: lavar a máquina a una temperatura máxima de 30°C.
 * Se marca decorativo porque el texto visible adyacente provee la etiqueta accesible.
 */
function Wash30Icon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-6 w-8", className)}
    >
      <path
        d="M3 7L6.5 23.5H29.5L33 7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M4.5 11.5C7 10 9.5 13 12 11.5C14.5 10 17 13 19.5 11.5C22 10 24.5 13 27 11.5C29 10.3 30.5 11.2 31.5 11.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <text
        x="18"
        y="20.5"
        textAnchor="middle"
        fill="currentColor"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="var(--font-mono), monospace"
      >
        30°
      </text>
    </svg>
  );
}

/**
 * Ícono vectorial ISO: no usar blanqueador ni cloro.
 */
function NoBleachIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-6 w-7", className)}
    >
      <path
        d="M16 4L28 24H4L16 4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="miter"
      />
      <path
        d="M5 7L27 23M27 7L5 23"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </svg>
  );
}

/**
 * Ícono vectorial ISO: apto para secadora a baja temperatura.
 */
function TumbleDryLowIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-6 w-6", className)}
    >
      <rect
        x="3.5"
        y="3.5"
        width="21"
        height="21"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle
        cx="14"
        cy="14"
        r="7.25"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle cx="14" cy="14" r="1.8" fill="currentColor" />
    </svg>
  );
}

/**
 * Ícono vectorial ISO: no planchar la prenda ni sus acabados.
 */
function DoNotIronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-6 w-8", className)}
    >
      <path
        d="M10 9H25.5L29.5 21H5.5C6.5 16.2 9.5 14 14.5 14H27"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M7 6L30 23M30 6L7 23"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </svg>
  );
}

/**
 * Resuelve el pictograma vectorial ISO más adecuado según el código o identificador de cuidado.
 */
function CareSymbolGraphic({ item }: { item: CareInstructionItem }) {
  const token = `${item.code} ${item.icon}`.toLowerCase();

  if (token.includes("bleach") || token.includes("cloro")) {
    return <NoBleachIcon />;
  }
  if (token.includes("tumble") || token.includes("dry") || token.includes("secad")) {
    return <TumbleDryLowIcon />;
  }
  if (token.includes("iron") || token.includes("planch")) {
    return <DoNotIronIcon />;
  }
  return <Wash30Icon />;
}

/**
 * Ficha técnica editorial inspirada en las etiquetas textiles oficiales de Brenki.
 * Presenta composición, íconos de cuidado ISO, identidad gráfica, procedencia y tallas.
 */
export function BrenkiCareLabel({
  size,
  selectedSize = "M",
  availableSizes,
  careInstructions,
  tone = "light",
  composition = "80% ALGODÓN · 20% POLIÉSTER",
  origin = "MADE IN ECUADOR",
  className,
}: BrenkiCareLabelProps) {
  const isDark = tone === "dark";
  const logoTone = isDark ? "light" : "dark";
  const highlightedSize = size ?? selectedSize;

  const sizesToRender =
    availableSizes && availableSizes.length > 0
      ? availableSizes
      : DEFAULT_AVAILABLE_SIZES;

  const instructionsToRender =
    careInstructions && careInstructions.length > 0
      ? careInstructions
      : DEFAULT_CARE_INSTRUCTIONS;

  const borderClass = isDark ? "border-text-inverse/85" : "border-bg-dark";
  const mutedTextClass = isDark ? "text-text-inverse/80" : "text-text-secondary";

  return (
    <article
      aria-label="Ficha técnica y cuidado textil oficial de Brenki"
      className={cn(
        "w-full border",
        borderClass,
        isDark
          ? "bg-bg-dark text-text-inverse"
          : "bg-bg-surface text-text-primary",
        className,
      )}
    >
      {/* Fila superior: composición textil e íconos vectoriales de cuidado */}
      <div className={cn("border-b", borderClass)}>
        <div
          className={cn(
            "flex flex-col gap-1 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5",
            borderClass,
          )}
        >
          <p className="font-mono text-xs font-medium uppercase tracking-[0.14em]">
            {composition}
          </p>
          <span
            className={cn(
              "font-mono text-[11px] uppercase tracking-[0.14em]",
              mutedTextClass,
            )}
          >
            OVERSIZE FIT · CUELLO REFORZADO
          </span>
        </div>

        <ul
          aria-label="Instrucciones de cuidado de lavado"
          className={cn(
            "grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0",
            isDark ? "divide-text-inverse/30" : "divide-bg-dark/25",
          )}
        >
          {instructionsToRender.slice(0, 4).map((instruction) => (
            <li
              key={instruction.code}
              className="flex flex-col items-center justify-center gap-1.5 px-3 py-3 text-center"
            >
              <CareSymbolGraphic item={instruction} />
              <span className={cn("font-mono text-[11px]", mutedTextClass)}>
                {instruction.label}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Fila central: isotipo llama a la izquierda y wordmark BRENKI a la derecha */}
      <div
        className={cn(
          "grid grid-cols-1 border-b sm:grid-cols-12",
          borderClass,
        )}
      >
        <div
          className={cn(
            "flex items-center justify-center border-b px-6 py-7 sm:col-span-4 sm:border-r sm:border-b-0",
            borderClass,
          )}
        >
          <BrandLogo
            variant="flame"
            tone={logoTone}
            decorative
            sizes="96px"
            className="h-16 w-auto sm:h-20"
          />
        </div>

        <div className="flex flex-col items-center justify-center gap-3 px-6 py-7 text-center sm:col-span-8">
          <BrandLogo
            variant="wordmark"
            tone={logoTone}
            decorative
            sizes="(max-width: 640px) 220px, 280px"
            className="h-7 w-auto sm:h-9"
          />
          <p
            className={cn(
              "font-mono text-[11px] uppercase tracking-[0.22em]",
              mutedTextClass,
            )}
          >
            MANTA · MANABÍ · SERIE BASICS
          </p>
        </div>
      </div>

      {/* Fila inferior: sello MADE IN ECUADOR e indicador de talla activa */}
      <div className="grid grid-cols-1 sm:grid-cols-12">
        <div
          className={cn(
            "flex items-center justify-between gap-2 border-b px-4 py-3.5 sm:col-span-6 sm:justify-start sm:border-r sm:border-b-0 sm:px-5",
            borderClass,
          )}
        >
          <span className="font-mono text-xs font-medium uppercase tracking-[0.18em]">
            {origin}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "inline-block h-1.5 w-1.5 rounded-full",
              isDark ? "bg-brand-pacific" : "bg-brand-ocean",
            )}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:col-span-6 sm:px-5">
          <span
            className={cn(
              "font-mono text-xs uppercase tracking-[0.16em]",
              mutedTextClass,
            )}
          >
            TALLA:
          </span>
          <ul
            aria-label="Tallas disponibles"
            className="flex flex-wrap items-center gap-1.5 font-mono text-xs"
          >
            {sizesToRender.map((itemSize) => {
              const isSelected = itemSize === highlightedSize;
              return (
                <li
                  key={itemSize}
                  className={cn(
                    "inline-flex h-7 min-w-7 items-center justify-center border px-1.5 font-medium transition-colors",
                    isSelected
                      ? isDark
                        ? "border-text-inverse bg-text-inverse text-bg-dark"
                        : "border-bg-dark bg-bg-dark text-text-inverse"
                      : isDark
                        ? "border-text-inverse/30 text-text-inverse/75"
                        : "border-bg-dark/25 text-text-secondary",
                  )}
                >
                  {itemSize === "UNICA" ? "ÚNICA" : itemSize}
                  {isSelected ? (
                    <span className="sr-only"> (talla destacada)</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </article>
  );
}
