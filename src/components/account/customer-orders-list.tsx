"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  CheckCircle2,
  MessageCircle,
  Package,
  Truck,
} from "lucide-react";
import { cancelCustomerOrderAction } from "@/actions/account";
import {
  buildSafeBrenkiWhatsAppUrl,
  formatClothingSizeLabel,
} from "@/components/store/cart-whatsapp";
import {
  isLightColorSwatch,
  normalizeHexColor,
} from "@/components/store/color-swatch-utils";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { CustomerOrderSummary } from "@/types/account";
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
} from "@/types/domain";

export interface CustomerOrdersListProps {
  /** Historial inicial de pedidos obtenido desde el servidor. */
  initialOrders: CustomerOrderSummary[];
  /** Indica si la comunicación y soporte por WhatsApp están habilitados en la tienda. */
  whatsappEnabled: boolean;
  /** Teléfono oficial de WhatsApp de Brenki Shop para atención directa por pedido. */
  whatsappPhone: string;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  pending_payment: {
    label: "Pendiente de pago",
    badgeClass: "border-brand-flame-text/45 bg-bg-primary text-brand-flame-text",
  },
  awaiting_verification: {
    label: "Verificando transferencia",
    badgeClass: "border-brand-ocean bg-bg-primary text-brand-ocean",
  },
  paid: {
    label: "Pagado",
    badgeClass: "border-bg-dark bg-bg-editorial text-text-primary",
  },
  preparing: {
    label: "Preparando envío",
    badgeClass: "border-bg-dark bg-bg-editorial text-text-primary",
  },
  shipped: {
    label: "Enviado",
    badgeClass: "border-brand-ocean bg-brand-ocean text-bg-surface",
  },
  delivered: {
    label: "Entregado",
    badgeClass: "border-bg-dark bg-bg-dark text-text-inverse",
  },
  cancelled: {
    label: "Cancelado",
    badgeClass: "border-bg-dark/30 bg-bg-primary text-text-secondary",
  },
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  payphone: "Tarjeta (PayPhone)",
  bank_transfer: "Transferencia bancaria",
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pendiente",
  in_review: "En revisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  refunded: "Reembolsado",
};

const SHIPPING_ZONE_LABELS: Record<ShippingZone, string> = {
  manta: "Manta (Local)",
  manabi: "Manabí",
  national: "Nacional (Ecuador)",
};

const ECUADOR_DATE_FORMATTER = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatOrderDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return ECUADOR_DATE_FORMATTER.format(parsed);
}

/**
 * Historial interactivo de pedidos del cliente (`/cuenta/pedidos`).
 * Muestra estados en español, desglose financiero, guía de rastreo,
 * cancelación autogestionada cuando aplica y soporte directo por WhatsApp.
 */
export function CustomerOrdersList({
  initialOrders,
  whatsappEnabled,
  whatsappPhone,
}: CustomerOrdersListProps) {
  const normalizedWhatsappPhone = whatsappPhone.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);
  const [orders, setOrders] = useState<CustomerOrderSummary[]>(initialOrders);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(
    null,
  );
  const [cancelReason, setCancelReason] = useState<string>("");
  const [isSubmittingCancel, setIsSubmittingCancel] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  async function handleConfirmCancel(orderId: string, orderNumber: string) {
    if (isSubmittingCancel) return;
    setIsSubmittingCancel(true);
    setFeedbackBanner(null);

    try {
      const result = await cancelCustomerOrderAction(
        orderId,
        cancelReason.trim() || undefined,
      );

      if (!result.ok) {
        setFeedbackBanner({
          tone: "error",
          message: result.error.message,
        });
        return;
      }

      setOrders(result.data);
      setCancellingOrderId(null);
      setCancelReason("");
      setFeedbackBanner({
        tone: "success",
        message: `El pedido #${orderNumber} fue cancelado correctamente.`,
      });
    } catch {
      setFeedbackBanner({
        tone: "error",
        message: "No pudimos cancelar el pedido en este momento.",
      });
    } finally {
      setIsSubmittingCancel(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Región permanente aria-live */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={cn(feedbackBanner ? "block" : "sr-only")}
      >
        {feedbackBanner ? (
          <div
            className={cn(
              "flex items-start gap-2.5 border p-4 text-xs font-medium leading-relaxed sm:text-sm",
              feedbackBanner.tone === "error"
                ? "border-brand-flame-text/45 bg-bg-surface text-brand-flame-text"
                : "border-bg-dark bg-bg-editorial/65 text-text-primary",
            )}
          >
            {feedbackBanner.tone === "error" ? (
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
            <span>{feedbackBanner.message}</span>
          </div>
        ) : null}
      </div>

      {orders.length === 0 ? (
        <section
          aria-labelledby="empty-orders-heading"
          className="flex flex-col items-center justify-center border border-bg-dark bg-bg-surface px-6 py-16 text-center sm:px-10"
        >
          <div className="flex h-16 w-16 items-center justify-center border border-bg-dark/25 bg-bg-primary">
            <Package
              className="h-7 w-7 text-text-primary"
              aria-hidden="true"
            />
          </div>

          <h2
            id="empty-orders-heading"
            className="mt-5 font-display text-2xl font-bold tracking-tight text-text-primary"
          >
            Aún no registras pedidos en tu cuenta
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
            Cuando realices tu primera compra en Brenki Shop, aquí podrás
            consultar el estado de preparación, comprobantes y número de guía.
          </p>

          <Link
            href="/tienda"
            className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-7 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
          >
            <span>Explorar tienda oversize</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            const isCancellingThis = cancellingOrderId === order.id;

            const supportWhatsAppUrl = showWhatsApp
              ? buildSafeBrenkiWhatsAppUrl(
                  normalizedWhatsappPhone,
                  `Hola Brenki, necesito ayuda con mi pedido #${order.orderNumber} (${statusMeta.label}).`,
                )
              : null;

            return (
              <article
                key={order.id}
                aria-labelledby={`order-heading-${order.id}`}
                className="border border-bg-dark bg-bg-surface"
              >
                {/* Encabezado estilo etiqueta técnica del pedido */}
                <div className="flex flex-col justify-between gap-3 border-b border-bg-dark bg-bg-primary px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2
                        id={`order-heading-${order.id}`}
                        className="font-mono text-base font-bold text-text-primary sm:text-lg"
                      >
                        Pedido #{order.orderNumber}
                      </h2>
                      <span
                        className={cn(
                          "border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]",
                          statusMeta.badgeClass,
                        )}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-text-secondary">
                      Fecha: {formatOrderDate(order.createdAt)} · Pago:{" "}
                      {PAYMENT_METHOD_LABELS[order.paymentMethod]} (
                      {PAYMENT_STATUS_LABELS[order.paymentStatus]})
                    </p>
                  </div>

                  <div className="font-mono sm:text-right">
                    <span className="block text-[10px] uppercase tracking-[0.14em] text-text-secondary">
                      Total pedido (USD)
                    </span>
                    <span className="text-xl font-bold text-text-primary">
                      {formatUsdFromCents(order.totalCents)}
                    </span>
                  </div>
                </div>

                {/* Guía de rastreo cuando existe */}
                {order.trackingNumber || order.shippingCarrier ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-bg-dark/15 bg-bg-editorial/45 px-5 py-3 sm:px-6">
                    <div className="flex items-center gap-2 text-xs text-text-primary sm:text-sm">
                      <Truck
                        className="h-4 w-4 shrink-0 text-brand-ocean"
                        aria-hidden="true"
                      />
                      <span>
                        Transporte:{" "}
                        <strong>
                          {order.shippingCarrier ?? "Courier Nacional"}
                        </strong>
                        {order.trackingNumber ? (
                          <>
                            {" "}
                            · Guía:{" "}
                            <strong className="font-mono">
                              {order.trackingNumber}
                            </strong>
                          </>
                        ) : null}
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* Cuerpo del pedido: Líneas de producto + Dirección y desglose */}
                <div className="grid grid-cols-1 divide-y divide-bg-dark/15 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  {/* Líneas adquiridas */}
                  <div className="p-5 sm:p-6 lg:col-span-7">
                    <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-secondary">
                      Prendas del pedido ({order.items.length})
                    </h3>

                    <ul className="divide-y divide-bg-dark/10">
                      {order.items.map((item) => {
                        const safeHex = normalizeHexColor(item.colorHex);
                        const isLight = isLightColorSwatch(safeHex);
                        const sizeLabel = formatClothingSizeLabel(item.size);

                        return (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="space-y-1">
                              {item.productSlug ? (
                                <Link
                                  href={`/producto/${item.productSlug}`}
                                  className="font-display text-sm font-bold text-text-primary transition-colors hover:text-brand-ocean"
                                >
                                  {item.productName}
                                </Link>
                              ) : (
                                <p className="font-display text-sm font-bold text-text-primary">
                                  {item.productName}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-text-secondary">
                                <span className="inline-flex items-center gap-1.5 text-text-primary">
                                  <span
                                    aria-hidden="true"
                                    className={cn(
                                      "inline-block h-3 w-3 border",
                                      isLight
                                        ? "border-bg-dark/55"
                                        : "border-bg-dark/25",
                                    )}
                                    style={{ backgroundColor: safeHex }}
                                  />
                                  <span>{item.colorName}</span>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>Talla {sizeLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span>SKU {item.sku}</span>
                              </div>

                              <p className="font-mono text-xs text-text-secondary">
                                {item.quantity} ×{" "}
                                {formatUsdFromCents(item.unitPriceCents)}
                              </p>
                            </div>

                            <span className="shrink-0 font-mono text-sm font-semibold text-text-primary">
                              {formatUsdFromCents(item.lineTotalCents)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Dirección de entrega y resumen contable */}
                  <div className="space-y-5 p-5 sm:p-6 lg:col-span-5">
                    <div className="space-y-1.5 text-xs text-text-primary">
                      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-secondary">
                        Dirección de entrega (
                        {SHIPPING_ZONE_LABELS[order.shippingZone]})
                      </h3>
                      <p className="font-semibold">
                        {order.shippingAddress.recipientName} ·{" "}
                        <span className="font-mono">
                          {order.shippingAddress.phone}
                        </span>
                      </p>
                      <p>{order.shippingAddress.streetAddress}</p>
                      <p className="text-text-secondary">
                        Ref: {order.shippingAddress.reference}
                      </p>
                      <p className="font-mono text-text-secondary">
                        {order.shippingAddress.city},{" "}
                        {order.shippingAddress.province}
                      </p>
                      {order.customerNotes ? (
                        <p className="border-t border-bg-dark/10 pt-1.5 text-text-secondary">
                          Nota: {order.customerNotes}
                        </p>
                      ) : null}
                    </div>

                    <dl className="space-y-1.5 border-t border-bg-dark/15 pt-3 font-mono text-xs">
                      <div className="flex justify-between text-text-secondary">
                        <dt>Subtotal</dt>
                        <dd className="text-text-primary">
                          {formatUsdFromCents(order.subtotalCents)}
                        </dd>
                      </div>
                      {order.discountCents > 0 ? (
                        <div className="flex justify-between text-brand-ocean">
                          <dt>Descuento</dt>
                          <dd>-{formatUsdFromCents(order.discountCents)}</dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between text-text-secondary">
                        <dt>Envío</dt>
                        <dd className="text-text-primary">
                          {order.shippingCents === 0
                            ? "GRATIS"
                            : formatUsdFromCents(order.shippingCents)}
                        </dd>
                      </div>
                      {order.taxCents > 0 ? (
                        <div className="flex justify-between text-text-secondary">
                          <dt>IVA desglosado</dt>
                          <dd className="text-text-primary">
                            {formatUsdFromCents(order.taxCents)}
                          </dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between border-t border-bg-dark/15 pt-2 text-sm font-bold text-text-primary">
                        <dt>Total USD</dt>
                        <dd>{formatUsdFromCents(order.totalCents)}</dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* Pie de acciones por pedido: Soporte WhatsApp y Cancelación si está permitida */}
                {showWhatsApp || order.canCustomerCancel || isCancellingThis ? (
                  <div className="border-t border-bg-dark/15 bg-bg-primary px-5 py-3.5 sm:px-6">
                    {isCancellingThis ? (
                      <div className="space-y-3">
                        <label
                          htmlFor={`cancel-reason-${order.id}`}
                          className="block text-xs font-semibold text-text-primary"
                        >
                          Motivo de cancelación (opcional)
                        </label>
                        <input
                          id={`cancel-reason-${order.id}`}
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Ej. Voy a cambiar de talla o color"
                          className="min-h-11 w-full border border-bg-dark/35 bg-bg-surface px-3.5 py-2 text-xs text-text-primary sm:text-sm"
                        />
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            disabled={isSubmittingCancel}
                            onClick={() =>
                              void handleConfirmCancel(order.id, order.orderNumber)
                            }
                            className="inline-flex min-h-11 items-center justify-center bg-brand-flame px-4 py-2 text-xs font-bold text-bg-dark transition-opacity hover:opacity-90 disabled:opacity-50"
                          >
                            {isSubmittingCancel
                              ? "Cancelando pedido..."
                              : "Confirmar cancelación"}
                          </button>
                          <button
                            type="button"
                            disabled={isSubmittingCancel}
                            onClick={() => {
                              setCancellingOrderId(null);
                              setCancelReason("");
                            }}
                            className="inline-flex min-h-11 items-center justify-center border border-bg-dark/35 bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary"
                          >
                            Conservar mi pedido
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        {showWhatsApp && supportWhatsAppUrl ? (
                          <a
                            href={supportWhatsAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center gap-2 border border-bg-dark bg-bg-surface px-4 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-editorial/50"
                          >
                            <MessageCircle
                              className="h-4 w-4 text-brand-ocean"
                              aria-hidden="true"
                            />
                            <span>Soporte por WhatsApp</span>
                          </a>
                        ) : null}

                        {order.canCustomerCancel ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingOrderId(order.id);
                              setCancelReason("");
                            }}
                            className="inline-flex min-h-11 items-center gap-1.5 border border-brand-flame-text/40 bg-bg-surface px-4 py-2 text-xs font-semibold text-brand-flame-text transition-colors hover:bg-bg-primary"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cancelar pedido</span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
