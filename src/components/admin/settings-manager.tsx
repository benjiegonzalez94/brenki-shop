"use client";

import { useState, useTransition } from "react";

import {
  getAdminCatalogDataAction,
  saveAdminBrandAction,
  saveAdminCategoryAction,
} from "@/actions/admin-catalog";
import { saveAdminStoreSettingsAction } from "@/actions/admin-operations";
import {
  AdminFeedbackBanner,
  centsToUsdInput,
  usdInputToCents,
} from "@/components/admin/admin-ui";
import { slugifyText } from "@/lib/validators/admin";
import type {
  AdminBrandItem,
  AdminCategoryItem,
  AdminStoreSettingsBundle,
} from "@/types/admin";

export interface SettingsManagerProps {
  /** Parámetros globales actuales de la tienda. */
  initialSettings: AdminStoreSettingsBundle;
  /** Lista de marcas registradas. */
  initialBrands: AdminBrandItem[];
  /** Lista de categorías registradas. */
  initialCategories: AdminCategoryItem[];
}

/**
 * Gestor de configuración global, marcas y categorías (`/admin/configuracion`).
 */
export function SettingsManager({
  initialSettings,
  initialBrands,
  initialCategories,
}: SettingsManagerProps) {
  // 1. Estado de parámetros de tienda
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    initialSettings.announcementEnabled,
  );
  const [announcementText, setAnnouncementText] = useState(
    initialSettings.announcementText,
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState(
    initialSettings.whatsappEnabled,
  );
  const [whatsapp, setWhatsapp] = useState(initialSettings.whatsapp);
  const [contactEmail, setContactEmail] = useState(
    initialSettings.contactEmail,
  );
  const [orderEmailNotificationsEnabled, setOrderEmailNotificationsEnabled] =
    useState(initialSettings.orderEmailNotificationsEnabled);
  const [orderNotificationEmail, setOrderNotificationEmail] = useState(
    initialSettings.orderNotificationEmail,
  );
  const [instagram, setInstagram] = useState(initialSettings.instagram);
  const [shippingMantaUsd, setShippingMantaUsd] = useState(
    centsToUsdInput(initialSettings.shippingMantaCents),
  );
  const [shippingManabiUsd, setShippingManabiUsd] = useState(
    centsToUsdInput(initialSettings.shippingManabiCents),
  );
  const [shippingNationalUsd, setShippingNationalUsd] = useState(
    centsToUsdInput(initialSettings.shippingNationalCents),
  );
  const [freeShippingUsd, setFreeShippingUsd] = useState(
    centsToUsdInput(initialSettings.freeShippingThresholdCents),
  );
  const [taxRatePercent, setTaxRatePercent] = useState(
    String(initialSettings.taxRatePercent),
  );
  const [pricesIncludeTax, setPricesIncludeTax] = useState(
    initialSettings.pricesIncludeTax,
  );
  const [bankInstructions, setBankInstructions] = useState(
    initialSettings.bankInstructions,
  );
  const [bankName, setBankName] = useState(initialSettings.bankName);
  const [bankAccountType, setBankAccountType] = useState(
    initialSettings.bankAccountType,
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    initialSettings.bankAccountNumber,
  );
  const [bankHolderName, setBankHolderName] = useState(
    initialSettings.bankHolderName,
  );
  const [bankHolderId, setBankHolderId] = useState(
    initialSettings.bankHolderId,
  );

  // 2. Estado de marcas
  const [brands, setBrands] = useState<AdminBrandItem[]>(initialBrands);
  const [brandId, setBrandId] = useState<string | undefined>(undefined);
  const [brandName, setBrandName] = useState("");
  const [brandSlug, setBrandSlug] = useState("");
  const [brandDescription, setBrandDescription] = useState("");
  const [brandActive, setBrandActive] = useState(true);

  // 3. Estado de categorías
  const [categories, setCategories] =
    useState<AdminCategoryItem[]>(initialCategories);
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [categorySortOrder, setCategorySortOrder] = useState("0");
  const [categoryActive, setCategoryActive] = useState(true);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSaveSettings = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const shippingMantaCents = usdInputToCents(shippingMantaUsd) ?? 0;
    const shippingManabiCents = usdInputToCents(shippingManabiUsd) ?? 0;
    const shippingNationalCents = usdInputToCents(shippingNationalUsd) ?? 0;
    const freeShippingThresholdCents = usdInputToCents(freeShippingUsd) ?? 0;

    startTransition(async () => {
      const result = await saveAdminStoreSettingsAction({
        announcementEnabled,
        announcementText,
        whatsappEnabled,
        whatsapp,
        contactEmail,
        orderEmailNotificationsEnabled,
        orderNotificationEmail,
        instagram,
        shippingMantaCents,
        shippingManabiCents,
        shippingNationalCents,
        freeShippingThresholdCents,
        taxRatePercent: Number(taxRatePercent) || 0,
        pricesIncludeTax,
        bankInstructions,
        bankName,
        bankAccountType,
        bankAccountNumber,
        bankHolderName,
        bankHolderId,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      setFeedback({
        type: "success",
        message: "Parámetros de la tienda guardados correctamente.",
      });
    });
  };

  const handleSaveBrand = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await saveAdminBrandAction({
        id: brandId,
        name: brandName,
        slug: brandSlug || slugifyText(brandName),
        description:
          brandDescription.trim() === "" ? null : brandDescription.trim(),
        isActive: brandActive,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const refreshed = await getAdminCatalogDataAction();
      if (refreshed.ok) {
        setBrands(refreshed.data.brands);
      }
      const savedName = brandName;
      setBrandId(undefined);
      setBrandName("");
      setBrandSlug("");
      setBrandDescription("");
      setBrandActive(true);
      setFeedback({
        type: "success",
        message: `Marca "${savedName}" guardada correctamente.`,
      });
    });
  };

  const handleSaveCategory = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await saveAdminCategoryAction({
        id: categoryId,
        name: categoryName,
        slug: categorySlug || slugifyText(categoryName),
        description:
          categoryDescription.trim() === "" ? null : categoryDescription.trim(),
        sortOrder: Math.max(0, Math.round(Number(categorySortOrder) || 0)),
        isActive: categoryActive,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const refreshed = await getAdminCatalogDataAction();
      if (refreshed.ok) {
        setCategories(refreshed.data.categories);
      }
      const savedName = categoryName;
      setCategoryId(undefined);
      setCategoryName("");
      setCategorySlug("");
      setCategoryDescription("");
      setCategorySortOrder("0");
      setCategoryActive(true);
      setFeedback({
        type: "success",
        message: `Categoría "${savedName}" guardada correctamente.`,
      });
    });
  };

  return (
    <div className="space-y-10">
      {/* Encabezado */}
      <div className="border-b border-[#D9CDBF] pb-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
          Ajustes · Brenki Shop
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D] sm:text-3xl">
          Configuración de la tienda
        </h1>
      </div>

      <AdminFeedbackBanner
        type={feedback?.type ?? "success"}
        message={feedback?.message ?? null}
      />

      {/* Sección 1: Parámetros generales */}
      <section
        aria-labelledby="settings-store-heading"
        className="border border-[#E0E0E0] bg-[#FFFFFF] p-5 sm:p-6"
      >
        <h2
          id="settings-store-heading"
          className="font-display text-lg font-bold text-[#0D0D0D]"
        >
          1. Parámetros de tienda, envíos, IVA y cuenta bancaria
        </h2>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-6">
          {/* Banner superior y contacto */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="set-announcement-enabled"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[#0D0D0D]"
              >
                <input
                  id="set-announcement-enabled"
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#0367A6]"
                />
                <span>Mostrar barra de anuncio superior en la tienda</span>
              </label>
              <label
                htmlFor="set-announcement-text"
                className="mt-2 block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Texto del anuncio superior
              </label>
              <input
                id="set-announcement-text"
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>

            <div className="sm:col-span-2 border-t border-[#E0E0E0] pt-4">
              <label
                htmlFor="set-whatsapp-enabled"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[#0D0D0D]"
              >
                <input
                  id="set-whatsapp-enabled"
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                  aria-describedby="set-whatsapp-enabled-help"
                  className="h-4 w-4 accent-[#0367A6]"
                />
                <span>Activar comunicación y pedidos por WhatsApp</span>
              </label>
              <p
                id="set-whatsapp-enabled-help"
                className="text-xs leading-relaxed text-[#595959]"
              >
                Si está desactivado, todos los botones y enlaces de WhatsApp se
                ocultan automáticamente en la tienda y el campo de número es
                opcional.
              </p>
            </div>

            <div>
              <label
                htmlFor="set-whatsapp"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                WhatsApp oficial {whatsappEnabled ? "*" : "(opcional)"}
              </label>
              <input
                id="set-whatsapp"
                type="text"
                required={whatsappEnabled}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ej. 0979612674"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="set-instagram"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Instagram *
              </label>
              <input
                id="set-instagram"
                type="text"
                required
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="set-contact-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Correo electrónico oficial (opcional)
              </label>
              <input
                id="set-contact-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Ej. contacto@brenki.ec"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
              <p className="mt-1 text-xs text-[#595959]">
                Si lo configuras, aparecerá como canal de contacto oficial en el
                pie de página de la tienda.
              </p>
            </div>

            <div className="space-y-3 border border-[#E0E0E0] bg-[#FAFAFA] p-4 sm:col-span-2">
              <label
                htmlFor="set-order-email-enabled"
                className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-[#0D0D0D]"
              >
                <input
                  id="set-order-email-enabled"
                  type="checkbox"
                  checked={orderEmailNotificationsEnabled}
                  onChange={(e) =>
                    setOrderEmailNotificationsEnabled(e.target.checked)
                  }
                  className="h-4 w-4 accent-[#0367A6]"
                />
                <span>
                  Recibir aviso por correo electrónico cuando llegue un nuevo
                  pedido
                </span>
              </label>

              <div>
                <label
                  htmlFor="set-order-notification-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                >
                  Correo destino para alertas de pedidos{" "}
                  {orderEmailNotificationsEnabled ? "*" : "(opcional)"}
                </label>
                <input
                  id="set-order-notification-email"
                  type="email"
                  required={orderEmailNotificationsEnabled}
                  value={orderNotificationEmail}
                  onChange={(e) => setOrderNotificationEmail(e.target.value)}
                  placeholder="Ej. benjiegonzalez94@gmail.com"
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
                />
                <p className="mt-1 text-xs text-[#595959]">
                  Cuando un cliente confirme un pedido, recibirás un resumen con
                  el número de orden, prendas y datos de envío. Requiere tener
                  configuradas RESEND_API_KEY y RESEND_FROM_EMAIL en Vercel.
                </p>
              </div>
            </div>
          </div>

          {/* Tarifas de envío */}
          <div className="border-t border-[#E0E0E0] pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#595959]">
              Tarifas de envío en Ecuador (USD)
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="set-ship-manta"
                  className="block text-xs text-[#595959]"
                >
                  Envío Manta (USD)
                </label>
                <input
                  id="set-ship-manta"
                  type="number"
                  step="0.01"
                  min="0"
                  value={shippingMantaUsd}
                  onChange={(e) => setShippingMantaUsd(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-ship-manabi"
                  className="block text-xs text-[#595959]"
                >
                  Envío Manabí (USD)
                </label>
                <input
                  id="set-ship-manabi"
                  type="number"
                  step="0.01"
                  min="0"
                  value={shippingManabiUsd}
                  onChange={(e) => setShippingManabiUsd(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-ship-national"
                  className="block text-xs text-[#595959]"
                >
                  Envío Nacional (USD)
                </label>
                <input
                  id="set-ship-national"
                  type="number"
                  step="0.01"
                  min="0"
                  value={shippingNationalUsd}
                  onChange={(e) => setShippingNationalUsd(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-ship-free"
                  className="block text-xs text-[#595959]"
                >
                  Envío gratis desde (USD)
                </label>
                <input
                  id="set-ship-free"
                  type="number"
                  step="0.01"
                  min="0"
                  value={freeShippingUsd}
                  onChange={(e) => setFreeShippingUsd(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
            </div>
          </div>

          {/* Impuestos IVA Ecuador */}
          <div className="border-t border-[#E0E0E0] pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#595959]">
              Impuesto IVA Ecuador
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-6">
              <div className="w-48">
                <label
                  htmlFor="set-tax-rate"
                  className="block text-xs text-[#595959]"
                >
                  Tarifa de IVA (%)
                </label>
                <select
                  id="set-tax-rate"
                  value={taxRatePercent}
                  onChange={(e) => setTaxRatePercent(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 font-mono text-sm text-[#0D0D0D]"
                >
                  <option value="0">0% (RIMPE / Sin IVA)</option>
                  <option value="15">15% (IVA Ecuador)</option>
                </select>
              </div>

              <label
                htmlFor="set-prices-include-tax"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[#0D0D0D]"
              >
                <input
                  id="set-prices-include-tax"
                  type="checkbox"
                  checked={pricesIncludeTax}
                  onChange={(e) => setPricesIncludeTax(e.target.checked)}
                  className="h-4 w-4 accent-[#0367A6]"
                />
                <span>Los precios publicados ya incluyen IVA</span>
              </label>
            </div>
          </div>

          {/* Datos bancarios */}
          <div className="border-t border-[#E0E0E0] pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#595959]">
              Cuenta bancaria para transferencias
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="set-bank-name"
                  className="block text-xs text-[#595959]"
                >
                  Banco *
                </label>
                <input
                  id="set-bank-name"
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-bank-type"
                  className="block text-xs text-[#595959]"
                >
                  Tipo de cuenta *
                </label>
                <input
                  id="set-bank-type"
                  type="text"
                  required
                  value={bankAccountType}
                  onChange={(e) => setBankAccountType(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-bank-number"
                  className="block text-xs text-[#595959]"
                >
                  Número de cuenta *
                </label>
                <input
                  id="set-bank-number"
                  type="text"
                  required
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-bank-holder"
                  className="block text-xs text-[#595959]"
                >
                  Titular *
                </label>
                <input
                  id="set-bank-holder"
                  type="text"
                  required
                  value={bankHolderName}
                  onChange={(e) => setBankHolderName(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-bank-id"
                  className="block text-xs text-[#595959]"
                >
                  Cédula o RUC *
                </label>
                <input
                  id="set-bank-id"
                  type="text"
                  required
                  value={bankHolderId}
                  onChange={(e) => setBankHolderId(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="set-bank-instructions"
                  className="block text-xs text-[#595959]"
                >
                  Instrucciones mostradas al cliente *
                </label>
                <textarea
                  id="set-bank-instructions"
                  rows={2}
                  required
                  value={bankInstructions}
                  onChange={(e) => setBankInstructions(e.target.value)}
                  className="mt-1 w-full border border-[#E0E0E0] p-3 text-sm text-[#0D0D0D]"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#252126] disabled:opacity-50"
          >
            {isPending ? "Guardando..." : "Guardar parámetros de tienda"}
          </button>
        </form>
      </section>

      {/* Sección 2 y 3: Marcas y Categorías */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Gestión de Marcas */}
        <section
          aria-labelledby="settings-brands-heading"
          className="space-y-5 border border-[#E0E0E0] bg-[#FFFFFF] p-5 sm:p-6"
        >
          <h2
            id="settings-brands-heading"
            className="font-display text-lg font-bold text-[#0D0D0D]"
          >
            2. Marcas ({brands.length})
          </h2>

          <ul className="divide-y divide-[#E0E0E0] border border-[#E0E0E0]">
            {brands.map((brand) => (
              <li
                key={brand.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D0D0D]">
                    {brand.name}
                  </p>
                  <p className="font-mono text-xs text-[#595959]">
                    /{brand.slug} · {brand.isActive ? "Activa" : "Oculta"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBrandId(brand.id);
                    setBrandName(brand.name);
                    setBrandSlug(brand.slug);
                    setBrandDescription(brand.description ?? "");
                    setBrandActive(brand.isActive);
                  }}
                  className="min-h-11 border border-[#E0E0E0] px-3 text-xs font-semibold text-[#0367A6] hover:border-[#0367A6]"
                >
                  Editar
                </button>
              </li>
            ))}
          </ul>

          <form
            onSubmit={handleSaveBrand}
            className="space-y-3 border-t border-[#E0E0E0] pt-4"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#595959]">
              {brandId ? "Editar marca" : "Agregar nueva marca"}
            </p>
            <div>
              <label
                htmlFor="brand-name"
                className="block text-xs text-[#595959]"
              >
                Nombre *
              </label>
              <input
                id="brand-name"
                type="text"
                required
                value={brandName}
                onChange={(e) => {
                  setBrandName(e.target.value);
                  if (!brandId) {
                    setBrandSlug(slugifyText(e.target.value));
                  }
                }}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>
            <div>
              <label
                htmlFor="brand-slug"
                className="block text-xs text-[#595959]"
              >
                Slug *
              </label>
              <input
                id="brand-slug"
                type="text"
                required
                value={brandSlug}
                onChange={(e) => setBrandSlug(slugifyText(e.target.value))}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>
            <label
              htmlFor="brand-active"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#0D0D0D]"
            >
              <input
                id="brand-active"
                type="checkbox"
                checked={brandActive}
                onChange={(e) => setBrandActive(e.target.checked)}
                className="h-4 w-4 accent-[#0367A6]"
              />
              <span>Marca activa</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-4 text-xs font-semibold text-[#F2F2F2]"
              >
                {brandId ? "Actualizar marca" : "Guardar marca"}
              </button>
              {brandId ? (
                <button
                  type="button"
                  onClick={() => {
                    setBrandId(undefined);
                    setBrandName("");
                    setBrandSlug("");
                    setBrandDescription("");
                  }}
                  className="min-h-11 border border-[#E0E0E0] px-3 text-xs font-medium text-[#0D0D0D]"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>
        </section>

        {/* Gestión de Categorías */}
        <section
          aria-labelledby="settings-categories-heading"
          className="space-y-5 border border-[#E0E0E0] bg-[#FFFFFF] p-5 sm:p-6"
        >
          <h2
            id="settings-categories-heading"
            className="font-display text-lg font-bold text-[#0D0D0D]"
          >
            3. Categorías ({categories.length})
          </h2>

          <ul className="divide-y divide-[#E0E0E0] border border-[#E0E0E0]">
            {categories.map((category) => (
              <li
                key={category.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D0D0D]">
                    {category.name}
                  </p>
                  <p className="font-mono text-xs text-[#595959]">
                    /{category.slug} · Orden {category.sortOrder} ·{" "}
                    {category.isActive ? "Activa" : "Oculta"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryId(category.id);
                    setCategoryName(category.name);
                    setCategorySlug(category.slug);
                    setCategoryDescription(category.description ?? "");
                    setCategorySortOrder(String(category.sortOrder));
                    setCategoryActive(category.isActive);
                  }}
                  className="min-h-11 border border-[#E0E0E0] px-3 text-xs font-semibold text-[#0367A6] hover:border-[#0367A6]"
                >
                  Editar
                </button>
              </li>
            ))}
          </ul>

          <form
            onSubmit={handleSaveCategory}
            className="space-y-3 border-t border-[#E0E0E0] pt-4"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#595959]">
              {categoryId ? "Editar categoría" : "Agregar nueva categoría"}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cat-name"
                  className="block text-xs text-[#595959]"
                >
                  Nombre *
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => {
                    setCategoryName(e.target.value);
                    if (!categoryId) {
                      setCategorySlug(slugifyText(e.target.value));
                    }
                  }}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
                />
              </div>
              <div>
                <label
                  htmlFor="cat-order"
                  className="block text-xs text-[#595959]"
                >
                  Orden *
                </label>
                <input
                  id="cat-order"
                  type="number"
                  min="0"
                  required
                  value={categorySortOrder}
                  onChange={(e) => setCategorySortOrder(e.target.value)}
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="cat-slug"
                className="block text-xs text-[#595959]"
              >
                Slug *
              </label>
              <input
                id="cat-slug"
                type="text"
                required
                value={categorySlug}
                onChange={(e) => setCategorySlug(slugifyText(e.target.value))}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>
            <label
              htmlFor="cat-active"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#0D0D0D]"
            >
              <input
                id="cat-active"
                type="checkbox"
                checked={categoryActive}
                onChange={(e) => setCategoryActive(e.target.checked)}
                className="h-4 w-4 accent-[#0367A6]"
              />
              <span>Categoría activa</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-4 text-xs font-semibold text-[#F2F2F2]"
              >
                {categoryId ? "Actualizar categoría" : "Guardar categoría"}
              </button>
              {categoryId ? (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryId(undefined);
                    setCategoryName("");
                    setCategorySlug("");
                    setCategoryDescription("");
                    setCategorySortOrder("0");
                  }}
                  className="min-h-11 border border-[#E0E0E0] px-3 text-xs font-medium text-[#0D0D0D]"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
