"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, MessageCircle, Ruler, Shield } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import type { GarmentSize } from "@/components/store/brenki-care-label";
import { cn } from "@/lib/utils/cn";
import { buildWhatsAppUrl } from "@/lib/utils/currency";

interface BasicColorOption {
  id: string;
  name: string;
  code: string;
  hex: string;
  /** Indica si el tono es claro y requiere borde reforzado e ícono oscuro por WCAG 2.1 AA. */
  isLightSwatch: boolean;
  /** Indica si el texto sobre una tarjeta de este color debe ser oscuro. */
  darkTextOnBg: boolean;
}

/**
 * Los 10 tonos oficiales del catálogo inicial Brenki Basics
 * documentados en la Sección 1.5 de PLANIFICACION_Y_MEMORIA.md.
 */
const BASICS_COLORS: readonly BasicColorOption[] = [
  {
    id: "negro",
    name: "Negro",
    code: "NEG",
    hex: "#0D0D0D",
    isLightSwatch: false,
    darkTextOnBg: false,
  },
  {
    id: "plomo",
    name: "Plomo",
    code: "PLO",
    hex: "#6E6E6E",
    isLightSwatch: false,
    darkTextOnBg: false,
  },
  {
    id: "gris",
    name: "Gris",
    code: "GRI",
    hex: "#E5E5E5",
    isLightSwatch: true,
    darkTextOnBg: true,
  },
  {
    id: "blanco",
    name: "Blanco",
    code: "BLA",
    hex: "#FFFFFF",
    isLightSwatch: true,
    darkTextOnBg: true,
  },
  {
    id: "beige",
    name: "Beige",
    code: "BEI",
    hex: "#F5E6A8",
    isLightSwatch: true,
    darkTextOnBg: true,
  },
  {
    id: "mocca",
    name: "Mocca",
    code: "MOC",
    hex: "#C4A48F",
    isLightSwatch: true,
    darkTextOnBg: true,
  },
  {
    id: "cafe",
    name: "Café",
    code: "CAF",
    hex: "#9E725B",
    isLightSwatch: false,
    darkTextOnBg: true,
  },
  {
    id: "alga",
    name: "Alga",
    code: "ALG",
    hex: "#243015",
    isLightSwatch: false,
    darkTextOnBg: false,
  },
  {
    id: "marino",
    name: "Marino",
    code: "MAR",
    hex: "#1D3C85",
    isLightSwatch: false,
    darkTextOnBg: false,
  },
  {
    id: "olivo",
    name: "Olivo",
    code: "OLI",
    hex: "#6E961E",
    isLightSwatch: false,
    darkTextOnBg: true,
  },
];

const BASICS_SIZES: readonly {
  value: GarmentSize;
  fitNote: string;
}[] = [
  { value: "S", fitNote: "Caída amplia relajada" },
  { value: "M", fitNote: "Corte oversize estándar" },
  { value: "L", fitNote: "Volumen streetwear marcado" },
  { value: "XL", fitNote: "Silueta holgada máxima" },
];

export interface BasicsShowcaseProps {
  /** Indica si la comunicación y pedidos por WhatsApp están habilitados en la tienda. */
  whatsappEnabled?: boolean;
  /** Número oficial de WhatsApp de la tienda. */
  whatsappPhone?: string;
}

/**
 * Showcase interactivo de la colección inicial "Brenki Basics — Oversize Básica".
 * Permite previsualizar los 10 colores oficiales, elegir tallas S–XL y consultar
 * disponibilidad directa por WhatsApp cuando está habilitado, con accesibilidad completa de teclado.
 */
export function BasicsShowcase({
  whatsappEnabled = false,
  whatsappPhone = "",
}: BasicsShowcaseProps) {
  const [selectedColor, setSelectedColor] = useState<BasicColorOption>(
    BASICS_COLORS[0],
  );
  const [selectedSize, setSelectedSize] = useState<GarmentSize>("M");

  const activeSizeMeta =
    BASICS_SIZES.find((item) => item.value === selectedSize) ?? BASICS_SIZES[1];

  const referenceSku = `BRK-BSK-${selectedColor.code}-${selectedSize}`;
  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const whatsappUrl = showWhatsApp
    ? buildWhatsAppUrl(
        normalizedWhatsappPhone,
        `Hola Brenki, quiero consultar disponibilidad de la Camiseta Oversize Básica en color ${selectedColor.name} talla ${selectedSize} (Ref. ${referenceSku}).`,
      )
    : null;

  return (
    <div className="grid grid-cols-1 border border-bg-dark bg-bg-surface lg:grid-cols-12">
      {/* Panel izquierdo: tarjeta cromática editorial del tono seleccionado */}
      <div className="flex flex-col justify-between border-b border-bg-dark lg:col-span-5 lg:border-r lg:border-b-0">
        <div
          className="relative flex min-h-72 flex-col justify-between p-6 transition-colors duration-200 sm:min-h-88 sm:p-8"
          style={{ backgroundColor: selectedColor.hex }}
        >
          {/* Encabezado de la muestra de color con contraste garantizado */}
          <div className="flex items-start justify-between gap-4">
            <span
              className={cn(
                "inline-flex items-center border px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em]",
                selectedColor.darkTextOnBg
                  ? "border-bg-dark/40 bg-bg-surface/85 text-text-primary"
                  : "border-text-inverse/35 bg-bg-dark/60 text-text-inverse",
              )}
            >
              COLOR {selectedColor.code}
            </span>

            <span
              className={cn(
                "font-mono text-xs font-medium tracking-wider",
                selectedColor.darkTextOnBg
                  ? "text-text-primary"
                  : "text-text-inverse",
              )}
            >
              {selectedColor.hex}
            </span>
          </div>

          {/* Sello gráfico central de Brenki adaptado al contraste del tono */}
          <div className="my-8 flex flex-col items-center justify-center gap-3 text-center">
            <BrandLogo
              variant="flame"
              tone={selectedColor.darkTextOnBg ? "dark" : "light"}
              decorative
              sizes="80px"
              className="h-18 w-auto opacity-90 sm:h-22"
            />
            <p
              className={cn(
                "font-display text-2xl font-bold tracking-tight sm:text-3xl",
                selectedColor.darkTextOnBg
                  ? "text-text-primary"
                  : "text-text-inverse",
              )}
            >
              {selectedColor.name}
            </p>
          </div>

          {/* Tira técnica inferior sobre la muestra */}
          <div
            className={cn(
              "flex items-center justify-between border-t pt-3 font-mono text-[11px] uppercase tracking-[0.14em]",
              selectedColor.darkTextOnBg
                ? "border-bg-dark/25 text-text-primary"
                : "border-text-inverse/30 text-text-inverse",
            )}
          >
            <span>OVERSIZE BÁSICA</span>
            <span>TALLA {selectedSize}</span>
          </div>
        </div>

        {/* Barra de datos técnicos fijos de la prenda */}
        <div className="grid grid-cols-2 divide-x divide-bg-dark border-t border-bg-dark bg-bg-primary font-mono text-xs">
          <div className="px-4 py-3">
            <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
              Referencia
            </span>
            <span className="font-medium text-text-primary">{referenceSku}</span>
          </div>
          <div className="px-4 py-3">
            <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
              Tejido
            </span>
            <span className="font-medium text-text-primary">80/20 Algodón</span>
          </div>
        </div>
      </div>

      {/* Panel derecho: selectores accesibles de color, talla y detalles */}
      <div className="flex flex-col justify-between gap-7 p-6 sm:p-8 lg:col-span-7">
        <div className="space-y-6">
          {/* Título y resumen del producto */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-bg-editorial px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-text-primary">
                BRENKI BASICS · DROP 01
              </span>
              <span className="font-mono text-xs text-text-secondary">
                10 colores disponibles
              </span>
            </div>

            <h3 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              Camiseta Oversize Básica Brenki
            </h3>

            <p className="max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
              Corte oversize estructurado con hombros caídos y cuello redondo
              reforzado que conserva su forma lavado tras lavado. Confeccionada
              en mezcla premium 80% algodón y 20% poliéster.
            </p>
          </div>

          {/* Selector de 10 colores oficiales */}
          <fieldset className="space-y-3">
            <legend className="flex w-full items-center justify-between text-sm font-medium text-text-primary">
              <span>
                Color seleccionado:{" "}
                <strong className="font-semibold text-text-primary">
                  {selectedColor.name}
                </strong>
              </span>
              <span className="font-mono text-xs text-text-secondary">
                {selectedColor.hex}
              </span>
            </legend>

            <div className="flex flex-wrap gap-2 sm:gap-2.5">
              {BASICS_COLORS.map((color) => {
                const isSelected = color.id === selectedColor.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Seleccionar color ${color.name}`}
                    title={color.name}
                    onClick={() => setSelectedColor(color)}
                    className={cn(
                      "group relative flex h-11 w-11 items-center justify-center border transition-transform hover:scale-105",
                      isSelected
                        ? "border-brand-ocean ring-2 ring-brand-ocean ring-offset-2 ring-offset-bg-surface"
                        : "border-transparent hover:border-bg-dark/30",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center border",
                        color.isLightSwatch
                          ? "border-bg-dark/50"
                          : "border-bg-dark/20",
                      )}
                      style={{ backgroundColor: color.hex }}
                    >
                      {isSelected ? (
                        <Check
                          className={cn(
                            "h-4 w-4 stroke-[2.5]",
                            color.darkTextOnBg
                              ? "text-text-primary"
                              : "text-text-inverse",
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Selector de tallas S, M, L, XL */}
          <fieldset className="space-y-3">
            <legend className="flex w-full items-center justify-between text-sm font-medium text-text-primary">
              <span>
                Talla:{" "}
                <strong className="font-mono font-semibold">
                  {selectedSize}
                </strong>
              </span>
              <span className="font-mono text-xs text-text-secondary">
                {activeSizeMeta.fitNote}
              </span>
            </legend>

            <div className="grid grid-cols-4 gap-2 sm:max-w-xs">
              {BASICS_SIZES.map((sizeOption) => {
                const isSelected = sizeOption.value === selectedSize;
                return (
                  <button
                    key={sizeOption.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSize(sizeOption.value)}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center border font-mono text-sm font-medium transition-colors",
                      isSelected
                        ? "border-bg-dark bg-bg-dark text-text-inverse"
                        : "border-bg-dark/30 bg-bg-surface text-text-primary hover:border-bg-dark hover:bg-bg-primary",
                    )}
                  >
                    {sizeOption.value}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Especificaciones clave de confección */}
          <div className="grid grid-cols-1 gap-3 border-t border-bg-dark/15 pt-5 sm:grid-cols-2">
            <div className="flex items-start gap-3">
              <Shield
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-text-primary">
                  Cuello reforzado rib
                </p>
                <p className="text-xs leading-relaxed text-text-secondary">
                  Mantiene su estructura y firmeza sin deformarse con el uso.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Ruler
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-text-primary">
                  Corte oversize unisex
                </p>
                <p className="text-xs leading-relaxed text-text-secondary">
                  Hombro caído y caída limpia para uso diario en clima costeño o
                  urbano.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Región aria-live para anunciar cambios de variante + CTA directo */}
        <div className="space-y-3 border-t border-bg-dark/15 pt-5">
          <p className="sr-only" aria-live="polite">
            Variante seleccionada: Camiseta Oversize Básica color{" "}
            {selectedColor.name}, talla {selectedSize}.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {showWhatsApp && whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>
                  Reservar {selectedColor.name} · Talla {selectedSize}
                </span>
              </a>
            ) : null}

            <Link
              href="/producto/camiseta-oversize-basica-brenki"
              className={cn(
                "inline-flex min-h-12 items-center justify-center gap-1.5 px-5 py-3 text-sm font-semibold transition-colors",
                showWhatsApp
                  ? "border border-bg-dark text-text-primary hover:bg-bg-dark hover:text-text-inverse"
                  : "flex-1 bg-bg-dark text-text-inverse hover:bg-bg-dark-elevated",
              )}
            >
              <span>Ver ficha e inventario</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <p className="font-mono text-[11px] text-text-secondary">
            Pagos con PayPhone o Transferencia Bancaria · Envíos a todo el
            Ecuador.
          </p>
        </div>
      </div>
    </div>
  );
}
