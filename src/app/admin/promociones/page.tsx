import { Suspense } from "react";

import { getAdminCatalogDataAction } from "@/actions/admin-catalog";
import { getAdminPromotionsAction } from "@/actions/admin-operations";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { PromotionsManager } from "@/components/admin/promotions-manager";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga el listado de cupones y campañas promocionales desde el servidor.
 */
async function AdminPromotionsContent() {
  await requireAdminPage();
  const [result, catalogResult] = await Promise.all([
    getAdminPromotionsAction(),
    getAdminCatalogDataAction(),
  ]);

  if (!result.ok) {
    return (
      <AdminLoadError
        title="No se pudieron cargar las promociones"
        message={result.error.message}
      />
    );
  }

  const productOptions = catalogResult.ok
    ? catalogResult.data.products.map((p) => ({ id: p.id, name: p.name }))
    : [];

  return (
    <PromotionsManager
      initialPromotions={result.data}
      products={productOptions}
    />
  );
}

/**
 * Página de gestión de promociones y cupones (`/admin/promociones`).
 */
export default function AdminPromotionsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton title="Promociones y cupones" />}>
      <AdminPromotionsContent />
    </Suspense>
  );
}
