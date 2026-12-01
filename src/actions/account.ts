"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  addressInputSchema,
  extractZodFieldErrors,
  profileUpdateSchema,
  sanitizeAccountText,
} from "@/lib/validators/account";
import type {
  AddressInput,
  CustomerOrderItemSummary,
  CustomerOrderSummary,
  ProfileUpdateInput,
  SessionUserSummary,
  UserAddress,
} from "@/types/account";
import type { Database, Json } from "@/types/database.types";
import type {
  ActionResult,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
  UserRole,
} from "@/types/domain";

const MAX_ADDRESSES_PER_USER = 15;

const uuidSchema = z.uuid({
  error: "El identificador enviado no tiene un formato válido.",
});

const cancelReasonSchema = z
  .string()
  .optional()
  .transform((rawValue) => {
    if (rawValue === undefined) {
      return undefined;
    }
    const cleaned = sanitizeAccountText(rawValue);
    return cleaned.length === 0 ? undefined : cleaned;
  })
  .refine(
    (value) => value === undefined || value.length <= 300,
    "El motivo de cancelación no puede superar los 300 caracteres.",
  );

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
 * Transforma una fila de `public.addresses` al contrato tipado `UserAddress`.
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
 * Extrae una cadena limpia desde un objeto JSONB admitiendo tanto `snake_case` como `camelCase`.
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
 * Parsea de forma resiliente el campo JSONB `orders.shipping_address_snapshot` sin lanzar excepciones.
 */
function parseShippingAddressSnapshot(
  rawSnapshot: Json,
): CustomerOrderSummary["shippingAddress"] {
  if (
    !rawSnapshot ||
    typeof rawSnapshot !== "object" ||
    Array.isArray(rawSnapshot)
  ) {
    return {
      recipientName: "Destinatario no especificado",
      phone: "",
      province: "",
      city: "",
      streetAddress: "",
      reference: "",
      postalCode: null,
    };
  }

  const record = rawSnapshot as Record<string, Json | undefined>;
  const postalCodeRaw = readJsonString(record, ["postal_code", "postalCode"]);

  return {
    recipientName: readJsonString(
      record,
      ["recipient_name", "recipientName"],
      "Destinatario",
    ),
    phone: readJsonString(record, ["phone"]),
    province: readJsonString(record, ["province"]),
    city: readJsonString(record, ["city"]),
    streetAddress: readJsonString(record, ["street_address", "streetAddress"]),
    reference: readJsonString(record, ["reference"]),
    postalCode: postalCodeRaw.length > 0 ? postalCodeRaw : null,
  };
}

/**
 * Parsea de forma resiliente el campo JSONB `order_items.variant_snapshot` sin lanzar excepciones.
 */
function parseVariantSnapshot(rawSnapshot: Json): {
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  productSlug: string | null;
} {
  if (
    !rawSnapshot ||
    typeof rawSnapshot !== "object" ||
    Array.isArray(rawSnapshot)
  ) {
    return {
      sku: "",
      colorName: "Único",
      colorHex: "#18181B",
      size: "UNICA",
      productSlug: null,
    };
  }

  const record = rawSnapshot as Record<string, Json | undefined>;
  const rawSlug = readJsonString(record, ["product_slug", "productSlug"]);
  const rawHex = readJsonString(record, ["color_hex", "colorHex"], "#18181B");
  const validHex = /^#[0-9A-Fa-f]{6}$/.test(rawHex) ? rawHex : "#18181B";

  return {
    sku: readJsonString(record, ["sku"]),
    colorName: readJsonString(record, ["color_name", "colorName"], "Único"),
    colorHex: validHex,
    size: readJsonString(record, ["size"], "UNICA"),
    productSlug: rawSlug.length > 0 ? rawSlug : null,
  };
}

/**
 * Consulta las direcciones ordenadas pertenecientes a un `userId` específico.
 */
async function queryAddressesForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<ActionResult<UserAddress[]>> {
  const { data, error } = await supabase
    .from("addresses")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos cargar tus direcciones guardadas en este momento.",
      },
    };
  }

  return {
    ok: true,
    data: (data ?? []).map(mapAddressRow),
  };
}

/**
 * Consulta los pedidos e ítems históricos de un `userId` específico (`ORDER BY created_at DESC`).
 */
async function queryCustomerOrdersForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<ActionResult<CustomerOrderSummary[]>> {
  const { data: orderRows, error: ordersError } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (ordersError) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "No pudimos cargar tu historial de pedidos en este momento.",
      },
    };
  }

  const orders = (orderRows ?? []) as OrderRow[];
  if (orders.length === 0) {
    return { ok: true, data: [] };
  }

  const orderIds = orders.map((order) => order.id);
  const { data: itemRows, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .in("order_id", orderIds)
    .order("created_at", { ascending: true });

  if (itemsError) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos consultar el detalle de productos de tus pedidos.",
      },
    };
  }

  const itemsByOrderId = new Map<string, CustomerOrderItemSummary[]>();
  for (const itemRow of (itemRows ?? []) as OrderItemRow[]) {
    const parsedVariant = parseVariantSnapshot(itemRow.variant_snapshot);
    const mappedItem: CustomerOrderItemSummary = {
      id: itemRow.id,
      productId: itemRow.product_id,
      variantId: itemRow.variant_id,
      productName: itemRow.product_name_snapshot,
      sku: parsedVariant.sku,
      colorName: parsedVariant.colorName,
      colorHex: parsedVariant.colorHex,
      size: parsedVariant.size,
      productSlug: parsedVariant.productSlug,
      unitPriceCents: itemRow.unit_price_cents,
      quantity: itemRow.quantity,
      lineTotalCents: itemRow.line_total_cents,
    };

    const bucket = itemsByOrderId.get(itemRow.order_id);
    if (bucket) {
      bucket.push(mappedItem);
    } else {
      itemsByOrderId.set(itemRow.order_id, [mappedItem]);
    }
  }

  const summaries: CustomerOrderSummary[] = orders.map((order) => {
    const parsedStatus = orderStatusSchema.safeParse(order.status);
    const status: OrderStatus = parsedStatus.success
      ? parsedStatus.data
      : "pending_payment";

    const parsedMethod = paymentMethodSchema.safeParse(order.payment_method);
    const paymentMethod: PaymentMethod = parsedMethod.success
      ? parsedMethod.data
      : "bank_transfer";

    const parsedPaymentStatus = paymentStatusSchema.safeParse(
      order.payment_status,
    );
    const paymentStatus: PaymentStatus = parsedPaymentStatus.success
      ? parsedPaymentStatus.data
      : "pending";

    const parsedZone = shippingZoneSchema.safeParse(order.shipping_zone);
    const shippingZone: ShippingZone = parsedZone.success
      ? parsedZone.data
      : "national";

    return {
      id: order.id,
      orderNumber: order.order_number,
      status,
      paymentMethod,
      paymentStatus,
      subtotalCents: order.subtotal_cents,
      discountCents: order.discount_cents,
      shippingCents: order.shipping_cents,
      taxCents: order.tax_cents,
      totalCents: order.total_cents,
      shippingZone,
      shippingCarrier: order.shipping_carrier,
      trackingNumber: order.tracking_number,
      customerNotes: order.customer_notes,
      shippingAddress: parseShippingAddressSnapshot(
        order.shipping_address_snapshot,
      ),
      items: itemsByOrderId.get(order.id) ?? [],
      createdAt: order.created_at,
      canCustomerCancel: status === "pending_payment",
    };
  });

  return { ok: true, data: summaries };
}

/**
 * Obtiene los datos de perfil del usuario autenticado desde `public.profiles`.
 */
export async function getProfileAction(): Promise<
  ActionResult<SessionUserSummary>
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El servicio de cuentas no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para consultar tu perfil.",
        },
      };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, full_name, phone, id_number, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos cargar la información de tu perfil.",
        },
      };
    }

    const role: UserRole = profile?.role === "admin" ? "admin" : "customer";

    return {
      ok: true,
      data: {
        id: profile?.id ?? user.id,
        email: profile?.email ?? user.email ?? "",
        fullName: profile?.full_name ?? null,
        phone: profile?.phone ?? null,
        idNumber: profile?.id_number ?? null,
        role,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al consultar tu perfil.",
      },
    };
  }
}

/**
 * Actualiza exclusivamente los datos editables del perfil (`full_name`, `phone`, `id_number`)
 * del usuario autenticado sin tocar jamás `role` ni `email`.
 */
export async function updateProfileAction(
  input: ProfileUpdateInput,
): Promise<ActionResult<SessionUserSummary>> {
  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los datos personales ingresados.",
        fieldErrors: extractZodFieldErrors(parsed.error.issues),
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El servicio de cuentas no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para actualizar tus datos.",
        },
      };
    }

    const { data: updatedProfile, error: updateError } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        id_number: parsed.data.idNumber,
      })
      .eq("id", user.id)
      .select("id, email, full_name, phone, id_number, role")
      .single();

    if (updateError || !updatedProfile) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos guardar los cambios de tu perfil. Inténtalo nuevamente.",
        },
      };
    }

    revalidatePath("/cuenta");
    revalidatePath("/", "layout");

    const role: UserRole =
      updatedProfile.role === "admin" ? "admin" : "customer";

    return {
      ok: true,
      data: {
        id: updatedProfile.id,
        email: updatedProfile.email,
        fullName: updatedProfile.full_name,
        phone: updatedProfile.phone,
        idNumber: updatedProfile.id_number,
        role,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al actualizar tu perfil.",
      },
    };
  }
}

/**
 * Obtiene la libreta de direcciones de entrega guardadas por el usuario autenticado.
 */
export async function getUserAddressesAction(): Promise<
  ActionResult<UserAddress[]>
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de direcciones no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para ver tus direcciones de entrega.",
        },
      };
    }

    return queryAddressesForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al cargar tus direcciones.",
      },
    };
  }
}

/**
 * Crea o actualiza una dirección de entrega en Ecuador para el usuario autenticado.
 * Garantiza una única dirección predeterminada (`is_default`) desmarcando las anteriores cuando aplica.
 */
export async function saveAddressAction(
  input: AddressInput,
): Promise<ActionResult<UserAddress[]>> {
  const parsed = addressInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los campos obligatorios de la dirección de entrega.",
        fieldErrors: extractZodFieldErrors(parsed.error.issues),
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de direcciones no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para guardar direcciones de entrega.",
        },
      };
    }

    const { data: existingRows, error: existingError } = await supabase
      .from("addresses")
      .select("id, is_default")
      .eq("user_id", user.id);

    if (existingError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos verificar tu libreta de direcciones actual.",
        },
      };
    }

    const existingAddresses = existingRows ?? [];
    const targetAddressId = parsed.data.id;

    if (targetAddressId) {
      const targetExists = existingAddresses.some(
        (address) => address.id === targetAddressId,
      );
      if (!targetExists) {
        return {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: "La dirección que intentas editar no existe en tu cuenta.",
          },
        };
      }
    } else if (existingAddresses.length >= MAX_ADDRESSES_PER_USER) {
      return {
        ok: false,
        error: {
          code: "CONFLICT",
          message: `Puedes guardar hasta un máximo de ${MAX_ADDRESSES_PER_USER} direcciones en tu libreta.`,
        },
      };
    }

    const otherDefaultExists = existingAddresses.some(
      (address) => address.id !== targetAddressId && address.is_default,
    );

    // Si es la primera dirección del cliente o no quedaría ninguna predeterminada, se marca automáticamente.
    const shouldBeDefault =
      parsed.data.isDefault ||
      existingAddresses.length === 0 ||
      !otherDefaultExists;

    if (shouldBeDefault) {
      let clearQuery = supabase
        .from("addresses")
        .update({ is_default: false })
        .eq("user_id", user.id)
        .eq("is_default", true);

      if (targetAddressId) {
        clearQuery = clearQuery.neq("id", targetAddressId);
      }

      const { error: clearDefaultError } = await clearQuery;
      if (clearDefaultError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message:
              "No pudimos actualizar tu dirección predeterminada. Inténtalo nuevamente.",
          },
        };
      }
    }

    if (targetAddressId) {
      const { error: updateError } = await supabase
        .from("addresses")
        .update({
          label: parsed.data.label,
          recipient_name: parsed.data.recipientName,
          recipient_id_number: parsed.data.recipientIdNumber,
          phone: parsed.data.phone,
          province: parsed.data.province,
          city: parsed.data.city,
          street_address: parsed.data.streetAddress,
          reference: parsed.data.reference,
          postal_code: parsed.data.postalCode,
          is_default: shouldBeDefault,
        })
        .eq("id", targetAddressId)
        .eq("user_id", user.id);

      if (updateError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos guardar los cambios de tu dirección.",
          },
        };
      }
    } else {
      const { error: insertError } = await supabase.from("addresses").insert({
        user_id: user.id,
        label: parsed.data.label,
        recipient_name: parsed.data.recipientName,
        recipient_id_number: parsed.data.recipientIdNumber,
        phone: parsed.data.phone,
        province: parsed.data.province,
        city: parsed.data.city,
        street_address: parsed.data.streetAddress,
        reference: parsed.data.reference,
        postal_code: parsed.data.postalCode,
        is_default: shouldBeDefault,
      });

      if (insertError) {
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message:
              "No pudimos registrar la nueva dirección en tu libreta.",
          },
        };
      }
    }

    revalidatePath("/cuenta/direcciones");
    revalidatePath("/cuenta");

    return queryAddressesForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al guardar tu dirección de entrega.",
      },
    };
  }
}

/**
 * Elimina una dirección guardada del usuario autenticado.
 * Si la dirección eliminada era la predeterminada y quedan otras, promueve la más reciente.
 */
export async function deleteAddressAction(
  addressId: string,
): Promise<ActionResult<UserAddress[]>> {
  const parsedId = uuidSchema.safeParse(addressId);
  if (!parsedId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador de la dirección no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de direcciones no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para eliminar una dirección.",
        },
      };
    }

    const { data: targetRow } = await supabase
      .from("addresses")
      .select("id, is_default")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!targetRow) {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "La dirección seleccionada ya no existe en tu libreta.",
        },
      };
    }

    const { error: deleteError } = await supabase
      .from("addresses")
      .delete()
      .eq("id", parsedId.data)
      .eq("user_id", user.id);

    if (deleteError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos eliminar la dirección seleccionada.",
        },
      };
    }

    if (targetRow.is_default) {
      const { data: remainingRows } = await supabase
        .from("addresses")
        .select("id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1);

      const nextDefaultId = remainingRows?.[0]?.id;
      if (nextDefaultId) {
        await supabase
          .from("addresses")
          .update({ is_default: true })
          .eq("id", nextDefaultId)
          .eq("user_id", user.id);
      }
    }

    revalidatePath("/cuenta/direcciones");
    revalidatePath("/cuenta");

    return queryAddressesForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al eliminar la dirección.",
      },
    };
  }
}

/**
 * Establece una dirección específica como predeterminada desmarcando el resto de la libreta del usuario.
 */
export async function setDefaultAddressAction(
  addressId: string,
): Promise<ActionResult<UserAddress[]>> {
  const parsedId = uuidSchema.safeParse(addressId);
  if (!parsedId.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "El identificador de la dirección no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message:
          "El servicio de direcciones no está disponible en este entorno.",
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
          message:
            "Debes iniciar sesión para cambiar tu dirección predeterminada.",
        },
      };
    }

    const { data: targetRow } = await supabase
      .from("addresses")
      .select("id")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!targetRow) {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "La dirección seleccionada no pertenece a tu cuenta.",
        },
      };
    }

    const { error: clearError } = await supabase
      .from("addresses")
      .update({ is_default: false })
      .eq("user_id", user.id)
      .neq("id", parsedId.data);

    if (clearError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos actualizar tu dirección predeterminada en este momento.",
        },
      };
    }

    const { error: markError } = await supabase
      .from("addresses")
      .update({ is_default: true })
      .eq("id", parsedId.data)
      .eq("user_id", user.id);

    if (markError) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos establecer esta dirección como predeterminada.",
        },
      };
    }

    revalidatePath("/cuenta/direcciones");
    revalidatePath("/cuenta");

    return queryAddressesForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al actualizar tu dirección predeterminada.",
      },
    };
  }
}

/**
 * Obtiene el historial completo de pedidos del usuario autenticado (`ORDER BY created_at DESC`)
 * incluyendo líneas compradas, dirección histórica e indicador `canCustomerCancel`.
 */
export async function getCustomerOrdersAction(): Promise<
  ActionResult<CustomerOrderSummary[]>
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El servicio de pedidos no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para revisar tus pedidos.",
        },
      };
    }

    return queryCustomerOrdersForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Ocurrió un inconveniente al cargar tu historial de pedidos.",
      },
    };
  }
}

/**
 * Cancela de forma atómica un pedido propio con pago pendiente (`pending_payment`) y repone
 * el inventario reservado invocando la RPC `cancel_order_and_restore_stock`.
 */
export async function cancelCustomerOrderAction(
  orderId: string,
  reason?: string,
): Promise<ActionResult<CustomerOrderSummary[]>> {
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

  const parsedReason = cancelReasonSchema.safeParse(reason);
  if (!parsedReason.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsedReason.error.issues[0]?.message ??
          "El motivo de cancelación ingresado no es válido.",
      },
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "CONFIGURATION_ERROR",
        message: "El servicio de pedidos no está disponible en este entorno.",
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
          message: "Debes iniciar sesión para cancelar un pedido.",
        },
      };
    }

    // Verifica pertenencia directa del pedido y estado elegible para cliente antes de invocar la RPC.
    const { data: orderCheck } = await supabase
      .from("orders")
      .select("id, status")
      .eq("id", parsedOrderId.data)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!orderCheck) {
      return {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "El pedido solicitado no se encuentra en tu cuenta.",
        },
      };
    }

    if (orderCheck.status !== "pending_payment") {
      return {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message:
            "Solo puedes cancelar directamente pedidos con pago pendiente. Contáctanos por WhatsApp para recibir asistencia.",
        },
      };
    }

    const rpcArgs: Database["public"]["Functions"]["cancel_order_and_restore_stock"]["Args"] =
      parsedReason.data !== undefined
        ? { p_order_id: parsedOrderId.data, p_reason: parsedReason.data }
        : { p_order_id: parsedOrderId.data };

    const { error: rpcError } = await supabase.rpc(
      "cancel_order_and_restore_stock",
      rpcArgs,
    );

    if (rpcError) {
      if (rpcError.code === "P0002") {
        return {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: "El pedido solicitado no existe.",
          },
        };
      }

      if (rpcError.code === "42501") {
        return {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message:
              "Solo puedes cancelar directamente pedidos con pago pendiente. Contáctanos por WhatsApp para recibir asistencia.",
          },
        };
      }

      if (rpcError.code === "P0001") {
        return {
          ok: false,
          error: {
            code: "CONFLICT",
            message:
              "Este pedido ya no puede ser cancelado porque cambió de estado.",
          },
        };
      }

      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos cancelar tu pedido en este momento. Inténtalo nuevamente.",
        },
      };
    }

    revalidatePath("/cuenta/pedidos");
    revalidatePath("/tienda");
    revalidateTag("catalog", "max");

    return queryCustomerOrdersForUser(supabase, user.id);
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente al cancelar tu pedido. Inténtalo nuevamente.",
      },
    };
  }
}
