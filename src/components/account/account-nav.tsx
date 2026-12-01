"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, MapPin, Package, User } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const ACCOUNT_TABS = [
  {
    href: "/cuenta",
    label: "Mi Perfil",
    icon: User,
    exact: true,
  },
  {
    href: "/cuenta/direcciones",
    label: "Mis Direcciones",
    icon: MapPin,
    exact: false,
  },
  {
    href: "/cuenta/pedidos",
    label: "Mis Pedidos",
    icon: Package,
    exact: false,
  },
  {
    href: "/cuenta/favoritos",
    label: "Mis Favoritos",
    icon: Heart,
    exact: false,
  },
] as const;

/**
 * Barra de pestañas accesible del panel `/cuenta`.
 * En pantallas desde 320px se adapta en cuadrícula 2x2 sin provocar desplazamiento horizontal.
 */
export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Secciones de mi cuenta" className="mt-6">
      <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
        {ACCOUNT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 w-full items-center justify-center gap-2 border px-3.5 py-2.5 text-xs font-semibold transition-colors sm:w-auto sm:px-5 sm:text-sm",
                  isActive
                    ? "border-bg-dark bg-bg-dark text-text-inverse"
                    : "border-bg-dark/25 bg-bg-primary text-text-primary hover:border-bg-dark hover:bg-bg-editorial/50",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
