"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Diapositiva de campaña editorial de Brenki Essentials.
 */
interface CampaignSlide {
  id: string;
  code: string;
  tabLabel: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  aspectClass: string;
}

const CAMPAIGN_SLIDES: readonly CampaignSlide[] = [
  {
    id: "essentials",
    code: "01",
    tabLabel: "Tres Cortes",
    eyebrow: "NUEVA COLECCIÓN · BRENKI ESSENTIALS",
    title: "Tres cortes esenciales. Un mismo estándar de calidad.",
    subtitle:
      "Elige tu silueta ideal entre Standar, Boxy Fit y Oversize. Cuello reforzado y confección nacional 80% algodón / 20% poliéster.",
    ctaLabel: "Explorar toda la colección",
    href: "/tienda",
    imageSrc: "/campaigns/essentials-hero.webp",
    imageAlt:
      "Campaña Brenki Essentials mostrando los tres cortes: Standar, Boxy Fit y Oversize",
    aspectClass: "aspect-[16/9]",
  },
  {
    id: "oversize",
    code: "02",
    tabLabel: "Oversize",
    eyebrow: "CORTE OVERSIZE · 10 COLORES",
    title: "Oversize Básica: caída amplia y presencia urbana.",
    subtitle:
      "Hombros caídos, detalle BRENKI en manga y sello en espalda alta. Disponible en 10 tonos neutros y tierra en tallas S a XL.",
    ctaLabel: "Ver Oversize Básica",
    href: "/producto/camiseta-oversize-basica-brenki",
    imageSrc: "/campaigns/oversize-campaign.webp",
    imageAlt:
      "Campaña Camiseta Oversize Básica Brenki Essentials en 10 colores y tallas S a XL",
    aspectClass: "aspect-[16/9]",
  },
  {
    id: "boxy",
    code: "03",
    tabLabel: "Boxy Fit",
    eyebrow: "NUEVO CORTE BOXY FIT · 3 TONOS",
    title: "Boxy Fit Básica: silueta cuadrada y largo equilibrado.",
    subtitle:
      "Proporción contemporánea pensada para combinar con cargos o denim. Disponible en Negro, Blanco y Capuchino en tallas S a XL.",
    ctaLabel: "Ver Boxy Fit Básica",
    href: "/producto/camiseta-boxy-fit-basica-brenki",
    imageSrc: "/campaigns/boxy-campaign.webp",
    imageAlt:
      "Campaña Camiseta Boxy Fit Básica Brenki Essentials en colores negro, blanco y capuchino",
    aspectClass: "aspect-[16/9]",
  },
  {
    id: "standar",
    code: "04",
    tabLabel: "Standar",
    eyebrow: "CORTE CLÁSICO · 10 COLORES",
    title: "Standar Básica: ajuste clásico impecable para cada día.",
    subtitle:
      "La versatilidad del corte tradicional con el cuello reforzado y el tacto superior de Brenki Essentials en tallas S a XL.",
    ctaLabel: "Ver Standar Básica",
    href: "/producto/camiseta-standar-basica-brenki",
    imageSrc: "/campaigns/standar-campaign.webp",
    imageAlt:
      "Campaña Camiseta Standar Básica Brenki Essentials de corte clásico en 10 colores",
    aspectClass: "aspect-[16/9]",
  },
];

const AUTOPLAY_INTERVAL_MS = 6000;

/**
 * Carrusel editorial interactivo de campañas Brenki Essentials.
 * Incluye autoplay respetuoso con `prefers-reduced-motion`, pausa en hover/foco,
 * gestos táctiles (swipe) en móvil y controles accesibles WCAG 2.1 AA.
 */
export function CampaignCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const totalSlides = CAMPAIGN_SLIDES.length;
  const activeSlide = CAMPAIGN_SLIDES[activeIndex] ?? CAMPAIGN_SLIDES[0];

  const goToNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const goToPrevious = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Autoplay automático respetando preferencia del sistema `prefers-reduced-motion`
  useEffect(() => {
    if (isPaused || isHoveredOrFocused) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) return;

    const timer = window.setInterval(goToNext, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, isHoveredOrFocused, goToNext]);

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = touchStartXRef.current - endX;
    touchStartXRef.current = null;

    if (Math.abs(deltaX) < 40) return;
    if (deltaX > 0) {
      goToNext();
    } else {
      goToPrevious();
    }
  }

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Campaña Brenki Essentials — Tres Cortes Esenciales"
      className="border-b border-bg-dark/15 bg-bg-dark text-text-inverse"
      onMouseEnter={() => setIsHoveredOrFocused(true)}
      onMouseLeave={() => setIsHoveredOrFocused(false)}
      onFocusCapture={() => setIsHoveredOrFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsHoveredOrFocused(false);
        }
      }}
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {/* Encabezado de campaña y pestañas rápidas de los 3 cortes */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-brand-flame"
            />
            <span className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-text-inverse/80">
              CAMPAÑA OFICIAL · BRENKI ESSENTIALS
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CAMPAIGN_SLIDES.map((slide, index) => {
              const isCurrent = index === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-pressed={isCurrent}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 border px-3 font-mono text-xs uppercase tracking-[0.1em] transition-colors",
                    isCurrent
                      ? "border-text-inverse bg-text-inverse font-semibold text-bg-dark"
                      : "border-text-inverse/25 bg-transparent text-text-inverse/80 hover:border-text-inverse/60 hover:text-text-inverse",
                  )}
                >
                  <span>{slide.code}</span>
                  <span>{slide.tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenedor principal del carrusel con soporte táctil */}
        <div
          className="grid grid-cols-1 overflow-hidden border border-text-inverse/15 bg-bg-dark-elevated lg:grid-cols-12"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Imagen principal de la campaña */}
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-bg-surface sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:min-h-[430px]">
            <Image
              key={activeSlide.id}
              src={activeSlide.imageSrc}
              alt={activeSlide.imageAlt}
              fill
              preload={activeIndex === 0}
              sizes="(max-width: 1024px) 100vw, 58vw"
              className="object-cover object-center transition-opacity duration-300"
            />

            {/* Controles superpuestos de navegación anterior / siguiente */}
            <div className="pointer-events-none absolute inset-x-3 top-1/2 flex -translate-y-1/2 items-center justify-between">
              <button
                type="button"
                onClick={goToPrevious}
                aria-label="Ver campaña anterior"
                className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center border border-text-inverse/30 bg-bg-dark/80 text-text-inverse backdrop-blur-xs transition-colors hover:bg-bg-dark"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                aria-label="Ver siguiente campaña"
                className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center border border-text-inverse/30 bg-bg-dark/80 text-text-inverse backdrop-blur-xs transition-colors hover:bg-bg-dark"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Panel editorial de información y CTA */}
          <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-5 lg:p-10">
            <div className="space-y-4">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-brand-pacific">
                {activeSlide.code} / {String(totalSlides).padStart(2, "0")} ·{" "}
                {activeSlide.eyebrow}
              </p>

              <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-text-inverse sm:text-3xl">
                {activeSlide.title}
              </h2>

              <p className="text-sm leading-relaxed text-text-inverse/80 sm:text-base">
                {activeSlide.subtitle}
              </p>
            </div>

            <div className="space-y-5">
              <Link
                href={activeSlide.href}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-text-inverse px-6 text-sm font-semibold tracking-wide text-bg-dark transition-colors hover:bg-earth-sand sm:w-auto"
              >
                <span>{activeSlide.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              {/* Controles de progreso y pausa accesibles */}
              <div className="flex items-center justify-between border-t border-text-inverse/15 pt-4">
                <div
                  role="status"
                  aria-live="polite"
                  className="font-mono text-xs uppercase tracking-[0.12em] text-text-inverse/75"
                >
                  Diapositiva {activeIndex + 1} de {totalSlides}
                </div>

                <button
                  type="button"
                  onClick={() => setIsPaused((prev) => !prev)}
                  aria-pressed={isPaused}
                  aria-label={
                    isPaused
                      ? "Reanudar rotación automática del carrusel"
                      : "Pausar rotación automática del carrusel"
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 border border-text-inverse/25 px-3 font-mono text-xs uppercase tracking-[0.1em] text-text-inverse/85 transition-colors hover:border-text-inverse hover:text-text-inverse"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reanudar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
