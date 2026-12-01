"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";

import {
  deleteAdminPromotionAction,
  getAdminPromotionsAction,
  saveAdminPromotionAction,
  togglePromotionActiveAction,
} from "@/actions/admin-operations";
import {
  AdminFeedbackBanner,
  centsToUsdInput,
  usdInputToCents,
} from "@/components/admin/admin-ui";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { AdminPromotionItem } from "@/types/admin";
import type { DiscountType } from "@/types/domain";

const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  percentage: "Porcentaje (%)",
  fixed_cents: "Monto fijo (USD)",
  free_shipping: "Envío gratis",
  bundle_price: "Pack por cantidad (ej. 3 por $X)",
};

interface PromotionFormState {
  id?: string;
  name: string;
  code: string;
  description: string;
  discountType: DiscountType;
  discountValueInput: string;
  bundleQuantity: string;
  appliesToProductId: string;
  minOrderUsd: string;
  maxUses: string;
  perUserLimit: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

const EMPTY_FORM: PromotionFormState = {
  name: "",
  code: "",
  description: "",
  discountType: "percentage",
  discountValueInput: "10",
  bundleQuantity: "3",
  appliesToProductId: "",
  minOrderUsd: "0.00",
  maxUses: "",
  perUserLimit: "10",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

/** Convierte una fecha ISO a formato compatible con `<input type="datetime-local">`. */
function toDateTimeLocal(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface PromotionsManagerProps {
  /** Lista inicial de cupones y campañas promocionales. */
  initialPromotions: AdminPromotionItem[];
  /** Productos del catálogo para restringir un pack a un producto específico. */
  products?: Array<{ id: string; name: string }>;
}

/**
 * Gestor de cupones y promociones (`/admin/promociones`).
 */
export function PromotionsManager({
  initialPromotions,
  products = [],
}: PromotionsManagerProps) {
  const [promotions, setPromotions] =
    useState<AdminPromotionItem[]>(initialPromotions);
  const [form, setForm] = useState<PromotionFormState>(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleEdit = (promo: AdminPromotionItem) => {
    setFeedback(null);
    setForm({
      id: promo.id,
      name: promo.name,
      code: promo.code ?? "",
      description: promo.description ?? "",
      discountType: promo.discountType,
      discountValueInput:
        promo.discountType === "fixed_cents" ||
        promo.discountType === "bundle_price"
          ? centsToUsdInput(promo.discountValue)
          : String(promo.discountValue),
      bundleQuantity:
        promo.bundleQuantity !== null ? String(promo.bundleQuantity) : "3",
      appliesToProductId: promo.appliesToProductId ?? "",
      minOrderUsd: centsToUsdInput(promo.minOrderCents),
      maxUses: promo.maxUses !== null ? String(promo.maxUses) : "",
      perUserLimit: String(promo.perUserLimit),
      startsAt: toDateTimeLocal(promo.startsAt),
      endsAt: toDateTimeLocal(promo.endsAt),
      isActive: promo.isActive,
    });
    setShowForm(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const minOrderCents = usdInputToCents(form.minOrderUsd) ?? 0;
    let discountValue = 0;

    if (form.discountType === "percentage") {
      discountValue = Math.round(Number(form.discountValueInput));
    } else if (
      form.discountType === "fixed_cents" ||
      form.discountType === "bundle_price"
    ) {
      const parsedCents = usdInputToCents(form.discountValueInput);
      if (parsedCents === null || parsedCents <= 0) {
        setFeedback({
          type: "error",
          message:
            form.discountType === "bundle_price"
              ? "Ingresa un precio total válido para el pack en dólares (ej. 60.00)."
              : "Ingresa un descuento fijo válido en dólares (ej. 5.00).",
        });
        return;
      }
      discountValue = parsedCents;
    }

    const bundleQuantityNumber =
      form.discountType === "bundle_price"
        ? Math.round(Number(form.bundleQuantity))
        : null;
    if (
      form.discountType === "bundle_price" &&
      (!bundleQuantityNumber || bundleQuantityNumber < 2)
    ) {
      setFeedback({
        type: "error",
        message: "La cantidad de prendas del pack debe ser al menos 2.",
      });
      return;
    }

    const maxUsesNumber =
      form.maxUses.trim() === "" ? null : Math.round(Number(form.maxUses));
    const perUserLimitNumber = Math.max(1, Math.round(Number(form.perUserLimit) || 1));

    startTransition(async () => {
      const result = await saveAdminPromotionAction({
        id: form.id,
        name: form.name,
        code: form.code.trim() === "" ? null : form.code.trim().toUpperCase(),
        description: form.description.trim() === "" ? null : form.description,
        discountType: form.discountType,
        discountValue,
        bundleQuantity: bundleQuantityNumber,
        appliesToProductId:
          form.appliesToProductId.trim() === ""
            ? null
            : form.appliesToProductId.trim(),
        minOrderCents,
        maxUses: maxUsesNumber,
        perUserLimit: perUserLimitNumber,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        isActive: form.isActive,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const refreshed = await getAdminPromotionsAction();
      if (refreshed.ok) {
        setPromotions(refreshed.data);
      }
      setForm(EMPTY_FORM);
      setShowForm(false);
      setFeedback({
        type: "success",
        message: form.id
          ? "Promoción actualizada correctamente."
          : "Promoción creada correctamente.",
      });
    });
  };

  const handleToggleActive = (promo: AdminPromotionItem) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await togglePromotionActiveAction(
        promo.id,
        !promo.isActive,
      );
      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }
      setPromotions((prev) =>
        prev.map((item) =>
          item.id === promo.id ? { ...item, isActive: !promo.isActive } : item,
        ),
      );
      setFeedback({
        type: "success",
        message: !promo.isActive
          ? `Promoción "${promo.name}" activada.`
          : `Promoción "${promo.name}" pausada.`,
      });
    });
  };

  const handleDelete = (promo: AdminPromotionItem) => {
    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar la promoción "${promo.name}"? Esta acción no se puede deshacer.`,
    );
    if (!confirmed) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const result = await deleteAdminPromotionAction(promo.id);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }
      setPromotions((prev) => prev.filter((item) => item.id !== promo.id));
      setFeedback({
        type: "success",
        message: `Promoción "${promo.name}" eliminada.`,
      });
    });
  };

  const formatBenefit = (promo: AdminPromotionItem): string => {
    if (promo.discountType === "percentage") {
      return `${promo.discountValue}% de descuento`;
    }
    if (promo.discountType === "fixed_cents") {
      return `${formatUsdFromCents(promo.discountValue)} de descuento`;
    }
    return "Envío gratis";
  };

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-[#D9CDBF] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
            Marketing · Brenki Shop
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D] sm:text-3xl">
            Promociones y cupones
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FORM);
            setShowForm((prev) => !prev);
            setFeedback(null);
          }}
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#0D0D0D] bg-[#0D0D0D] px-4 py-2 text-sm font-medium text-[#F2F2F2] hover:bg-[#252126]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showForm ? "Cerrar formulario" : "Nueva promoción"}</span>
        </button>
      </div>

      <AdminFeedbackBanner
        type={feedback?.type ?? "success"}
        message={feedback?.message ?? null}
      />

      {/* Formulario crear/editar promoción */}
      {showForm ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 border border-[#0D0D0D] bg-[#FFFFFF] p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#0D0D0D]">
            {form.id ? "Editar promoción" : "Crear nueva promoción"}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="promo-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Nombre de la campaña *
              </label>
              <input
                id="promo-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej. Lanzamiento Manta 10%"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="promo-code"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Código de cupón (opcional)
              </label>
              <input
                id="promo-code"
                type="text"
                value={form.code}
                onChange={(e) =>
                  setForm({ ...form, code: e.target.value.toUpperCase() })
                }
                placeholder="Ej. BRENKI10"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm uppercase text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="promo-type"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Tipo de beneficio *
              </label>
              <select
                id="promo-type"
                value={form.discountType}
                onChange={(e) => {
                  const nextType = e.target.value as DiscountType;
                  setForm({
                    ...form,
                    discountType: nextType,
                    discountValueInput:
                      nextType === "free_shipping"
                        ? "0"
                        : nextType === "bundle_price"
                          ? "60.00"
                          : "10",
                  });
                }}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
              >
                {Object.entries(DISCOUNT_TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {form.discountType !== "free_shipping" ? (
              <div>
                <label
                  htmlFor="promo-value"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                >
                  {form.discountType === "percentage"
                    ? "Porcentaje (1 a 100) *"
                    : form.discountType === "bundle_price"
                      ? "Precio total del pack (USD) *"
                      : "Descuento fijo en USD *"}
                </label>
                <input
                  id="promo-value"
                  type="number"
                  step={form.discountType === "percentage" ? "1" : "0.01"}
                  min={form.discountType === "percentage" ? "1" : "0.01"}
                  max={form.discountType === "percentage" ? "100" : undefined}
                  required
                  value={form.discountValueInput}
                  onChange={(e) =>
                    setForm({ ...form, discountValueInput: e.target.value })
                  }
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
            ) : null}

            {form.discountType === "bundle_price" ? (
              <>
                <div>
                  <label
                    htmlFor="promo-bundle-qty"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                  >
                    Cantidad de prendas del pack *
                  </label>
                  <input
                    id="promo-bundle-qty"
                    type="number"
                    min="2"
                    max="50"
                    step="1"
                    required
                    value={form.bundleQuantity}
                    onChange={(e) =>
                      setForm({ ...form, bundleQuantity: e.target.value })
                    }
                    placeholder="Ej. 3"
                    className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                  />
                  <p className="mt-1 text-[11px] text-[#595959]">
                    Deja el código de cupón vacío para que se aplique
                    automáticamente en el checkout.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="promo-product"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                  >
                    Aplica al producto
                  </label>
                  <select
                    id="promo-product"
                    value={form.appliesToProductId}
                    onChange={(e) =>
                      setForm({ ...form, appliesToProductId: e.target.value })
                    }
                    className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
                  >
                    <option value="">
                      Cualquier producto (combinable en toda la tienda)
                    </option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : null}

            <div>
              <label
                htmlFor="promo-min-order"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Compra mínima (USD)
              </label>
              <input
                id="promo-min-order"
                type="number"
                step="0.01"
                min="0"
                value={form.minOrderUsd}
                onChange={(e) =>
                  setForm({ ...form, minOrderUsd: e.target.value })
                }
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="promo-max-uses"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                >
                  Usos totales (vacío = sin límite)
                </label>
                <input
                  id="promo-max-uses"
                  type="number"
                  min="1"
                  value={form.maxUses}
                  onChange={(e) =>
                    setForm({ ...form, maxUses: e.target.value })
                  }
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>

              <div>
                <label
                  htmlFor="promo-per-user"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
                >
                  Usos por cliente *
                </label>
                <input
                  id="promo-per-user"
                  type="number"
                  min="1"
                  required
                  value={form.perUserLimit}
                  onChange={(e) =>
                    setForm({ ...form, perUserLimit: e.target.value })
                  }
                  className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="promo-starts"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Inicio (opcional)
              </label>
              <input
                id="promo-starts"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="promo-ends"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Finalización (opcional)
              </label>
              <input
                id="promo-ends"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="promo-description"
              className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
            >
              Descripción interna o condiciones
            </label>
            <textarea
              id="promo-description"
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="mt-1 w-full border border-[#E0E0E0] p-3 text-sm text-[#0D0D0D]"
            />
          </div>

          <label
            htmlFor="promo-active"
            className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-[#0D0D0D]"
          >
            <input
              id="promo-active"
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-[#0367A6]"
            />
            <span>Promoción activa inmediatamente</span>
          </label>

          <div className="flex flex-wrap gap-3 border-t border-[#E0E0E0] pt-4">
            <button
              type="submit"
              disabled={isPending}
              className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#252126] disabled:opacity-50"
            >
              {isPending ? "Guardando..." : "Guardar promoción"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setForm(EMPTY_FORM);
              }}
              className="min-h-11 border border-[#E0E0E0] bg-[#FFFFFF] px-4 text-sm font-medium text-[#0D0D0D] hover:bg-[#F2F2F2]"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}

      {/* Listado de promociones */}
      <section aria-label="Listado de promociones" className="space-y-3">
        {promotions.length === 0 ? (
          <div className="border border-[#E0E0E0] bg-[#FFFFFF] p-8 text-center">
            <p className="text-sm font-medium text-[#0D0D0D]">
              No hay promociones registradas todavía.
            </p>
          </div>
        ) : (
          promotions.map((promo) => (
            <article
              key={promo.id}
              className="flex flex-col gap-4 border border-[#E0E0E0] bg-[#FFFFFF] p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#0D0D0D]">
                    {promo.name}
                  </h2>
                  {promo.code ? (
                    <span className="border border-[#0367A6] bg-[#0367A6]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#0367A6]">
                      {promo.code}
                    </span>
                  ) : null}
                  <span
                    className={
                      promo.isActive
                        ? "border border-[#0D0D0D] bg-[#0D0D0D] px-2 py-0.5 text-xs font-medium text-[#F2F2F2]"
                        : "border border-[#E0E0E0] bg-[#F2F2F2] px-2 py-0.5 text-xs font-medium text-[#595959]"
                    }
                  >
                    {promo.isActive ? "Activa" : "Pausada"}
                  </span>
                </div>

                <p className="text-sm font-medium text-[#0D0D0D]">
                  {formatBenefit(promo)}
                  {promo.minOrderCents > 0
                    ? ` · Compra mínima ${formatUsdFromCents(promo.minOrderCents)}`
                    : ""}
                </p>

                <p className="font-mono text-xs text-[#595959]">
                  Usos: {promo.currentUses}
                  {promo.maxUses !== null ? ` / ${promo.maxUses}` : " / ilimitados"}{" "}
                  · Máx. {promo.perUserLimit} por cliente
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleEdit(promo)}
                  className="min-h-11 border border-[#0D0D0D] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0D0D0D] hover:bg-[#F2F2F2]"
                >
                  Editar
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleActive(promo)}
                  className="min-h-11 border border-[#E0E0E0] bg-[#F2F2F2] px-3.5 text-sm font-medium text-[#0D0D0D] hover:border-[#0D0D0D]"
                >
                  {promo.isActive ? "Pausar" : "Activar"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDelete(promo)}
                  aria-label={`Eliminar promoción ${promo.name}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center border border-[#C83E1F] bg-[#FFFFFF] text-[#C83E1F] hover:bg-[#F25835]/10"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
