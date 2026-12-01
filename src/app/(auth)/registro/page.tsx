import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { isSafeRelativePath } from "@/lib/supabase/proxy";

export const metadata: Metadata = {
  title: "Crear cuenta",
  description:
    "Crea tu cuenta gratuita en Brenki Shop para guardar tus prendas oversize favoritas, direcciones en Ecuador y dar seguimiento a tus compras.",
  robots: { index: false, follow: false },
};

interface RegisterPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function RegisterDynamicSection({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const rawNext =
    typeof params.next === "string"
      ? params.next.trim()
      : Array.isArray(params.next)
        ? params.next[0]?.trim()
        : undefined;

  const safeNext =
    rawNext && isSafeRelativePath(rawNext) ? rawNext : undefined;

  return <RegisterForm nextPath={safeNext} />;
}

/**
 * Página de creación de cuenta `/registro` de Brenki Shop.
 */
export default function RegisterPage({ searchParams }: RegisterPageProps) {
  return (
    <AuthShell
      eyebrow="NUEVA CUENTA"
      title="Crear cuenta en Brenki"
      description="Regístrate en menos de un minuto para guardar tus prendas favoritas, agilizar entregas en todo el Ecuador y consultar tus pedidos."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <RegisterDynamicSection searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
