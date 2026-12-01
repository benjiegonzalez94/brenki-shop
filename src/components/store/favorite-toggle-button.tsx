"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { cn } from "@/lib/utils/cn";

export interface FavoriteToggleButtonProps {
  /** Identificador único del producto en el catálogo. */
  productId: string;
  /** Nombre legible de la prenda para construir etiquetas ARIA descriptivas. */
  productName: string;
  /** Clases adicionales de posicionamiento o estilo. */
  className?: string;
}

/**
 * Botón táctil accesible (44x44px) para guardar o quitar una prenda de favoritos.
 * Se sincroniza automáticamente con `localStorage` para invitados o Supabase para clientes autenticados.
 */
export function FavoriteToggleButton({
  productId,
  productName,
  className,
}: FavoriteToggleButtonProps) {
  const { isFavorite, toggleFavorite } = useShopSession();
  const [isPending, setIsPending] = useState(false);

  const active = isFavorite(productId);

  async function handleClick() {
    if (isPending) return;
    setIsPending(true);
    try {
      await toggleFavorite(productId);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <button
      type="button"
      disabled={isPending}
      aria-pressed={active}
      aria-label={
        active
          ? `Quitar ${productName} de tus favoritos`
          : `Guardar ${productName} en tus favoritos`
      }
      title={active ? "Quitar de favoritos" : "Guardar en favoritos"}
      onClick={handleClick}
      className={cn(
        "inline-flex h-11 w-11 items-center justify-center border bg-bg-surface/95 text-text-primary backdrop-blur-[2px] transition-colors",
        active
          ? "border-bg-dark text-brand-flame-text hover:bg-bg-primary"
          : "border-bg-dark/25 hover:border-bg-dark hover:bg-bg-surface",
        isPending ? "opacity-75" : undefined,
        className,
      )}
    >
      <Heart
        aria-hidden="true"
        className={cn(
          "h-4.5 w-4.5 transition-transform",
          active ? "scale-105 fill-current text-brand-flame-text" : undefined,
        )}
      />
    </button>
  );
}
