"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteAddressAction,
  saveAddressAction,
  setDefaultAddressAction,
} from "@/actions/account";
import { cn } from "@/lib/utils/cn";
import {
  ECUADOR_PROVINCES,
  type AddressInput,
  type UserAddress,
} from "@/types/account";

export interface AddressBookManagerProps {
  /** Lista inicial de direcciones guardadas del cliente. */
  initialAddresses: UserAddress[];
}

interface AddressFormState {
  id?: string;
  label: string;
  recipientName: string;
  recipientIdNumber: string;
  phone: string;
  province: string;
  city: string;
  streetAddress: string;
  reference: string;
  postalCode: string;
  isDefault: boolean;
}

function createInitialFormState(makeDefault = false): AddressFormState {
  return {
    label: "Casa",
    recipientName: "",
    recipientIdNumber: "",
    phone: "",
    province: ECUADOR_PROVINCES[0], // "Manabí" primero por defecto
    city: "Manta",
    streetAddress: "",
    reference: "",
    postalCode: "",
    isDefault: makeDefault,
  };
}

/**
 * Gestor interactivo y accesible de direcciones de entrega en Ecuador (`/cuenta/direcciones`).
 */
export function AddressBookManager({
  initialAddresses,
}: AddressBookManagerProps) {
  const [addresses, setAddresses] = useState<UserAddress[]>(initialAddresses);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(
    initialAddresses.length === 0,
  );
  const [formState, setFormState] = useState<AddressFormState>(() =>
    createInitialFormState(initialAddresses.length === 0),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [busyAddressId, setBusyAddressId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function openNewAddressForm() {
    setFormState(createInitialFormState(addresses.length === 0));
    setFieldErrors({});
    setStatusBanner(null);
    setIsFormOpen(true);
  }

  function openEditAddressForm(address: UserAddress) {
    setFormState({
      id: address.id,
      label: address.label,
      recipientName: address.recipientName,
      recipientIdNumber: address.recipientIdNumber ?? "",
      phone: address.phone,
      province: address.province || ECUADOR_PROVINCES[0],
      city: address.city,
      streetAddress: address.streetAddress,
      reference: address.reference,
      postalCode: address.postalCode ?? "",
      isDefault: address.isDefault,
    });
    setFieldErrors({});
    setStatusBanner(null);
    setConfirmDeleteId(null);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setFieldErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const nextErrors: Record<string, string> = {};
    if (!formState.label.trim()) {
      nextErrors.label = "Indica una etiqueta (ej. Casa, Trabajo).";
    }
    if (formState.recipientName.trim().length < 2) {
      nextErrors.recipientName = "Ingresa el nombre completo de quien recibe.";
    }
    const cleanedIdNumber = formState.recipientIdNumber.replace(/[\s-]+/g, "");
    if (!/^\d{10}(\d{3})?$/.test(cleanedIdNumber)) {
      nextErrors.recipientIdNumber =
        "Ingresa una cédula ecuatoriana (10 dígitos) o RUC (13 dígitos).";
    }
    if (formState.phone.trim().length < 7) {
      nextErrors.phone = "Ingresa un teléfono válido en Ecuador.";
    }
    if (!formState.province.trim()) {
      nextErrors.province = "Selecciona una provincia de Ecuador.";
    }
    if (formState.city.trim().length < 2) {
      nextErrors.city = "Ingresa la ciudad o cantón de entrega.";
    }
    if (formState.streetAddress.trim().length < 4) {
      nextErrors.streetAddress = "Ingresa la calle principal y secundaria.";
    }
    if (formState.reference.trim().length < 4) {
      nextErrors.reference =
        "La referencia es obligatoria para asegurar la entrega por courier.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setStatusBanner({
        tone: "error",
        message: "Completa los campos obligatorios de la dirección.",
      });
      return;
    }

    setIsSubmitting(true);
    setStatusBanner(null);
    setFieldErrors({});

    const payload: AddressInput = {
      id: formState.id,
      label: formState.label.trim(),
      recipientName: formState.recipientName.trim(),
      recipientIdNumber: formState.recipientIdNumber.replace(/[\s-]+/g, ""),
      phone: formState.phone.trim(),
      province: formState.province.trim(),
      city: formState.city.trim(),
      streetAddress: formState.streetAddress.trim(),
      reference: formState.reference.trim(),
      postalCode: formState.postalCode.trim() || null,
      isDefault: formState.isDefault,
    };

    try {
      const result = await saveAddressAction(payload);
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

      setAddresses(result.data);
      setIsFormOpen(false);
      setStatusBanner({
        tone: "success",
        message: formState.id
          ? "Dirección actualizada correctamente."
          : "Nueva dirección guardada en tu libreta.",
      });
    } catch {
      setStatusBanner({
        tone: "error",
        message: "No pudimos guardar la dirección. Intenta nuevamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSetDefault(addressId: string) {
    if (busyAddressId) return;
    setBusyAddressId(addressId);
    setStatusBanner(null);

    try {
      const result = await setDefaultAddressAction(addressId);
      if (result.ok) {
        setAddresses(result.data);
        setStatusBanner({
          tone: "success",
          message: "Dirección predeterminada actualizada.",
        });
      } else {
        setStatusBanner({
          tone: "error",
          message: result.error.message,
        });
      }
    } finally {
      setBusyAddressId(null);
    }
  }

  async function handleDeleteConfirmed(addressId: string) {
    if (busyAddressId) return;
    setBusyAddressId(addressId);
    setStatusBanner(null);

    try {
      const result = await deleteAddressAction(addressId);
      if (result.ok) {
        setAddresses(result.data);
        setConfirmDeleteId(null);
        setStatusBanner({
          tone: "success",
          message: "Dirección eliminada de tu cuenta.",
        });
      } else {
        setStatusBanner({
          tone: "error",
          message: result.error.message,
        });
      }
    } finally {
      setBusyAddressId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado de sección + botón para agregar dirección */}
      <div className="flex flex-col justify-between gap-4 border border-bg-dark bg-bg-surface p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-brand-ocean">
            LIBRETA DE ENTREGAS · ECUADOR
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary">
            Mis direcciones ({addresses.length})
          </h2>
          <p className="mt-1 text-xs text-text-secondary sm:text-sm">
            Guarda tus puntos de entrega en Manta, Manabí o cualquier provincia
            del país para un despacho rápido y sin errores.
          </p>
        </div>

        {!isFormOpen ? (
          <button
            type="button"
            onClick={openNewAddressForm}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 bg-bg-dark px-5 py-2.5 text-xs font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nueva dirección</span>
          </button>
        ) : null}
      </div>

      {/* Región aria-live permanente */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(statusBanner ? "block" : "sr-only")}
      >
        {statusBanner ? (
          <div
            className={cn(
              "flex items-start gap-2.5 border p-4 text-xs font-medium leading-relaxed sm:text-sm",
              statusBanner.tone === "error"
                ? "border-brand-flame-text/45 bg-bg-surface text-brand-flame-text"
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

      {/* Formulario accesible para crear o editar dirección */}
      {isFormOpen ? (
        <section
          aria-labelledby="address-form-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex items-center justify-between gap-2 border-b border-bg-dark bg-bg-primary px-5 py-3.5 sm:px-7">
            <h3
              id="address-form-heading"
              className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
            >
              {formState.id
                ? "EDITAR DIRECCIÓN DE ENTREGA"
                : "AGREGAR NUEVA DIRECCIÓN"}
            </h3>

            {addresses.length > 0 ? (
              <button
                type="button"
                onClick={closeForm}
                aria-label="Cerrar formulario de dirección"
                className="inline-flex h-11 w-11 items-center justify-center text-text-primary hover:bg-bg-dark/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            noValidate
            className="space-y-5 p-5 sm:p-7"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Etiqueta */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-label"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Etiqueta <span className="text-brand-flame-text">*</span>
                </label>
                <input
                  id="addr-label"
                  type="text"
                  required
                  value={formState.label}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, label: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.label)}
                  aria-describedby={
                    fieldErrors.label ? "addr-label-error" : undefined
                  }
                  placeholder="Ej. Casa, Oficina, Departamento"
                  className={cn(
                    "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                    fieldErrors.label
                      ? "border-brand-flame-text"
                      : "border-bg-dark/35 focus:border-brand-ocean",
                  )}
                />
                {fieldErrors.label ? (
                  <p
                    id="addr-label-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.label}
                  </p>
                ) : null}
              </div>

              {/* Destinatario */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-recipient"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Nombre de quien recibe{" "}
                  <span className="text-brand-flame-text">*</span>
                </label>
                <input
                  id="addr-recipient"
                  type="text"
                  autoComplete="name"
                  required
                  value={formState.recipientName}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      recipientName: e.target.value,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.recipientName)}
                  aria-describedby={
                    fieldErrors.recipientName
                      ? "addr-recipient-error"
                      : undefined
                  }
                  placeholder="Nombre y apellido completo"
                  className={cn(
                    "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                    fieldErrors.recipientName
                      ? "border-brand-flame-text"
                      : "border-bg-dark/35 focus:border-brand-ocean",
                  )}
                />
                {fieldErrors.recipientName ? (
                  <p
                    id="addr-recipient-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.recipientName}
                  </p>
                ) : null}
              </div>

              {/* Cédula / RUC del destinatario */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-recipient-id"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Cédula / RUC <span className="text-brand-flame-text">*</span>
                </label>
                <input
                  id="addr-recipient-id"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={13}
                  value={formState.recipientIdNumber}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      recipientIdNumber: e.target.value,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.recipientIdNumber)}
                  aria-describedby={
                    fieldErrors.recipientIdNumber
                      ? "addr-recipient-id-error"
                      : undefined
                  }
                  placeholder="Ej. 1312345678"
                  className={cn(
                    "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 font-mono text-sm text-text-primary",
                    fieldErrors.recipientIdNumber
                      ? "border-brand-flame-text"
                      : "border-bg-dark/35 focus:border-brand-ocean",
                  )}
                />
                {fieldErrors.recipientIdNumber ? (
                  <p
                    id="addr-recipient-id-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.recipientIdNumber}
                  </p>
                ) : null}
              </div>

              {/* Teléfono Ecuador */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-phone"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Teléfono celular (Ecuador){" "}
                  <span className="text-brand-flame-text">*</span>
                </label>
                <input
                  id="addr-phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={
                    fieldErrors.phone ? "addr-phone-error" : undefined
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
                    id="addr-phone-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>

              {/* Provincia de Ecuador (Manabí primero) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-province"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Provincia <span className="text-brand-flame-text">*</span>
                </label>
                <select
                  id="addr-province"
                  required
                  value={formState.province}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      province: e.target.value,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.province)}
                  aria-describedby={
                    fieldErrors.province ? "addr-province-error" : undefined
                  }
                  className={cn(
                    "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                    fieldErrors.province
                      ? "border-brand-flame-text"
                      : "border-bg-dark/35 focus:border-brand-ocean",
                  )}
                >
                  {ECUADOR_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                {fieldErrors.province ? (
                  <p
                    id="addr-province-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.province}
                  </p>
                ) : null}
              </div>

              {/* Ciudad / Cantón */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-city"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Ciudad o Cantón{" "}
                  <span className="text-brand-flame-text">*</span>
                </label>
                <input
                  id="addr-city"
                  type="text"
                  required
                  value={formState.city}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, city: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.city)}
                  aria-describedby={
                    fieldErrors.city ? "addr-city-error" : undefined
                  }
                  placeholder="Ej. Manta, Portoviejo, Quito, Guayaquil"
                  className={cn(
                    "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                    fieldErrors.city
                      ? "border-brand-flame-text"
                      : "border-bg-dark/35 focus:border-brand-ocean",
                  )}
                />
                {fieldErrors.city ? (
                  <p
                    id="addr-city-error"
                    className="text-xs font-medium text-brand-flame-text"
                  >
                    {fieldErrors.city}
                  </p>
                ) : null}
              </div>

              {/* Código postal opcional */}
              <div className="space-y-1.5">
                <label
                  htmlFor="addr-postal"
                  className="block text-sm font-semibold text-text-primary"
                >
                  Código postal{" "}
                  <span className="font-normal text-text-secondary">
                    (opcional)
                  </span>
                </label>
                <input
                  id="addr-postal"
                  type="text"
                  inputMode="numeric"
                  value={formState.postalCode}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      postalCode: e.target.value,
                    }))
                  }
                  placeholder="Ej. 130203"
                  className="min-h-11 w-full border border-bg-dark/35 bg-bg-surface px-3.5 py-2.5 font-mono text-sm text-text-primary focus:border-brand-ocean"
                />
              </div>
            </div>

            {/* Calle principal y secundaria */}
            <div className="space-y-1.5">
              <label
                htmlFor="addr-street"
                className="block text-sm font-semibold text-text-primary"
              >
                Calle principal, numeración y calle secundaria{" "}
                <span className="text-brand-flame-text">*</span>
              </label>
              <input
                id="addr-street"
                type="text"
                autoComplete="street-address"
                required
                value={formState.streetAddress}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    streetAddress: e.target.value,
                  }))
                }
                aria-invalid={Boolean(fieldErrors.streetAddress)}
                aria-describedby={
                  fieldErrors.streetAddress ? "addr-street-error" : undefined
                }
                placeholder="Ej. Av. Flavio Reyes y Calle 23, Edificio Pacífico, Dpto. 3B"
                className={cn(
                  "min-h-11 w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                  fieldErrors.streetAddress
                    ? "border-brand-flame-text"
                    : "border-bg-dark/35 focus:border-brand-ocean",
                )}
              />
              {fieldErrors.streetAddress ? (
                <p
                  id="addr-street-error"
                  className="text-xs font-medium text-brand-flame-text"
                >
                  {fieldErrors.streetAddress}
                </p>
              ) : null}
            </div>

            {/* Referencia obligatoria */}
            <div className="space-y-1.5">
              <label
                htmlFor="addr-reference"
                className="block text-sm font-semibold text-text-primary"
              >
                Referencia exacta de ubicación{" "}
                <span className="text-brand-flame-text">*</span>
              </label>
              <textarea
                id="addr-reference"
                rows={2}
                required
                value={formState.reference}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    reference: e.target.value,
                  }))
                }
                aria-invalid={Boolean(fieldErrors.reference)}
                aria-describedby={
                  fieldErrors.reference
                    ? "addr-reference-error"
                    : "addr-reference-hint"
                }
                placeholder="Ej. Frente a la farmacia, casa esquinera blanca con portón negro (o indicar 'Retiro en Agencia Servientrega Centro')."
                className={cn(
                  "w-full border bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary",
                  fieldErrors.reference
                    ? "border-brand-flame-text"
                    : "border-bg-dark/35 focus:border-brand-ocean",
                )}
              />
              {fieldErrors.reference ? (
                <p
                  id="addr-reference-error"
                  className="text-xs font-medium text-brand-flame-text"
                >
                  {fieldErrors.reference}
                </p>
              ) : (
                <p
                  id="addr-reference-hint"
                  className="font-mono text-[11px] text-text-secondary"
                >
                  Indispensable para entregas rápidas por motorizado en Manta o
                  Servientrega nacional.
                </p>
              )}
            </div>

            {/* Checkbox Predeterminada */}
            <div className="flex items-center gap-3 border border-bg-dark/20 bg-bg-primary p-3.5">
              <input
                id="addr-is-default"
                type="checkbox"
                checked={formState.isDefault}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    isDefault: e.target.checked,
                  }))
                }
                className="h-5 w-5 shrink-0 accent-brand-ocean"
              />
              <label
                htmlFor="addr-is-default"
                className="cursor-pointer text-xs font-medium text-text-primary sm:text-sm"
              >
                Usar como mi dirección predeterminada para próximos pedidos
              </label>
            </div>

            <div className="flex flex-col gap-3 border-t border-bg-dark/15 pt-4 sm:flex-row">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-12 items-center justify-center bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? "Guardando dirección..."
                  : formState.id
                    ? "Actualizar dirección"
                    : "Guardar dirección"}
              </button>

              {addresses.length > 0 ? (
                <button
                  type="button"
                  onClick={closeForm}
                  className="inline-flex min-h-12 items-center justify-center border border-bg-dark/35 bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>
        </section>
      ) : null}

      {/* Listado de tarjetas de direcciones guardadas */}
      {addresses.length === 0 && !isFormOpen ? (
        <section className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-14 text-center">
          <MapPin className="h-8 w-8 text-text-primary" aria-hidden="true" />
          <h3 className="mt-3 font-display text-xl font-bold text-text-primary">
            Aún no tienes direcciones guardadas
          </h3>
          <p className="mt-1 max-w-md text-sm text-text-secondary">
            Registra tu dirección principal en Ecuador para completar tus
            pedidos en segundos.
          </p>
        </section>
      ) : addresses.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {addresses.map((address) => {
            const isBusy = busyAddressId === address.id;
            const isConfirmingDelete = confirmDeleteId === address.id;

            return (
              <article
                key={address.id}
                className={cn(
                  "flex flex-col justify-between border bg-bg-surface p-5",
                  address.isDefault ? "border-bg-dark" : "border-bg-dark/25",
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bg-dark/15 pb-3">
                    <span className="font-display text-lg font-bold text-text-primary">
                      {address.label}
                    </span>

                    {address.isDefault ? (
                      <span className="inline-flex items-center gap-1 bg-bg-dark px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-text-inverse">
                        <Star
                          className="h-3 w-3 fill-current"
                          aria-hidden="true"
                        />
                        <span>Predeterminada</span>
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-1 text-sm text-text-primary">
                    <p className="font-semibold">{address.recipientName}</p>
                    {address.recipientIdNumber ? (
                      <p className="font-mono text-xs text-text-secondary">
                        Cédula / RUC: {address.recipientIdNumber}
                      </p>
                    ) : null}
                    <p className="font-mono text-xs text-text-secondary">
                      Tel: {address.phone}
                    </p>
                    <p>{address.streetAddress}</p>
                    <p className="text-xs text-text-secondary">
                      <strong className="font-semibold text-text-primary">
                        Referencia:
                      </strong>{" "}
                      {address.reference}
                    </p>
                    <p className="font-mono text-xs text-text-secondary">
                      {address.city}, {address.province}
                      {address.postalCode ? ` · CP ${address.postalCode}` : ""}
                    </p>
                  </div>
                </div>

                {/* Controles accesibles >= 44px */}
                <div className="mt-5 border-t border-bg-dark/15 pt-3">
                  {isConfirmingDelete ? (
                    <div className="space-y-2.5 bg-bg-primary p-3">
                      <p className="text-xs font-semibold text-brand-flame-text">
                        ¿Eliminar la dirección &ldquo;{address.label}&rdquo;?
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteConfirmed(address.id)}
                          className="inline-flex min-h-11 items-center justify-center bg-brand-flame px-4 py-2 text-xs font-bold text-bg-dark transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {isBusy ? "Eliminando..." : "Sí, eliminar"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-11 items-center justify-center border border-bg-dark/35 bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary hover:bg-bg-surface/80"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditAddressForm(address)}
                          className="inline-flex min-h-11 items-center gap-1.5 border border-bg-dark/30 bg-bg-primary px-3.5 py-2 text-xs font-semibold text-text-primary transition-colors hover:border-bg-dark"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Editar</span>
                        </button>

                        {!address.isDefault ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetDefault(address.id)}
                            className="inline-flex min-h-11 items-center gap-1.5 border border-brand-ocean/40 bg-bg-surface px-3.5 py-2 text-xs font-semibold text-brand-ocean transition-colors hover:border-brand-ocean hover:bg-bg-primary disabled:opacity-50"
                          >
                            <span>Hacer predeterminada</span>
                          </button>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(address.id)}
                        aria-label={`Eliminar dirección ${address.label}`}
                        className="inline-flex h-11 w-11 items-center justify-center border border-transparent text-text-secondary transition-colors hover:border-brand-flame-text/35 hover:bg-bg-primary hover:text-brand-flame-text"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
