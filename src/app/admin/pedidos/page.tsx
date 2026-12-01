import { Suspense } from "react";

import { getAdminOrdersAction } from "@/actions/admin-operations";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { OrdersManager } from "@/components/admin/orders-manager";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga la lista de pedidos completos desde el servidor.
 */
async function AdminOrdersContent() {
  await requireAdminPage();
  const result = await getAdminOrdersAction();

  if (!result.ok) {
    return (
      <AdminLoadError
        title="No se pudieron cargar los pedidos"
        message={result.error.message}
      />
    );
  }

  return <OrdersManager initialOrders={result.data} />;
}

/**
 * Página de gestión de pedidos (`/admin/pedidos`).
 */
export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton title="Gestión de pedidos" />}>
      <AdminOrdersContent />
    </Suspense>
  );
}
