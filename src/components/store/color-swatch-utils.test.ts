import { describe, expect, it } from "vitest";

import {
  getContrastRatio,
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";

/**
 * Paleta oficial de 10 colores de la colección inicial Brenki Basics.
 */
const BRENKI_BASICS_PALETTE = [
  { name: "Negro", hex: "#0D0D0D" },
  { name: "Plomo", hex: "#6E6E6E" },
  { name: "Gris", hex: "#E5E5E5" },
  { name: "Blanco", hex: "#FFFFFF" },
  { name: "Beige", hex: "#F5E6A8" },
  { name: "Mocca", hex: "#C4A48F" },
  { name: "Café", hex: "#9E725B" },
  { name: "Rosa", hex: "#F7C5C8" },
  { name: "Marino", hex: "#1D3C85" },
  { name: "Olivo", hex: "#6E961E" },
] as const;

/**
 * Compone un color HEX semitransparente sobre un fondo sólido HEX en espacio sRGB.
 */
function compositeAlphaOverHex(
  foregroundHex: string,
  backgroundHex: string,
  alpha: number,
): string {
  const fg = normalizeHexColor(foregroundHex);
  const bg = normalizeHexColor(backgroundHex);

  const blendChannel = (offset: number) => {
    const fgVal = Number.parseInt(fg.slice(offset, offset + 2), 16);
    const bgVal = Number.parseInt(bg.slice(offset, offset + 2), 16);
    return Math.round(fgVal * alpha + bgVal * (1 - alpha))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  };

  return `#${blendChannel(1)}${blendChannel(3)}${blendChannel(5)}`;
}

describe("color-swatch-utils — Cumplimiento WCAG 2.1 AA en los 10 colores Brenki Basics", () => {
  it("normaliza códigos hexadecimales cortos, largos e inválidos de forma segura", () => {
    expect(normalizeHexColor(" #fff ")).toBe("#FFFFFF");
    expect(normalizeHexColor("#1d3c85")).toBe("#1D3C85");
    expect(normalizeHexColor("invalido")).toBe("#0D0D0D");
  });

  it("garantiza contraste >= 4.5:1 para texto/ícono superpuesto en los 10 colores oficiales", () => {
    for (const color of BRENKI_BASICS_PALETTE) {
      const inkHex = shouldUseDarkContrastInk(color.hex)
        ? "#0D0D0D"
        : "#F2F2F2";
      const ratio = getContrastRatio(color.hex, inkHex);

      expect(
        ratio,
        `El color ${color.name} (${color.hex}) con tinta ${inkHex} debe cumplir >= 4.5:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("garantiza contraste no textual >= 3.0:1 (propio o mediante borde reforzado border-bg-dark/50) contra #FFFFFF y #F2F2F2", () => {
    const backgrounds = ["#FFFFFF", "#F2F2F2"] as const;

    for (const color of BRENKI_BASICS_PALETTE) {
      const usesReinforcedBorder = isLightColorSwatch(color.hex);

      for (const bg of backgrounds) {
        if (usesReinforcedBorder) {
          // El borde `border-bg-dark/50` (#0D0D0D al 50% sobre el contenedor) delimita la muestra clara.
          const effectiveBorderHex = compositeAlphaOverHex("#0D0D0D", bg, 0.5);
          const borderContrast = getContrastRatio(effectiveBorderHex, bg);

          expect(
            borderContrast,
            `El borde reforzado de ${color.name} sobre ${bg} debe cumplir >= 3.0:1`,
          ).toBeGreaterThanOrEqual(3.0);
        } else {
          // Los tonos medios/oscuros deben alcanzar por sí mismos >= 3.0:1 contra ambos fondos.
          const fillContrast = getContrastRatio(color.hex, bg);

          expect(
            fillContrast,
            `El relleno de ${color.name} (${color.hex}) sobre ${bg} debe cumplir >= 3.0:1`,
          ).toBeGreaterThanOrEqual(3.0);
        }
      }
    }
  });
});
