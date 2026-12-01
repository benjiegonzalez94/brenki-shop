import type {
  ClothingSize,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
  UserRole,
} from "@/types/domain";

/**
 * Lista oficial de las 24 provincias del Ecuador para formularios de entrega.
 */
export const ECUADOR_PROVINCES = [
  "Manabí",
  "Azuay",
  "Bolívar",
  "Cañar",
  "Carchi",
  "Chimborazo",
  "Cotopaxi",
  "El Oro",
  "Esmeraldas",
  "Galápagos",
  "Guayas",
  "Imbabura",
  "Loja",
  "Los Ríos",
  "Morona Santiago",
  "Napo",
  "Orellana",
  "Pastaza",
  "Pichincha",
  "Santa Elena",
  "Santo Domingo de los Tsáchilas",
  "Sucumbíos",
  "Tungurahua",
  "Zamora Chinchipe",
] as const;

export type EcuadorProvince = (typeof ECUADOR_PROVINCES)[number];

/**
 * Resumen ligero de sesión autenticado usado en encabezado y cliente.
 */
export interface SessionUserSummary {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  idNumber: string | null;
  role: UserRole;
}

/**
 * Dirección guardada en la libreta de entregas del cliente (`public.addresses`).
 */
export interface UserAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  recipientIdNumber: string | null;
  phone: string;
  province: string;
  city: string;
  streetAddress: string;
  reference: string;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Entrada de formulario para crear o actualizar una dirección de entrega.
 */
export interface AddressInput {
  id?: string;
  label: string;
  recipientName: string;
  recipientIdNumber: string;
  phone: string;
  province: string;
  city: string;
  streetAddress: string;
  reference: string;
  postalCode?: string | null;
  isDefault?: boolean;
}

/**
 * Entrada para actualizar datos personales del perfil en `/cuenta`.
 */
export interface ProfileUpdateInput {
  fullName: string;
  phone?: string | null;
  idNumber?: string | null;
}

/**
 * Línea mínima persistida en `localStorage` cuando el comprador aún no inicia sesión.
 */
export interface GuestCartItemInput {
  variantId: string;
  quantity: number;
}

/**
 * Línea enriquecida del carrito con precios, imagen y disponibilidad verificados en servidor.
 */
export interface CartItemDetail {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  brandName: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stockQuantity: number;
  lowStockThreshold: number;
  imageUrl: string;
  imageAlt: string;
  isAvailable: boolean;
}

/**
 * Estado consolidado del carrito devuelto por las Server Actions de bolsa.
 */
export interface CartSnapshot {
  items: CartItemDetail[];
  subtotalCents: number;
  autoDiscountCents?: number;
  autoPromoLabel?: string | null;
  totalQuantity: number;
  freeShippingThresholdCents: number;
  remainingForFreeShippingCents: number;
}

/**
 * Línea histórica de producto dentro del resumen de un pedido del cliente.
 */
export interface CustomerOrderItemSummary {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  productSlug: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

/**
 * Pedido completo del cliente mostrado en `/cuenta/pedidos`.
 */
export interface CustomerOrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  shippingZone: ShippingZone;
  shippingCarrier: string | null;
  trackingNumber: string | null;
  customerNotes: string | null;
  shippingAddress: {
    recipientName: string;
    phone: string;
    province: string;
    city: string;
    streetAddress: string;
    reference: string;
    postalCode?: string | null;
  };
  items: CustomerOrderItemSummary[];
  createdAt: string;
  canCustomerCancel: boolean;
}
