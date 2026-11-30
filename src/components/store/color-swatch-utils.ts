/**
 * Utilidades de accesibilidad cromática (WCAG 2.1 AA) para muestras de color del catálogo.
 * Calcula luminancia relativa sRGB para decidir bordes de refuerzo e íconos de selección.
 */

const HEX_SHORT_REGEX = /^#([0-9a-fA-F]{3})$/;
const HEX_FULL_REGEX = /^#([0-9a-fA-F]{6})$/;

/** Luminancia relativa precalculada del token oscuro oficial #0D0D0D. */
const DARK_TOKEN_LUMINANCE = 0.00402;

/** Luminancia relativa precalculada del token claro inverso #F2F2F2. */
const LIGHT_TOKEN_LUMINANCE = 0.88792;

/**
 * Normaliza un código hexadecimal a formato `#RRGGBB` seguro.
 * Si recibe un valor inválido, retorna `#0D0D0D` como respaldo seguro.
 */
export function normalizeHexColor(rawHex: string): string {
  const trimmed = rawHex.trim();

  const fullMatch = HEX_FULL_REGEX.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1].toUpperCase()}`;
  }

  const shortMatch = HEX_SHORT_REGEX.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].toUpperCase().split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  return "#0D0D0D";
}

/**
 * Convierte un canal sRGB (0–255) a valor lineal según la especificación WCAG 2.1.
 */
function channelToLinear(channel255: number): number {
  const normalized = channel255 / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

/**
 * Calcula la luminancia relativa WCAG 2.1 (rango `0` negro a `1` blanco) de un color HEX.
 */
export function getRelativeLuminance(rawHex: string): number {
  const safeHex = normalizeHexColor(rawHex);
  const red = Number.parseInt(safeHex.slice(1, 3), 16);
  const green = Number.parseInt(safeHex.slice(3, 5), 16);
  const blue = Number.parseInt(safeHex.slice(5, 7), 16);

  return (
    0.2126 * channelToLinear(red) +
    0.7152 * channelToLinear(green) +
    0.0722 * channelToLinear(blue)
  );
}

/**
 * Calcula la razón de contraste WCAG 2.1 (rango `1` a `21`) entre dos colores HEX.
 */
export function getContrastRatio(firstHex: string, secondHex: string): number {
  const firstLuminance = getRelativeLuminance(firstHex);
  const secondLuminance = getRelativeLuminance(secondHex);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Determina si una muestra de color tiene luminancia media/alta (`>= 0.26`) y requiere borde
 * reforzado (`border-bg-dark/50`, contraste >= 3.53:1) para cumplir WCAG 1.4.11 (>= 3:1)
 * tanto sobre tarjetas blancas (`#FFFFFF`) como sobre el fondo primario (`#F2F2F2`).
 * Cubre tonos como Blanco, Gris, Beige, Rosa y Mocca.
 */
export function isLightColorSwatch(rawHex: string): boolean {
  return getRelativeLuminance(rawHex) >= 0.26;
}

/**
 * Determina si un ícono de verificación (`<Check />`) o etiqueta superpuesta sobre el color HEX
 * logra mayor contraste AA usando tinta oscura (`#0D0D0D`) en lugar de tinta clara (`#F2F2F2`).
 */
export function shouldUseDarkContrastInk(rawHex: string): boolean {
  const luminance = getRelativeLuminance(rawHex);
  const contrastWithDark =
    (luminance + 0.05) / (DARK_TOKEN_LUMINANCE + 0.05);
  const contrastWithLight =
    (LIGHT_TOKEN_LUMINANCE + 0.05) / (luminance + 0.05);

  return contrastWithDark >= contrastWithLight;
}
