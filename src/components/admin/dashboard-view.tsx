import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  DollarSign,
  Package,
} from "lucide-react";

import { formatUsdFromCents } from "@/lib/utils/currency";
import type { AdminDashboardMetrics } from "@/types/admin";
import type { OrderStatus, PaymentStatus } from "@/types/domain";

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Pendiente de pago",
  awaiting_verification: "Por verificar",
  paid: "Pagado",
  preparing: "Preparando",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pago pendiente",
  in_review: "En revisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  refunded: "Reembolsado",
};

export interface DashboardViewProps {
  /** Métricas y listados resumidos calculados en el servidor. */
  metrics: AdminDashboardMetrics;
}

/**
 * Vista principal del resumen ejecutivo (`/admin`).
 * Muestra indicadores clave, alertas de stock bajo y últimos pedidos registrados.
 */
export function DashboardView({ metrics }: DashboardViewProps) {
  const kpiCards = [
    {
      label: "Ventas aprobadas",
      value: formatUsdFromCents(metrics.paidRevenueCents),
      helper: `${metrics.totalOrdersCount} pedidos registrados`,
      icon: DollarSign,
      accent: false,
    },
    {
      label: "Pedidos pendientes",
      value: String(metrics.pendingOrdersCount),
      helper: "Requieren revisión o despacho",
      icon: Clock,
      accent: metrics.pendingOrdersCount > 0,
    },
    {
      label: "Productos activos",
      value: String(metrics.activeProductsCount),
      helper: "Visibles en el catálogo",
      icon: Package,
      accent: false,
    },
    {
      label: "Unidades en stock",
      value: String(metrics.totalStockUnits),
      helper: "Suma total de variantes",
      icon: Boxes,
      accent: false,
    },
    {
      label: "Alertas de stock bajo",
      value: String(metrics.lowStockVariantsCount),
      helper: "Variantes por debajo del mínimo",
      icon: AlertTriangle,
      accent: metrics.lowStockVariantsCount > 0,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Encabezado de página */}
      <div className="flex flex-col gap-3 border-b border-[#D9CDBF] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
            Panel de control · Brenki Shop
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0D0D0D] sm:text-3xl">
            Resumen general
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/productos"
            className="inline-flex min-h-11 items-center justify-center border border-[#0D0D0D] bg-[#0D0D0D] px-4 py-2 text-sm font-medium text-[#F2F2F2] transition-colors hover:bg-[#252126]"
          >
            Gestionar productos
          </Link>
          <Link
            href="/admin/pedidos"
            className="inline-flex min-h-11 items-center justify-center border border-[#0D0D0D] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#0D0D0D] transition-colors hover:bg-[#D9CDBF]/30"
          >
            Ver pedidos
          </Link>
        </div>
      </div>

      {/* Tarjetas KPI */}
      <section aria-label="Indicadores principales">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.label}
                className="flex flex-col justify-between border border-[#E0E0E0] bg-[#FFFFFF] p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#595959]">
                    {card.label}
                  </h2>
                  <Icon
                    className={
                      card.accent
                        ? "h-4 w-4 shrink-0 text-[#C83E1F]"
                        : "h-4 w-4 shrink-0 text-[#0367A6]"
                    }
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#0D0D0D]">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-[#595959]">{card.helper}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Columnas de Alertas de stock y Últimos pedidos */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Alertas de stock bajo */}
        <section
          aria-labelledby="low-stock-heading"
          className="border border-[#E0E0E0] bg-[#FFFFFF]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E0E0E0] px-5 py-4">
            <div>
              <h2
                id="low-stock-heading"
                className="font-display text-lg font-bold text-[#0D0D0D]"
              >
                Alertas de stock bajo
              </h2>
              <p className="text-xs text-[#595959]">
                Variantes agotadas o cerca del mínimo configurado
              </p>
            </div>
            <Link
              href="/admin/stock"
              className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-[#0367A6] hover:underline"
            >
              <span>Ajustar stock</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {metrics.lowStockAlerts.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm font-medium text-[#0D0D0D]">
                Todo el inventario está en niveles saludables.
              </p>
              <p className="mt-1 text-xs text-[#595959]">
                No hay variantes por debajo del umbral de alerta.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E0E0E0]">
              {metrics.lowStockAlerts.map((alert) => {
                const isOutOfStock = alert.stockQuantity === 0;
                return (
                  <li
                    key={alert.variantId}
                    className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0D0D0D]">
                        {alert.productName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#595959]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-3 w-3 border border-[#0D0D0D]/30"
                            style={{ backgroundColor: alert.colorHex }}
                            aria-hidden="true"
                          />
                          {alert.colorName}
                        </span>
                        <span>·</span>
                        <span>Talla {alert.size}</span>
                        <span>·</span>
                        <span className="font-mono">{alert.sku}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={
                          isOutOfStock
                            ? "border border-[#C83E1F] bg-[#F25835]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#C83E1F]"
                            : "border border-[#8C5642] bg-[#D9CDBF]/40 px-2.5 py-1 font-mono text-xs font-bold text-[#582B16]"
                        }
                      >
                        {isOutOfStock
                          ? "AGOTADO (0)"
                          : `${alert.stockQuantity} / mín. ${alert.lowStockThreshold}`}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Últimos pedidos */}
        <section
          aria-labelledby="recent-orders-heading"
          className="border border-[#E0E0E0] bg-[#FFFFFF]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E0E0E0] px-5 py-4">
            <div>
              <h2
                id="recent-orders-heading"
                className="font-display text-lg font-bold text-[#0D0D0D]"
              >
                Últimos pedidos
              </h2>
              <p className="text-xs text-[#595959]">
                Actividad reciente de compras en la tienda
              </p>
            </div>
            <Link
              href="/admin/pedidos"
              className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-[#0367A6] hover:underline"
            >
              <span>Ver todos</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {metrics.recentOrders.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm font-medium text-[#0D0D0D]">
                Aún no se registran pedidos.
              </p>
              <p className="mt-1 text-xs text-[#595959]">
                Cuando los clientes realicen compras aparecerán aquí.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E0E0E0]">
              {metrics.recentOrders.map((order) => (
                <li
                  key={order.id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0D0D0D]">
                        {order.orderNumber}
                      </span>
                      <span className="border border-[#E0E0E0] bg-[#F2F2F2] px-2 py-0.5 text-xs font-medium text-[#0D0D0D]">
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#595959]">
                      {order.customerName} ·{" "}
                      {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                    <span className="font-mono text-sm font-bold text-[#0D0D0D]">
                      {formatUsdFromCents(order.totalCents)}
                    </span>
                    <span className="font-mono text-[11px] text-[#595959]">
                      {new Date(order.createdAt).toLocaleDateString("es-EC", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
