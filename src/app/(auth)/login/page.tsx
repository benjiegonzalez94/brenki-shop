import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { isSafeRelativePath } from "@/lib/supabase/proxy";

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description:
    "Accede a tu cuenta Brenki Shop para gestionar tus direcciones de entrega en Ecuador, favoritos sincronizados e historial de pedidos.",
  robots: { index: false, follow: false },
};

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickFirstString(
  value: string | string[] | undefined,
): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0].trim() || undefined;
  }
  return undefined;
}

function resolveLoginBannerError(
  errorParam: string | undefined,
  reasonParam: string | undefined,
): string | undefined {
  if (reasonParam === "not_configured") {
    return "La conexión de cuentas aún no está configurada en este entorno local. Puedes seguir explorando el catálogo público y pedir por WhatsApp.";
  }

  if (!errorParam) return undefined;

  const knownErrors: Record<string, string> = {
    auth_callback_failed:
      "El enlace de verificación expiró o ya fue utilizado. Inicia sesión o solicita uno nuevo.",
    invalid_code:
      "El código de seguridad del correo ya no es válido. Solicita un nuevo enlace.",
    access_denied: "Acceso cancelado o enlace vencido.",
    session_expired: "Tu sesión expiró por seguridad. Vuelve a ingresar.",
  };

  return (
    knownErrors[errorParam] ??
    "No pudimos validar el enlace anterior. Inicia sesión con tu correo y contraseña."
  );
}

function resolveLoginBannerMessage(
  messageParam: string | undefined,
): string | undefined {
  if (!messageParam) return undefined;

  const knownMessages: Record<string, string> = {
    email_confirmed:
      "¡Correo verificado con éxito! Inicia sesión para acceder a tu cuenta Brenki.",
    password_updated:
      "Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.",
    signed_out: "Cerraste sesión de forma segura.",
  };

  return knownMessages[messageParam];
}

/**
 * Contenido dinámico envuelto en `<Suspense>` para leer `searchParams` bajo `cacheComponents: true`.
 */
async function LoginDynamicSection({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawNext = pickFirstString(params.next);
  const safeNext =
    rawNext && isSafeRelativePath(rawNext) ? rawNext : undefined;

  const errorParam = pickFirstString(params.error);
  const reasonParam = pickFirstString(params.reason);
  const messageParam = pickFirstString(params.message);

  return (
    <LoginForm
      nextPath={safeNext}
      initialError={resolveLoginBannerError(errorParam, reasonParam)}
      initialMessage={resolveLoginBannerMessage(messageParam)}
    />
  );
}

/**
 * Página de inicio de sesión `/login` de Brenki Shop.
 */
export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <AuthShell
      eyebrow="ACCESO CLIENTES"
      title="Iniciar sesión"
      description="Ingresa a tu cuenta Brenki para sincronizar tu bolsa de compras, guardar direcciones de envío en Ecuador y revisar tus pedidos."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <LoginDynamicSection searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
