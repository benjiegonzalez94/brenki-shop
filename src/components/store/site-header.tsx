"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Heart,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils/cn";
import { buildWhatsAppUrl } from "@/lib/utils/currency";

interface NavItem {
  label: string;
  href: string;
  highlight?: boolean;
}

/** Enlaces principales de la barra de navegación del storefront. */
const NAV_ITEMS: readonly NavItem[] = [
  { label: "Inicio", href: "/" },
  { label: "Tienda", href: "/tienda", highlight: true },
  { label: "Identidad", href: "/#identidad" },
  { label: "Contacto", href: "/#contacto" },
];

export interface SiteHeaderProps {
  /** Indica si la comunicación y pedidos por WhatsApp están habilitados en la tienda. */
  whatsappEnabled?: boolean;
  /** Número oficial de WhatsApp de la tienda. */
  whatsappPhone?: string;
  /** Controla si se muestra la barra superior de anuncio configurable. */
  announcementEnabled?: boolean;
  /** Texto del anuncio superior proveniente de store_settings. */
  announcementText?: string;
}

/**
 * Encabezado global accesible de Brenki Shop.
 * Conecta sesión activa, acceso administrativo, favoritos sincronizados y CartDrawer,
 * conservando objetivos táctiles >= 44x44px y cero desbordamiento en 320px.
 */
export function SiteHeader({
  whatsappEnabled = false,
  whatsappPhone = "",
  announcementEnabled = true,
  announcementText = "",
}: SiteHeaderProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const { user, cart, isCartOpen, openCart, favoriteIds } = useShopSession();

  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const mobileWhatsAppUrl = showWhatsApp
    ? buildWhatsAppUrl(
        normalizedWhatsappPhone,
        "Hola Brenki, quiero información sobre el catálogo de la tienda",
      )
    : null;
  const resolvedAnnouncement =
    announcementText.trim() || "MANTA, ECUADOR · ENVÍOS A TODO EL PAÍS";

  const cartCount = cart.totalQuantity;
  const favoritesCount = favoriteIds.length;
  const isAuthenticated = Boolean(user);
  const isAdmin = user?.role === "admin";

  const accountHref = isAuthenticated ? "/cuenta" : "/login";
  const accountLabel = isAuthenticated
    ? `Mi cuenta (${user?.fullName || user?.email})`
    : "Iniciar sesión o crear cuenta";
  const favoritesHref = isAuthenticated ? "/cuenta/favoritos" : "/favoritos";

  // Cierra el menú móvil al presionar la tecla Escape y devuelve el foco al botón
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full">
      {/* Barra superior de anuncio oficial */}
      {announcementEnabled && (
        <div className="bg-bg-dark px-4 py-2 text-center text-text-inverse">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] sm:text-xs">
            {resolvedAnnouncement}
          </p>
        </div>
      )}

      {/* Barra principal de navegación */}
      <div className="border-b border-bg-dark/15 bg-bg-primary/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:h-18 sm:gap-4 sm:px-6 lg:px-8">
          {/* Logotipo principal enlazado al inicio */}
          <Link
            href="/"
            aria-label="BRENKI — Ir a la página de inicio"
            className="inline-flex min-h-11 shrink-0 items-center py-2 transition-opacity hover:opacity-80"
          >
            <BrandLogo
              variant="wordmark"
              tone="dark"
              decorative
              sizes="(max-width: 640px) 128px, 152px"
              className="h-5.5 w-auto sm:h-7"
            />
          </Link>

          {/* Navegación principal en escritorio */}
          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "inline-flex min-h-11 items-center px-3.5 text-sm tracking-wide transition-colors hover:text-brand-ocean",
                  item.highlight
                    ? "font-semibold text-text-primary underline decoration-brand-ocean decoration-2 underline-offset-8"
                    : "font-medium text-text-primary",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Acciones rápidas del usuario + botón de menú móvil (>= 44x44px, 0 overflow en 320px) */}
          <div className="flex items-center gap-0.5 sm:gap-1">
            {isAdmin ? (
              <Link
                href="/admin"
                aria-label="Ir al panel de administración"
                title="Panel Admin"
                className="hidden min-h-11 items-center gap-1.5 border border-bg-dark bg-bg-surface px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-text-primary transition-colors hover:bg-bg-editorial/60 lg:inline-flex"
              >
                <ShieldCheck
                  className="h-3.5 w-3.5 text-brand-ocean"
                  aria-hidden="true"
                />
                <span>Admin</span>
              </Link>
            ) : null}

            <Link
              href="/tienda"
              aria-label="Buscar y filtrar prendas en la tienda"
              title="Buscar en la tienda"
              className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </Link>

            <Link
              href={accountHref}
              aria-label={accountLabel}
              title={isAuthenticated ? "Mi cuenta" : "Iniciar sesión"}
              className="relative hidden h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean sm:inline-flex"
            >
              <User className="h-5 w-5" aria-hidden="true" />
              {isAuthenticated ? (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full border border-bg-primary bg-brand-ocean"
                />
              ) : null}
            </Link>

            <Link
              href={favoritesHref}
              aria-label={
                favoritesCount > 0
                  ? `Mis prendas favoritas, ${favoritesCount} ${
                      favoritesCount === 1 ? "guardada" : "guardadas"
                    }`
                  : "Mis prendas favoritas"
              }
              title="Mis favoritos"
              className="relative hidden h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean sm:inline-flex"
            >
              <Heart
                className={cn(
                  "h-5 w-5",
                  favoritesCount > 0
                    ? "fill-brand-flame-text text-brand-flame-text"
                    : undefined,
                )}
                aria-hidden="true"
              />
              {favoritesCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center bg-bg-dark px-1 font-mono text-[10px] font-medium leading-none text-text-inverse"
                >
                  {favoritesCount}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                openCart();
              }}
              aria-expanded={isCartOpen}
              aria-haspopup="dialog"
              aria-label={`Abrir bolsa de compras, ${cartCount} ${
                cartCount === 1 ? "artículo" : "artículos"
              }`}
              title="Bolsa de compras"
              className="relative inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean"
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center px-1 font-mono text-[10px] font-medium leading-none",
                  cartCount > 0
                    ? "bg-brand-ocean text-bg-surface"
                    : "bg-bg-dark text-text-inverse",
                )}
              >
                {cartCount}
              </span>
            </button>

            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation-panel"
              aria-label={
                isMobileMenuOpen
                  ? "Cerrar menú de navegación"
                  : "Abrir menú de navegación"
              }
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-11 w-11 items-center justify-center border border-transparent text-text-primary transition-colors hover:border-bg-dark/20 hover:bg-bg-dark/5 md:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Panel de navegación móvil accesible */}
        <div
          id="mobile-navigation-panel"
          hidden={!isMobileMenuOpen}
          className={cn(
            "border-t border-bg-dark/15 bg-bg-surface md:hidden",
            isMobileMenuOpen ? "block" : "hidden",
          )}
        >
          <nav
            aria-label="Navegación móvil"
            className="mx-auto flex max-w-7xl flex-col px-4 py-3"
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsMobileMenuOpen(false)}
                className={cn(
                  "flex min-h-12 items-center justify-between border-b border-bg-dark/10 py-3 font-display text-base transition-colors last:border-b-0 hover:text-brand-ocean",
                  item.highlight
                    ? "font-bold text-text-primary"
                    : "font-medium text-text-primary",
                )}
              >
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className="font-mono text-xs text-text-secondary"
                >
                  →
                </span>
              </Link>
            ))}

            <div className="mt-3 flex flex-col gap-2.5 border-t border-bg-dark/15 pt-4 pb-2">
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={accountHref}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 border border-bg-dark/25 bg-bg-primary px-3 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-editorial/60"
                >
                  <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {isAuthenticated ? "Mi cuenta" : "Ingresar"}
                  </span>
                </Link>

                <Link
                  href={favoritesHref}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 border border-bg-dark/25 bg-bg-primary px-3 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-editorial/60"
                >
                  <Heart
                    className={cn(
                      "h-4 w-4 shrink-0",
                      favoritesCount > 0
                        ? "fill-brand-flame-text text-brand-flame-text"
                        : undefined,
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    Favoritos{favoritesCount > 0 ? ` (${favoritesCount})` : ""}
                  </span>
                </Link>
              </div>

              {isAdmin ? (
                <Link
                  href="/admin"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 border border-brand-ocean bg-bg-surface px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-brand-ocean transition-colors hover:bg-bg-primary"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Panel de Administración</span>
                </Link>
              ) : null}

              <Link
                href="/tienda"
                onClick={() => setIsMobileMenuOpen(false)}
                className="inline-flex min-h-11 items-center justify-center gap-2 border border-bg-dark bg-bg-primary px-4 py-2.5 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-editorial/60"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Explorar y filtrar catálogo</span>
              </Link>

              {showWhatsApp && mobileWhatsAppUrl ? (
                <>
                  <p className="pt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
                    Atención directa desde Manta
                  </p>
                  <a
                    href={mobileWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center bg-bg-dark px-4 py-2.5 text-sm font-medium text-text-inverse transition-colors hover:bg-bg-dark-elevated"
                  >
                    Escribir por WhatsApp · {normalizedWhatsappPhone}
                  </a>
                </>
              ) : null}
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
