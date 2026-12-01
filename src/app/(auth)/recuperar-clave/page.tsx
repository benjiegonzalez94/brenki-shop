import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { RecoverPasswordForm } from "@/components/auth/recover-password-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  description:
    "Solicita un enlace seguro por correo electrónico para restablecer la contraseña de tu cuenta Brenki Shop.",
  robots: { index: false, follow: false },
};

/**
 * Página `/recuperar-clave` para solicitar enlace de restablecimiento de contraseña.
 */
export default function RecoverPasswordPage() {
  return (
    <AuthShell
      eyebrow="RECUPERAR ACCESO"
      title="Restablecer contraseña"
      description="Ingresa el correo electrónico de tu cuenta y te enviaremos un enlace seguro para elegir una nueva contraseña."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <RecoverPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
