import { Suspense } from "react";

import { getAdminInventoryDataAction } from "@/actions/admin-catalog";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { QuickStockManager } from "@/components/admin/quick-stock-manager";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga variantes e historial reciente de movimientos desde el servidor.
 */
async function AdminStockContent() {
  await requireAdminPage();
  const result = await getAdminInventoryDataAction();

  if (!result.ok) {
    return (
      <AdminLoadError
        title="No se pudo cargar el inventario"
        message={result.error.message}
      />
    );
  }

  return (
    <QuickStockManager
      initialVariants={result.data.variants}
      initialLogs={result.data.logs}
    />
  );
}

/**
 * Página de control rápido de stock (`/admin/stock`).
 */
export default function AdminStockPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton title="Control rápido de stock" />}>
      <AdminStockContent />
    </Suspense>
  );
}
