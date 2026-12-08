import type {
  ClothingSize,
  DiscountType,
  InventoryLogReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
} from "@/types/domain";

/**
 * Métricas ejecutivas mostradas en el Dashboard principal `/admin`.
 */
export interface AdminDashboardMetrics {
  paidRevenueCents: number;
  pendingOrdersCount: number;
  totalOrdersCount: number;
  activeProductsCount: number;
  totalStockUnits: number;
  lowStockVariantsCount: number;
  lowStockAlerts: Array<{
    variantId: string;
    productName: string;
    sku: string;
    colorName: string;
    colorHex: string;
    size: string;
    stockQuantity: number;
    lowStockThreshold: number;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    totalCents: number;
    createdAt: string;
  }>;
}

/**
 * Marca gestionable desde administración.
 */
export interface AdminBrandItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
}

/**
 * Categoría gestionable desde administración.
 */
export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

/**
 * Variante completa para administración de catálogo y stock rápido.
 */
export interface AdminVariantItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  stockQuantity: number;
  lowStockThreshold: number;
  priceOverrideCents: number | null;
  isActive: boolean;
}

/**
 * Imagen de producto gestionable en `/admin/productos`.
 */
export interface AdminProductImageItem {
  id: string;
  productId: string;
  colorName: string | null;
  storagePath: string;
  resolvedUrl: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

/**
 * Producto completo con variantes e imágenes para el CRUD administrativo.
 */
export interface AdminProductItem {
  id: string;
  brandId: string;
  brandName: string;
  categoryId: string;
  categoryName: string;
  name: string;
  slug: string;
  description: string | null;
  composition: string | null;
  basePriceCents: number;
  compareAtPriceCents: number | null;
  isFeatured: boolean;
  isActive: boolean;
  totalStock: number;
  variants: AdminVariantItem[];
  images: AdminProductImageItem[];
  createdAt: string;
}

/**
 * Movimiento registrado en `public.inventory_logs`.
 */
export interface AdminInventoryLogItem {
  id: string;
  variantId: string;
  sku: string;
  productName: string;
  colorName: string;
  size: string;
  delta: number;
  stockAfter: number;
  reason: InventoryLogReason;
  notes: string | null;
  createdAt: string;
}

/**
 * Promoción o cupón gestionable desde `/admin/promociones`.
 */
export interface AdminPromotionItem {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  bundleQuantity: number | null;
  appliesToProductId: string | null;
  minOrderCents: number;
  maxUses: number | null;
  currentUses: number;
  perUserLimit: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  createdAt: string;
}

/**
 * Pedido completo visto desde `/admin/pedidos`.
 */
export interface AdminOrderItem {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  paymentProofPath: string | null;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  shippingZone: ShippingZone;
  shippingCarrier: string | null;
  trackingNumber: string | null;
  customerNotes: string | null;
  adminNotes: string | null;
  shippingAddress: {
    recipientName: string;
    recipientIdNumber: string;
    phone: string;
    province: string;
    city: string;
    streetAddress: string;
    reference: string;
  };
  items: Array<{
    id: string;
    productName: string;
    sku: string;
    colorName: string;
    size: string;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
  }>;
  createdAt: string;
}

/**
 * Parámetros editables desde `/admin/configuracion`.
 */
export interface AdminStoreSettingsBundle {
  announcementEnabled: boolean;
  announcementText: string;
  whatsappEnabled: boolean;
  whatsapp: string;
  contactEmail: string;
  orderEmailNotificationsEnabled: boolean;
  orderNotificationEmail: string;
  instagram: string;
  shippingMantaCents: number;
  shippingManabiCents: number;
  shippingNationalCents: number;
  freeShippingThresholdCents: number;
  taxRatePercent: number;
  pricesIncludeTax: boolean;
  bankInstructions: string;
  bankName: string;
  bankAccountType: string;
  bankAccountNumber: string;
  bankHolderName: string;
  bankHolderId: string;
}
