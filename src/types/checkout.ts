import type {
  CartSnapshot,
  CustomerOrderSummary,
  SessionUserSummary,
  UserAddress,
} from "@/types/account";
import type { PaymentMethod, ShippingZone } from "@/types/domain";

/**
 * Datos bancarios públicos mostrados al cliente para pagos por transferencia en Ecuador.
 */
export interface BankTransferAccountInfo {
  instructions: string;
  bankName: string;
  accountType: string;
  accountNumber: string;
  holderName: string;
  holderId: string;
}

/**
 * Contexto inicial del checkout cargado desde el servidor para el usuario autenticado.
 */
export interface CheckoutContextData {
  user: SessionUserSummary;
  cart: CartSnapshot;
  addresses: UserAddress[];
  shippingRatesCents: {
    manta: number;
    manabi: number;
    national: number;
  };
  freeShippingThresholdCents: number;
  taxRatePercent: number;
  pricesIncludeTax: boolean;
  payPhoneEnabled: boolean;
  bankTransferInfo: BankTransferAccountInfo;
  whatsappEnabled: boolean;
  whatsapp: string;
}

/**
 * Vista previa de totales calculados en servidor (incluyendo validación de cupón).
 */
export interface CheckoutPreviewResult {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxableBaseCents: number;
  taxCents: number;
  totalCents: number;
  appliedCouponCode: string | null;
  couponMessage: string | null;
}

/**
 * Payload de envío para crear la orden atómica desde `/checkout`.
 */
export interface PlaceOrderInput {
  shippingZone: ShippingZone;
  shippingAddress: {
    recipientName: string;
    recipientIdNumber: string;
    phone: string;
    province: string;
    city: string;
    streetAddress: string;
    reference: string;
    postalCode?: string | null;
  };
  paymentMethod: PaymentMethod;
  couponCode?: string | null;
  customerNotes?: string | null;
  saveAddressToBook?: boolean;
}

/**
 * Resultado retornado tras crear el pedido atómico en PostgreSQL.
 */
export interface PlaceOrderResult {
  orderId: string;
  orderNumber: string;
  paymentMethod: PaymentMethod;
  redirectUrl: string;
  payPhoneUrl: string | null;
}

/**
 * Datos completos de la página de confirmación `/checkout/confirmacion/[orderId]`.
 */
export interface OrderConfirmationData {
  order: CustomerOrderSummary;
  bankTransferInfo: BankTransferAccountInfo;
  whatsappEnabled: boolean;
  whatsapp: string;
  hasProofUploaded: boolean;
}
