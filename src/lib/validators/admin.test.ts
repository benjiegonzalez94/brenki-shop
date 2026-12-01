import { describe, expect, it } from "vitest";

import {
  adminProductSchema,
  adminPromotionSchema,
  adminStockAdjustSchema,
  adminStoreSettingsSchema,
  adminVariantSchema,
  slugifyText,
} from "./admin";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("slugifyText", () => {
  it("convierte texto con tildes, eñes y espacios múltiples en un slug limpio", () => {
    expect(slugifyText("Camiseta Oversize Básica")).toBe(
      "camiseta-oversize-basica",
    );
    expect(slugifyText("  Diseño Urbano · Manta 2026!  ")).toBe(
      "diseno-urbano-manta-2026",
    );
    expect(slugifyText("Pantalón Cargo Café — Edición Limitada")).toBe(
      "pantalon-cargo-cafe-edicion-limitada",
    );
  });
});

describe("adminProductSchema", () => {
  it("acepta un producto válido con precio de comparación mayor o igual al base", () => {
    const result = adminProductSchema.safeParse({
      brandId: VALID_UUID_1,
      categoryId: VALID_UUID_2,
      name: "Camiseta Oversize Brenki",
      slug: "camiseta-oversize-brenki",
      description: "Algodón peruano 240g",
      composition: "100% Algodón",
      basePriceCents: 2500,
      compareAtPriceCents: 3000,
      isFeatured: true,
      isActive: true,
    });

    expect(result.success).toBe(true);
  });

  it("rechaza cuando compareAtPriceCents es menor que basePriceCents", () => {
    const result = adminProductSchema.safeParse({
      brandId: VALID_UUID_1,
      categoryId: VALID_UUID_2,
      name: "Camiseta Oversize Brenki",
      slug: "camiseta-oversize-brenki",
      basePriceCents: 2500,
      compareAtPriceCents: 2000,
      isFeatured: false,
      isActive: true,
    });

    expect(result.success).toBe(false);
  });

  it("rechaza precios decimales o negativos", () => {
    const result = adminProductSchema.safeParse({
      brandId: VALID_UUID_1,
      categoryId: VALID_UUID_2,
      name: "Hoodie Negro",
      slug: "hoodie-negro",
      basePriceCents: 25.5,
      isFeatured: false,
      isActive: true,
    });

    expect(result.success).toBe(false);
  });
});

describe("adminVariantSchema", () => {
  it("valida una variante correcta y normaliza el SKU a mayúsculas", () => {
    const result = adminVariantSchema.safeParse({
      productId: VALID_UUID_1,
      sku: "brk-tee-neg-m",
      colorName: "Negro",
      colorHex: "#111111",
      size: "M",
      stockQuantity: 15,
      lowStockThreshold: 3,
      priceOverrideCents: null,
      isActive: true,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sku).toBe("BRK-TEE-NEG-M");
    }
  });

  it("rechaza un código hexadecimal inválido o una talla no permitida", () => {
    const badColor = adminVariantSchema.safeParse({
      productId: VALID_UUID_1,
      sku: "BRK-01",
      colorName: "Negro",
      colorHex: "111111",
      size: "M",
      stockQuantity: 5,
      lowStockThreshold: 2,
      isActive: true,
    });

    const badSize = adminVariantSchema.safeParse({
      productId: VALID_UUID_1,
      sku: "BRK-01",
      colorName: "Negro",
      colorHex: "#111111",
      size: "XXXL",
      stockQuantity: 5,
      lowStockThreshold: 2,
      isActive: true,
    });

    expect(badColor.success).toBe(false);
    expect(badSize.success).toBe(false);
  });
});

describe("adminStockAdjustSchema", () => {
  it("acepta ajustes positivos y negativos dentro de -500..500", () => {
    expect(
      adminStockAdjustSchema.safeParse({
        variantId: VALID_UUID_1,
        delta: 20,
        reason: "admin_restock",
        notes: "Ingreso de taller Manta",
      }).success,
    ).toBe(true);

    expect(
      adminStockAdjustSchema.safeParse({
        variantId: VALID_UUID_1,
        delta: -3,
        reason: "admin_adjustment",
      }).success,
    ).toBe(true);
  });

  it("rechaza delta igual a 0 o fuera del rango permitido", () => {
    expect(
      adminStockAdjustSchema.safeParse({
        variantId: VALID_UUID_1,
        delta: 0,
        reason: "admin_adjustment",
      }).success,
    ).toBe(false);

    expect(
      adminStockAdjustSchema.safeParse({
        variantId: VALID_UUID_1,
        delta: 501,
        reason: "admin_restock",
      }).success,
    ).toBe(false);
  });
});

describe("adminPromotionSchema", () => {
  it("normaliza el código a mayúsculas y acepta promociones válidas", () => {
    const result = adminPromotionSchema.safeParse({
      name: "Lanzamiento Manta",
      code: " brenki15 ",
      description: "15% de descuento",
      discountType: "percentage",
      discountValue: 15,
      minOrderCents: 2000,
      maxUses: 100,
      perUserLimit: 1,
      startsAt: "2026-12-01T00:00:00.000Z",
      endsAt: "2026-12-31T23:59:59.000Z",
      isActive: true,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.code).toBe("BRENKI15");
    }
  });

  it("rechaza porcentaje mayor a 100 o menor a 1", () => {
    const over100 = adminPromotionSchema.safeParse({
      name: "Error Porcentaje",
      code: "OVER100",
      discountType: "percentage",
      discountValue: 120,
      minOrderCents: 0,
      perUserLimit: 1,
      isActive: true,
    });

    expect(over100.success).toBe(false);
  });

  it("rechaza fixed_cents igual a 0", () => {
    const zeroFixed = adminPromotionSchema.safeParse({
      name: "Error Monto Fijo",
      code: "FIXED0",
      discountType: "fixed_cents",
      discountValue: 0,
      minOrderCents: 0,
      perUserLimit: 1,
      isActive: true,
    });

    expect(zeroFixed.success).toBe(false);
  });

  it("rechaza cuando endsAt es menor o igual que startsAt", () => {
    const invertedDates = adminPromotionSchema.safeParse({
      name: "Fechas Invertidas",
      code: "DATES10",
      discountType: "percentage",
      discountValue: 10,
      minOrderCents: 0,
      perUserLimit: 1,
      startsAt: "2026-12-15T10:00:00.000Z",
      endsAt: "2026-12-15T10:00:00.000Z",
      isActive: true,
    });

    expect(invertedDates.success).toBe(false);
  });
});

describe("adminStoreSettingsSchema", () => {
  it("valida una configuración completa correcta", () => {
    const result = adminStoreSettingsSchema.safeParse({
      announcementEnabled: true,
      announcementText: "Envíos desde Manta a todo el Ecuador",
      whatsappEnabled: true,
      whatsapp: "0979612674",
      instagram: "@brenki.ec",
      shippingMantaCents: 200,
      shippingManabiCents: 400,
      shippingNationalCents: 600,
      freeShippingThresholdCents: 6000,
      taxRatePercent: 15,
      pricesIncludeTax: true,
      bankInstructions: "Realiza la transferencia y sube tu comprobante.",
      bankName: "Banco Pichincha",
      bankAccountType: "Cuenta de Ahorros",
      bankAccountNumber: "2200123456",
      bankHolderName: "Brenki Ecuador",
      bankHolderId: "1300000000001",
    });

    expect(result.success).toBe(true);
  });

  it("rechaza taxRatePercent fuera de 0..100 o tarifas negativas", () => {
    const badTax = adminStoreSettingsSchema.safeParse({
      announcementEnabled: false,
      announcementText: "",
      whatsappEnabled: true,
      whatsapp: "0979612674",
      instagram: "@brenki.ec",
      shippingMantaCents: -100,
      shippingManabiCents: 400,
      shippingNationalCents: 600,
      freeShippingThresholdCents: 6000,
      taxRatePercent: 110,
      pricesIncludeTax: true,
      bankInstructions: "Instrucciones válidas de transferencia",
      bankName: "Banco Pichincha",
      bankAccountType: "Ahorros",
      bankAccountNumber: "2200123456",
      bankHolderName: "Brenki Ecuador",
      bankHolderId: "1300000000001",
    });

    expect(badTax.success).toBe(false);
  });

  it("acepta whatsappEnabled en false con número de whatsapp vacío", () => {
    const result = adminStoreSettingsSchema.safeParse({
      announcementEnabled: true,
      announcementText: "Envíos desde Manta a todo el Ecuador",
      whatsappEnabled: false,
      whatsapp: "",
      instagram: "@brenki.ec",
      shippingMantaCents: 200,
      shippingManabiCents: 400,
      shippingNationalCents: 600,
      freeShippingThresholdCents: 6000,
      taxRatePercent: 15,
      pricesIncludeTax: true,
      bankInstructions: "Realiza la transferencia y sube tu comprobante.",
      bankName: "Banco Pichincha",
      bankAccountType: "Cuenta de Ahorros",
      bankAccountNumber: "2200123456",
      bankHolderName: "Brenki Ecuador",
      bankHolderId: "1300000000001",
    });

    expect(result.success).toBe(true);
  });

  it("rechaza whatsappEnabled en true cuando el número de whatsapp está vacío", () => {
    const result = adminStoreSettingsSchema.safeParse({
      announcementEnabled: true,
      announcementText: "Envíos desde Manta a todo el Ecuador",
      whatsappEnabled: true,
      whatsapp: "",
      instagram: "@brenki.ec",
      shippingMantaCents: 200,
      shippingManabiCents: 400,
      shippingNationalCents: 600,
      freeShippingThresholdCents: 6000,
      taxRatePercent: 15,
      pricesIncludeTax: true,
      bankInstructions: "Realiza la transferencia y sube tu comprobante.",
      bankName: "Banco Pichincha",
      bankAccountType: "Cuenta de Ahorros",
      bankAccountNumber: "2200123456",
      bankHolderName: "Brenki Ecuador",
      bankHolderId: "1300000000001",
    });

    expect(result.success).toBe(false);
  });
});
