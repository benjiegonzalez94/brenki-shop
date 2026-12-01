"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import { updatePasswordAction } from "@/actions/auth";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { cn } from "@/lib/utils/cn";

export interface UpdatePasswordFormProps {
  /** Error inicial si el enlace de recuperación expiró o falló al validar. */
  initialError?: string;
}

/**
 * Formulario cliente accesible para definir una nueva contraseña tras abrir el enlace del correo.
 */
export function UpdatePasswordForm({ initialError }: UpdatePasswordFormProps) {
  const router = useRouter();
  const { refreshSession } = useShopSession();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    initialError ?? null,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isCompleted, setIsCompleted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const nextFieldErrors: Record<string, string> = {};
    if (password.length < 8) {
      nextFieldErrors.password =
        "La nueva contraseña debe tener al menos 8 caracteres.";
    }
    if (confirmPassword !== password) {
      nextFieldErrors.confirmPassword = "Las contraseñas no coinciden.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError("Revisa las contraseñas ingresadas.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await updatePasswordAction({
        password,
        confirmPassword,
      });

      if (!result.ok) {
        const mapped: Record<string, string> = {};
        if (result.error.fieldErrors) {
          for (const [key, messages] of Object.entries(
            result.error.fieldErrors,
          )) {
            if (messages && messages.length > 0) {
              mapped[key] = messages[0];
            }
          }
        }
        setFieldErrors(mapped);
        setFormError(result.error.message);
        return;
      }

      setIsCompleted(true);
      await refreshSession();
      router.push(result.data.redirectTo || "/cuenta");
      router.refresh();
    } catch {
      setFormError(
        "No pudimos actualizar tu contraseña. Solicita un nuevo enlace si el anterior expiró.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
      {/* Región permanente aria-live */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(formError || isCompleted ? "block" : "sr-only")}
      >
        {formError ? (
          <div className="flex items-start gap-2.5 border border-brand-flame-text/45 bg-bg-primary p-3.5 text-xs font-medium leading-relaxed text-brand-flame-text sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : isCompleted ? (
          <div className="flex items-start gap-2.5 border border-bg-dark bg-bg-editorial/65 p-3.5 text-xs font-medium leading-relaxed text-text-primary sm:text-sm">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
            <span>¡Contraseña actualizada con éxito! Redirigiendo a tu cuenta...</span>
          </div>
        ) : null}
      </div>

      {/* Nueva contraseña */}
      <div className="space-y-1.5">
        <label
          htmlFor="update-new-password"
          className="block text-sm font-semibold text-text-primary"
        >
          Nueva contraseña
        </label>
        <div className="relative flex items-center">
          <input
            id="update-new-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: "" }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password
                ? "update-password-error"
                : "update-password-hint"
            }
            placeholder="Mínimo 8 caracteres"
            className={cn(
              "min-h-11 w-full border bg-bg-surface py-2.5 pr-12 pl-3.5 text-sm text-text-primary placeholder:text-text-secondary/70",
              fieldErrors.password
                ? "border-brand-flame-text"
                : "border-bg-dark/35 focus:border-brand-ocean",
            )}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? "Ocultar contraseñas" : "Mostrar contraseñas"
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
        {fieldErrors.password ? (
          <p
            id="update-password-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.password}
          </p>
        ) : (
          <p
            id="update-password-hint"
            className="font-mono text-[11px] text-text-secondary"
          >
            Debe contener al menos 8 caracteres seguros.
          </p>
        )}
      </div>

      {/* Confirmar nueva contraseña */}
      <div className="space-y-1.5">
        <label
          htmlFor="update-confirm-password"
          className="block text-sm font-semibold text-text-primary"
        >
          Confirmar nueva contraseña
        </label>
        <input
          id="update-confirm-password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.confirmPassword)}
          aria-describedby={
            fieldErrors.confirmPassword ? "update-confirm-error" : undefined
          }
          placeholder="Repite la nueva contraseña"
          className={cn(
            "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
            fieldErrors.confirmPassword
              ? "border-brand-flame-text"
              : "border-bg-dark/35 focus:border-brand-ocean",
          )}
        />
        {fieldErrors.confirmPassword ? (
          <p
            id="update-confirm-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting || isCompleted}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
      >
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        <span>
          {isSubmitting ? "Guardando nueva clave..." : "Guardar nueva contraseña"}
        </span>
      </button>

      <div className="border-t border-bg-dark/15 pt-5 text-center text-sm text-text-secondary">
        <span>¿El enlace venció? </span>
        <Link
          href="/recuperar-clave"
          className="inline-flex min-h-11 items-center font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
        >
          Solicitar uno nuevo
        </Link>
      </div>
    </form>
  );
}
