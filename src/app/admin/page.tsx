import { Suspense } from "react";

import { getAdminDashboardAction } from "@/actions/admin-catalog";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { DashboardView } from "@/components/admin/dashboard-view";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga las métricas ejecutivas en el servidor tras verificar la sesión administrativa.
 */
async function AdminDashboardContent() {
  await requireAdminPage();
  const result = await getAdminDashboardAction();

  if (!result.ok) {
    return (
      <AdminLoadError
        title="No se pudo cargar el resumen"
        message={result.error.message}
      />
    );
  }

  return <DashboardView metrics={result.data} />;
}

/**
 * Página principal del Panel de Administración (`/admin`).
 */
export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton title="Resumen general" />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
