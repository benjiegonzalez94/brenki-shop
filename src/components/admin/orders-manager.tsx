"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ExternalLink,
  FileText,
  MessageCircle,
  Truck,
  XCircle,
} from "lucide-react";

import {
  cancelAdminOrderAction,
  getPaymentProofSignedUrlAction,
  updateAdminOrderAction,
} from "@/actions/admin-operations";
import { AdminFeedbackBanner } from "@/components/admin/admin-ui";
import { buildWhatsAppUrl, formatUsdFromCents } from "@/lib/utils/currency";
import type { AdminOrderItem } from "@/types/admin";
import type { OrderStatus, PaymentStatus, ShippingZone } from "@/types/domain";

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Pendiente de pago",
  awaiting_verification: "Comprobante en revisión",
  paid: "Pagado",
  preparing: "Preparando",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pendiente",
  in_review: "En revisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  refunded: "Reembolsado",
};

const SHIPPING_ZONE_LABELS: Record<ShippingZone, string> = {
  manta: "Manta",
  manabi: "Manabí",
  national: "Nacional (Ecuador)",
};

interface OrderEditDraft {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingCarrier: string;
  trackingNumber: string;
  adminNotes: string;
}

export interface OrdersManagerProps {
  /** Lista inicial de pedidos ordenados del más reciente al más antiguo. */
  initialOrders: AdminOrderItem[];
}

/**
 * Gestor operativo de pedidos (`/admin/pedidos`).
 * Permite filtrar por estado, revisar comprobantes, actualizar despachos, cancelar con reposición
 * y escribir por WhatsApp directamente al cliente.
 */
export function OrdersManager({ initialOrders }: OrdersManagerProps) {
  const [orders, setOrders] = useState<AdminOrderItem[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [drafts, setDrafts] = useState<Record<string, OrderEditDraft>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredOrders = useMemo(() => {
    if (statusFilter === "all") {
      return orders;
    }
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  const getDraft = (order: AdminOrderItem): OrderEditDraft => {
    return (
      drafts[order.id] ?? {
        status: order.status,
        paymentStatus: order.paymentStatus,
        shippingCarrier: order.shippingCarrier ?? "",
        trackingNumber: order.trackingNumber ?? "",
        adminNotes: order.adminNotes ?? "",
      }
    );
  };

  const updateDraft = (
    order: AdminOrderItem,
    patch: Partial<OrderEditDraft>,
  ) => {
    const current = getDraft(order);
    setDrafts((prev) => ({
      ...prev,
      [order.id]: { ...current, ...patch },
    }));
  };

  const handleSaveOrder = (order: AdminOrderItem) => {
    const draft = getDraft(order);
    setFeedback(null);

    startTransition(async () => {
      const result = await updateAdminOrderAction({
        orderId: order.id,
        status: draft.status,
        paymentStatus: draft.paymentStatus,
        shippingCarrier:
          draft.shippingCarrier.trim() === ""
            ? null
            : draft.shippingCarrier.trim(),
        trackingNumber:
          draft.trackingNumber.trim() === ""
            ? null
            : draft.trackingNumber.trim(),
        adminNotes:
          draft.adminNotes.trim() === "" ? null : draft.adminNotes.trim(),
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: draft.status,
                paymentStatus: draft.paymentStatus,
                shippingCarrier: draft.shippingCarrier.trim() || null,
                trackingNumber: draft.trackingNumber.trim() || null,
                adminNotes: draft.adminNotes.trim() || null,
              }
            : item,
        ),
      );
      setFeedback({
        type: "success",
        message: `Pedido ${order.orderNumber} actualizado correctamente.`,
      });
    });
  };

  const handleCancelOrder = (order: AdminOrderItem) => {
    const confirmed = window.confirm(
      `¿Seguro que deseas cancelar el pedido ${order.orderNumber}? El stock de sus prendas será repuesto automáticamente.`,
    );
    if (!confirmed) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const result = await cancelAdminOrderAction(
        order.id,
        "Cancelado desde el panel de administración",
      );

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, status: "cancelled" } : item,
        ),
      );
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setFeedback({
        type: "success",
        message: `Pedido ${order.orderNumber} cancelado y stock repuesto.`,
      });
    });
  };

  const handleViewProof = (order: AdminOrderItem) => {
    if (!order.paymentProofPath) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const result = await getPaymentProofSignedUrlAction(order.id);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }
      window.open(result.data.signedUrl, "_blank", "noopener,noreferrer");
    });
  };

  /** Genera un enlace seguro de WhatsApp para contactar al cliente sobre su pedido. */
  const buildCustomerWhatsAppHref = (order: AdminOrderItem): string | null => {
    const phone = order.shippingAddress.phone || order.customerPhone;
    if (!phone) {
      return null;
    }
    try {
      const message = `Hola ${order.customerName}, te escribimos de Brenki Shop sobre tu pedido ${order.orderNumber} (${ORDER_STATUS_LABELS[order.status]}).`;
      return buildWhatsAppUrl(phone, message);
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <div className="border-b border-[#D9CDBF] pb-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
          Operaciones · Brenki Shop
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D] sm:text-3xl">
          Gestión de pedidos
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Verifica transferencias, actualiza números de guía y coordina despachos en Ecuador.
        </p>
      </div>

      <AdminFeedbackBanner
        type={feedback?.type ?? "success"}
        message={feedback?.message ?? null}
      />

      {/* Filtros por estado */}
      <section aria-label="Filtrar pedidos por estado" className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={
            statusFilter === "all"
              ? "min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-3.5 text-xs font-semibold text-[#F2F2F2]"
              : "min-h-11 border border-[#E0E0E0] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#0D0D0D] hover:border-[#0D0D0D]"
          }
        >
          Todos ({orders.length})
        </button>
        {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((status) => {
          const count = orders.filter((o) => o.status === status).length;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={
                statusFilter === status
                  ? "min-h-11 border border-[#0367A6] bg-[#0367A6] px-3.5 text-xs font-semibold text-[#FFFFFF]"
                  : "min-h-11 border border-[#E0E0E0] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#0D0D0D] hover:border-[#0367A6]"
              }
            >
              {ORDER_STATUS_LABELS[status]} ({count})
            </button>
          );
        })}
      </section>

      {/* Listado de pedidos */}
      <section aria-label="Pedidos filtrados" className="space-y-5">
        {filteredOrders.length === 0 ? (
          <div className="border border-[#E0E0E0] bg-[#FFFFFF] p-8 text-center">
            <p className="text-sm font-medium text-[#0D0D0D]">
              No hay pedidos en esta categoría.
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const draft = getDraft(order);
            const whatsappHref = buildCustomerWhatsAppHref(order);

            return (
              <article
                key={order.id}
                className="border border-[#E0E0E0] bg-[#FFFFFF] p-5"
              >
                {/* Cabecera del pedido */}
                <div className="flex flex-col gap-3 border-b border-[#E0E0E0] pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-mono text-base font-bold text-[#0D0D0D]">
                        {order.orderNumber}
                      </h2>
                      <span className="border border-[#0D0D0D] bg-[#F2F2F2] px-2 py-0.5 text-xs font-semibold text-[#0D0D0D]">
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                      <span className="border border-[#E0E0E0] px-2 py-0.5 text-xs text-[#595959]">
                        Pago: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#595959]">
                      {order.customerName} · {order.customerEmail} ·{" "}
                      {new Date(order.createdAt).toLocaleString("es-EC", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.paymentProofPath ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleViewProof(order)}
                        className="inline-flex min-h-11 items-center gap-1.5 border border-[#0367A6] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0367A6] hover:bg-[#0367A6]/10"
                      >
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        <span>Ver comprobante</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}

                    {whatsappHref ? (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 border border-[#0D0D0D] bg-[#0D0D0D] px-3 text-xs font-semibold text-[#F2F2F2] hover:bg-[#252126]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                </div>

                {/* Dirección y resumen de prendas */}
                <div className="grid grid-cols-1 gap-5 py-4 lg:grid-cols-2">
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold uppercase tracking-wider text-[#595959]">
                      Envío ({SHIPPING_ZONE_LABELS[order.shippingZone]})
                    </p>
                    <p className="font-semibold text-[#0D0D0D]">
                      {order.shippingAddress.recipientName} ·{" "}
                      {order.shippingAddress.phone}
                    </p>
                    {order.shippingAddress.recipientIdNumber ? (
                      <p className="font-mono text-[#0D0D0D]">
                        Cédula / RUC: {order.shippingAddress.recipientIdNumber}
                      </p>
                    ) : null}
                    <p className="text-[#0D0D0D]">
                      {order.shippingAddress.streetAddress},{" "}
                      {order.shippingAddress.city},{" "}
                      {order.shippingAddress.province}
                    </p>
                    <p className="text-[#595959]">
                      Referencia: {order.shippingAddress.reference}
                    </p>
                    {order.customerNotes ? (
                      <p className="border-l-2 border-[#0367A6] pl-2 text-[#0D0D0D]">
                        Nota del cliente: {order.customerNotes}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="font-semibold uppercase tracking-wider text-[#595959]">
                      Prendas ({order.items.length})
                    </p>
                    <ul className="divide-y divide-[#E0E0E0] border border-[#E0E0E0] bg-[#F2F2F2]/50">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <span className="text-[#0D0D0D]">
                            {item.quantity} × {item.productName} ({item.colorName}
                            , {item.size})
                          </span>
                          <span className="font-mono font-semibold text-[#0D0D0D]">
                            {formatUsdFromCents(item.lineTotalCents)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap justify-end gap-4 pt-1 font-mono text-xs text-[#595959]">
                      <span>
                        Subtotal: {formatUsdFromCents(order.subtotalCents)}
                      </span>
                      {order.discountCents > 0 ? (
                        <span>
                          Desc: -{formatUsdFromCents(order.discountCents)}
                        </span>
                      ) : null}
                      <span>
                        Envío: {formatUsdFromCents(order.shippingCents)}
                      </span>
                      <span className="font-bold text-[#0D0D0D]">
                        Total: {formatUsdFromCents(order.totalCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Controles de actualización operativa */}
                <div className="space-y-3 border-t border-[#E0E0E0] pt-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor={`status-${order.id}`}
                        className="block text-xs font-medium text-[#595959]"
                      >
                        Estado del pedido
                      </label>
                      <select
                        id={`status-${order.id}`}
                        value={draft.status}
                        onChange={(e) =>
                          updateDraft(order, {
                            status: e.target.value as OrderStatus,
                          })
                        }
                        className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-2.5 text-xs text-[#0D0D0D]"
                      >
                        {Object.entries(ORDER_STATUS_LABELS).map(
                          ([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`payment-${order.id}`}
                        className="block text-xs font-medium text-[#595959]"
                      >
                        Estado del pago
                      </label>
                      <select
                        id={`payment-${order.id}`}
                        value={draft.paymentStatus}
                        onChange={(e) =>
                          updateDraft(order, {
                            paymentStatus: e.target.value as PaymentStatus,
                          })
                        }
                        className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-2.5 text-xs text-[#0D0D0D]"
                      >
                        {Object.entries(PAYMENT_STATUS_LABELS).map(
                          ([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`carrier-${order.id}`}
                        className="block text-xs font-medium text-[#595959]"
                      >
                        Courier / Transportadora
                      </label>
                      <input
                        id={`carrier-${order.id}`}
                        type="text"
                        value={draft.shippingCarrier}
                        onChange={(e) =>
                          updateDraft(order, {
                            shippingCarrier: e.target.value,
                          })
                        }
                        placeholder="Ej. Servientrega"
                        className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 text-xs text-[#0D0D0D]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`tracking-${order.id}`}
                        className="block text-xs font-medium text-[#595959]"
                      >
                        Número de guía
                      </label>
                      <input
                        id={`tracking-${order.id}`}
                        type="text"
                        value={draft.trackingNumber}
                        onChange={(e) =>
                          updateDraft(order, {
                            trackingNumber: e.target.value,
                          })
                        }
                        placeholder="Ej. EC-984512"
                        className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 font-mono text-xs text-[#0D0D0D]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSaveOrder(order)}
                      className="inline-flex min-h-11 items-center gap-2 border border-[#0367A6] bg-[#0367A6] px-4 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0367A6]/90 disabled:opacity-50"
                    >
                      <Truck className="h-4 w-4" aria-hidden="true" />
                      <span>Guardar cambios</span>
                    </button>

                    {order.status !== "cancelled" ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleCancelOrder(order)}
                        className="inline-flex min-h-11 items-center gap-1.5 border border-[#C83E1F] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#C83E1F] hover:bg-[#F25835]/10 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancelar y reponer stock</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
