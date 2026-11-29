"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Heart, Menu, ShoppingBag, User, X } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils/cn";
import { buildWhatsAppUrl } from "@/lib/utils/currency";

interface NavItem {
  label: string;
  href: string;
}

/** Enlaces principales de la barra de navegación del storefront. */
const NAV_ITEMS: readonly NavItem[] = [
  { label: "Inicio", href: "/#inicio" },
  { label: "Oversize Basics", href: "/#basics" },
  { label: "Identidad", href: "/#identidad" },
  { label: "Contacto", href: "/#contacto" },
];

type StoreActionKey = "account" | "wishlist" | "cart";

const ACTION_FEEDBACK: Record<StoreActionKey, string> = {
  account:
    "El acceso a tu cuenta y seguimiento de pedidos estará habilitado con el lanzamiento completo de la tienda.",
  wishlist:
    "Tu lista de favoritos se activará muy pronto junto al catálogo completo de Brenki.",
  cart: "El carrito en línea está en preparación. Mientras tanto puedes reservar tu camiseta Oversize por WhatsApp.",
};

const MOBILE_WHATSAPP_URL = buildWhatsAppUrl(
  "0979612674",
  "Hola Brenki, quiero información sobre la colección Oversize Basics",
);

const NOTICE_WHATSAPP_URL = buildWhatsAppUrl(
  "0979612674",
  "Hola Brenki, deseo reservar una camiseta Oversize Básica",
);

/**
 * Encabezado global accesible de Brenki Shop.
 * Incluye barra superior de anuncio, navegación sticky, acciones con objetivos
 * táctiles >= 44x44px y menú móvil operable completamente por teclado.
 */
export function SiteHeader() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<StoreActionKey | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Cantidad de artículos en el carrito (estado inicial antes de integrar tienda)
  const cartCount = 0;
  const activeNotice = activeAction ? ACTION_FEEDBACK[activeAction] : null;

  // Cierra el menú móvil o el aviso informativo al presionar la tecla Escape
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      } else if (activeAction) {
        setActiveAction(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen, activeAction]);

  function handleActionClick(action: StoreActionKey) {
    setActiveAction((prev) => (prev === action ? null : action));
  }

  return (
    <header className="sticky top-0 z-40 w-full">
      {/* Barra superior de anuncio oficial */}
      <div className="bg-bg-dark px-4 py-2 text-center text-text-inverse">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] sm:text-xs">
          MANTA, ECUADOR · ENVÍOS A TODO EL PAÍS · CALIDAD OVERSIZE 80/20
        </p>
      </div>

      {/* Barra principal de navegación */}
      <div className="border-b border-bg-dark/15 bg-bg-primary/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-18 sm:px-6 lg:px-8">
          {/* Logotipo principal enlazado al inicio */}
          <Link
            href="/"
            aria-label="BRENKI — Ir a la página de inicio"
            className="inline-flex min-h-11 items-center py-2 transition-opacity hover:opacity-80"
          >
            <BrandLogo
              variant="wordmark"
              tone="dark"
              decorative
              sizes="(max-width: 640px) 128px, 152px"
              className="h-6 w-auto sm:h-7"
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
                className="inline-flex min-h-11 items-center px-3.5 text-sm font-medium tracking-wide text-text-primary transition-colors hover:text-brand-ocean"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Acciones del usuario y botón de menú móvil (targets táctiles >= 44x44px) */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleActionClick("account")}
              aria-pressed={activeAction === "account"}
              aria-controls="store-status-notice"
              aria-label="Mi cuenta (próximamente)"
              title="Mi cuenta (próximamente)"
              className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean"
            >
              <User className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleActionClick("wishlist")}
              aria-pressed={activeAction === "wishlist"}
              aria-controls="store-status-notice"
              aria-label="Lista de favoritos (próximamente)"
              title="Lista de favoritos (próximamente)"
              className="inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean"
            >
              <Heart className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleActionClick("cart")}
              aria-pressed={activeAction === "cart"}
              aria-controls="store-status-notice"
              aria-label={`Carrito de compras (próximamente), ${cartCount} artículos`}
              title="Carrito de compras (próximamente)"
              className="relative inline-flex h-11 w-11 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/5 hover:text-brand-ocean"
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center bg-bg-dark px-1 font-mono text-[10px] font-medium leading-none text-text-inverse"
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
                className="flex min-h-12 items-center justify-between border-b border-bg-dark/10 py-3 font-display text-base font-medium text-text-primary transition-colors last:border-b-0 hover:text-brand-ocean"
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

            <div className="mt-3 flex flex-col gap-2 border-t border-bg-dark/15 pt-4 pb-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-secondary">
                Atención directa desde Manta
              </p>
              <a
                href={MOBILE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMobileMenuOpen(false)}
                className="inline-flex min-h-11 items-center justify-center bg-bg-dark px-4 py-2.5 text-sm font-medium text-text-inverse transition-colors hover:bg-bg-dark-elevated"
              >
                Escribir por WhatsApp · 0979612674
              </a>
            </div>
          </nav>
        </div>
      </div>

      {/* Región aria-live montada permanentemente para anunciar avisos en lectores de pantalla */}
      <div
        id="store-status-notice"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(
          activeNotice
            ? "border-b border-bg-dark/15 bg-bg-editorial text-text-primary"
            : "sr-only",
        )}
      >
        {activeNotice ? (
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
            <p className="text-xs leading-relaxed sm:text-sm">
              {activeNotice}{" "}
              <a
                href={NOTICE_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-text-primary underline decoration-bg-dark/60 decoration-2 underline-offset-4 hover:decoration-bg-dark"
              >
                Consultar por WhatsApp
              </a>
            </p>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              aria-label="Cerrar aviso informativo"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-text-primary transition-colors hover:bg-bg-dark/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
