"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Boxes,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Tag,
  X,
} from "lucide-react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils/cn";

/** Enlace de navegación del menú administrativo. */
interface AdminNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    href: "/admin",
    label: "Resumen",
    description: "Indicadores, alertas y actividad reciente",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/admin/productos",
    label: "Productos",
    description: "Catálogo, variantes e imágenes",
    icon: Package,
  },
  {
    href: "/admin/stock",
    label: "Stock rápido",
    description: "Ajustes de inventario y movimientos",
    icon: Boxes,
  },
  {
    href: "/admin/promociones",
    label: "Promociones",
    description: "Cupones y campañas de descuento",
    icon: Tag,
  },
  {
    href: "/admin/pedidos",
    label: "Pedidos",
    description: "Verificación de pagos y despachos",
    icon: ShoppingBag,
  },
  {
    href: "/admin/configuracion",
    label: "Configuración",
    description: "Envíos, IVA, banco, marcas y categorías",
    icon: Settings,
  },
];

export interface AdminShellProps {
  /** Nombre completo del administrador autenticado. */
  adminName: string | null;
  /** Correo electrónico del administrador autenticado. */
  adminEmail: string;
  /** Contenido principal de la sección administrativa. */
  children: React.ReactNode;
}

/**
 * Contenedor estructural del Panel de Administración de Brenki Shop.
 * Incluye barra lateral oscura fija en escritorio y menú desplegable accesible en móvil.
 */
export function AdminShell({
  adminName,
  adminEmail,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  /** Determina si una ruta del menú corresponde a la sección activa. */
  const isRouteActive = (item: AdminNavItem): boolean => {
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  // Cierra el menú móvil al presionar la tecla Escape y devuelve el foco al botón de apertura.
  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const displayName = adminName?.trim() || "Administrador";

  return (
    <div className="min-h-screen bg-[#F2F2F2] text-[#0D0D0D] lg:flex">
      {/* Enlace de salto para navegación rápida por teclado */}
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#0D0D0D] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-[#F2F2F2] focus:outline-2 focus:outline-[#659DBF]"
      >
        Saltar al contenido principal
      </a>

      {/* Barra superior exclusiva para móvil y tablet */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#252126] bg-[#0D0D0D] px-4 py-3 text-[#F2F2F2] lg:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="flex items-center gap-2.5 focus-visible:outline-[#659DBF]"
            aria-label="Ir al resumen del panel de administración"
          >
            <BrandLogo variant="wordmark" tone="light" className="h-6 w-auto" />
            <span className="border border-[#659DBF] bg-[#252126] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-[#F2F2F2]">
              ADMIN
            </span>
          </Link>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-expanded={mobileMenuOpen}
          aria-controls="admin-mobile-drawer"
          aria-label="Abrir menú de navegación administrativa"
          className="inline-flex min-h-11 min-w-11 items-center justify-center border border-[#252126] bg-[#252126] text-[#F2F2F2] transition-colors hover:border-[#659DBF] focus-visible:outline-[#659DBF]"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Menú desplegable accesible para dispositivos móviles */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de administración"
          id="admin-mobile-drawer"
        >
          <button
            type="button"
            aria-label="Cerrar menú de administración"
            onClick={() => {
              setMobileMenuOpen(false);
              menuButtonRef.current?.focus();
            }}
            className="fixed inset-0 bg-[#0D0D0D]/70"
          />

          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-[#252126] bg-[#0D0D0D] text-[#F2F2F2]">
            <div className="flex items-center justify-between border-b border-[#252126] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <BrandLogo
                  variant="wordmark"
                  tone="light"
                  className="h-6 w-auto"
                />
                <span className="border border-[#659DBF] bg-[#252126] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-[#F2F2F2]">
                  ADMIN
                </span>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  menuButtonRef.current?.focus();
                }}
                aria-label="Cerrar menú"
                className="inline-flex min-h-11 min-w-11 items-center justify-center border border-[#252126] bg-[#252126] text-[#F2F2F2] hover:border-[#659DBF] focus-visible:outline-[#659DBF]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Secciones de administración"
              className="flex-1 overflow-y-auto px-3 py-4"
            >
              <ul className="space-y-1">
                {ADMIN_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center gap-3 border px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-[#659DBF]",
                          active
                            ? "border-[#659DBF] bg-[#252126] text-[#F2F2F2]"
                            : "border-transparent text-[#D9CDBF] hover:border-[#252126] hover:bg-[#252126]/60 hover:text-[#F2F2F2]",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-[#659DBF]" : "text-[#D9CDBF]",
                          )}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="border-t border-[#252126] p-4">
              <div className="mb-3 bg-[#252126] px-3 py-2.5">
                <p className="truncate text-xs font-semibold text-[#F2F2F2]">
                  {displayName}
                </p>
                <p className="truncate font-mono text-[11px] text-[#D9CDBF]">
                  {adminEmail}
                </p>
              </div>
              <Link
                href="/"
                className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#D9CDBF]/40 px-3 py-2 text-sm font-medium text-[#F2F2F2] transition-colors hover:border-[#659DBF] hover:bg-[#252126] focus-visible:outline-[#659DBF]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Volver a la tienda</span>
              </Link>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Barra lateral fija en escritorio */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#252126] lg:bg-[#0D0D0D] lg:text-[#F2F2F2]">
        <div className="border-b border-[#252126] px-6 py-5">
          <Link
            href="/admin"
            className="flex items-center gap-3 focus-visible:outline-[#659DBF]"
            aria-label="Ir al resumen del panel de administración"
          >
            <BrandLogo variant="wordmark" tone="light" className="h-7 w-auto" />
            <span className="border border-[#659DBF] bg-[#252126] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-[#F2F2F2]">
              ADMIN
            </span>
          </Link>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-[#D9CDBF]">
            Manta, Ecuador · Gestión
          </p>
        </div>

        <nav
          aria-label="Navegación principal de administración"
          className="flex-1 overflow-y-auto px-4 py-5"
        >
          <ul className="space-y-1.5">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 border px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-[#659DBF]",
                      active
                        ? "border-[#659DBF] bg-[#252126] text-[#F2F2F2]"
                        : "border-transparent text-[#D9CDBF] hover:border-[#252126] hover:bg-[#252126]/60 hover:text-[#F2F2F2]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-[#659DBF]" : "text-[#D9CDBF]",
                      )}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-[#252126] p-4">
          <div className="mb-3 border border-[#252126] bg-[#252126] px-3.5 py-2.5">
            <p className="truncate text-xs font-semibold text-[#F2F2F2]">
              {displayName}
            </p>
            <p className="truncate font-mono text-[11px] text-[#D9CDBF]">
              {adminEmail}
            </p>
          </div>
          <Link
            href="/"
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#D9CDBF]/40 px-3 py-2 text-sm font-medium text-[#F2F2F2] transition-colors hover:border-[#659DBF] hover:bg-[#252126] focus-visible:outline-[#659DBF]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver a la tienda</span>
          </Link>
        </div>
      </aside>

      {/* Área de contenido principal */}
      <main
        id="admin-main-content"
        className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8"
      >
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
