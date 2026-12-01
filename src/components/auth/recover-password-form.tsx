"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { requestPasswordResetAction } from "@/actions/auth";
import { cn } from "@/lib/utils/cn";

/**
 * Formulario cliente accesible para solicitar un enlace de recuperación de contraseña.
 */
export function RecoverPasswordForm() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldError("Ingresa un correo electrónico válido.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setFieldError(null);

    try {
      const result = await requestPasswordResetAction({ email: cleanEmail });
      if (!result.ok) {
        const emailFieldErr = result.error.fieldErrors?.email?.[0] ?? null;
        setFieldError(emailFieldErr);
        setErrorMessage(result.error.message);
        return;
      }

      setConfirmationMessage(result.data.message);
    } catch {
      setErrorMessage(
        "No pudimos procesar tu solicitud en este momento. Intenta nuevamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
      {/* Región aria-live montada permanentemente */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(
          errorMessage || confirmationMessage ? "block" : "sr-only",
        )}
      >
        {errorMessage ? (
          <div className="flex items-start gap-2.5 border border-brand-flame-text/45 bg-bg-primary p-3.5 text-xs font-medium leading-relaxed text-brand-flame-text sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : confirmationMessage ? (
          <div className="flex items-start gap-2.5 border border-bg-dark bg-bg-editorial/65 p-4 text-xs leading-relaxed text-text-primary sm:text-sm">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
            <span>{confirmationMessage}</span>
          </div>
        ) : null}
      </div>

      {!confirmationMessage ? (
        <>
          <div className="space-y-1.5">
            <label
              htmlFor="recover-email"
              className="block text-sm font-semibold text-text-primary"
            >
              Correo electrónico asociado a tu cuenta
            </label>
            <input
              id="recover-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={
                fieldError ? "recover-email-error" : "recover-email-hint"
              }
              placeholder="tu@correo.com"
              className={cn(
                "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
                fieldError
                  ? "border-brand-flame-text"
                  : "border-bg-dark/35 focus:border-brand-ocean",
              )}
            />
            {fieldError ? (
              <p
                id="recover-email-error"
                className="text-xs font-medium text-brand-flame-text"
              >
                {fieldError}
              </p>
            ) : (
              <p
                id="recover-email-hint"
                className="font-mono text-[11px] text-text-secondary"
              >
                Te enviaremos un enlace temporal seguro para crear una nueva clave.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>
              {isSubmitting
                ? "Enviando instrucciones..."
                : "Enviar enlace de recuperación"}
            </span>
          </button>
        </>
      ) : null}

      <div className="border-t border-bg-dark/15 pt-5 text-center text-sm text-text-secondary">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
        >
          Volver a iniciar sesión
        </Link>
      </div>
    </form>
  );
}
