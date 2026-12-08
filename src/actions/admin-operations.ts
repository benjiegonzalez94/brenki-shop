"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/supabase/admin-guard";
import {
  adminOrderUpdateSchema,
  adminPromotionSchema,
  adminStoreSettingsSchema,
} from "@/lib/validators/admin";
import type {
  AdminOrderItem,
  AdminPromotionItem,
  AdminStoreSettingsBundle,
} from "@/types/admin";
import type { Json } from "@/types/database.types";
import type {
  ActionResult,
  DiscountType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
} from "@/types/domain";

const uuidSchema = z.string().uuid("El identificador proporcionado no es válido.");

/**
 * Helper seguro para leer un registro JSON como diccionario tipado.
 */
function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

/**
 * Extrae un string desde un diccionario JSON con valor de respaldo.
 */
function readString(
  obj: Record<string, unknown>,
  keys: string[],
  fallback = "",
): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string") {
      return val;
    }
  }
  return fallback;
}

/**
 * Extrae un número finito desde un diccionario JSON con valor de respaldo.
 */
function readNumber(
  obj: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

/**
 * Extrae un booleano desde un diccionario JSON con valor de respaldo.
 */
function readBoolean(
  obj: Record<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  const val = obj[key];
  return typeof val === "boolean" ? val : fallback;
}

/**
 * Revalida la caché pública y las rutas administrativas de operaciones.
 */
function revalidateOperations(): void {
  revalidateTag("catalog", "max");
  revalidatePath("/");
  revalidatePath("/tienda");
  revalidatePath("/checkout");
  revalidatePath("/admin");
  revalidatePath("/admin/promociones");
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/configuracion");
}

/**
 * Obtiene todas las promociones y cupones ordenados del más reciente al más antiguo.
 */
export async function getAdminPromotionsAction(): Promise<
  ActionResult<AdminPromotionItem[]>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { data, error } = await guard.data.supabase
    .from("promotions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudieron cargar las promociones.",
      },
    };
  }

  const items: AdminPromotionItem[] = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    code: p.code,
    description: p.description,
    discountType: p.discount_type as DiscountType,
    discountValue: p.discount_value,
    bundleQuantity: p.bundle_quantity ?? null,
    appliesToProductId: p.applies_to_product_id ?? null,
    minOrderCents: p.min_order_cents,
    maxUses: p.max_uses,
    currentUses: p.current_uses,
    perUserLimit: p.per_user_limit,
    startsAt: p.starts_at,
    endsAt: p.ends_at,
    isActive: p.is_active,
    createdAt: p.created_at,
  }));

  return { ok: true, data: items };
}

/**
 * Crea o actualiza una promoción o cupón en `public.promotions`.
 */
export async function saveAdminPromotionAction(
  input: unknown,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminPromotionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de la promoción no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const payload = {
    name: data.name,
    code: data.code ?? null,
    description: data.description || null,
    discount_type: data.discountType,
    discount_value:
      data.discountType === "free_shipping" ? 0 : data.discountValue,
    bundle_quantity:
      data.discountType === "bundle_price" ? (data.bundleQuantity ?? null) : null,
    applies_to_product_id: data.appliesToProductId ?? null,
    min_order_cents: data.minOrderCents,
    max_uses: data.maxUses ?? null,
    per_user_limit: data.perUserLimit,
    starts_at: data.startsAt ?? null,
    ends_at: data.endsAt ?? null,
    is_active: data.isActive,
  };

  const query = data.id
    ? guard.data.supabase.from("promotions").update(payload).eq("id", data.id)
    : guard.data.supabase.from("promotions").insert(payload);

  const { error } = await query;

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Ya existe otra promoción con ese código de cupón.",
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo guardar la promoción.",
      },
    };
  }

  revalidateOperations();
  return { ok: true, data: null };
}

/**
 * Activa o desactiva rápidamente una promoción o cupón.
 */
export async function togglePromotionActiveAction(
  promotionId: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  if (!uuidSchema.safeParse(promotionId).success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador de la promoción no es válido.",
      },
    };
  }

  const { error } = await guard.data.supabase
    .from("promotions")
    .update({ is_active: Boolean(isActive) })
    .eq("id", promotionId);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo cambiar el estado de la promoción.",
      },
    };
  }

  revalidateOperations();
  return { ok: true, data: null };
}

/**
 * Elimina una promoción de `public.promotions`.
 */
export async function deleteAdminPromotionAction(
  promotionId: string,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  if (!uuidSchema.safeParse(promotionId).success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador de la promoción no es válido.",
      },
    };
  }

  const { error } = await guard.data.supabase
    .from("promotions")
    .delete()
    .eq("id", promotionId);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo eliminar la promoción.",
      },
    };
  }

  revalidateOperations();
  return { ok: true, data: null };
}

/**
 * Obtiene todos los pedidos con sus ítems y datos de cliente para `/admin/pedidos`.
 */
export async function getAdminOrdersAction(): Promise<
  ActionResult<AdminOrderItem[]>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { supabase } = guard.data;

  try {
    const [ordersRes, itemsRes, profilesRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("order_items")
        .select("*")
        .order("created_at", { ascending: true }),
      supabase.from("profiles").select("id, email, full_name, phone"),
    ]);

    if (ordersRes.error || itemsRes.error || profilesRes.error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No se pudieron cargar los pedidos.",
        },
      };
    }

    const profileById = new Map(
      (profilesRes.data ?? []).map((p) => [p.id, p]),
    );

    const itemsByOrderId = new Map<string, AdminOrderItem["items"]>();
    for (const item of itemsRes.data ?? []) {
      const snapshot = asRecord(item.variant_snapshot);
      const list = itemsByOrderId.get(item.order_id) ?? [];
      list.push({
        id: item.id,
        productName: item.product_name_snapshot,
        sku: readString(snapshot, ["sku"], "N/A"),
        colorName: readString(snapshot, ["colorName", "color_name"], "-"),
        size: readString(snapshot, ["size"], "-"),
        unitPriceCents: item.unit_price_cents,
        quantity: item.quantity,
        lineTotalCents: item.line_total_cents,
      });
      itemsByOrderId.set(item.order_id, list);
    }

    const orders: AdminOrderItem[] = (ordersRes.data ?? []).map((order) => {
      const profile = profileById.get(order.user_id);
      const addr = asRecord(order.shipping_address_snapshot);
      const recipientName = readString(
        addr,
        ["recipientName", "recipient_name"],
        profile?.full_name ?? "Cliente Brenki",
      );

      return {
        id: order.id,
        orderNumber: order.order_number,
        userId: order.user_id,
        customerEmail: profile?.email ?? "",
        customerName: profile?.full_name ?? recipientName,
        customerPhone: profile?.phone ?? (readString(addr, ["phone"]) || null),
        status: order.status as OrderStatus,
        paymentMethod: order.payment_method as PaymentMethod,
        paymentStatus: order.payment_status as PaymentStatus,
        paymentReference: order.payment_reference,
        paymentProofPath: order.payment_proof_path,
        subtotalCents: order.subtotal_cents,
        discountCents: order.discount_cents,
        shippingCents: order.shipping_cents,
        taxCents: order.tax_cents,
        totalCents: order.total_cents,
        shippingZone: order.shipping_zone as ShippingZone,
        shippingCarrier: order.shipping_carrier,
        trackingNumber: order.tracking_number,
        customerNotes: order.customer_notes,
        adminNotes: order.admin_notes,
        shippingAddress: {
          recipientName,
          recipientIdNumber: readString(addr, [
            "recipientIdNumber",
            "recipient_id_number",
          ]),
          phone: readString(addr, ["phone"]),
          province: readString(addr, ["province"]),
          city: readString(addr, ["city"]),
          streetAddress: readString(addr, ["streetAddress", "street_address"]),
          reference: readString(addr, ["reference"]),
        },
        items: itemsByOrderId.get(order.id) ?? [],
        createdAt: order.created_at,
      };
    });

    return { ok: true, data: orders };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un error inesperado al consultar los pedidos.",
      },
    };
  }
}

/**
 * Actualiza el estado operativo, pago, transportadora, guía y notas internas de un pedido.
 */
export async function updateAdminOrderAction(
  input: unknown,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminOrderUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los datos de actualización del pedido no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const { error } = await guard.data.supabase
    .from("orders")
    .update({
      status: data.status,
      payment_status: data.paymentStatus,
      shipping_carrier: data.shippingCarrier || null,
      tracking_number: data.trackingNumber || null,
      admin_notes: data.adminNotes || null,
    })
    .eq("id", data.orderId);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo actualizar el pedido.",
      },
    };
  }

  revalidateOperations();
  return { ok: true, data: null };
}

/**
 * Cancela un pedido de forma atómica y restaura el stock mediante el RPC `cancel_order_and_restore_stock`.
 */
export async function cancelAdminOrderAction(
  orderId: string,
  reason: string,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  if (!uuidSchema.safeParse(orderId).success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador del pedido no es válido.",
      },
    };
  }

  const cleanedReason = reason.trim();
  if (cleanedReason.length < 3 || cleanedReason.length > 300) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Ingresa un motivo de cancelación de entre 3 y 300 caracteres.",
      },
    };
  }

  const { error } = await guard.data.supabase.rpc(
    "cancel_order_and_restore_stock",
    {
      p_order_id: orderId,
      p_reason: cleanedReason,
    },
  );

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No se pudo cancelar el pedido. Verifica que no haya sido cancelado previamente.",
      },
    };
  }

  revalidateOperations();
  revalidatePath("/admin/inventario");
  return { ok: true, data: null };
}

/**
 * Genera una URL firmada temporal (60 segundos) para revisar un comprobante de transferencia
 * almacenado en el bucket privado `payment-proofs`.
 */
export async function getPaymentProofSignedUrlAction(
  proofPath: string,
): Promise<ActionResult<{ signedUrl: string }>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const cleanedPath = proofPath.trim().replace(/^\/+/, "");
  if (
    cleanedPath.length === 0 ||
    cleanedPath.includes("..") ||
    cleanedPath.includes("\\")
  ) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "La ruta del comprobante de pago no es válida.",
      },
    };
  }

  const { data, error } = await guard.data.supabase.storage
    .from("payment-proofs")
    .createSignedUrl(cleanedPath, 60);

  if (error || !data?.signedUrl) {
    return {
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "No se pudo generar el enlace seguro para el comprobante.",
      },
    };
  }

  return {
    ok: true,
    data: { signedUrl: data.signedUrl },
  };
}

/**
 * Obtiene la configuración global de la tienda desde `public.store_settings`.
 */
export async function getAdminStoreSettingsAction(): Promise<
  ActionResult<AdminStoreSettingsBundle>
> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const { data, error } = await guard.data.supabase
    .from("store_settings")
    .select("key, value")
    .in("key", ["store_info", "shipping_rates", "tax_config", "bank_accounts"]);

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo cargar la configuración de la tienda.",
      },
    };
  }

  const byKey = new Map((data ?? []).map((row) => [row.key, asRecord(row.value)]));
  const storeInfo = byKey.get("store_info") ?? {};
  const announcementBar = asRecord(storeInfo.announcement_bar);
  const shippingRates = byKey.get("shipping_rates") ?? {};
  const taxConfig = byKey.get("tax_config") ?? {};
  const bankAccounts = byKey.get("bank_accounts") ?? {};

  const accountsList = Array.isArray(bankAccounts.accounts)
    ? bankAccounts.accounts
    : [];
  const primaryAccount = asRecord(accountsList[0]);

  return {
    ok: true,
    data: {
      announcementEnabled: readBoolean(announcementBar, "enabled", true),
      announcementText: readString(
        announcementBar,
        ["text"],
        "Envíos desde Manta a todo el Ecuador · Envío gratis desde $60.00",
      ),
      whatsappEnabled: readBoolean(storeInfo, "whatsapp_enabled", false),
      whatsapp: readString(storeInfo, ["whatsapp"], ""),
      contactEmail: readString(storeInfo, ["contact_email"], ""),
      orderEmailNotificationsEnabled: readBoolean(
        storeInfo,
        "order_email_notifications_enabled",
        false,
      ),
      orderNotificationEmail: readString(
        storeInfo,
        ["order_notification_email"],
        "",
      ),
      instagram: readString(storeInfo, ["instagram"], "@brenki.ec"),
      shippingMantaCents: readNumber(shippingRates, "manta", 200),
      shippingManabiCents: readNumber(shippingRates, "manabi", 400),
      shippingNationalCents: readNumber(shippingRates, "national", 600),
      freeShippingThresholdCents: readNumber(
        shippingRates,
        "free_shipping_threshold_cents",
        6000,
      ),
      taxRatePercent: readNumber(taxConfig, "tax_rate_percent", 0),
      pricesIncludeTax: readBoolean(taxConfig, "prices_include_tax", true),
      bankInstructions: readString(
        bankAccounts,
        ["instructions"],
        "Realiza la transferencia por el total exacto del pedido y sube tu comprobante.",
      ),
      bankName: readString(primaryAccount, ["bank_name"], "Banco Pichincha"),
      bankAccountType: readString(
        primaryAccount,
        ["account_type"],
        "Cuenta de Ahorros",
      ),
      bankAccountNumber: readString(
        primaryAccount,
        ["account_number"],
        "0000000000",
      ),
      bankHolderName: readString(
        primaryAccount,
        ["holder_name"],
        "Brenki Ecuador",
      ),
      bankHolderId: readString(
        primaryAccount,
        ["holder_id"],
        "1300000000001",
      ),
    },
  };
}

/**
 * Actualiza `store_info`, `shipping_rates`, `tax_config` y `bank_accounts` en `public.store_settings`
 * preservando metadatos complementarios existentes y revalidando la caché pública `"catalog"`.
 */
export async function saveAdminStoreSettingsAction(
  input: unknown,
): Promise<ActionResult<null>> {
  const guard = await requireAdmin();
  if (!guard.ok) return guard;

  const parsed = adminStoreSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Los parámetros de configuración no son válidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const data = parsed.data;
  const { supabase } = guard.data;

  // Leemos valores actuales para preservar metadatos no editables en este formulario.
  const { data: currentRows } = await supabase
    .from("store_settings")
    .select("key, value")
    .in("key", ["store_info", "shipping_rates", "tax_config", "bank_accounts"]);

  const currentByKey = new Map(
    (currentRows ?? []).map((row) => [row.key, asRecord(row.value)]),
  );

  const prevStoreInfo = currentByKey.get("store_info") ?? {};
  const prevShippingRates = currentByKey.get("shipping_rates") ?? {};
  const prevTaxConfig = currentByKey.get("tax_config") ?? {};
  const prevBankAccounts = currentByKey.get("bank_accounts") ?? {};
  const prevPrimaryAccount = asRecord(
    Array.isArray(prevBankAccounts.accounts) ? prevBankAccounts.accounts[0] : {},
  );

  const normalizedWhatsappDigits = data.whatsapp.replace(/\D/g, "");
  const whatsappInternational =
    normalizedWhatsappDigits.length === 0
      ? ""
      : normalizedWhatsappDigits.startsWith("593")
        ? `+${normalizedWhatsappDigits}`
        : normalizedWhatsappDigits.startsWith("0")
          ? `+593${normalizedWhatsappDigits.slice(1)}`
          : `+593${normalizedWhatsappDigits}`;

  const instagramHandle = data.instagram.replace(/^@/, "");

  const updates: Array<{ key: string; value: Json; is_public: boolean }> = [
    {
      key: "store_info",
      is_public: true,
      value: {
        ...prevStoreInfo,
        name: readString(prevStoreInfo, ["name"], "Brenki"),
        city: readString(prevStoreInfo, ["city"], "Manta, Manabí, Ecuador"),
        country: readString(prevStoreInfo, ["country"], "Ecuador"),
        currency: readString(prevStoreInfo, ["currency"], "USD"),
        whatsapp_enabled: data.whatsappEnabled,
        whatsapp: data.whatsapp,
        whatsapp_international: whatsappInternational,
        contact_email: data.contactEmail,
        order_email_notifications_enabled: data.orderEmailNotificationsEnabled,
        order_notification_email: data.orderNotificationEmail,
        instagram: data.instagram,
        instagram_url: `https://www.instagram.com/${instagramHandle}`,
        origin_badge: readString(
          prevStoreInfo,
          ["origin_badge"],
          "MADE IN ECUADOR",
        ),
        announcement_bar: {
          enabled: data.announcementEnabled,
          text: data.announcementText,
        },
      } as Json,
    },
    {
      key: "shipping_rates",
      is_public: true,
      value: {
        ...prevShippingRates,
        manta: data.shippingMantaCents,
        manabi: data.shippingManabiCents,
        national: data.shippingNationalCents,
        free_shipping_threshold_cents: data.freeShippingThresholdCents,
      } as Json,
    },
    {
      key: "tax_config",
      is_public: true,
      value: {
        ...prevTaxConfig,
        tax_rate_percent: data.taxRatePercent,
        prices_include_tax: data.pricesIncludeTax,
        tax_label: readString(prevTaxConfig, ["tax_label"], "IVA"),
      } as Json,
    },
    {
      key: "bank_accounts",
      is_public: true,
      value: {
        ...prevBankAccounts,
        instructions: data.bankInstructions,
        accounts: [
          {
            ...prevPrimaryAccount,
            bank_name: data.bankName,
            account_type: data.bankAccountType,
            account_number: data.bankAccountNumber,
            holder_name: data.bankHolderName,
            holder_id: data.bankHolderId,
            is_active: true,
          },
        ],
      } as Json,
    },
  ];

  const { error } = await supabase
    .from("store_settings")
    .upsert(updates, { onConflict: "key" });

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo guardar la configuración de la tienda.",
      },
    };
  }

  revalidateOperations();
  return { ok: true, data: null };
}
