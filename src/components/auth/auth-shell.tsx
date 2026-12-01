import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";

export interface AuthShellProps {
  /** Etiqueta técnica superior estilo ficha Brenki. */
  eyebrow: string;
  /** Título principal H1 de la vista de autenticación. */
  title: string;
  /** Subtítulo explicativo breve. */
  description: string;
  /** Contenido del formulario o esqueleto en Suspense. */
  children: ReactNode;
}

/**
 * Contenedor editorial minimalista para las páginas de acceso y seguridad de Brenki Shop.
 * Sigue la estética de etiqueta técnica tejida con bordes nítidos de 1px y sello MADE IN ECUADOR.
 */
export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: AuthShellProps) {
  return (
    <div className="bg-bg-primary px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto w-full max-w-lg">
        {/* Ruta de retorno rápida */}
        <nav aria-label="Ruta de navegación" className="mb-5">
          <ol className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-text-secondary">
            <li>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center transition-colors hover:text-brand-ocean"
              >
                Inicio
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-text-primary">
              {eyebrow}
            </li>
          </ol>
        </nav>

        {/* Tarjeta principal estilo etiqueta técnica Brenki */}
        <section className="border border-bg-dark bg-bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-5 py-3.5 sm:px-7">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-ocean">
              {eyebrow}
            </span>
            <span className="border border-bg-dark/25 bg-bg-surface px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-text-primary">
              MADE IN ECUADOR
            </span>
          </div>

          <div className="p-5 sm:p-8">
            <div className="mb-6 space-y-2 border-b border-bg-dark/15 pb-5">
              <BrandLogo
                variant="wordmark"
                tone="dark"
                decorative
                sizes="120px"
                className="mb-3 h-5 w-auto"
              />
              <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-text-secondary">
                {description}
              </p>
            </div>

            {children}
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Esqueleto de carga accesible para fronteras `<Suspense>` en rutas de autenticación.
 */
export function AuthCardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando formulario de acceso"
      className="space-y-4 py-2"
    >
      <div className="space-y-2">
        <div className="h-4 w-32 bg-bg-editorial/60" />
        <div className="h-11 w-full border border-bg-dark/15 bg-bg-primary" />
      </div>
      <div className="space-y-2">
        <div className="h-4 w-28 bg-bg-editorial/60" />
        <div className="h-11 w-full border border-bg-dark/15 bg-bg-primary" />
      </div>
      <div className="h-12 w-full bg-bg-dark/15" />
      <span className="sr-only">Preparando formulario seguro...</span>
    </div>
  );
}
