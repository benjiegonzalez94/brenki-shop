import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdminPage } from "@/lib/supabase/admin-guard";

export const metadata: Metadata = {
  title: "Panel de Administración | Brenki Shop",
  description:
    "Gestión operativa de catálogo, inventario, promociones y pedidos de Brenki Shop.",
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Componente asíncrono protegido que valida la sesión y rol de administrador
 * antes de renderizar la estructura visual del panel.
 */
async function AdminLayoutGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdminPage();

  return (
    <AdminShell adminName={admin.fullName} adminEmail={admin.email}>
      {children}
    </AdminShell>
  );
}

/**
 * Esqueleto de carga inicial mientras se verifica la sesión de administrador.
 */
function AdminLayoutFallback() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#F2F2F2] p-6"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-sm border border-[#E0E0E0] bg-[#FFFFFF] p-6 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
          Brenki Admin
        </p>
        <p className="mt-2 text-sm font-medium text-[#0D0D0D]">
          Verificando permisos de administrador...
        </p>
      </div>
    </div>
  );
}

/**
 * Layout raíz del Panel de Administración (`/admin/*`).
 * Envuelve el acceso dinámico en `<Suspense>` para compatibilidad total con Next.js 16 `cacheComponents`.
 */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AdminLayoutFallback />}>
      <AdminLayoutGuard>{children}</AdminLayoutGuard>
    </Suspense>
  );
}
