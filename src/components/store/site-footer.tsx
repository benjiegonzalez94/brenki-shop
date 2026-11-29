import Link from "next/link";
import { MapPin, MessageCircle, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { buildWhatsAppUrl } from "@/lib/utils/currency";

const FOOTER_WHATSAPP_URL = buildWhatsAppUrl(
  "0979612674",
  "Hola Brenki, necesito información sobre sus prendas",
);

/**
 * Ícono vectorial geométrico de Instagram con trazo coherente con Lucide.
 * Lucide v1+ removió logotipos de marcas comerciales del paquete principal.
 */
function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

/**
 * Pie de página global de Brenki Shop sobre fondo negro profundo (#0D0D0D).
 * Reúne la identidad de marca, canales oficiales, métodos de pago en Ecuador
 * y aviso legal de protección de datos (LOPDP Ecuador).
 */
export function SiteFooter() {
  return (
    <footer
      id="contacto"
      className="border-t border-text-inverse/15 bg-bg-dark text-text-inverse"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Columna 1: Identidad Brenki y sello circular oficial */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-4">
            <div className="space-y-4">
              <Link
                href="/"
                aria-label="BRENKI — Volver al inicio"
                className="inline-flex min-h-11 items-center"
              >
                <BrandLogo
                  variant="wordmark"
                  tone="light"
                  decorative
                  sizes="160px"
                  className="h-7 w-auto"
                />
              </Link>
              <p className="max-w-sm text-sm leading-relaxed text-text-inverse/80">
                Streetwear oversize minimalista diseñado en Manta, Ecuador.
                Prendas esenciales con corte estructurado, cuello reforzado y
                calidad pensada para durar.
              </p>
            </div>

            <div className="flex items-center gap-4">
              <BrandLogo
                variant="round"
                tone="light"
                decorative
                sizes="56px"
                className="h-14 w-14 opacity-85"
              />
              <div className="space-y-0.5 font-mono text-[11px] uppercase tracking-[0.16em] text-text-inverse/75">
                <p>MADE IN ECUADOR</p>
                <p>MANTA · MANABÍ</p>
              </div>
            </div>
          </div>

          {/* Columna 2: Navegación rápida */}
          <div className="lg:col-span-2">
            <h2 className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-text-inverse">
              Explorar
            </h2>
            <ul className="mt-4 space-y-1 text-sm text-text-inverse/80">
              <li>
                <Link
                  href="/#inicio"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-pacific"
                >
                  Inicio
                </Link>
              </li>
              <li>
                <Link
                  href="/#basics"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-pacific"
                >
                  Brenki Basics
                </Link>
              </li>
              <li>
                <Link
                  href="/#identidad"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-pacific"
                >
                  Ficha técnica
                </Link>
              </li>
              <li>
                <Link
                  href="/#vision"
                  className="inline-flex min-h-11 items-center transition-colors hover:text-brand-pacific"
                >
                  Visión de tienda
                </Link>
              </li>
            </ul>
          </div>

          {/* Columna 3: Canales oficiales de contacto */}
          <div className="lg:col-span-3">
            <h2 className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-text-inverse">
              Contacto oficial
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-text-inverse/85">
              <li className="flex min-h-11 items-center gap-3">
                <MapPin
                  className="h-4 w-4 shrink-0 text-brand-pacific"
                  aria-hidden="true"
                />
                <span>Manta, Manabí, Ecuador</span>
              </li>
              <li>
                <a
                  href={FOOTER_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-3 transition-colors hover:text-brand-pacific"
                >
                  <MessageCircle
                    className="h-4 w-4 shrink-0 text-brand-pacific"
                    aria-hidden="true"
                  />
                  <span>WhatsApp: 0979612674</span>
                </a>
              </li>
              <li>
                <a
                  href="https://instagram.com/brenki.ec"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-3 transition-colors hover:text-brand-pacific"
                >
                  <InstagramIcon className="h-4 w-4 shrink-0 text-brand-pacific" />
                  <span>Instagram: @brenki.ec</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Columna 4: Pagos y envíos en Ecuador */}
          <div className="lg:col-span-3">
            <h2 className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-text-inverse">
              Pagos y envíos
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-text-inverse/80">
              Despachos seguros desde Manta hacia todas las provincias del
              Ecuador.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center border border-text-inverse/25 bg-bg-dark-elevated px-3 py-1.5 font-mono text-xs tracking-wide text-text-inverse">
                PayPhone
              </span>
              <span className="inline-flex items-center border border-text-inverse/25 bg-bg-dark-elevated px-3 py-1.5 font-mono text-xs tracking-wide text-text-inverse">
                Transferencia Bancaria Ecuador
              </span>
            </div>
          </div>
        </div>

        {/* Barra inferior legal y cumplimiento LOPDP Ecuador */}
        <div className="mt-12 border-t border-text-inverse/15 pt-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <p className="font-mono text-xs tracking-wide text-text-inverse/80">
              © 2026 BRENKI · MADE IN ECUADOR. Todos los derechos reservados.
            </p>

            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-text-inverse/75 lg:max-w-xl lg:text-right">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-pacific"
                aria-hidden="true"
              />
              <p>
                Protección de datos (LOPDP Ecuador): tus datos personales se
                tratan de forma confidencial y exclusiva para la gestión de
                pedidos, envíos y atención al cliente.
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
