import { Suspense } from "react";

import { getAdminCatalogDataAction } from "@/actions/admin-catalog";
import {
  AdminLoadError,
  AdminPageSkeleton,
} from "@/components/admin/admin-ui";
import { ProductsManager } from "@/components/admin/products-manager";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

/**
 * Carga productos, marcas y categorías desde el servidor tras validar permisos de administrador.
 */
async function AdminProductsContent() {
  await requireAdminPage();
  const result = await getAdminCatalogDataAction();

  if (!result.ok) {
    return (
      <AdminLoadError
        title="No se pudo cargar el catálogo"
        message={result.error.message}
      />
    );
  }

  return (
    <ProductsManager
      initialProducts={result.data.products}
      brands={result.data.brands}
      categories={result.data.categories}
    />
  );
}

/**
 * Página de gestión de productos (`/admin/productos`).
 */
export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={<AdminPageSkeleton title="Productos, variantes e imágenes" />}
    >
      <AdminProductsContent />
    </Suspense>
  );
}
