"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { getCartSnapshotAction } from "@/actions/cart";
import {
  sendAdminNewOrderEmail,
  sendOrderConfirmationEmail,
} from "@/lib/email/resend";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import {
  isPayPhoneConfigured,
  preparePayPhonePayment,
} from "@/lib/payments/payphone";
import { createClient } from "@/lib/supabase/server";
import {
  calculateDiscountCents,
  calculateOrderTotals,
  formatUsdFromCents,
} from "@/lib/utils/currency";
import { extractZodFieldErrors } from "@/lib/validators/account";
import {
  checkoutPreviewSchema,
  placeOrderSchema,
  proofPathSchema,
} from "@/lib/validators/checkout";
import type {
  CustomerOrderItemSummary,
  CustomerOrderSummary,
  SessionUserSummary,
  UserAddress,
} from "@/types/account";
import type {
  BankTransferAccountInfo,
  CheckoutContextData,
  CheckoutPreviewResult,
  OrderConfirmationData,
  PlaceOrderResult,
} from "@/types/checkout";
import type { Database, Json } from "@/types/database.types";
import type {
  ActionErrorCode,
  ActionResult,
  DiscountType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
  UserRole,
} from "@/types/domain";

const DEFAULT_SHIPPING_RATES = {
  manta: 200,
  manabi: 400,
  national: 600,
  freeShippingThresholdCents: 6000,
};

const DEFAULT_TAX_CONFIG = {
  taxRatePercent: 0,
  pricesIncludeTax: true,
};

const DEFAULT_WHATSAPP = "";

const DEFAULT_BANK_TRANSFER_INFO: BankTransferAccountInfo = {
  instructions:
    "Realiza la transferencia por el total exacto del pedido y sube la captura o PDF del comprobante en el detalle de tu orden.",
  bankName: "Banco Pichincha",
  accountType: "Cuenta de Ahorros",
  accountNumber: "0000000000",
  holderName: "Brenki Ecuador",
  holderId: "1300000000001",
};

const uuidSchema = z.uuid({
  error: "El identificador del pedido no tiene un formato válido.",
});

const shippingRatesSettingSchema = z.object({
  manta: z.number().int().min(0).max(100_000_000).optional(),
  manabi: z.number().int().min(0).max(100_000_000).optional(),
  national: z.number().int().min(0).max(100_000_000).optional(),
  free_shipping_threshold_cents: z
    .number()
    .int()
    .min(0)
    .max(100_000_000)
    .optional(),
});

const taxConfigSettingSchema = z.object({
  tax_rate_percent: z.number().min(0).max(100).optional(),
  prices_include_tax: z.boolean().optional(),
});

const storeInfoSettingSchema = z.object({
  whatsapp_enabled: z.boolean().optional(),
  whatsapp: z.string().trim().max(25).optional(),
  order_email_notifications_enabled: z.boolean().optional(),
  order_notification_email: z.string().trim().max(160).optional(),
});

const bankAccountItemSchema = z.object({
  bank_name: z.string().trim().min(1),
  account_type: z.string().trim().min(1),
  account_number: z.string().trim().min(1),
  holder_name: z.string().trim().min(1),
  holder_id: z.string().trim().min(1),
  is_active: z.boolean().optional(),
});

const bankAccountsSettingSchema = z.object({
  instructions: z.string().trim().min(1).optional(),
  accounts: z.array(bankAccountItemSchema).optional(),
});

const discountTypeSchema = z.enum([
  "percentage",
  "fixed_cents",
  "free_shipping",
  "bundle_price",
]);

const orderStatusSchema = z.enum([
  "pending_payment",
  "awaiting_verification",
  "paid",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
]);

const paymentMethodSchema = z.enum(["payphone", "bank_transfer"]);

const paymentStatusSchema = z.enum([
  "pending",
  "in_review",
  "approved",
  "rejected",
  "refunded",
]);

const shippingZoneSchema = z.enum(["manta", "manabi", "national"]);

type AddressRow = Database["public"]["Tables"]["addresses"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];

/**
 * Extrae la configuración pública de tienda relevante para checkout desde `public.store_settings`.
 */
async function loadCheckoutStoreSettings(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{
  shippingRatesCents: { manta: number; manabi: number; national: number };
  freeShippingThresholdCents: number;
  taxRatePercent: number;
  pricesIncludeTax: boolean;
  bankTransferInfo: BankTransferAccountInfo;
  whatsappEnabled: boolean;
  whatsapp: string;
  orderEmailNotificationsEnabled: boolean;
  orderNotificationEmail: string;
}> {
  const { data: rows } = await supabase
    .from("store_settings")
    .select("key, value")
    .eq("is_public", true)
    .in("key", ["shipping_rates", "tax_config", "bank_accounts", "store_info"]);

  const settingsByKey = new Map<string, Json>(
    (rows ?? []).map((row) => [row.key, row.value]),
  );

  const parsedShipping = shippingRatesSettingSchema.safeParse(
    settingsByKey.get("shipping_rates"),
  );
  const shippingRatesCents = {
    manta: parsedShipping.success
      ? (parsedShipping.data.manta ?? DEFAULT_SHIPPING_RATES.manta)
      : DEFAULT_SHIPPING_RATES.manta,
    manabi: parsedShipping.success
      ? (parsedShipping.data.manabi ?? DEFAULT_SHIPPING_RATES.manabi)
      : DEFAULT_SHIPPING_RATES.manabi,
    national: parsedShipping.success
      ? (parsedShipping.data.national ?? DEFAULT_SHIPPING_RATES.national)
      : DEFAULT_SHIPPING_RATES.national,
  };
  const freeShippingThresholdCents = parsedShipping.success
    ? (parsedShipping.data.free_shipping_threshold_cents ??
      DEFAULT_SHIPPING_RATES.freeShippingThresholdCents)
    : DEFAULT_SHIPPING_RATES.freeShippingThresholdCents;

  const parsedTax = taxConfigSettingSchema.safeParse(
    settingsByKey.get("tax_config"),
  );
  const taxRatePercent = parsedTax.success
    ? (parsedTax.data.tax_rate_percent ?? DEFAULT_TAX_CONFIG.taxRatePercent)
    : DEFAULT_TAX_CONFIG.taxRatePercent;
  const pricesIncludeTax = parsedTax.success
    ? (parsedTax.data.prices_include_tax ?? DEFAULT_TAX_CONFIG.pricesIncludeTax)
    : DEFAULT_TAX_CONFIG.pricesIncludeTax;

  const parsedStoreInfo = storeInfoSettingSchema.safeParse(
    settingsByKey.get("store_info"),
  );
  const whatsapp = parsedStoreInfo.success
    ? (parsedStoreInfo.data.whatsapp ?? DEFAULT_WHATSAPP)
    : DEFAULT_WHATSAPP;
  const whatsappEnabledRaw = parsedStoreInfo.success
    ? (parsedStoreInfo.data.whatsapp_enabled ?? false)
    : false;
  const whatsappEnabled = Boolean(
    whatsappEnabledRaw && whatsapp.trim().length > 0,
  );
  const orderNotificationEmail = parsedStoreInfo.success
    ? (parsedStoreInfo.data.order_notification_email ?? "")
    : "";
  const orderEmailNotificationsEnabled = Boolean(
    parsedStoreInfo.success &&
      parsedStoreInfo.data.order_email_notifications_enabled &&
      orderNotificationEmail.trim().length > 0,
  );

  const parsedBank = bankAccountsSettingSchema.safeParse(
    settingsByKey.get("bank_accounts"),
  );
  let bankTransferInfo = DEFAULT_BANK_TRANSFER_INFO;
  if (parsedBank.success) {
    const activeAccount =
      parsedBank.data.accounts?.find((acc) => acc.is_active !== false) ??
      parsedBank.data.accounts?.[0];

    bankTransferInfo = {
      instructions:
        parsedBank.data.instructions ?? DEFAULT_BANK_TRANSFER_INFO.instructions,
      bankName: activeAccount?.bank_name ?? DEFAULT_BANK_TRANSFER_INFO.bankName,
      accountType:
        activeAccount?.account_type ?? DEFAULT_BANK_TRANSFER_INFO.accountType,
      accountNumber:
        activeAccount?.account_number ??
        DEFAULT_BANK_TRANSFER_INFO.accountNumber,
      holderName:
        activeAccount?.holder_name ?? DEFAULT_BANK_TRANSFER_INFO.holderName,
      holderId: activeAccount?.holder_id ?? DEFAULT_BANK_TRANSFER_INFO.holderId,
    };
  }

  return {
    shippingRatesCents,
    freeShippingThresholdCents,
    taxRatePercent,
    pricesIncludeTax,
    bankTransferInfo,
    whatsappEnabled,
    whatsapp,
    orderEmailNotificationsEnabled,
    orderNotificationEmail,
  };
}

/**
 * Transforma una fila de `public.addresses` al contrato `UserAddress`.
 */
function mapAddressRow(row: AddressRow): UserAddress {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    recipientName: row.recipient_name,
    recipientIdNumber: row.recipient_id_number ?? null,
    phone: row.phone,
    province: row.province,
    city: row.city,
    streetAddress: row.street_address,
    reference: row.reference,
    postalCode: row.postal_code,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Lee una cadena limpia desde un objeto JSONB soportando claves en `snake_case` y `camelCase`.
 */
function readJsonString(
  record: Record<string, Json | undefined>,
  keys: string[],
  fallback = "",
): string {
  for (const key of keys) {
    const candidate = record[key];
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return fallback;
}

/**
 * Mapea una fila de `public.orders` y sus líneas `public.order_items` al contrato `CustomerOrderSummary`.
 */
function mapOrderSummary(
  orderRow: OrderRow,
  itemRows: OrderItemRow[],
): CustomerOrderSummary {
  const parsedStatus = orderStatusSchema.safeParse(orderRow.status);
  const status: OrderStatus = parsedStatus.success
    ? parsedStatus.data
    : "pending_payment";

  const parsedMethod = paymentMethodSchema.safeParse(orderRow.payment_method);
  const paymentMethod: PaymentMethod = parsedMethod.success
    ? parsedMethod.data
    : "bank_transfer";

  const parsedPaymentStatus = paymentStatusSchema.safeParse(
    orderRow.payment_status,
  );
  const paymentStatus: PaymentStatus = parsedPaymentStatus.success
    ? parsedPaymentStatus.data
    : "pending";

  const parsedZone = shippingZoneSchema.safeParse(orderRow.shipping_zone);
  const shippingZone: ShippingZone = parsedZone.success
    ? parsedZone.data
    : "manta";

  const rawAddress =
    orderRow.shipping_address_snapshot &&
    typeof orderRow.shipping_address_snapshot === "object" &&
    !Array.isArray(orderRow.shipping_address_snapshot)
      ? (orderRow.shipping_address_snapshot as Record<string, Json | undefined>)
      : {};

  const postalCodeRaw = readJsonString(rawAddress, [
    "postal_code",
    "postalCode",
  ]);

  const items: CustomerOrderItemSummary[] = itemRows.map((itemRow) => {
    const rawVariant =
      itemRow.variant_snapshot &&
      typeof itemRow.variant_snapshot === "object" &&
      !Array.isArray(itemRow.variant_snapshot)
        ? (itemRow.variant_snapshot as Record<string, Json | undefined>)
        : {};

    const slugRaw = readJsonString(rawVariant, ["product_slug", "productSlug"]);

    return {
      id: itemRow.id,
      productId: itemRow.product_id,
      variantId: itemRow.variant_id,
      productName: itemRow.product_name_snapshot,
      sku: readJsonString(rawVariant, ["sku"], "SKU"),
      colorName: readJsonString(rawVariant, ["color_name", "colorName"], ""),
      colorHex: readJsonString(
        rawVariant,
        ["color_hex", "colorHex"],
        "#111111",
      ),
      size: readJsonString(rawVariant, ["size"], "UNICA"),
      productSlug: slugRaw.length > 0 ? slugRaw : null,
      unitPriceCents: itemRow.unit_price_cents,
      quantity: itemRow.quantity,
      lineTotalCents: itemRow.line_total_cents,
    };
  });

  return {
    id: orderRow.id,
    orderNumber: orderRow.order_number,
    status,
    paymentMethod,
    paymentStatus,
    subtotalCents: orderRow.subtotal_cents,
    discountCents: orderRow.discount_cents,
    shippingCents: orderRow.shipping_cents,
    taxCents: orderRow.tax_cents,
    totalCents: orderRow.total_cents,
    shippingZone,
    shippingCarrier: orderRow.shipping_carrier,
    trackingNumber: orderRow.tracking_number,
    customerNotes: orderRow.customer_notes,
    shippingAddress: {
      recipientName: readJsonString(
        rawAddress,
        ["recipient_name", "recipientName"],
        "Destinatario",
      ),
      phone: readJsonString(rawAddress, ["phone"]),
      province: readJsonString(rawAddress, ["province"]),
      city: readJsonString(rawAddress, ["city"]),
      streetAddress: readJsonString(rawAddress, [
        "street_address",
        "streetAddress",
      ]),
      reference: readJsonString(rawAddress, ["reference"]),
      postalCode: postalCodeRaw.length > 0 ? postalCodeRaw : null,
    },
    items,
    createdAt: orderRow.created_at,
    canCustomerCancel:
      status === "pending_payment" || status === "awaiting_verification",
  };
}

/**
 * Traduce códigos de error PostgreSQL emitidos por las RPCs atómicas de checkout
 * hacia mensajes amigables y seguros en español.
 */
function mapRpcError(error: { code?: string; message?: string }): {
  code: ActionErrorCode;
  message: string;
} {
  const pgCode = error.code ?? "";
  const rawMessage = (error.message ?? "").toLowerCase();

  if (pgCode === "28000") {
    return {
      code: "UNAUTHORIZED",
      message: "Tu sesión ha expirado. Inicia sesión nuevamente para continuar.",
    };
  }

  if (pgCode === "42501") {
    return {
      code: "FORBIDDEN",
      message: "No tienes permisos para realizar esta acción sobre el pedido.",
    };
  }

  if (pgCode === "P0002") {
    return {
      code: "NOT_FOUND",
      message: "No encontramos el pedido o producto solicitado.",
    };
  }

  if (rawMessage.includes("stock") || rawMessage.includes("agotad")) {
    return {
      code: "INSUFFICIENT_STOCK",
      message:
        "Uno o más artículos de tu bolsa ya no cuentan con stock suficiente. Revisa tu carrito antes de continuar.",
    };
  }

  if (rawMessage.includes("cupón") || rawMessage.includes("cupon")) {
    return {
      code: "VALIDATION_ERROR",
      message:
        "El cupón ingresado no es válido, expiró o no cumple el monto mínimo requerido.",
    };
  }

  if (pgCode === "22023" || pgCode === "P0001") {
    return {
      code: "VALIDATION_ERROR",
      message:
        error.message ||
        "Los datos enviados no cumplen las reglas del pedido.",
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message:
      "No pudimos procesar tu pedido en este momento. Inténtalo nuevamente en unos segundos.",
  };
}

/**
 * Obtiene el contexto inicial del checkout en servidor para el usuario autenticado:
 * perfil, carrito recalculado, libreta de direcciones, tarifas de envío, IVA y datos bancarios.
 */
export async function getCheckoutContextAction(): Promise<
  ActionResult<CheckoutContextData>
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El checkout no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para continuar con tu compra.",
        },
      };
    }

    const [profileResult, addressesResult, cartResult, storeSettings] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name, phone, id_number, role")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("addresses")
          .select("*")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: false }),
        getCartSnapshotAction(),
        loadCheckoutStoreSettings(supabase),
      ]);

    if (!cartResult.ok) {
      return cartResult;
    }

    const profileRow = profileResult.data;
    const role: UserRole = profileRow?.role === "admin" ? "admin" : "customer";
    const userSummary: SessionUserSummary = {
      id: user.id,
      email: profileRow?.email ?? user.email ?? "",
      fullName: profileRow?.full_name ?? null,
      phone: profileRow?.phone ?? null,
      idNumber: profileRow?.id_number ?? null,
      role,
    };

    const addresses = ((addressesResult.data ?? []) as AddressRow[]).map(
      mapAddressRow,
    );

    return {
      ok: true,
      data: {
        user: userSummary,
        cart: cartResult.data,
        addresses,
        shippingRatesCents: storeSettings.shippingRatesCents,
        freeShippingThresholdCents: storeSettings.freeShippingThresholdCents,
        taxRatePercent: storeSettings.taxRatePercent,
        pricesIncludeTax: storeSettings.pricesIncludeTax,
        payPhoneEnabled: isPayPhoneConfigured(),
        bankTransferInfo: storeSettings.bankTransferInfo,
        whatsappEnabled: storeSettings.whatsappEnabled,
        whatsapp: storeSettings.whatsapp,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos cargar la información del checkout. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Recalcula en el servidor el desglose de totales del checkout (subtotal real desde `cart_items`,
 * validación de cupón, tarifa de envío por zona y desglose de IVA en centavos USD).
 */
export async function previewCheckoutAction(
  input: unknown,
): Promise<ActionResult<CheckoutPreviewResult>> {
  const parsed = checkoutPreviewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los parámetros de cálculo del pedido no son válidos.",
        fieldErrors: extractZodFieldErrors(parsed.error.issues),
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El cálculo de checkout no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para calcular el total de tu pedido.",
        },
      };
    }

    const [cartResult, storeSettings] = await Promise.all([
      getCartSnapshotAction(),
      loadCheckoutStoreSettings(supabase),
    ]);

    if (!cartResult.ok) {
      return cartResult;
    }

    const subtotalCents = cartResult.data.subtotalCents;
    const baseShippingCents =
      subtotalCents >= storeSettings.freeShippingThresholdCents &&
      storeSettings.freeShippingThresholdCents > 0
        ? 0
        : storeSettings.shippingRatesCents[parsed.data.shippingZone];

    let shippingCents = baseShippingCents;
    let discountCents = 0;
    let appliedCouponCode: string | null = null;
    let couponMessage: string | null = null;

    const computeBundleDiscount = (
      appliesToProductId: string | null,
      bundleQuantity: number | null,
      bundlePriceCents: number,
    ): { discount: number; packs: number } => {
      if (!bundleQuantity || bundleQuantity < 2 || bundlePriceCents <= 0) {
        return { discount: 0, packs: 0 };
      }

      const eligibleItems = cartResult.data.items.filter(
        (item) =>
          item.isAvailable &&
          (appliesToProductId === null || item.productId === appliesToProductId),
      );
      const eligibleQty = eligibleItems.reduce(
        (acc, item) => acc + item.quantity,
        0,
      );
      const eligibleSubtotal = eligibleItems.reduce(
        (acc, item) => acc + item.lineTotalCents,
        0,
      );

      const packs = Math.floor(eligibleQty / bundleQuantity);
      if (packs < 1 || eligibleQty <= 0) {
        return { discount: 0, packs: 0 };
      }

      const normalPacksTotal = Math.round(
        packs * bundleQuantity * (eligibleSubtotal / eligibleQty),
      );
      const discount = Math.min(
        eligibleSubtotal,
        Math.max(0, normalPacksTotal - packs * bundlePriceCents),
      );
      return { discount, packs };
    };

    if (parsed.data.couponCode) {
      const { data: promo } = await supabase
        .from("promotions")
        .select(
          "id, name, code, discount_type, discount_value, bundle_quantity, applies_to_product_id, min_order_cents, max_uses, current_uses, per_user_limit, starts_at, ends_at, is_active",
        )
        .eq("code", parsed.data.couponCode)
        .eq("is_active", true)
        .maybeSingle();

      const nowMs = Date.now();
      if (!promo) {
        couponMessage = "El cupón ingresado no existe o ya no está activo.";
      } else if (promo.starts_at && Date.parse(promo.starts_at) > nowMs) {
        couponMessage = "Este cupón aún no se encuentra vigente.";
      } else if (promo.ends_at && Date.parse(promo.ends_at) < nowMs) {
        couponMessage = "Este cupón ha expirado.";
      } else if (
        promo.max_uses !== null &&
        promo.current_uses >= promo.max_uses
      ) {
        couponMessage = "Este cupón alcanzó el límite máximo de usos.";
      } else if (subtotalCents < promo.min_order_cents) {
        couponMessage = `Este cupón requiere un pedido mínimo de ${formatUsdFromCents(promo.min_order_cents)}.`;
      } else {
        const parsedDiscountType = discountTypeSchema.safeParse(
          promo.discount_type,
        );
        if (!parsedDiscountType.success) {
          couponMessage = "El cupón no tiene un tipo de descuento válido.";
        } else {
          const discountType: DiscountType = parsedDiscountType.data;

          if (discountType === "free_shipping") {
            appliedCouponCode = promo.code;
            shippingCents = 0;
            discountCents = 0;
            couponMessage = "Cupón aplicado: envío gratis en tu pedido.";
          } else if (discountType === "bundle_price") {
            const { discount, packs } = computeBundleDiscount(
              promo.applies_to_product_id,
              promo.bundle_quantity,
              promo.discount_value,
            );
            if (packs < 1) {
              couponMessage = `Agrega al menos ${promo.bundle_quantity ?? 2} unidades elegibles para activar este pack.`;
            } else {
              appliedCouponCode = promo.code;
              discountCents = discount;
              couponMessage = `Pack ${promo.name} aplicado (${packs} ${packs === 1 ? "pack" : "packs"}).`;
            }
          } else {
            appliedCouponCode = promo.code;
            discountCents = calculateDiscountCents(
              subtotalCents,
              discountType,
              promo.discount_value,
            );
            couponMessage = `Cupón ${promo.code} aplicado correctamente.`;
          }
        }
      }
    } else {
      // Sin cupón manual: evalúa promociones automáticas de pack (code IS NULL)
      const { data: autoBundles } = await supabase
        .from("promotions")
        .select(
          "id, name, discount_value, bundle_quantity, applies_to_product_id, min_order_cents, max_uses, current_uses, starts_at, ends_at",
        )
        .eq("is_active", true)
        .is("code", null)
        .eq("discount_type", "bundle_price");

      const nowMs = Date.now();
      let bestBundleMessage: string | null = null;

      for (const bundle of autoBundles ?? []) {
        if (bundle.starts_at && Date.parse(bundle.starts_at) > nowMs) continue;
        if (bundle.ends_at && Date.parse(bundle.ends_at) < nowMs) continue;
        if (
          bundle.max_uses !== null &&
          bundle.current_uses >= bundle.max_uses
        ) {
          continue;
        }
        if (subtotalCents < bundle.min_order_cents) continue;

        const { discount, packs } = computeBundleDiscount(
          bundle.applies_to_product_id,
          bundle.bundle_quantity,
          bundle.discount_value,
        );
        if (packs >= 1 && discount > discountCents) {
          discountCents = discount;
          bestBundleMessage = `Promo automática aplicada: ${bundle.name} (${packs} ${packs === 1 ? "pack" : "packs"}).`;
        }
      }

      if (bestBundleMessage) {
        couponMessage = bestBundleMessage;
      }
    }

    const totals = calculateOrderTotals({
      subtotalCents,
      discountCents,
      shippingCents,
      taxRatePercent: storeSettings.taxRatePercent,
      pricesIncludeTax: storeSettings.pricesIncludeTax,
    });

    return {
      ok: true,
      data: {
        subtotalCents: totals.subtotalCents,
        discountCents: totals.discountCents,
        shippingCents: totals.shippingCents,
        taxableBaseCents: totals.taxableBaseCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        appliedCouponCode,
        couponMessage,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos calcular el resumen de tu pedido en este momento.",
      },
    };
  }
}

/**
 * Crea un pedido atómico en PostgreSQL leyendo exclusivamente los artículos reales
 * de `public.cart_items` del usuario autenticado (nunca confía en montos del navegador).
 */
export async function placeOrderAction(
  input: unknown,
): Promise<ActionResult<PlaceOrderResult>> {
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los datos de envío y pago antes de confirmar tu pedido.",
        fieldErrors: extractZodFieldErrors(parsed.error.issues),
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "La creación de pedidos no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para confirmar tu pedido.",
        },
      };
    }

    const cartResult = await getCartSnapshotAction();
    if (!cartResult.ok) {
      return cartResult;
    }

    const availableItems = cartResult.data.items.filter(
      (item) => item.isAvailable && item.quantity > 0,
    );

    if (availableItems.length === 0) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message:
            "Tu bolsa no contiene prendas disponibles para procesar el pedido.",
        },
      };
    }

    const {
      shippingZone,
      shippingAddress,
      paymentMethod,
      couponCode,
      customerNotes,
      saveAddressToBook,
    } = parsed.data;

    // Guarda opcionalmente la dirección en la libreta del cliente sin bloquear el pedido si falla.
    if (saveAddressToBook) {
      const { count } = await supabase
        .from("addresses")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);

      if ((count ?? 0) < 15) {
        await supabase.from("addresses").insert({
          user_id: user.id,
          label: `${shippingAddress.city} (Checkout)`,
          recipient_name: shippingAddress.recipientName,
          recipient_id_number: shippingAddress.recipientIdNumber,
          phone: shippingAddress.phone,
          province: shippingAddress.province,
          city: shippingAddress.city,
          street_address: shippingAddress.streetAddress,
          reference: shippingAddress.reference,
          postal_code: shippingAddress.postalCode ?? null,
          is_default: (count ?? 0) === 0,
        });
      }
    }

    // Construye los parámetros exclusivamente desde el carrito verificado en BD.
    const rpcItems: Json = availableItems.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
    }));

    const rpcShippingAddress: Json = {
      recipient_name: shippingAddress.recipientName,
      recipient_id_number: shippingAddress.recipientIdNumber,
      phone: shippingAddress.phone,
      province: shippingAddress.province,
      city: shippingAddress.city,
      street_address: shippingAddress.streetAddress,
      reference: shippingAddress.reference,
      postal_code: shippingAddress.postalCode ?? null,
    };

    const { data: orderId, error: rpcError } = await supabase.rpc(
      "create_order_atomic",
      {
        p_items: rpcItems,
        p_shipping_zone: shippingZone,
        p_shipping_address: rpcShippingAddress,
        p_payment_method: paymentMethod,
        p_coupon_code: couponCode ?? undefined,
        p_customer_notes: customerNotes ?? undefined,
      },
    );

    if (rpcError || !orderId) {
      const mapped = mapRpcError(rpcError ?? {});
      return {
        ok: false,
        error: mapped,
      };
    }

    const { data: createdOrder, error: orderFetchError } = await supabase
      .from("orders")
      .select("id, order_number, total_cents, tax_cents")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .single();

    if (orderFetchError || !createdOrder) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "Tu pedido fue registrado, pero no pudimos cargar su confirmación. Revisa la sección Mis Pedidos.",
        },
      };
    }

    // Dispara el correo de confirmación al cliente en segundo plano sin bloquear la respuesta.
    const customerEmail = user.email?.trim() ?? "";
    if (customerEmail.length > 0) {
      void sendOrderConfirmationEmail({
        to: customerEmail,
        customerName: shippingAddress.recipientName,
        orderNumber: createdOrder.order_number,
        totalCents: createdOrder.total_cents,
        paymentMethod,
      });
    }

    // Si el administrador activó las alertas de nuevos pedidos, envía resumen operativo al correo configurado.
    const storeSettingsForAlert = await loadCheckoutStoreSettings(supabase);
    if (
      storeSettingsForAlert.orderEmailNotificationsEnabled &&
      storeSettingsForAlert.orderNotificationEmail
    ) {
      const { NEXT_PUBLIC_APP_URL } = getPublicEnv();
      const baseUrl = NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");

      void sendAdminNewOrderEmail({
        to: storeSettingsForAlert.orderNotificationEmail,
        orderNumber: createdOrder.order_number,
        totalCents: createdOrder.total_cents,
        paymentMethod,
        customerEmail,
        shippingAddress: {
          recipientName: shippingAddress.recipientName,
          recipientIdNumber: shippingAddress.recipientIdNumber,
          phone: shippingAddress.phone,
          province: shippingAddress.province,
          city: shippingAddress.city,
          streetAddress: shippingAddress.streetAddress,
          reference: shippingAddress.reference,
        },
        items: availableItems.map((item) => ({
          productName: item.productName,
          colorName: item.colorName,
          size: item.size,
          quantity: item.quantity,
          lineTotalCents: item.lineTotalCents,
        })),
        adminOrdersUrl: `${baseUrl}/admin/pedidos`,
      });
    }

    // Revalida caché de catálogo (stock actualizado), carrito y listado de pedidos.
    revalidateTag("catalog", "max");
    revalidatePath("/carrito");
    revalidatePath("/cuenta/pedidos");

    const redirectUrl = `/checkout/confirmacion/${createdOrder.id}`;
    let payPhoneUrl: string | null = null;

    if (paymentMethod === "payphone" && isPayPhoneConfigured()) {
      const { NEXT_PUBLIC_APP_URL } = getPublicEnv();
      const baseUrl = NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");

      const prepared = await preparePayPhonePayment({
        amountCents: createdOrder.total_cents,
        taxCents: createdOrder.tax_cents,
        clientTransactionId: createdOrder.order_number,
        responseUrl: `${baseUrl}/checkout/payphone/retorno?orderId=${encodeURIComponent(createdOrder.id)}`,
        cancellationUrl: `${baseUrl}${redirectUrl}?cancelled=1`,
      });

      if (prepared.ok) {
        payPhoneUrl = prepared.payWithCard;
      }
    }

    return {
      ok: true,
      data: {
        orderId: createdOrder.id,
        orderNumber: createdOrder.order_number,
        paymentMethod,
        redirectUrl,
        payPhoneUrl,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente inesperado al confirmar tu pedido. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Adjunta la ruta privada del comprobante de transferencia bancaria a un pedido del cliente
 * invocando la RPC segura `submit_bank_transfer_proof` (sin abrir UPDATE directo sobre `orders`).
 */
export async function submitBankTransferProofAction(input: {
  orderId: string;
  proofPath: string;
}): Promise<ActionResult<null>> {
  const parsedOrderId = uuidSchema.safeParse(input?.orderId);
  if (!parsedOrderId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del pedido no es válido.",
      },
    };
  }

  const parsedPath = proofPathSchema.safeParse(input?.proofPath);
  if (!parsedPath.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsedPath.error.issues[0]?.message ??
          "La ruta del comprobante bancario no es válida.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El envío de comprobantes no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para subir tu comprobante de pago.",
        },
      };
    }

    const { error: rpcError } = await supabase.rpc(
      "submit_bank_transfer_proof" as never,
      {
        p_order_id: parsedOrderId.data,
        p_proof_path: parsedPath.data,
      } as never,
    );

    if (rpcError) {
      return {
        ok: false,
        error: mapRpcError(rpcError),
      };
    }

    revalidatePath(`/checkout/confirmacion/${parsedOrderId.data}`);
    revalidatePath("/cuenta/pedidos");

    return {
      ok: true,
      data: null,
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos registrar tu comprobante bancario en este momento. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Obtiene el detalle completo de confirmación de un pedido perteneciente al usuario autenticado,
 * junto con los datos bancarios oficiales y el número de WhatsApp de soporte de Brenki.
 */
export async function getOrderConfirmationAction(
  orderId: string,
): Promise<ActionResult<OrderConfirmationData>> {
  const parsedOrderId = uuidSchema.safeParse(orderId);
  if (!parsedOrderId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del pedido no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "La consulta de pedidos no está disponible en este entorno.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Debes iniciar sesión para ver la confirmación de tu pedido.",
        },
      };
    }

    const [orderResult, itemsResult, storeSettings] = await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .eq("id", parsedOrderId.data)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("order_items")
        .select("*")
        .eq("order_id", parsedOrderId.data)
        .order("created_at", { ascending: true }),
      loadCheckoutStoreSettings(supabase),
    ]);

    if (orderResult.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos consultar el detalle de tu pedido.",
        },
      };
    }

    if (!orderResult.data) {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "No encontramos el pedido solicitado en tu cuenta.",
        },
      };
    }

    const orderRow = orderResult.data as OrderRow;
    const itemRows = (itemsResult.data ?? []) as OrderItemRow[];

    return {
      ok: true,
      data: {
        order: mapOrderSummary(orderRow, itemRows),
        bankTransferInfo: storeSettings.bankTransferInfo,
        whatsappEnabled: storeSettings.whatsappEnabled,
        whatsapp: storeSettings.whatsapp,
        hasProofUploaded: Boolean(orderRow.payment_proof_path),
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al cargar la confirmación de tu pedido.",
      },
    };
  }
}
