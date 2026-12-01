import { describe, expect, it } from "vitest";

import {
  checkoutPreviewSchema,
  placeOrderSchema,
  proofPathSchema,
} from "@/lib/validators/checkout";

/**
 * Fixture base válida para pruebas del esquema de creación de pedido en Ecuador.
 */
function buildValidOrderPayload() {
  return {
    shippingZone: "manta" as const,
    shippingAddress: {
      recipientName: "Carlos Mendoza",
      recipientIdNumber: "1312345678",
      phone: "+593 99 123 4567",
      province: "manabi",
      city: "Manta",
      streetAddress: "Av. Flavio Reyes y Calle 18",
      reference: "Frente al parque central, edificio gris",
      postalCode: "130203",
    },
    paymentMethod: "bank_transfer" as const,
    couponCode: " brenki10 ",
    customerNotes: "Entregar en horario de tarde",
    saveAddressToBook: true,
  };
}

describe("placeOrderSchema", () => {
  it("acepta un pedido válido, normaliza teléfono, provincia y cupón a mayúsculas", () => {
    const result = placeOrderSchema.safeParse(buildValidOrderPayload());

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.shippingAddress.phone).toBe("0991234567");
    expect(result.data.shippingAddress.province).toBe("Manabí");
    expect(result.data.couponCode).toBe("BRENKI10");
    expect(result.data.saveAddressToBook).toBe(true);
  });

  it("convierte cupón vacío y notas vacías a null y asigna false por defecto a saveAddressToBook", () => {
    const payload = buildValidOrderPayload();
    const result = placeOrderSchema.safeParse({
      shippingZone: payload.shippingZone,
      shippingAddress: {
        ...payload.shippingAddress,
        postalCode: "   ",
      },
      paymentMethod: "payphone",
      couponCode: "   ",
      customerNotes: "",
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.couponCode).toBeNull();
    expect(result.data.customerNotes).toBeNull();
    expect(result.data.shippingAddress.postalCode).toBeNull();
    expect(result.data.saveAddressToBook).toBe(false);
  });

  it("rechaza un número de teléfono que no corresponde a Ecuador", () => {
    const payload = buildValidOrderPayload();
    payload.shippingAddress.phone = "+1 555 234 5678";

    const result = placeOrderSchema.safeParse(payload);
    expect(result.success).toBe(false);
  });

  it("rechaza una referencia de entrega con menos de 5 caracteres", () => {
    const payload = buildValidOrderPayload();
    payload.shippingAddress.reference = "Casa";

    const result = placeOrderSchema.safeParse(payload);
    expect(result.success).toBe(false);
  });

  it("rechaza un método de pago no soportado o zona de envío inválida", () => {
    const payload = buildValidOrderPayload();
    const invalidMethod = placeOrderSchema.safeParse({
      ...payload,
      paymentMethod: "cash_on_delivery",
    });
    const invalidZone = placeOrderSchema.safeParse({
      ...payload,
      shippingZone: "international",
    });

    expect(invalidMethod.success).toBe(false);
    expect(invalidZone.success).toBe(false);
  });

  it("rechaza notas de cliente que superen los 400 caracteres", () => {
    const payload = buildValidOrderPayload();
    payload.customerNotes = "A".repeat(401);

    const result = placeOrderSchema.safeParse(payload);
    expect(result.success).toBe(false);
  });
});

describe("checkoutPreviewSchema", () => {
  it("valida zona de envío y normaliza el código de cupón opcional", () => {
    const result = checkoutPreviewSchema.safeParse({
      shippingZone: "national",
      couponCode: "envio-gratis",
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.shippingZone).toBe("national");
    expect(result.data.couponCode).toBe("ENVIO-GRATIS");
  });

  it("rechaza códigos de cupón con caracteres inválidos o demasiado cortos", () => {
    const tooShort = checkoutPreviewSchema.safeParse({
      shippingZone: "manta",
      couponCode: "AB",
    });
    const withSpaces = checkoutPreviewSchema.safeParse({
      shippingZone: "manta",
      couponCode: "DESC 10%",
    });

    expect(tooShort.success).toBe(false);
    expect(withSpaces.success).toBe(false);
  });
});

describe("proofPathSchema", () => {
  it("acepta una ruta relativa limpia dentro de la carpeta del usuario", () => {
    const result = proofPathSchema.safeParse(
      "550e8400-e29b-41d4-a716-446655440000/comprobante-2026.webp",
    );

    expect(result.success).toBe(true);
  });

  it("rechaza rutas con path traversal (..), dobles barras (//) o barra inicial", () => {
    expect(
      proofPathSchema.safeParse("../otro-usuario/comprobante.jpg").success,
    ).toBe(false);
    expect(
      proofPathSchema.safeParse("user-id//comprobante.png").success,
    ).toBe(false);
    expect(
      proofPathSchema.safeParse("/user-id/comprobante.pdf").success,
    ).toBe(false);
  });
});
