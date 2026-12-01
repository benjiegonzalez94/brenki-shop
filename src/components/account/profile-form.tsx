"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  LogOut,
  Save,
  ShieldCheck,
} from "lucide-react";
import { updateProfileAction } from "@/actions/account";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { cn } from "@/lib/utils/cn";
import type { SessionUserSummary } from "@/types/account";

export interface ProfileFormProps {
  /** Datos iniciales del perfil obtenidos en el servidor. */
  initialProfile: SessionUserSummary;
}

/**
 * Formulario cliente accesible para editar datos personales en `/cuenta`,
 * cerrar sesión y acceder rápidamente a `/admin` si el usuario tiene rol administrador.
 */
export function ProfileForm({ initialProfile }: ProfileFormProps) {
  const router = useRouter();
  const { refreshSession, signOut } = useShopSession();

  const [fullName, setFullName] = useState(initialProfile.fullName ?? "");
  const [phone, setPhone] = useState(initialProfile.phone ?? "");
  const [idNumber, setIdNumber] = useState(initialProfile.idNumber ?? "");

  const [isSaving, setIsSaving] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanIdNumber = idNumber.trim();

    if (cleanName.length < 2) {
      setFieldErrors({
        fullName: "Ingresa tu nombre completo (mínimo 2 caracteres).",
      });
      setStatusBanner({
        tone: "error",
        message: "Revisa el nombre completo antes de guardar.",
      });
      return;
    }

    setIsSaving(true);
    setStatusBanner(null);
    setFieldErrors({});

    try {
      const result = await updateProfileAction({
        fullName: cleanName,
        phone: cleanPhone || null,
        idNumber: cleanIdNumber || null,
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
        setStatusBanner({
          tone: "error",
          message: result.error.message,
        });
        return;
      }

      setFullName(result.data.fullName ?? cleanName);
      setPhone(result.data.phone ?? "");
      setIdNumber(result.data.idNumber ?? "");
      await refreshSession();

      setStatusBanner({
        tone: "success",
        message: "Tus datos personales se actualizaron correctamente.",
      });
      router.refresh();
    } catch {
      setStatusBanner({
        tone: "error",
        message: "No pudimos guardar tus cambios. Intenta nuevamente.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
      router.push("/");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Tarjeta destacada de acceso administrativo cuando role === 'admin' */}
      {initialProfile.role === "admin" ? (
        <section
          aria-labelledby="admin-shortcut-heading"
          className="flex flex-col justify-between gap-4 border border-bg-dark bg-bg-dark p-5 text-text-inverse sm:flex-row sm:items-center sm:p-6"
        >
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-brand-pacific">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>CUENTA ADMINISTRATIVA BRENKI</span>
            </p>
            <h2
              id="admin-shortcut-heading"
              className="font-display text-xl font-bold tracking-tight"
            >
              Panel de Gestión de Tienda
            </h2>
            <p className="text-xs leading-relaxed text-text-inverse/80 sm:text-sm">
              Administra inventario, pedidos, verificación de transferencias y
              configuración comercial de Brenki Shop.
            </p>
          </div>

          <Link
            href="/admin"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 border border-text-inverse bg-bg-surface px-5 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-editorial sm:text-sm"
          >
            <span>Ir al Panel Admin</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      {/* Formulario principal de datos personales */}
      <section
        aria-labelledby="profile-details-heading"
        className="border border-bg-dark bg-bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bg-dark bg-bg-primary px-5 py-3.5 sm:px-7">
          <h2
            id="profile-details-heading"
            className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
          >
            DATOS PERSONALES Y FACTURACIÓN
          </h2>
          <span className="font-mono text-[11px] text-text-secondary">
            {initialProfile.email}
          </span>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="space-y-5 p-5 sm:p-7"
        >
          {/* Región aria-live montada permanentemente */}
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={cn(statusBanner ? "block" : "sr-only")}
          >
            {statusBanner ? (
              <div
                className={cn(
                  "flex items-start gap-2.5 border p-3.5 text-xs font-medium leading-relaxed sm:text-sm",
                  statusBanner.tone === "error"
                    ? "border-brand-flame-text/45 bg-bg-primary text-brand-flame-text"
                    : "border-bg-dark bg-bg-editorial/65 text-text-primary",
                )}
              >
                {statusBanner.tone === "error" ? (
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-ocean"
                    aria-hidden="true"
                  />
                )}
                <span>{statusBanner.message}</span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* Correo electrónico (solo lectura) */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-sm font-semibold text-text-primary"
              >
                Correo de acceso
              </label>
              <input
                id="profile-email"
                type="email"
                value={initialProfile.email}
                readOnly
                aria-describedby="profile-email-hint"
                className="min-h-11 w-full cursor-not-allowed border border-bg-dark/20 bg-bg-primary px-3.5 py-2.5 font-mono text-sm text-text-secondary"
              />
              <p
                id="profile-email-hint"
                className="font-mono text-[11px] text-text-secondary"
              >
                Identificador verificado de tu cuenta Brenki.
              </p>
            </div>

            {/* Nombre completo */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-full-name"
                className="block text-sm font-semibold text-text-primary"
              >
                Nombre y apellido <span className="text-brand-flame-text">*</span>
              </label>
              <input
                id="profile-full-name"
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
                  fieldErrors.fullName ? "profile-fullname-error" : undefined
                }
                placeholder="Ej. Camila Mendoza"
                className={cn(
                  "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                  fieldErrors.fullName
                    ? "border-brand-flame-text"
                    : "border-bg-dark/35 focus:border-brand-ocean",
                )}
              />
              {fieldErrors.fullName ? (
                <p
                  id="profile-fullname-error"
                  className="text-xs font-medium text-brand-flame-text"
                >
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>

            {/* Teléfono Ecuador */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-phone"
                className="block text-sm font-semibold text-text-primary"
              >
                Teléfono celular (Ecuador)
              </label>
              <input
                id="profile-phone"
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
                  fieldErrors.phone
                    ? "profile-phone-error"
                    : "profile-phone-hint"
                }
                placeholder="Ej. 0991234567"
                className={cn(
                  "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                  fieldErrors.phone
                    ? "border-brand-flame-text"
                    : "border-bg-dark/35 focus:border-brand-ocean",
                )}
              />
              {fieldErrors.phone ? (
                <p
                  id="profile-phone-error"
                  className="text-xs font-medium text-brand-flame-text"
                >
                  {fieldErrors.phone}
                </p>
              ) : (
                <p
                  id="profile-phone-hint"
                  className="font-mono text-[11px] text-text-secondary"
                >
                  Para avisos de guía de envío o entrega local en Manta.
                </p>
              )}
            </div>

            {/* Cédula o RUC opcional */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-id-number"
                className="block text-sm font-semibold text-text-primary"
              >
                Cédula o RUC{" "}
                <span className="font-normal text-text-secondary">
                  (opcional)
                </span>
              </label>
              <input
                id="profile-id-number"
                name="idNumber"
                type="text"
                inputMode="numeric"
                value={idNumber}
                onChange={(e) => {
                  setIdNumber(e.target.value);
                  if (fieldErrors.idNumber) {
                    setFieldErrors((prev) => ({ ...prev, idNumber: "" }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.idNumber)}
                aria-describedby={
                  fieldErrors.idNumber
                    ? "profile-idnumber-error"
                    : "profile-idnumber-hint"
                }
                placeholder="10 dígitos (Cédula) o 13 dígitos (RUC)"
                className={cn(
                  "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 font-mono text-sm text-text-primary",
                  fieldErrors.idNumber
                    ? "border-brand-flame-text"
                    : "border-bg-dark/35 focus:border-brand-ocean",
                )}
              />
              {fieldErrors.idNumber ? (
                <p
                  id="profile-idnumber-error"
                  className="text-xs font-medium text-brand-flame-text"
                >
                  {fieldErrors.idNumber}
                </p>
              ) : (
                <p
                  id="profile-idnumber-hint"
                  className="font-mono text-[11px] text-text-secondary"
                >
                  Requerido por Servientrega para retiro en agencia y facturación.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-bg-dark/15 pt-5 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isSaving ? "Guardando cambios..." : "Guardar perfil"}</span>
            </button>

            <Link
              href="/actualizar-clave"
              className="inline-flex min-h-11 items-center justify-center font-mono text-xs font-semibold text-brand-ocean underline underline-offset-4 hover:text-text-primary"
            >
              Cambiar mi contraseña
            </Link>
          </div>
        </form>
      </section>

      {/* Bloque de cierre seguro de sesión */}
      <section
        aria-labelledby="sign-out-heading"
        className="flex flex-col justify-between gap-4 border border-bg-dark/25 bg-bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
      >
        <div>
          <h2
            id="sign-out-heading"
            className="font-display text-base font-bold text-text-primary"
          >
            Sesión activa en este dispositivo
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary sm:text-sm">
            Tus prendas en bolsa y tus favoritos quedan respaldados en tu cuenta
            Brenki.
          </p>
        </div>

        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void handleSignOut()}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 border border-bg-dark bg-bg-primary px-5 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-brand-flame-text hover:text-brand-flame-text disabled:opacity-60 sm:text-sm"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{isSigningOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
        </button>
      </section>
    </div>
  );
}
