"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, History, Search } from "lucide-react";

import { adjustVariantStockAction } from "@/actions/admin-catalog";
import { AdminFeedbackBanner } from "@/components/admin/admin-ui";
import type { AdminInventoryLogItem, AdminVariantItem } from "@/types/admin";
import type { InventoryLogReason } from "@/types/domain";

const REASON_LABELS: Record<InventoryLogReason, string> = {
  order_placed: "Venta registrada",
  order_cancelled: "Pedido cancelado",
  admin_restock: "Reposición",
  admin_adjustment: "Ajuste manual",
  initial_seed: "Carga inicial",
};

export interface QuickStockManagerProps {
  /** Lista completa de variantes con su stock actual. */
  initialVariants: AdminVariantItem[];
  /** Historial reciente de movimientos de inventario. */
  initialLogs: AdminInventoryLogItem[];
}

/**
 * Gestor táctil de stock rápido (`/admin/stock`).
 * Permite buscar variantes, filtrar alertas de stock bajo y aplicar ajustes auditables al instante.
 */
export function QuickStockManager({
  initialVariants,
  initialLogs,
}: QuickStockManagerProps) {
  const [variants, setVariants] = useState<AdminVariantItem[]>(initialVariants);
  const [logs, setLogs] = useState<AdminInventoryLogItem[]>(initialLogs);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [manualDeltas, setManualDeltas] = useState<Record<string, string>>({});
  const [manualNotes, setManualNotes] = useState<Record<string, string>>({});
  const [pendingVariantId, setPendingVariantId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredVariants = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return variants.filter((variant) => {
      if (onlyLowStock && variant.stockQuantity > variant.lowStockThreshold) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack =
        `${variant.productName} ${variant.sku} ${variant.colorName} ${variant.size}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [variants, searchQuery, onlyLowStock]);

  /** Aplica un ajuste de inventario auditable y actualiza el estado local de forma inmediata. */
  const handleAdjust = (
    variant: AdminVariantItem,
    delta: number,
    customNote?: string,
  ) => {
    if (!Number.isInteger(delta) || delta === 0) {
      setFeedback({
        type: "error",
        message: "Ingresa una cantidad entera distinta de cero.",
      });
      return;
    }

    if (variant.stockQuantity + delta < 0) {
      setFeedback({
        type: "error",
        message: `No puedes restar ${Math.abs(delta)} unidades porque solo hay ${variant.stockQuantity} disponibles.`,
      });
      return;
    }

    const reason = delta > 0 ? "admin_restock" : "admin_adjustment";
    const noteText =
      customNote?.trim() ||
      (delta > 0 ? "Reposición rápida desde panel" : "Ajuste rápido desde panel");

    setFeedback(null);
    setPendingVariantId(variant.id);

    startTransition(async () => {
      const result = await adjustVariantStockAction({
        variantId: variant.id,
        delta,
        reason,
        notes: noteText,
      });

      setPendingVariantId(null);

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const nextStock = result.data.newStock;

      setVariants((prev) =>
        prev.map((item) =>
          item.id === variant.id
            ? { ...item, stockQuantity: nextStock }
            : item,
        ),
      );

      setLogs((prev) => [
        {
          id: `local-${Date.now()}`,
          variantId: variant.id,
          sku: variant.sku,
          productName: variant.productName,
          colorName: variant.colorName,
          size: variant.size,
          delta,
          stockAfter: nextStock,
          reason,
          notes: noteText,
          createdAt: new Date().toISOString(),
        },
        ...prev.slice(0, 29),
      ]);

      setManualDeltas((prev) => ({ ...prev, [variant.id]: "" }));
      setManualNotes((prev) => ({ ...prev, [variant.id]: "" }));
      setFeedback({
        type: "success",
        message: `Stock actualizado para ${variant.productName} (${variant.colorName}, ${variant.size}): ahora ${nextStock} unidades.`,
      });
    });
  };

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <div className="border-b border-[#D9CDBF] pb-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
          Inventario · Brenki Shop
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D] sm:text-3xl">
          Control rápido de stock
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Suma reposiciones o corrige diferencias de inventario con registro automático en el historial.
        </p>
      </div>

      <AdminFeedbackBanner
        type={feedback?.type ?? "success"}
        message={feedback?.message ?? null}
      />

      {/* Buscador y filtro */}
      <section
        aria-label="Filtros de inventario"
        className="flex flex-col gap-3 border border-[#E0E0E0] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="relative flex-1">
          <label htmlFor="stock-search" className="sr-only">
            Buscar por producto, código SKU, color o talla
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#595959]"
            aria-hidden="true"
          />
          <input
            id="stock-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar por producto, SKU, color o talla..."
            className="min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] py-2 pl-10 pr-3 text-sm text-[#0D0D0D] placeholder:text-[#595959] focus:border-[#0367A6]"
          />
        </div>

        <label
          htmlFor="filter-low-stock"
          className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 border border-[#E0E0E0] bg-[#F2F2F2] px-3.5 py-2 text-sm font-medium text-[#0D0D0D]"
        >
          <input
            id="filter-low-stock"
            type="checkbox"
            checked={onlyLowStock}
            onChange={(event) => setOnlyLowStock(event.target.checked)}
            className="h-4 w-4 accent-[#0367A6]"
          />
          <AlertTriangle
            className="h-4 w-4 text-[#C83E1F]"
            aria-hidden="true"
          />
          <span>Solo stock bajo / agotado</span>
        </label>
      </section>

      {/* Listado de variantes */}
      <section aria-label="Variantes disponibles" className="space-y-3">
        {filteredVariants.length === 0 ? (
          <div className="border border-[#E0E0E0] bg-[#FFFFFF] p-8 text-center">
            <p className="text-sm font-medium text-[#0D0D0D]">
              No se encontraron variantes con los filtros actuales.
            </p>
          </div>
        ) : (
          filteredVariants.map((variant) => {
            const isOutOfStock = variant.stockQuantity === 0;
            const isLowStock =
              variant.stockQuantity <= variant.lowStockThreshold;
            const isBusy = isPending && pendingVariantId === variant.id;
            const manualValue = manualDeltas[variant.id] ?? "";
            const manualNote = manualNotes[variant.id] ?? "";

            return (
              <article
                key={variant.id}
                className="border border-[#E0E0E0] bg-[#FFFFFF] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Datos de la variante */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#0D0D0D]">
                        {variant.productName}
                      </h2>
                      <span className="border border-[#E0E0E0] bg-[#F2F2F2] px-2 py-0.5 font-mono text-xs text-[#595959]">
                        {variant.sku}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#595959]">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block h-3.5 w-3.5 border border-[#0D0D0D]/30"
                          style={{ backgroundColor: variant.colorHex }}
                          aria-hidden="true"
                        />
                        {variant.colorName}
                      </span>
                      <span>Talla {variant.size}</span>
                      <span>Mínimo alerta: {variant.lowStockThreshold}</span>
                    </div>
                  </div>

                  {/* Indicador de stock actual y botones rápidos */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className={
                        isOutOfStock
                          ? "mr-2 border border-[#C83E1F] bg-[#F25835]/10 px-3 py-2 text-center"
                          : isLowStock
                            ? "mr-2 border border-[#8C5642] bg-[#D9CDBF]/40 px-3 py-2 text-center"
                            : "mr-2 border border-[#E0E0E0] bg-[#F2F2F2] px-3 py-2 text-center"
                      }
                    >
                      <span className="block font-mono text-[10px] uppercase text-[#595959]">
                        Stock
                      </span>
                      <span
                        className={
                          isOutOfStock
                            ? "font-mono text-lg font-bold text-[#C83E1F]"
                            : "font-mono text-lg font-bold text-[#0D0D0D]"
                        }
                      >
                        {variant.stockQuantity}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy || variant.stockQuantity === 0}
                      onClick={() => handleAdjust(variant, -1)}
                      aria-label={`Restar 1 unidad a ${variant.productName} ${variant.colorName} ${variant.size}`}
                      className="min-h-11 min-w-11 border border-[#0D0D0D] bg-[#FFFFFF] px-3 font-mono text-sm font-bold text-[#0D0D0D] transition-colors hover:bg-[#F2F2F2] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdjust(variant, 1)}
                      aria-label={`Sumar 1 unidad a ${variant.productName} ${variant.colorName} ${variant.size}`}
                      className="min-h-11 min-w-11 border border-[#0D0D0D] bg-[#0D0D0D] px-3 font-mono text-sm font-bold text-[#F2F2F2] transition-colors hover:bg-[#252126] disabled:opacity-40"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdjust(variant, 5)}
                      aria-label={`Sumar 5 unidades a ${variant.productName} ${variant.colorName} ${variant.size}`}
                      className="min-h-11 min-w-11 border border-[#0D0D0D] bg-[#0D0D0D] px-3 font-mono text-sm font-bold text-[#F2F2F2] transition-colors hover:bg-[#252126] disabled:opacity-40"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAdjust(variant, 10)}
                      aria-label={`Sumar 10 unidades a ${variant.productName} ${variant.colorName} ${variant.size}`}
                      className="min-h-11 min-w-11 border border-[#0367A6] bg-[#0367A6] px-3 font-mono text-sm font-bold text-[#FFFFFF] transition-colors hover:bg-[#0367A6]/90 disabled:opacity-40"
                    >
                      +10
                    </button>
                  </div>
                </div>

                {/* Ajuste manual con nota */}
                <div className="mt-4 flex flex-col gap-2 border-t border-[#E0E0E0] pt-3 sm:flex-row sm:items-end">
                  <div className="w-full sm:w-32">
                    <label
                      htmlFor={`delta-${variant.id}`}
                      className="block text-xs font-medium text-[#595959]"
                    >
                      Ajuste (+/-)
                    </label>
                    <input
                      id={`delta-${variant.id}`}
                      type="number"
                      step={1}
                      value={manualValue}
                      onChange={(event) =>
                        setManualDeltas((prev) => ({
                          ...prev,
                          [variant.id]: event.target.value,
                        }))
                      }
                      placeholder="Ej. 12 o -2"
                      className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 font-mono text-sm text-[#0D0D0D]"
                    />
                  </div>

                  <div className="flex-1">
                    <label
                      htmlFor={`note-${variant.id}`}
                      className="block text-xs font-medium text-[#595959]"
                    >
                      Nota del movimiento (opcional)
                    </label>
                    <input
                      id={`note-${variant.id}`}
                      type="text"
                      value={manualNote}
                      onChange={(event) =>
                        setManualNotes((prev) => ({
                          ...prev,
                          [variant.id]: event.target.value,
                        }))
                      }
                      placeholder="Ej. Llegada de lote desde taller"
                      className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isBusy || manualValue.trim() === ""}
                    onClick={() =>
                      handleAdjust(variant, Number(manualValue), manualNote)
                    }
                    className="min-h-11 border border-[#0D0D0D] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#0D0D0D] transition-colors hover:bg-[#D9CDBF]/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Aplicar ajuste
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Historial reciente de movimientos */}
      <section
        aria-labelledby="inventory-logs-heading"
        className="border border-[#E0E0E0] bg-[#FFFFFF]"
      >
        <div className="flex items-center gap-2 border-b border-[#E0E0E0] px-5 py-4">
          <History className="h-4 w-4 text-[#0367A6]" aria-hidden="true" />
          <h2
            id="inventory-logs-heading"
            className="font-display text-lg font-bold text-[#0D0D0D]"
          >
            Movimientos recientes de inventario
          </h2>
        </div>

        {logs.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#595959]">
            Todavía no hay movimientos registrados.
          </p>
        ) : (
          <ul className="divide-y divide-[#E0E0E0]">
            {logs.map((log) => (
              <li
                key={log.id}
                className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D0D0D]">
                    {log.productName}{" "}
                    <span className="font-normal text-[#595959]">
                      ({log.colorName}, {log.size})
                    </span>
                  </p>
                  <p className="text-xs text-[#595959]">
                    {REASON_LABELS[log.reason]}
                    {log.notes ? ` · ${log.notes}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs">
                  <span
                    className={
                      log.delta > 0
                        ? "border border-[#0367A6] bg-[#0367A6]/10 px-2 py-0.5 font-bold text-[#0367A6]"
                        : "border border-[#C83E1F] bg-[#F25835]/10 px-2 py-0.5 font-bold text-[#C83E1F]"
                    }
                  >
                    {log.delta > 0 ? `+${log.delta}` : log.delta}
                  </span>
                  <span className="text-[#0D0D0D]">
                    Saldo: <strong>{log.stockAfter}</strong>
                  </span>
                  <span className="text-[#595959]">
                    {new Date(log.createdAt).toLocaleDateString("es-EC", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
