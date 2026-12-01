import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

export const metadata: Metadata = {
  title: "Actualizar contraseña",
  description: "Define una nueva contraseña segura para tu cuenta Brenki Shop.",
  robots: { index: false, follow: false },
};

interface UpdatePasswordPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function UpdatePasswordDynamicSection({
  searchParams,
}: UpdatePasswordPageProps) {
  const params = await searchParams;
  const rawError =
    typeof params.error === "string"
      ? params.error.trim()
      : Array.isArray(params.error)
        ? params.error[0]?.trim()
        : undefined;

  const initialError = rawError
    ? "El enlace de restablecimiento expiró o no pudo verificarse. Solicita uno nuevo si no logras guardar tu clave."
    : undefined;

  return <UpdatePasswordForm initialError={initialError} />;
}

/**
 * Página `/actualizar-clave` abierta tras validar el enlace enviado por correo.
 */
export default function UpdatePasswordPage({
  searchParams,
}: UpdatePasswordPageProps) {
  return (
    <AuthShell
      eyebrow="SEGURIDAD DE CUENTA"
      title="Nueva contraseña"
      description="Elige una contraseña segura de al menos 8 caracteres para proteger el acceso a tu cuenta Brenki."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <UpdatePasswordDynamicSection searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
