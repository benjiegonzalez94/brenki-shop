import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfileAction } from "@/actions/account";
import { AccountSectionSkeleton } from "@/components/account/account-skeleton";
import { ProfileForm } from "@/components/account/profile-form";

export const metadata: Metadata = {
  title: "Mi Perfil",
};

async function AccountProfileContent() {
  const result = await getProfileAction();

  if (!result.ok) {
    if (result.error.code === "UNAUTHORIZED") {
      redirect("/login?next=/cuenta");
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

  return <ProfileForm initialProfile={result.data} />;
}

/**
 * Página `/cuenta` (Mi Perfil) protegida y envuelta en `<Suspense>`.
 */
export default function AccountProfilePage() {
  return (
    <Suspense fallback={<AccountSectionSkeleton />}>
      <AccountProfileContent />
    </Suspense>
  );
}
