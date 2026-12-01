import { Suspense } from "react";
import type { Metadata } from "next";
import { getFavoriteProductsAction } from "@/actions/favorites";
import { AccountSectionSkeleton } from "@/components/account/account-skeleton";
import { FavoritesCollection } from "@/components/store/favorites-collection";

export const metadata: Metadata = {
  title: "Mis Favoritos",
};

async function AccountFavoritesContent() {
  const result = await getFavoriteProductsAction();
  const initialProducts = result.ok ? result.data : undefined;

  return (
    <FavoritesCollection
      initialProducts={initialProducts}
      syncNextPath="/cuenta/favoritos"
    />
  );
}

/**
 * Página `/cuenta/favoritos` envuelta en `<Suspense>` para consultar prendas favoritas sincronizadas.
 */
export default function AccountFavoritesPage() {
  return (
    <Suspense fallback={<AccountSectionSkeleton />}>
      <AccountFavoritesContent />
    </Suspense>
  );
}
