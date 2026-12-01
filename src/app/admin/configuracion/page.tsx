import { Suspense } from "react";

import { getAdminCatalogDataAction } from "@/actions/admin-catalog";
import { getAdminStoreSettingsAction } from "@/actions/admin-operations";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { SettingsManager } from "@/components/admin/settings-manager";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga parámetros globales, marcas y categorías en paralelo desde el servidor.
 */
async function AdminSettingsContent() {
  await requireAdminPage();

  const [settingsResult, catalogResult] = await Promise.all([
    getAdminStoreSettingsAction(),
    getAdminCatalogDataAction(),
  ]);

  if (!settingsResult.ok) {
    return (
      <AdminLoadError
        title="No se pudo cargar la configuración"
        message={settingsResult.error.message}
      />
    );
  }

  if (!catalogResult.ok) {
    return (
      <AdminLoadError
        title="No se pudieron cargar marcas y categorías"
        message={catalogResult.error.message}
      />
    );
  }

  return (
    <SettingsManager
      initialSettings={settingsResult.data}
      initialBrands={catalogResult.data.brands}
      initialCategories={catalogResult.data.categories}
    />
  );
}

/**
 * Página de configuración de la tienda (`/admin/configuracion`).
 */
export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={<AdminPageSkeleton title="Configuración de la tienda" />}
    >
      <AdminSettingsContent />
    </Suspense>
  );
}
