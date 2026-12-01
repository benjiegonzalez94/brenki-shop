import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCustomerOrdersAction } from "@/actions/account";
import { AccountSectionSkeleton } from "@/components/account/account-skeleton";
import { CustomerOrdersList } from "@/components/account/customer-orders-list";
import { getPublicStoreSettings } from "@/lib/catalog/queries";

export const metadata: Metadata = {
  title: "Mis Pedidos",
};

async function AccountOrdersContent() {
  const [ordersResult, storeSettings] = await Promise.all([
    getCustomerOrdersAction(),
    getPublicStoreSettings(),
  ]);

  if (!ordersResult.ok) {
    if (ordersResult.error.code === "UNAUTHORIZED") {
      redirect("/login?next=/cuenta/pedidos");
    }

    return (
      <div
        role="alert"
        className="border border-brand-flame-text/45 bg-bg-surface p-5 text-sm font-medium text-brand-flame-text"
      >
        {ordersResult.error.message}
      </div>
    );
  }

  return (
    <CustomerOrdersList
      initialOrders={ordersResult.data}
      whatsappEnabled={storeSettings.whatsappEnabled}
      whatsappPhone={storeSettings.whatsapp}
    />
  );
}

/**
 * Página `/cuenta/pedidos` envuelta en `<Suspense>` con historial, guías y soporte por WhatsApp.
 */
export default function AccountOrdersPage() {
  return (
    <Suspense fallback={<AccountSectionSkeleton />}>
      <AccountOrdersContent />
    </Suspense>
  );
}
