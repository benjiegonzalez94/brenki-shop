"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Eye, EyeOff, UserPlus } from "lucide-react";
import { signUpAction } from "@/actions/auth";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { cn } from "@/lib/utils/cn";

export interface RegisterFormProps {
  /** Ruta relativa segura de redirección tras completar el registro. */
  nextPath?: string;
}

/**
 * Formulario cliente accesible de registro para nuevos clientes en Ecuador.
 * Incluye consentimiento expreso LOPDP y soporta confirmación por correo o acceso inmediato.
 */
export function RegisterForm({ nextPath }: RegisterFormProps) {
  const router = useRouter();
  const { refreshSession } = useShopSession();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptPrivacyPolicy, setAcceptPrivacyPolicy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [emailConfirmationSentTo, setEmailConfirmationSentTo] = useState<
    string | null
  >(null);

  const loginHref = nextPath
    ? `/login?next=${encodeURIComponent(nextPath)}`
    : "/login";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const nextFieldErrors: Record<string, string> = {};
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      nextFieldErrors.fullName = "Ingresa tu nombre y apellido.";
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextFieldErrors.email = "Ingresa un correo electrónico válido.";
    }
    if (password.length < 8) {
      nextFieldErrors.password =
        "La contraseña debe tener al menos 8 caracteres.";
    }
    if (!acceptPrivacyPolicy) {
      nextFieldErrors.acceptPrivacyPolicy =
        "Debes aceptar la política de protección de datos personales (LOPDP) para crear tu cuenta.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError("Por favor corrige los campos señalados.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await signUpAction({
        fullName: cleanName,
        phone: cleanPhone || undefined,
        email: cleanEmail,
        password,
        acceptPrivacyPolicy,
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

      if (result.data.requiresEmailConfirmation) {
        setEmailConfirmationSentTo(cleanEmail);
        return;
      }

      // Si el proyecto permite acceso directo sin confirmación de correo, sincroniza sesión e inventario
      await refreshSession();
      router.push(result.data.redirectTo || "/cuenta");
      router.refresh();
    } catch {
      setFormError(
        "No pudimos completar tu registro en este momento. Intenta nuevamente en unos segundos.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (emailConfirmationSentTo) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-5 border border-bg-dark bg-bg-primary p-5"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-brand-ocean"
            aria-hidden="true"
          />
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-text-primary">
              ¡Revisa tu correo para activar tu cuenta!
            </h2>
            <p className="text-sm leading-relaxed text-text-secondary">
              Enviamos un enlace de verificación seguro a{" "}
              <strong className="font-semibold text-text-primary">
                {emailConfirmationSentTo}
              </strong>
              . Ábrelo para confirmar tu identidad y sincronizar automáticamente
              tu bolsa y favoritos.
            </p>
            <p className="font-mono text-xs text-text-secondary">
              Consejo: Si no aparece en tu bandeja principal en 1 minuto, revisa
              Promociones o Correo no deseado.
            </p>
          </div>
        </div>

        <Link
          href={loginHref}
          className="inline-flex min-h-11 w-full items-center justify-center bg-bg-dark px-5 py-2.5 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
      {/* Región permanente aria-live para errores generales */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(formError ? "block" : "sr-only")}
      >
        {formError ? (
          <div className="flex items-start gap-2.5 border border-brand-flame-text/45 bg-bg-primary p-3.5 text-xs font-medium leading-relaxed text-brand-flame-text sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}
      </div>

      {/* Nombre completo */}
      <div className="space-y-1.5">
        <label
          htmlFor="register-full-name"
          className="block text-sm font-semibold text-text-primary"
        >
          Nombre y apellido <span className="text-brand-flame-text">*</span>
        </label>
        <input
          id="register-full-name"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (fieldErrors.fullName) {
              setFieldErrors((prev) => ({ ...prev, fullName: "" }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.fullName)}
          aria-describedby={
            fieldErrors.fullName ? "register-fullname-error" : undefined
          }
          placeholder="Ej. Mateo Zambrano"
          className={cn(
            "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
            fieldErrors.fullName
              ? "border-brand-flame-text"
              : "border-bg-dark/35 focus:border-brand-ocean",
          )}
        />
        {fieldErrors.fullName ? (
          <p
            id="register-fullname-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.fullName}
          </p>
        ) : null}
      </div>

      {/* Teléfono celular Ecuador (opcional) */}
      <div className="space-y-1.5">
        <label
          htmlFor="register-phone"
          className="block text-sm font-semibold text-text-primary"
        >
          Celular en Ecuador{" "}
          <span className="font-normal text-text-secondary">(opcional)</span>
        </label>
        <input
          id="register-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (fieldErrors.phone) {
              setFieldErrors((prev) => ({ ...prev, phone: "" }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.phone)}
          aria-describedby={
            fieldErrors.phone ? "register-phone-error" : "register-phone-hint"
          }
          placeholder="Ej. 0991234567"
          className={cn(
            "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
            fieldErrors.phone
              ? "border-brand-flame-text"
              : "border-bg-dark/35 focus:border-brand-ocean",
          )}
        />
        {fieldErrors.phone ? (
          <p
            id="register-phone-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.phone}
          </p>
        ) : (
          <p id="register-phone-hint" className="font-mono text-[11px] text-text-secondary">
            Útil para coordinar entregas en Manta o envíos por Servientrega.
          </p>
        )}
      </div>

      {/* Correo electrónico */}
      <div className="space-y-1.5">
        <label
          htmlFor="register-email"
          className="block text-sm font-semibold text-text-primary"
        >
          Correo electrónico <span className="text-brand-flame-text">*</span>
        </label>
        <input
          id="register-email"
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
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
          placeholder="tu@correo.com"
          className={cn(
            "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70",
            fieldErrors.email
              ? "border-brand-flame-text"
              : "border-bg-dark/35 focus:border-brand-ocean",
          )}
        />
        {fieldErrors.email ? (
          <p
            id="register-email-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.email}
          </p>
        ) : null}
      </div>

      {/* Contraseña */}
      <div className="space-y-1.5">
        <label
          htmlFor="register-password"
          className="block text-sm font-semibold text-text-primary"
        >
          Contraseña <span className="text-brand-flame-text">*</span>
        </label>
        <div className="relative flex items-center">
          <input
            id="register-password"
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
                ? "register-password-error"
                : "register-password-hint"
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
        {fieldErrors.password ? (
          <p
            id="register-password-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.password}
          </p>
        ) : (
          <p
            id="register-password-hint"
            className="font-mono text-[11px] text-text-secondary"
          >
            Usa al menos 8 caracteres combinando letras y números.
          </p>
        )}
      </div>

      {/* Consentimiento expreso LOPDP Ecuador */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-start gap-3 border border-bg-dark/20 bg-bg-primary p-3.5">
          <input
            id="register-lopdp"
            name="acceptPrivacyPolicy"
            type="checkbox"
            checked={acceptPrivacyPolicy}
            onChange={(e) => {
              setAcceptPrivacyPolicy(e.target.checked);
              if (fieldErrors.acceptPrivacyPolicy) {
                setFieldErrors((prev) => ({
                  ...prev,
                  acceptPrivacyPolicy: "",
                }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.acceptPrivacyPolicy)}
            aria-describedby={
              fieldErrors.acceptPrivacyPolicy ? "register-lopdp-error" : undefined
            }
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-ocean"
          />
          <label
            htmlFor="register-lopdp"
            className="cursor-pointer text-xs leading-relaxed text-text-primary"
          >
            Autorizo el tratamiento confidencial de mis datos personales para
            gestionar mi cuenta, pedidos y envíos conforme a la{" "}
            <strong className="font-semibold">
              Ley Orgánica de Protección de Datos Personales (LOPDP) de Ecuador
            </strong>
            .
          </label>
        </div>

        {fieldErrors.acceptPrivacyPolicy ? (
          <p
            id="register-lopdp-error"
            className="text-xs font-medium text-brand-flame-text"
          >
            {fieldErrors.acceptPrivacyPolicy}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? "Creando cuenta..." : "Crear mi cuenta Brenki"}</span>
      </button>

      <div className="border-t border-bg-dark/15 pt-5 text-center text-sm text-text-secondary">
        <span>¿Ya tienes una cuenta? </span>
        <Link
          href={loginHref}
          className="inline-flex min-h-11 items-center font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
        >
          Iniciar sesión
        </Link>
      </div>
    </form>
  );
}
