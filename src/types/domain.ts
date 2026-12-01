/**
 * Códigos de error estandarizados para Server Actions y Route Handlers.
 * Permiten que la interfaz muestre mensajes amigables en español sin exponer detalles internos.
 */
export type ActionErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_STOCK"
  | "PAYMENT_ERROR"
  | "RATE_LIMITED"
  | "CONFIGURATION_ERROR"
  | "INTERNAL_ERROR";

/**
 * Estructura uniforme de error retornado por operaciones del servidor.
 * Nunca debe incluir trazas técnicas (stack traces) ni datos sensibles (PII).
 */
export interface ActionError {
  code: ActionErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
}

/**
 * Contrato discriminado estándar para respuestas de Server Actions.
 * Obliga a los consumidores a verificar explícitamente `result.ok` antes de leer `data`.
 */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

/**
 * Roles de autorización persistidos en la tabla `profiles`.
 * La elevación de privilegios a `"admin"` está bloqueada desde cliente mediante RLS y triggers.
 */
export type UserRole = "customer" | "admin";

/**
 * Ciclo de vida completo de un pedido en Brenki Shop (Ecuador).
 * Incluye `awaiting_verification` para transferencias bancarias con comprobante en revisión.
 */
export type OrderStatus =
  | "pending_payment"
  | "awaiting_verification"
  | "paid"
  | "preparing"
  | "shipped"
  | "delivered"
  | "cancelled";

/**
 * Métodos de pago habilitados en la arquitectura modular de cobros para Ecuador.
 */
export type PaymentMethod = "payphone" | "bank_transfer";

/**
 * Estado financiero del cobro persistido en `public.orders.payment_status`.
 * Alineado 1:1 con la restricción `CHECK` del esquema PostgreSQL.
 */
export type PaymentStatus =
  | "pending"
  | "in_review"
  | "approved"
  | "rejected"
  | "refunded";

/**
 * Zonas tarifarias de envío en Ecuador soportadas en `public.orders.shipping_zone`.
 */
export type ShippingZone = "manta" | "manabi" | "national";

/**
 * Tipos de descuento soportados por cupones y campañas promocionales (`public.promotions.discount_type`).
 * Los montos fijos se expresan siempre en centavos enteros de dólar USD (`fixed_cents`).
 */
export type DiscountType =
  | "percentage"
  | "fixed_cents"
  | "free_shipping"
  | "bundle_price";

/**
 * Tallas válidas para variantes vendibles en `public.product_variants.size`.
 * Incluye `UNICA` para gorras y accesorios urbanos sin diferenciación de talla.
 */
export type ClothingSize = "XS" | "S" | "M" | "L" | "XL" | "XXL" | "UNICA";

/**
 * Motivos auditables de movimiento de inventario en `public.inventory_logs.reason`.
 */
export type InventoryLogReason =
  | "order_placed"
  | "order_cancelled"
  | "admin_restock"
  | "admin_adjustment"
  | "initial_seed";
