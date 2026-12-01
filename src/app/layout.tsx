import type { Metadata } from "next";
import {
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from "next/font/google";
import { ShopSessionProvider } from "@/components/providers/shop-session-provider";
import { CartDrawer } from "@/components/store/cart-drawer";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { getPublicStoreSettings } from "@/lib/catalog/queries";
import { getMetadataBaseUrl } from "@/lib/env";
import { cn } from "@/lib/utils/cn";
import "./globals.css";

/** Tipografía Display geométrica para encabezados de carácter urbano. */
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

/** Tipografía principal para cuerpo, lectura e interfaz de alta legibilidad. */
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

/** Tipografía monoespaciada para fichas técnicas, tallas, SKUs y precios. */
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: getMetadataBaseUrl(),
  title: {
    default: "BRENKI Essentials — Camisetas Standar, Boxy Fit y Oversize | Manta, Ecuador",
    template: "%s | BRENKI — Manta, Ecuador",
  },
  description:
    "Tienda oficial de Brenki en Manta, Ecuador. Descubre Brenki Essentials en tres cortes: Standar, Boxy Fit y Oversize con cuello reforzado 80% algodón / 20% poliéster y envíos a todo el país.",
  applicationName: "Brenki Shop",
  keywords: [
    "Brenki",
    "Brenki Essentials",
    "camisetas oversize Ecuador",
    "camisetas boxy fit Ecuador",
    "camisetas standar Ecuador",
    "ropa urbana Manta",
    "streetwear Ecuador",
  ],
  authors: [{ name: "BRENKI" }],
  creator: "BRENKI",
  publisher: "BRENKI",
  openGraph: {
    type: "website",
    locale: "es_EC",
    siteName: "BRENKI",
    title: "BRENKI Essentials — Tres Cortes Esenciales | Manta, Ecuador",
    description:
      "Standar, Boxy Fit y Oversize con cuello reforzado y confección 80/20. Hecho en Manta, Ecuador con envíos a todo el país.",
    images: [
      {
        url: "/campaigns/og-brenki-essentials.jpg",
        width: 1200,
        height: 630,
        alt: "Brenki Essentials — Nueva colección en tres cortes esenciales: Standar, Boxy Fit y Oversize",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BRENKI Essentials — Standar, Boxy Fit y Oversize | Manta, Ecuador",
    description:
      "Tres cortes esenciales 80/20 diseñados en Manta, Ecuador. Envíos a todo el país.",
    images: ["/campaigns/og-brenki-essentials.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

/**
 * Layout raíz global de Brenki Shop.
 * Configura idioma español, fuentes autoalojadas, salto accesible por teclado
 * y estructura persistente de encabezado, contenido principal y pie de página.
 */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const storeSettings = await getPublicStoreSettings();

  return (
    <html
      lang="es"
      className={cn(
        spaceGrotesk.variable,
        plusJakartaSans.variable,
        jetbrainsMono.variable,
        "h-full antialiased",
      )}
    >
      <body className="flex min-h-full flex-col bg-bg-primary font-sans text-text-primary">
        <ShopSessionProvider>
          {/* Enlace de salto para usuarios de teclado y lectores de pantalla (WCAG 2.4.1) */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-bg-dark focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-text-inverse focus:outline-2 focus:outline-offset-2 focus:outline-brand-ocean"
          >
            Saltar al contenido principal
          </a>

          <SiteHeader
            whatsappEnabled={storeSettings.whatsappEnabled}
            whatsappPhone={storeSettings.whatsapp}
            announcementEnabled={storeSettings.announcementEnabled}
            announcementText={storeSettings.announcementText}
          />

          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 focus:outline-none"
          >
            {children}
          </main>

          <SiteFooter
            whatsappEnabled={storeSettings.whatsappEnabled}
            whatsappPhone={storeSettings.whatsapp}
            contactEmail={storeSettings.contactEmail}
          />
          <CartDrawer
            whatsappEnabled={storeSettings.whatsappEnabled}
            whatsappPhone={storeSettings.whatsapp}
          />
        </ShopSessionProvider>
      </body>
    </html>
  );
}
