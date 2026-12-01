"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from "lucide-react";
import {
  placeOrderAction,
  previewCheckoutAction,
} from "@/actions/checkout";
import { useShopSession } from "@/components/providers/shop-session-provider";
import { BrandLogo } from "@/components/shared/brand-logo";
import { formatClothingSizeLabel } from "@/components/store/cart-whatsapp";
import {
  isLightColorSwatch,
  normalizeHexColor,
  shouldUseDarkContrastInk,
} from "@/components/store/color-swatch-utils";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import { ECUADOR_PROVINCES, type UserAddress } from "@/types/account";
import type {
  CheckoutContextData,
  CheckoutPreviewResult,
} from "@/types/checkout";
import type { PaymentMethod, ShippingZone } from "@/types/domain";

export interface CheckoutFlowProps {
  /** Contexto inicial del checkout cargado desde el servidor. */
  context: CheckoutContextData;
}

interface ShippingZoneOption {
  zone: ShippingZone;
  title: string;
  subtitle: string;
}

const SHIPPING_ZONE_OPTIONS: readonly ShippingZoneOption[] = [
  {
    zone: "manta",
    title: "Manta (Entrega local)",
    subtitle: "Entrega directa en la ciudad de Manta · 24h",
  },
  {
    zone: "manabi",
    title: "Provincia de Manabí",
    subtitle: "Portoviejo, Montecristi, Jaramijó, Chone y cantones · 24-48h",
  },
  {
    zone: "national",
    title: "Resto del Ecuador",
    subtitle: "Envío nacional asegurado por Servientrega / Courier · 2-4 días",
  },
];

/**
 * Sugiere la zona tarifaria de envío en Ecuador según provincia y ciudad.
 */
function inferShippingZone(province: string, city: string): ShippingZone {
  const normalizedProvince = province.trim().toLowerCase();
  const normalizedCity = city.trim().toLowerCase();

  if (normalizedCity.includes("manta")) {
    return "manta";
  }
  if (normalizedProvince === "manabí" || normalizedProvince === "manabi") {
    return "manabi";
  }
  return "national";
}

/**
 * Calcula la vista previa inicial de totales sin esperar una petición extra al montar.
 */
function buildInitialPreview(
  context: CheckoutContextData,
  shippingZone: ShippingZone,
): CheckoutPreviewResult {
  const subtotalCents = context.cart.subtotalCents;
  const discountCents = context.cart.autoDiscountCents ?? 0;
  const netMerchandiseCents = Math.max(0, subtotalCents - discountCents);
  const qualifiesFreeShipping =
    context.freeShippingThresholdCents > 0 &&
    netMerchandiseCents >= context.freeShippingThresholdCents;
  const shippingCents = qualifiesFreeShipping
    ? 0
    : context.shippingRatesCents[shippingZone];

  const taxableBaseCents = netMerchandiseCents;
  let taxCents = 0;

  if (context.taxRatePercent > 0 && !context.pricesIncludeTax) {
    taxCents = Math.round((taxableBaseCents * context.taxRatePercent) / 100);
  }

  return {
    subtotalCents,
    discountCents,
    shippingCents,
    taxableBaseCents,
    taxCents,
    totalCents: netMerchandiseCents + shippingCents + taxCents,
    appliedCouponCode: null,
    couponMessage:
      discountCents > 0 && context.cart.autoPromoLabel
        ? `Promo automática aplicada: ${context.cart.autoPromoLabel}.`
        : null,
  };
}

/**
 * Flujo interactivo completo de `/checkout` para Brenki Shop.
 * Incluye dirección de entrega en Ecuador, zona de envío, cupones en servidor,
 * método de pago (Transferencia Bancaria Ecuador / PayPhone) y resumen sticky.
 */
export function CheckoutFlow({ context }: CheckoutFlowProps) {
  const router = useRouter();
  const { refreshSession } = useShopSession();

  const defaultAddress: UserAddress | null =
    context.addresses.find((address) => address.isDefault) ??
    context.addresses[0] ??
    null;

  const initialProvince = defaultAddress?.province || "Manabí";
  const initialCity = defaultAddress?.city || "Manta";
  const initialZone = inferShippingZone(initialProvince, initialCity);

  // Estado de dirección de entrega
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    defaultAddress ? defaultAddress.id : "new",
  );
  const [recipientName, setRecipientName] = useState<string>(
    defaultAddress?.recipientName || context.user.fullName || "",
  );
  const [recipientIdNumber, setRecipientIdNumber] = useState<string>(
    defaultAddress?.recipientIdNumber || "",
  );
  const [phone, setPhone] = useState<string>(
    defaultAddress?.phone || context.user.phone || "",
  );
  const [province, setProvince] = useState<string>(initialProvince);
  const [city, setCity] = useState<string>(initialCity);
  const [streetAddress, setStreetAddress] = useState<string>(
    defaultAddress?.streetAddress || "",
  );
  const [reference, setReference] = useState<string>(
    defaultAddress?.reference || "",
  );
  const [postalCode, setPostalCode] = useState<string>(
    defaultAddress?.postalCode || "",
  );
  const [saveAddressToBook, setSaveAddressToBook] = useState<boolean>(
    context.addresses.length === 0,
  );

  // Estado de envío, cupón, método de pago y notas
  const [shippingZone, setShippingZone] = useState<ShippingZone>(initialZone);
  const [couponInput, setCouponInput] = useState<string>("");
  const [couponFeedback, setCouponFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("bank_transfer");
  const [customerNotes, setCustomerNotes] = useState<string>("");

  // Totales calculados por servidor
  const [preview, setPreview] = useState<CheckoutPreviewResult>(() =>
    buildInitialPreview(context, initialZone),
  );
  const [isUpdatingPreview, startPreviewTransition] = useTransition();

  // Estado de envío del pedido
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  /**
   * Solicita al servidor el recálculo oficial de envío, cupón, IVA y total en USD.
   */
  function syncPreviewWithServer(
    nextZone: ShippingZone,
    nextCouponCode: string | null,
    announceCoupon = false,
  ) {
    startPreviewTransition(async () => {
      const result = await previewCheckoutAction({
        shippingZone: nextZone,
        couponCode: nextCouponCode,
      });

      if (!result.ok) {
        if (announceCoupon) {
          setCouponFeedback({
            tone: "error",
            text:
              result.error.message || "No se pudo validar el cupón ingresado.",
          });
        }
        return;
      }

      setPreview(result.data);

      if (announceCoupon) {
        if (result.data.appliedCouponCode) {
          setCouponFeedback({
            tone: "success",
            text:
              result.data.couponMessage ||
              `Cupón ${result.data.appliedCouponCode} aplicado correctamente.`,
          });
        } else if (nextCouponCode) {
          setCouponFeedback({
            tone: "error",
            text:
              result.data.couponMessage ||
              "El cupón no es válido o no aplica para este pedido.",
          });
        } else {
          setCouponFeedback(null);
        }
      }
    });
  }

  /**
   * Rellena el formulario al elegir una dirección guardada o cambia al modo de dirección nueva.
   */
  function handleSelectSavedAddress(addressId: string) {
    setSelectedAddressId(addressId);
    setFormError(null);

    if (addressId === "new") {
      setRecipientName(context.user.fullName || "");
      setRecipientIdNumber("");
      setPhone(context.user.phone || "");
      setProvince("Manabí");
      setCity("");
      setStreetAddress("");
      setReference("");
      setPostalCode("");
      setSaveAddressToBook(true);
      return;
    }

    const found = context.addresses.find((item) => item.id === addressId);
    if (!found) return;

    setRecipientName(found.recipientName);
    setRecipientIdNumber(found.recipientIdNumber || "");
    setPhone(found.phone);
    setProvince(found.province);
    setCity(found.city);
    setStreetAddress(found.streetAddress);
    setReference(found.reference);
    setPostalCode(found.postalCode || "");
    setSaveAddressToBook(false);

    const suggestedZone = inferShippingZone(found.province, found.city);
    if (suggestedZone !== shippingZone) {
      setShippingZone(suggestedZone);
      syncPreviewWithServer(suggestedZone, preview.appliedCouponCode, false);
    }
  }

  function handleZoneChange(nextZone: ShippingZone) {
    setShippingZone(nextZone);
    syncPreviewWithServer(nextZone, preview.appliedCouponCode, false);
  }

  function handleApplyCoupon() {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponFeedback({
        tone: "error",
        text: "Ingresa un código de cupón antes de aplicarlo.",
      });
      return;
    }
    setCouponInput(trimmed);
    syncPreviewWithServer(shippingZone, trimmed, true);
  }

  function handleRemoveCoupon() {
    setCouponInput("");
    setCouponFeedback(null);
    syncPreviewWithServer(shippingZone, null, false);
  }

  /**
   * Valida campos obligatorios y confirma el pedido atómico en PostgreSQL.
   */
  async function handleSubmitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!recipientName.trim()) {
      setFormError("Ingresa el nombre completo de quien recibe el pedido.");
      return;
    }
    const cleanedIdNumber = recipientIdNumber.replace(/[\s-]+/g, "");
    if (!/^\d{10}(\d{3})?$/.test(cleanedIdNumber)) {
      setFormError(
        "Ingresa un número de cédula ecuatoriana válido (10 dígitos) o RUC (13 dígitos) para el envío.",
      );
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setFormError(
        "Ingresa un número de teléfono o WhatsApp válido para coordinar la entrega.",
      );
      return;
    }
    if (!province.trim()) {
      setFormError("Selecciona la provincia de entrega en Ecuador.");
      return;
    }
    if (!city.trim()) {
      setFormError("Ingresa la ciudad o cantón de entrega.");
      return;
    }
    if (!streetAddress.trim()) {
      setFormError("Ingresa la dirección exacta (calle principal y número).");
      return;
    }
    if (!reference.trim()) {
      setFormError(
        "La referencia de entrega es obligatoria para ubicar tu dirección sin retrasos.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await placeOrderAction({
        shippingZone,
        shippingAddress: {
          recipientName: recipientName.trim(),
          recipientIdNumber: cleanedIdNumber,
          phone: phone.trim(),
          province: province.trim(),
          city: city.trim(),
          streetAddress: streetAddress.trim(),
          reference: reference.trim(),
          postalCode: postalCode.trim() ? postalCode.trim() : null,
        },
        paymentMethod,
        couponCode: preview.appliedCouponCode,
        customerNotes: customerNotes.trim() ? customerNotes.trim() : null,
        saveAddressToBook: selectedAddressId === "new" ? saveAddressToBook : false,
      });

      if (!result.ok) {
        setFormError(
          result.error.message ||
            "No pudimos procesar tu pedido en este momento. Intenta nuevamente.",
        );
        setIsSubmitting(false);
        return;
      }

      // Actualiza el estado global de la bolsa (ahora vacía) antes de redirigir
      await refreshSession();

      if (result.data.payPhoneUrl) {
        window.location.assign(result.data.payPhoneUrl);
        return;
      }

      router.push(result.data.redirectUrl);
    } catch {
      setFormError(
        "Ocurrió un error de conexión al confirmar tu pedido. Verifica tu red e intenta de nuevo.",
      );
      setIsSubmitting(false);
    }
  }

  const qualifiesFreeShipping =
    context.freeShippingThresholdCents > 0 &&
    preview.subtotalCents >= context.freeShippingThresholdCents;

  return (
    <form
      onSubmit={handleSubmitOrder}
      noValidate
      className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
    >
      {/* Columna izquierda: 4 secciones del formulario de checkout */}
      <div className="space-y-6 lg:col-span-7 xl:col-span-8">
        {/* SECCIÓN 1: DIRECCIÓN DE ENTREGA */}
        <section
          aria-labelledby="checkout-address-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center bg-bg-dark font-mono text-xs font-bold text-text-inverse">
                1
              </span>
              <h2
                id="checkout-address-heading"
                className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
              >
                Dirección de entrega en Ecuador
              </h2>
            </div>
            <MapPin
              className="h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-5 p-4 sm:p-6">
            {/* Selector rápido de direcciones guardadas si existen */}
            {context.addresses.length > 0 ? (
              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-text-primary">
                  Tus direcciones guardadas
                </legend>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {context.addresses.map((address) => {
                    const isSelected = selectedAddressId === address.id;
                    return (
                      <label
                        key={address.id}
                        htmlFor={`saved-address-${address.id}`}
                        className={cn(
                          "flex min-h-14 cursor-pointer items-start gap-2.5 border p-3.5 transition-colors",
                          isSelected
                            ? "border-brand-ocean bg-bg-primary"
                            : "border-bg-dark/20 bg-bg-surface hover:border-bg-dark/50",
                        )}
                      >
                        <input
                          id={`saved-address-${address.id}`}
                          type="radio"
                          name="savedAddressSelection"
                          value={address.id}
                          checked={isSelected}
                          onChange={() => handleSelectSavedAddress(address.id)}
                          className="mt-1 h-4 w-4 shrink-0 accent-brand-ocean"
                        />
                        <span className="min-w-0 flex-1 space-y-0.5 text-xs">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold text-text-primary">
                            <span>{address.label}</span>
                            {address.isDefault ? (
                              <span className="border border-bg-dark/25 bg-bg-editorial/60 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                                Principal
                              </span>
                            ) : null}
                          </span>
                          <span className="block truncate text-text-primary">
                            {address.recipientName}
                          </span>
                          <span className="block text-text-secondary">
                            {address.streetAddress} · {address.city},{" "}
                            {address.province}
                          </span>
                        </span>
                      </label>
                    );
                  })}

                  <label
                    htmlFor="saved-address-new"
                    className={cn(
                      "flex min-h-14 cursor-pointer items-center gap-2.5 border p-3.5 transition-colors",
                      selectedAddressId === "new"
                        ? "border-brand-ocean bg-bg-primary"
                        : "border-dashed border-bg-dark/35 bg-bg-surface hover:border-bg-dark",
                    )}
                  >
                    <input
                      id="saved-address-new"
                      type="radio"
                      name="savedAddressSelection"
                      value="new"
                      checked={selectedAddressId === "new"}
                      onChange={() => handleSelectSavedAddress("new")}
                      className="h-4 w-4 shrink-0 accent-brand-ocean"
                    />
                    <span className="text-xs font-semibold text-text-primary">
                      + Usar una nueva dirección de entrega
                    </span>
                  </label>
                </div>
              </fieldset>
            ) : null}

            {/* Formulario detallado de dirección */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-recipient-name"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Nombre de quien recibe <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-recipient-name"
                  name="recipientName"
                  type="text"
                  required
                  autoComplete="name"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Ej. María Fernanda Zambrano"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-recipient-id"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Cédula / RUC <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-recipient-id"
                  name="recipientIdNumber"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={13}
                  value={recipientIdNumber}
                  onChange={(e) => setRecipientIdNumber(e.target.value)}
                  placeholder="Ej. 1312345678"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 font-mono text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
                <p className="text-[11px] text-text-secondary">
                  Requerido para guía de envío (Servientrega / entrega local).
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-phone"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Teléfono / WhatsApp <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ej. 0991234567"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-province"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Provincia <span aria-hidden="true">*</span>
                </label>
                <select
                  id="checkout-province"
                  name="province"
                  required
                  value={province}
                  onChange={(e) => {
                    const nextProvince = e.target.value;
                    setProvince(nextProvince);
                    const inferred = inferShippingZone(nextProvince, city);
                    if (inferred !== shippingZone) {
                      handleZoneChange(inferred);
                    }
                  }}
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                >
                  {ECUADOR_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-city"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Ciudad / Cantón <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-city"
                  name="city"
                  type="text"
                  required
                  autoComplete="address-level2"
                  value={city}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setCity(nextCity);
                  }}
                  onBlur={() => {
                    const inferred = inferShippingZone(province, city);
                    if (inferred !== shippingZone) {
                      handleZoneChange(inferred);
                    }
                  }}
                  placeholder="Ej. Manta, Portoviejo, Quito, Guayaquil"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="checkout-street"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Dirección exacta (calle principal, secundaria y número){" "}
                  <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-street"
                  name="streetAddress"
                  type="text"
                  required
                  autoComplete="street-address"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="Ej. Av. Flavio Reyes y Calle 22, Edificio Pacífico Depto 3B"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="checkout-reference"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Referencia de ubicación (obligatoria){" "}
                  <span aria-hidden="true">*</span>
                </label>
                <input
                  id="checkout-reference"
                  name="reference"
                  type="text"
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Ej. Frente a la farmacia, portón negro, preguntar en garita"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-postal-code"
                  className="block text-xs font-semibold text-text-primary"
                >
                  Código postal (opcional)
                </label>
                <input
                  id="checkout-postal-code"
                  name="postalCode"
                  type="text"
                  autoComplete="postal-code"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="Ej. 130203"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              {selectedAddressId === "new" ? (
                <div className="flex items-end sm:col-span-1">
                  <label
                    htmlFor="checkout-save-address"
                    className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 border border-bg-dark/20 bg-bg-primary/60 px-3.5 py-2 text-xs font-medium text-text-primary"
                  >
                    <input
                      id="checkout-save-address"
                      type="checkbox"
                      checked={saveAddressToBook}
                      onChange={(e) => setSaveAddressToBook(e.target.checked)}
                      className="h-4 w-4 shrink-0 accent-brand-ocean"
                    />
                    <span>Guardar en mi libreta de direcciones</span>
                  </label>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* SECCIÓN 2: ZONA DE ENVÍO ECUADOR */}
        <section
          aria-labelledby="checkout-shipping-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center bg-bg-dark font-mono text-xs font-bold text-text-inverse">
                2
              </span>
              <h2
                id="checkout-shipping-heading"
                className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
              >
                Zona de envío en Ecuador
              </h2>
            </div>
            <Truck
              className="h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-4 p-4 sm:p-6">
            {qualifiesFreeShipping ? (
              <div className="flex items-center gap-2.5 border border-brand-ocean/40 bg-bg-editorial/45 px-3.5 py-2.5 text-xs font-semibold text-text-primary">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-brand-ocean"
                  aria-hidden="true"
                />
                <span>
                  ¡Envío GRATIS desbloqueado! Tu pedido supera el mínimo de{" "}
                  {formatUsdFromCents(context.freeShippingThresholdCents)} USD.
                </span>
              </div>
            ) : null}

            <fieldset className="space-y-2.5">
              <legend className="sr-only">
                Selecciona tu zona de envío en Ecuador
              </legend>

              {SHIPPING_ZONE_OPTIONS.map((option) => {
                const isSelected = shippingZone === option.zone;
                const baseRateCents = context.shippingRatesCents[option.zone];
                const finalRateCents = qualifiesFreeShipping ? 0 : baseRateCents;

                return (
                  <label
                    key={option.zone}
                    htmlFor={`checkout-zone-${option.zone}`}
                    className={cn(
                      "flex min-h-14 cursor-pointer items-start justify-between gap-3 border p-3.5 transition-colors",
                      isSelected
                        ? "border-brand-ocean bg-bg-primary"
                        : "border-bg-dark/20 bg-bg-surface hover:border-bg-dark/50",
                    )}
                  >
                    <span className="flex items-start gap-2.5">
                      <input
                        id={`checkout-zone-${option.zone}`}
                        type="radio"
                        name="shippingZone"
                        value={option.zone}
                        checked={isSelected}
                        onChange={() => handleZoneChange(option.zone)}
                        className="mt-1 h-4 w-4 shrink-0 accent-brand-ocean"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-text-primary">
                          {option.title}
                        </span>
                        <span className="block text-xs text-text-secondary">
                          {option.subtitle}
                        </span>
                      </span>
                    </span>

                    <span className="shrink-0 text-right font-mono text-sm font-bold text-text-primary">
                      {finalRateCents === 0 ? (
                        <span className="text-brand-ocean">GRATIS</span>
                      ) : (
                        formatUsdFromCents(finalRateCents)
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </div>
        </section>

        {/* SECCIÓN 3: CUPÓN DE DESCUENTO */}
        <section
          aria-labelledby="checkout-coupon-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center bg-bg-dark font-mono text-xs font-bold text-text-inverse">
                3
              </span>
              <h2
                id="checkout-coupon-heading"
                className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
              >
                Cupón de descuento (opcional)
              </h2>
            </div>
            <Tag
              className="h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-3 p-4 sm:p-6">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="checkout-coupon-code" className="sr-only">
                  Código de cupón promocional
                </label>
                <input
                  id="checkout-coupon-code"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Ingresa tu código (ej. BRENKI10)"
                  className="min-h-11 w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 font-mono text-sm uppercase text-text-primary placeholder:normal-case placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
                />
              </div>

              <button
                type="button"
                disabled={isUpdatingPreview}
                onClick={handleApplyCoupon}
                className="inline-flex min-h-11 items-center justify-center gap-2 border border-bg-dark bg-bg-dark px-5 py-2.5 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isUpdatingPreview ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                <span>Aplicar</span>
              </button>

              {preview.appliedCouponCode ? (
                <button
                  type="button"
                  disabled={isUpdatingPreview}
                  onClick={handleRemoveCoupon}
                  aria-label={`Quitar cupón ${preview.appliedCouponCode}`}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 border border-bg-dark/30 bg-bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-brand-flame-text hover:text-brand-flame-text"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Quitar</span>
                </button>
              ) : null}
            </div>

            {/* Feedback accesible del cupón */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="min-h-5"
            >
              {couponFeedback ? (
                <p
                  className={cn(
                    "text-xs font-medium",
                    couponFeedback.tone === "success"
                      ? "text-brand-ocean"
                      : "text-brand-flame-text",
                  )}
                >
                  {couponFeedback.text}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* SECCIÓN 4: MÉTODO DE PAGO */}
        <section
          aria-labelledby="checkout-payment-heading"
          className="border border-bg-dark bg-bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 w-6 items-center justify-center bg-bg-dark font-mono text-xs font-bold text-text-inverse">
                4
              </span>
              <h2
                id="checkout-payment-heading"
                className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
              >
                Método de pago
              </h2>
            </div>
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-brand-ocean"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-4 p-4 sm:p-6">
            <fieldset className="space-y-3">
              <legend className="sr-only">Selecciona un método de pago</legend>

              {/* Opción 1: Transferencia Bancaria Ecuador */}
              <label
                htmlFor="payment-method-bank-transfer"
                className={cn(
                  "block cursor-pointer border p-4 transition-colors",
                  paymentMethod === "bank_transfer"
                    ? "border-brand-ocean bg-bg-primary"
                    : "border-bg-dark/20 bg-bg-surface hover:border-bg-dark/50",
                )}
              >
                <div className="flex items-start gap-3">
                  <input
                    id="payment-method-bank-transfer"
                    type="radio"
                    name="paymentMethod"
                    value="bank_transfer"
                    checked={paymentMethod === "bank_transfer"}
                    onChange={() => setPaymentMethod("bank_transfer")}
                    className="mt-1 h-4 w-4 shrink-0 accent-brand-ocean"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-text-primary">
                        <Building2
                          className="h-4 w-4 text-brand-ocean"
                          aria-hidden="true"
                        />
                        <span>Transferencia Bancaria Ecuador</span>
                      </span>
                      <span className="border border-bg-dark/25 bg-bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-text-primary">
                        Disponible
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-text-secondary">
                      {context.bankTransferInfo.instructions ||
                        `Transfiere a nuestra cuenta de ${context.bankTransferInfo.bankName} (${context.bankTransferInfo.accountType}).`}
                    </p>
                    <p className="font-mono text-[11px] font-medium text-text-primary">
                      Al confirmar tu pedido verás los datos bancarios oficiales
                      y podrás subir tu comprobante de pago inmediatamente.
                    </p>
                  </div>
                </div>
              </label>

              {/* Opción 2: PayPhone Ecuador */}
              <label
                htmlFor="payment-method-payphone"
                className={cn(
                  "block border p-4 transition-colors",
                  !context.payPhoneEnabled
                    ? "cursor-not-allowed border-bg-dark/15 bg-bg-primary/40 opacity-80"
                    : paymentMethod === "payphone"
                      ? "cursor-pointer border-brand-ocean bg-bg-primary"
                      : "cursor-pointer border-bg-dark/20 bg-bg-surface hover:border-bg-dark/50",
                )}
              >
                <div className="flex items-start gap-3">
                  <input
                    id="payment-method-payphone"
                    type="radio"
                    name="paymentMethod"
                    value="payphone"
                    disabled={!context.payPhoneEnabled}
                    checked={paymentMethod === "payphone"}
                    onChange={() => setPaymentMethod("payphone")}
                    className="mt-1 h-4 w-4 shrink-0 accent-brand-ocean disabled:cursor-not-allowed"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-text-primary">
                        <CreditCard
                          className="h-4 w-4 text-brand-ocean"
                          aria-hidden="true"
                        />
                        <span>PayPhone (Tarjeta / App Ecuador)</span>
                      </span>

                      {context.payPhoneEnabled ? (
                        <span className="border border-brand-ocean/40 bg-bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-brand-ocean">
                          Pago inmediato
                        </span>
                      ) : (
                        <span className="border border-bg-dark/25 bg-bg-editorial/50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-text-secondary">
                          Próximamente
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed text-text-secondary">
                      {context.payPhoneEnabled
                        ? "Paga con tarjeta Visa, Mastercard o saldo PayPhone de forma segura en USD."
                        : "Próximamente / Pendiente de activar credenciales PayPhone. Por ahora puedes completar tu compra al instante con Transferencia Bancaria Ecuador."}
                    </p>
                  </div>
                </div>
              </label>
            </fieldset>

            {/* Notas opcionales del pedido */}
            <div className="space-y-1.5 pt-2">
              <label
                htmlFor="checkout-customer-notes"
                className="block text-xs font-semibold text-text-primary"
              >
                Notas adicionales para tu pedido (opcional)
              </label>
              <textarea
                id="checkout-customer-notes"
                name="customerNotes"
                rows={2}
                maxLength={500}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Ej. Horario preferido de entrega o indicaciones adicionales"
                className="w-full border border-bg-dark/30 bg-bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/70 focus:border-brand-ocean focus:outline-none focus:ring-2 focus:ring-brand-ocean/25"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Columna derecha: Resumen sticky del pedido y botón Confirmar pedido */}
      <aside
        aria-labelledby="checkout-summary-heading"
        className="space-y-5 border border-bg-dark bg-bg-surface p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4"
      >
        <div className="border-b border-bg-dark/15 pb-4">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-ocean">
            RESUMEN DEL PEDIDO · USD
          </p>
          <h2
            id="checkout-summary-heading"
            className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary"
          >
            Tu bolsa ({context.cart.totalQuantity})
          </h2>
        </div>

        {/* Lista compacta de prendas */}
        <ul
          aria-label="Prendas incluidas en tu pedido"
          className="max-h-72 divide-y divide-bg-dark/10 overflow-y-auto pr-1"
        >
          {context.cart.items.map((item) => {
            const safeHex = normalizeHexColor(item.colorHex);
            const isLightSwatch = isLightColorSwatch(safeHex);
            const darkInkFallback = shouldUseDarkContrastInk(safeHex);

            return (
              <li key={item.variantId} className="flex gap-3 py-3 first:pt-0">
                <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden border border-bg-dark/20 bg-bg-editorial/35">
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.imageAlt || item.productName}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center p-1.5"
                      style={{ backgroundColor: safeHex }}
                    >
                      <BrandLogo
                        variant="flame"
                        tone={darkInkFallback ? "dark" : "light"}
                        decorative
                        sizes="24px"
                        className="h-5 w-auto opacity-90"
                      />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-xs font-bold text-text-primary">
                      {item.productName}
                    </p>
                    <span className="shrink-0 font-mono text-xs font-bold text-text-primary">
                      {formatUsdFromCents(item.lineTotalCents)}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-text-secondary">
                    <span className="inline-flex items-center gap-1 text-text-primary">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-block h-2.5 w-2.5 border",
                          isLightSwatch
                            ? "border-bg-dark/55"
                            : "border-bg-dark/25",
                        )}
                        style={{ backgroundColor: safeHex }}
                      />
                      <span>{item.colorName}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Talla {formatClothingSizeLabel(item.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Cant. {item.quantity}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Desglose financiero en USD */}
        <dl className="space-y-2.5 border-y border-bg-dark/15 py-4 font-mono text-sm">
          <div className="flex items-center justify-between text-text-secondary">
            <dt>Subtotal</dt>
            <dd className="font-semibold text-text-primary">
              {formatUsdFromCents(preview.subtotalCents)}
            </dd>
          </div>

          {preview.discountCents > 0 ? (
            <div className="flex items-center justify-between text-brand-ocean">
              <dt>
                Descuento
                {preview.appliedCouponCode
                  ? ` (${preview.appliedCouponCode})`
                  : ""}
              </dt>
              <dd className="font-semibold">
                -{formatUsdFromCents(preview.discountCents)}
              </dd>
            </div>
          ) : null}

          <div className="flex items-center justify-between text-text-secondary">
            <dt>Envío</dt>
            <dd className="font-semibold text-text-primary">
              {preview.shippingCents === 0 ? (
                <span className="text-brand-ocean">GRATIS</span>
              ) : (
                formatUsdFromCents(preview.shippingCents)
              )}
            </dd>
          </div>

          {preview.taxCents > 0 ? (
            <div className="flex items-center justify-between text-text-secondary">
              <dt>IVA ({context.taxRatePercent}%)</dt>
              <dd className="font-semibold text-text-primary">
                {formatUsdFromCents(preview.taxCents)}
              </dd>
            </div>
          ) : null}

          <div className="flex items-baseline justify-between border-t border-bg-dark/15 pt-3 text-base font-bold text-text-primary">
            <dt className="font-sans">Total a pagar (USD)</dt>
            <dd className="text-xl">
              {isUpdatingPreview ? (
                <span className="text-sm text-text-secondary">
                  Calculando...
                </span>
              ) : (
                formatUsdFromCents(preview.totalCents)
              )}
            </dd>
          </div>
        </dl>

        {/* Mensaje de error accesible del formulario */}
        <div
          role="alert"
          aria-live="polite"
          aria-atomic="true"
          className={cn(formError ? "block" : "sr-only")}
        >
          {formError ? (
            <div className="flex items-start gap-2 border border-brand-flame-text/45 bg-bg-primary p-3 text-xs font-medium text-brand-flame-text">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          ) : null}
        </div>

        {/* Botón primario Confirmar pedido */}
        <div className="space-y-3">
          <button
            type="submit"
            disabled={isSubmitting || isUpdatingPreview}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-bg-dark px-5 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span>Procesando pedido...</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Confirmar pedido · {formatUsdFromCents(preview.totalCents)}
                </span>
              </>
            )}
          </button>

          <Link
            href="/carrito"
            className="inline-flex min-h-11 w-full items-center justify-center border border-bg-dark/30 bg-bg-surface px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
          >
            Volver a editar mi bolsa
          </Link>
        </div>

        <p className="font-mono text-[11px] leading-relaxed text-text-secondary">
          Tu inventario se reserva de forma segura al confirmar. Envíos
          garantizados desde Manta a las 24 provincias del Ecuador.
        </p>
      </aside>
    </form>
  );
}
