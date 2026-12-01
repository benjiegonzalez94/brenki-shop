"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Heart, LogIn } from "lucide-react";
import { getFavoriteProductsAction } from "@/actions/favorites";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { ProductCard } from "@/components/store/product-card";
import type { CatalogProductSummary } from "@/types/catalog";

export interface FavoritesCollectionProps {
  /** Lista inicial prehidratada en servidor cuando se renderiza desde `/cuenta/favoritos`. */
  initialProducts?: CatalogProductSummary[];
  /** Ruta de retorno post-login cuando el visitante invitado decide sincronizar su lista. */
  syncNextPath?: string;
}

/**
 * Colección interactiva de prendas favoritas reutilizable en `/favoritos` (híbrida) y `/cuenta/favoritos`.
 * Sincroniza tarjetas del catálogo tanto desde `localStorage` (invitados) como desde Supabase (clientes).
 */
export function FavoritesCollection({
  initialProducts,
  syncNextPath = "/favoritos",
}: FavoritesCollectionProps) {
  const { user, isLoadingSession, favoriteIds } = useShopSession();
  const [products, setProducts] = useState<CatalogProductSummary[]>(
    initialProducts ?? [],
  );
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(
    initialProducts === undefined,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const favoriteIdsKey = favoriteIds.join(",");

  useEffect(() => {
    if (isLoadingSession) return;

    let cancelled = false;

    async function loadFavorites() {
      // Si es invitado sin favoritos locales, evita consulta innecesaria al servidor
      if (!user && favoriteIds.length === 0) {
        setProducts([]);
        setLoadError(null);
        setIsLoadingProducts(false);
        return;
      }

      setIsLoadingProducts(true);
      setLoadError(null);

      try {
        const result = user
          ? await getFavoriteProductsAction()
          : await getFavoriteProductsAction(favoriteIds);

        if (cancelled) return;

        if (result.ok) {
          setProducts(result.data);
        } else {
          setLoadError(result.error.message);
        }
      } catch {
        if (!cancelled) {
          setLoadError(
            "No pudimos cargar tus prendas favoritas en este momento.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingProducts(false);
        }
      }
    }

    void loadFavorites();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isLoadingSession, favoriteIdsKey]);

  // Filtra instantáneamente en UI si el usuario acaba de desmarcar un corazón
  const visibleProducts = products.filter(
    (product) => favoriteIds.length === 0 ? Boolean(user && initialProducts && isLoadingSession) : favoriteIds.includes(product.id),
  );

  return (
    <div className="space-y-6">
      {/* Región permanente aria-live para anunciar cantidad de prendas guardadas */}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {isLoadingSession || isLoadingProducts
          ? "Actualizando lista de prendas favoritas..."
          : `${visibleProducts.length} ${
              visibleProducts.length === 1
                ? "prenda guardada"
                : "prendas guardadas"
            } en favoritos.`}
      </p>

      {/* Aviso de sincronización entre dispositivos para visitantes sin sesión */}
      {!isLoadingSession && !user ? (
        <div className="flex flex-col justify-between gap-4 border border-bg-dark bg-bg-editorial/55 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-primary">
              MODO INVITADO · GUARDADO EN ESTE NAVEGADOR
            </p>
            <p className="text-xs leading-relaxed text-text-primary sm:text-sm">
              Inicia sesión o crea tu cuenta Brenki para conservar y sincronizar
              tus prendas favoritas entre tu celular y computadora.
            </p>
          </div>

          <Link
            href={`/login?next=${encodeURIComponent(syncNextPath)}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 bg-bg-dark px-5 py-2.5 text-xs font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated sm:text-sm"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar sesión y sincronizar</span>
          </Link>
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="border border-brand-flame-text/45 bg-bg-surface p-4 text-sm font-medium text-brand-flame-text"
        >
          {loadError}
        </div>
      ) : null}

      {isLoadingSession || (isLoadingProducts && visibleProducts.length === 0) ? (
        <div
          role="status"
          aria-label="Cargando prendas favoritas"
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((skeletonIdx) => (
            <div
              key={skeletonIdx}
              className="border border-bg-dark/15 bg-bg-surface"
            >
              <div className="aspect-[4/5] w-full bg-bg-editorial/40" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-28 bg-bg-editorial/60" />
                <div className="h-5 w-44 bg-bg-primary" />
                <div className="h-4 w-20 bg-bg-editorial/60" />
              </div>
            </div>
          ))}
          <span className="sr-only">Cargando tus favoritos...</span>
        </div>
      ) : visibleProducts.length === 0 ? (
        <section
          aria-labelledby="empty-favorites-heading"
          className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10"
        >
          <div className="flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-primary">
            <Heart
              className="h-7 w-7 text-text-primary"
              aria-hidden="true"
            />
          </div>

          <h2
            id="empty-favorites-heading"
            className="mt-5 font-display text-2xl font-bold tracking-tight text-text-primary"
          >
            Aún no tienes prendas en favoritos
          </h2>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
            Pulsa el ícono de corazón en cualquier camiseta oversize o accesorio
            del catálogo para guardarlo aquí y compararlo cuando quieras.
          </p>

          <Link
            href="/tienda"
            className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>Explorar catálogo Brenki</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <section aria-labelledby="saved-favorites-heading">
          <h2 id="saved-favorites-heading" className="sr-only">
            Listado de prendas favoritas
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                preloadImage={index < 3}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
