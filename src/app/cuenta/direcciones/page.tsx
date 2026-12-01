import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserAddressesAction } from "@/actions/account";
import { AccountSectionSkeleton } from "@/components/account/account-skeleton";
import { AddressBookManager } from "@/components/account/address-book-manager";

export const metadata: Metadata = {
  title: "Mis Direcciones",
};

async function AccountAddressesContent() {
  const result = await getUserAddressesAction();

  if (!result.ok) {
    if (result.error.code === "UNAUTHORIZED") {
      redirect("/login?next=/cuenta/direcciones");
    }

    return (
      <div
        role="alert"
        className="border border-brand-flame-text/45 bg-bg-surface p-5 text-sm font-medium text-brand-flame-text"
      >
        {result.error.message}
      </div>
    );
  }

  return <AddressBookManager initialAddresses={result.data} />;
}

/**
 * Página `/cuenta/direcciones` envuelta en `<Suspense>` para gestionar entregas en Ecuador.
 */
export default function AccountAddressesPage() {
  return (
    <Suspense fallback={<AccountSectionSkeleton />}>
      <AccountAddressesContent />
    </Suspense>
  );
}
