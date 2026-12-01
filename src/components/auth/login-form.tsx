"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, LogIn } from "lucide-react";
import { signInAction } from "@/actions/auth";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { cn } from "@/lib/utils/cn";

export interface LoginFormProps {
  /** Ruta relativa segura de redirección posterior al inicio de sesión. */
  nextPath?: string;
  /** Mensaje de error recibido por query param (ej. enlace expirado o callback fallido). */
  initialError?: string;
  /** Mensaje informativo recibido por query param (ej. cuenta confirmada). */
  initialMessage?: string;
}

/**
 * Formulario cliente accesible de inicio de sesión.
 * Al autenticar ejecuta `refreshSession()` para fusionar carrito y favoritos de invitado en Supabase.
 */
export function LoginForm({
  nextPath,
  initialError,
  initialMessage,
}: LoginFormProps) {
  const router = useRouter();
  const { refreshSession } = useShopSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    initialError ?? null,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const registerHref = nextPath
    ? `/registro?next=${encodeURIComponent(nextPath)}`
    : "/registro";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const nextFieldErrors: Record<string, string> = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextFieldErrors.email = "Ingresa tu correo electrónico.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = "Ingresa un formato de correo válido.";
    }

    if (!password) {
      nextFieldErrors.password = "Ingresa tu contraseña.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError("Revisa los campos marcados antes de continuar.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await signInAction({
        email: trimmedEmail,
        password,
        next: nextPath,
      });

      if (!result.ok) {
        const mappedErrors: Record<string, string> = {};
        if (result.error.fieldErrors) {
          for (const [key, messages] of Object.entries(
            result.error.fieldErrors,
          )) {
            if (messages && messages.length > 0) {
              mappedErrors[key] = messages[0];
            }
          }
        }
        setFieldErrors(mappedErrors);
        setFormError(result.error.message);
        return;
      }

      // Hidrata la sesión y fusiona automáticamente carrito y favoritos locales hacia Supabase
      await refreshSession();
      router.push(result.data.redirectTo || "/cuenta");
      router.refresh();
    } catch {
      setFormError(
        "No pudimos iniciar sesión en este momento. Verifica tu conexión e inténtalo de nuevo.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const emailError = fieldErrors.email;
  const passwordError = fieldErrors.password;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
      {/* Región permanente aria-live para anunciar mensajes informativos o errores */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(
          formError || initialMessage ? "block" : "sr-only",
        )}
      >
        {formError ? (
          <div className="flex items-start gap-2.5 border border-brand-flame-text/45 bg-bg-primary p-3.5 text-xs font-medium leading-relaxed text-brand-flame-text sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : initialMessage ? (
          <div className="border border-bg-dark bg-bg-editorial/65 p-3.5 text-xs font-medium leading-relaxed text-text-primary sm:text-sm">
            {initialMessage}
          </div>
        ) : null}
      </div>

      {/* Campo: Correo electrónico */}
      <div className="space-y-1.5">
        <label
          htmlFor="login-email"
          className="block text-sm font-semibold text-text-primary"
        >
          Correo electrónico
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: "" }));
            }
          }}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? "login-email-error" : undefined}
          placeholder="tu@correo.com"
          className={cn(
            "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
            emailError
              ? "border-brand-flame-text"
              : "border-bg-dark/35 focus:border-brand-ocean",
          )}
        />
        {emailError ? (
          <p
            id="login-email-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {emailError}
          </p>
        ) : null}
      </div>

      {/* Campo: Contraseña con botón accesible para mostrar/ocultar */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="login-password"
            className="text-sm font-semibold text-text-primary"
          >
            Contraseña
          </label>
          <Link
            href="/recuperar-clave"
            className="inline-flex min-h-11 items-center font-mono text-xs font-medium text-brand-ocean underline underline-offset-4 hover:text-text-primary"
          >
            ¿Olvidaste tu clave?
          </Link>
        </div>

        <div className="relative flex items-center">
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: "" }));
              }
            }}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? "login-password-error" : undefined}
            placeholder="••••••••"
            className={cn(
              "min-h-11 w-full border bg-bg-surface py-2.5 pr-12 pl-3.5 text-sm text-text-primary placeholder:text-text-secondary/70",
              passwordError
                ? "border-brand-flame-text"
                : "border-bg-dark/35 focus:border-brand-ocean",
            )}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            className="absolute right-0 inline-flex h-11 w-11 items-center justify-center text-text-secondary transition-colors hover:text-text-primary"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {passwordError ? (
          <p
            id="login-password-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {passwordError}
          </p>
        ) : null}
      </div>

      {/* Botón primario de acceso */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? "Ingresando..." : "Iniciar sesión"}</span>
      </button>

      {/* Enlace a registro */}
      <div className="border-t border-bg-dark/15 pt-5 text-center text-sm text-text-secondary">
        <span>¿Aún no tienes cuenta en Brenki? </span>
        <Link
          href={registerHref}
          className="inline-flex min-h-11 items-center font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
        >
          Crear cuenta gratis
        </Link>
      </div>
    </form>
  );
}
