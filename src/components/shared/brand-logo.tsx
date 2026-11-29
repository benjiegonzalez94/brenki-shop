import Image from "next/image";
import { cn } from "@/lib/utils/cn";

/** Variantes gráficas oficiales del sistema de marca Brenki. */
export type BrandLogoVariant = "wordmark" | "flame" | "full" | "round";

/** Tono visual del logotipo según el contraste del fondo contenedor. */
export type BrandLogoTone = "dark" | "light";

interface BrandLogoAsset {
  src: Record<BrandLogoTone, string>;
  width: number;
  height: number;
  defaultAlt: string;
}

/**
 * Inventario estático de activos optimizados en public/brand/ con sus
 * dimensiones intrínsecas exactas para evitar saltos de diseño (CLS = 0).
 */
const BRAND_LOGO_ASSETS: Record<BrandLogoVariant, BrandLogoAsset> = {
  wordmark: {
    src: {
      dark: "/brand/logo-wordmark-dark.webp",
      light: "/brand/logo-wordmark-light.webp",
    },
    width: 640,
    height: 170,
    defaultAlt: "BRENKI — Logotipo tipográfico",
  },
  flame: {
    src: {
      dark: "/brand/logo-flame-dark.webp",
      light: "/brand/logo-flame-light.webp",
    },
    width: 330,
    height: 512,
    defaultAlt: "BRENKI — Isotipo llama",
  },
  full: {
    src: {
      dark: "/brand/logo-full-dark.webp",
      light: "/brand/logo-full-light.webp",
    },
    width: 351,
    height: 640,
    defaultAlt: "BRENKI — Identidad completa",
  },
  round: {
    src: {
      dark: "/brand/logo-round-dark.webp",
      light: "/brand/logo-round-light.webp",
    },
    width: 512,
    height: 512,
    defaultAlt: "BRENKI — Sello circular oficial",
  },
};

export interface BrandLogoProps {
  /** Variante gráfica oficial a renderizar. */
  variant: BrandLogoVariant;
  /** Tono del logo: "dark" para fondos claros y "light" para fondos oscuros. */
  tone?: BrandLogoTone;
  /** Texto alternativo accesible personalizado. */
  alt?: string;
  /** Marca la imagen como decorativa (alt vacío y oculta para lectores de pantalla). */
  decorative?: boolean;
  /** Clases CSS adicionales para controlar el tamaño visual manteniendo proporción. */
  className?: string;
  /** Atributo sizes para optimizar la carga responsiva en next/image. */
  sizes?: string;
  /** Precarga la imagen cuando forma parte del contenido crítico sobre el pliegue. */
  preload?: boolean;
}

/**
 * Componente base de identidad visual de Brenki.
 * Renderiza las variantes oficiales en formato WebP con dimensiones intrínsecas exactas.
 */
export function BrandLogo({
  variant,
  tone = "dark",
  alt,
  decorative = false,
  className,
  sizes,
  preload = false,
}: BrandLogoProps) {
  const asset = BRAND_LOGO_ASSETS[variant];
  const resolvedAlt = decorative ? "" : (alt ?? asset.defaultAlt);

  return (
    <Image
      src={asset.src[tone]}
      alt={resolvedAlt}
      width={asset.width}
      height={asset.height}
      sizes={sizes}
      preload={preload}
      aria-hidden={decorative || undefined}
      className={cn("h-auto w-auto select-none object-contain", className)}
    />
  );
}
