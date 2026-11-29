import { describe, expect, it } from "vitest";

import {
  buildWhatsAppUrl,
  calculateDiscountCents,
  calculateOrderTotals,
  formatUsdFromCents,
  MAX_SAFE_CENTS,
} from "@/lib/utils/currency";
import type { DiscountType } from "@/types/domain";

describe("formatUsdFromCents", () => {
  it("formatea montos positivos, cero y miles en dólares USD", () => {
    expect(formatUsdFromCents(0)).toBe("$0.00");
    expect(formatUsdFromCents(5)).toBe("$0.05");
    expect(formatUsdFromCents(2500)).toBe("$25.00");
    expect(formatUsdFromCents(123456)).toBe("$1,234.56");
  });

  it("formatea montos negativos y normaliza -0 a $0.00", () => {
    expect(formatUsdFromCents(-1250)).toBe("-$12.50");
    expect(formatUsdFromCents(-0)).toBe("$0.00");
  });

  it("lanza error ante valores decimales o no finitos", () => {
    expect(() => formatUsdFromCents(25.5)).toThrow(RangeError);
    expect(() => formatUsdFromCents(Number.NaN)).toThrow(RangeError);
    expect(() => formatUsdFromCents(Number.POSITIVE_INFINITY)).toThrow(
      RangeError,
    );
  });
});

describe("calculateDiscountCents", () => {
  it("calcula descuentos porcentuales con redondeo seguro", () => {
    expect(calculateDiscountCents(2500, "percentage", 10)).toBe(250);
    expect(calculateDiscountCents(2500, "percentage", 0)).toBe(0);
    expect(calculateDiscountCents(2500, "percentage", 100)).toBe(2500);
    // 15% de $9.99 (999 centavos) = 149.85 -> 150 centavos
    expect(calculateDiscountCents(999, "percentage", 15)).toBe(150);
  });

  it("calcula descuentos fijos en centavos y aplica tope al subtotal", () => {
    expect(calculateDiscountCents(2500, "fixed_cents", 500)).toBe(500);
    expect(calculateDiscountCents(2500, "fixed_cents", 2500)).toBe(2500);
    // Nunca puede superar el subtotal para impedir totales negativos
    expect(calculateDiscountCents(2500, "fixed_cents", 4000)).toBe(2500);
  });

  it("retorna 0 centavos para cupones de envío gratis o subtotal en cero", () => {
    expect(calculateDiscountCents(2500, "free_shipping", 0)).toBe(0);
    expect(calculateDiscountCents(2500, "free_shipping", 500)).toBe(0);
    expect(calculateDiscountCents(0, "percentage", 20)).toBe(0);
    expect(calculateDiscountCents(0, "fixed_cents", 500)).toBe(0);
  });

  it("rechaza entradas negativas, decimales inválidas o porcentajes mayores a 100%", () => {
    expect(() => calculateDiscountCents(-100, "percentage", 10)).toThrow(
      RangeError,
    );
    expect(() => calculateDiscountCents(25.5, "percentage", 10)).toThrow(
      RangeError,
    );
    expect(() => calculateDiscountCents(2500, "percentage", -5)).toThrow(
      RangeError,
    );
    expect(() => calculateDiscountCents(2500, "percentage", 101)).toThrow(
      RangeError,
    );
    expect(() => calculateDiscountCents(0, "percentage", 150)).toThrow(
      RangeError,
    );
    expect(() => calculateDiscountCents(2500, "fixed_cents", 12.5)).toThrow(
      RangeError,
    );
    expect(() =>
      calculateDiscountCents(2500, "percentage", Number.NaN),
    ).toThrow(RangeError);
    expect(() =>
      calculateDiscountCents(2500, "fixed_cents", Number.POSITIVE_INFINITY),
    ).toThrow(RangeError);
    expect(() =>
      calculateDiscountCents(MAX_SAFE_CENTS + 1, "percentage", 15),
    ).toThrow(RangeError);
    expect(() =>
      calculateDiscountCents(0, "desconocido" as DiscountType, 10),
    ).toThrow(RangeError);
  });

  it("normaliza -0 y soporta porcentajes decimales sin desbordar", () => {
    expect(Object.is(calculateDiscountCents(-0, "percentage", -0), 0)).toBe(
      true,
    );
    expect(calculateDiscountCents(2500, "percentage", 12.5)).toBe(313);
    expect(calculateDiscountCents(MAX_SAFE_CENTS, "percentage", 10)).toBe(
      Math.round((MAX_SAFE_CENTS * 10) / 100),
    );
  });
});

describe("calculateOrderTotals", () => {
  it("calcula correctamente pedidos con IVA 0% (régimen RIMPE)", () => {
    const exclusive = calculateOrderTotals({
      subtotalCents: 5000,
      discountCents: 500,
      shippingCents: 400,
      taxRatePercent: 0,
      pricesIncludeTax: false,
    });

    const inclusive = calculateOrderTotals({
      subtotalCents: 5000,
      discountCents: 500,
      shippingCents: 400,
      taxRatePercent: 0,
      pricesIncludeTax: true,
    });

    const expected = {
      subtotalCents: 5000,
      discountCents: 500,
      taxableBaseCents: 4500,
      shippingCents: 400,
      taxCents: 0,
      totalCents: 4900,
    };

    expect(exclusive).toEqual(expected);
    expect(inclusive).toEqual(expected);
  });

  it("calcula IVA Ecuador 15% cuando los precios NO incluyen impuestos", () => {
    const totals = calculateOrderTotals({
      subtotalCents: 2500,
      discountCents: 500,
      shippingCents: 500,
      taxRatePercent: 15,
      pricesIncludeTax: false,
    });

    // Mercadería neta: $20.00 (2000) -> IVA 15%: $3.00 (300) + Envío $5.00 (500) = $28.00 (2800)
    expect(totals).toEqual({
      subtotalCents: 2500,
      discountCents: 500,
      taxableBaseCents: 2000,
      shippingCents: 500,
      taxCents: 300,
      totalCents: 2800,
    });
    expect(totals.taxableBaseCents + totals.taxCents + totals.shippingCents).toBe(
      totals.totalCents,
    );
  });

  it("desglosa IVA Ecuador 15% sin pérdida de centavos cuando los precios SÍ incluyen impuestos", () => {
    const exactCase = calculateOrderTotals({
      subtotalCents: 2300,
      discountCents: 0,
      shippingCents: 500,
      taxRatePercent: 15,
      pricesIncludeTax: true,
    });

    expect(exactCase).toEqual({
      subtotalCents: 2300,
      discountCents: 0,
      taxableBaseCents: 2000,
      shippingCents: 500,
      taxCents: 300,
      totalCents: 2800,
    });

    const roundingCase = calculateOrderTotals({
      subtotalCents: 2500,
      discountCents: 0,
      shippingCents: 350,
      taxRatePercent: 15,
      pricesIncludeTax: true,
    });

    // $25.00 / 1.15 = 2173.91 -> base 2174, IVA 326; suma exacta = 2500 + 350 = 2850
    expect(roundingCase).toEqual({
      subtotalCents: 2500,
      discountCents: 0,
      taxableBaseCents: 2174,
      shippingCents: 350,
      taxCents: 326,
      totalCents: 2850,
    });
    expect(
      roundingCase.taxableBaseCents +
        roundingCase.taxCents +
        roundingCase.shippingCents,
    ).toBe(roundingCase.totalCents);
  });

  it("limita defensivamente un descuento mayor al subtotal", () => {
    const totals = calculateOrderTotals({
      subtotalCents: 2500,
      discountCents: 9000,
      shippingCents: 400,
      taxRatePercent: 15,
      pricesIncludeTax: false,
    });

    expect(totals).toEqual({
      subtotalCents: 2500,
      discountCents: 2500,
      taxableBaseCents: 0,
      shippingCents: 400,
      taxCents: 0,
      totalCents: 400,
    });
  });

  it("lanza error si algún valor de entrada es negativo, decimal o fuera de rango", () => {
    expect(() =>
      calculateOrderTotals({
        subtotalCents: -1,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: 15,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: -50,
        shippingCents: 0,
        taxRatePercent: 15,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: 0,
        shippingCents: -10,
        taxRatePercent: 15,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500.5,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: 15,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: -1,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: 101,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: Number.NaN,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotals({
        subtotalCents: 2500,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: Number.POSITIVE_INFINITY,
        pricesIncludeTax: false,
      }),
    ).toThrow(RangeError);

    // Previene desbordamiento silencioso en `(netMerchandiseCents * 100) / (100 + taxRate)`
    expect(() =>
      calculateOrderTotals({
        subtotalCents: MAX_SAFE_CENTS + 1,
        discountCents: 0,
        shippingCents: 0,
        taxRatePercent: 15,
        pricesIncludeTax: true,
      }),
    ).toThrow(RangeError);
  });

  it("normaliza -0 y mantiene el invariante contable en montos extremos y mínimos", () => {
    const zeroCase = calculateOrderTotals({
      subtotalCents: -0,
      discountCents: -0,
      shippingCents: -0,
      taxRatePercent: -0,
      pricesIncludeTax: true,
    });
    expect(Object.is(zeroCase.subtotalCents, 0)).toBe(true);
    expect(Object.is(zeroCase.totalCents, 0)).toBe(true);

    const oneCentInclusive = calculateOrderTotals({
      subtotalCents: 1,
      discountCents: 0,
      shippingCents: 0,
      taxRatePercent: 15,
      pricesIncludeTax: true,
    });
    expect(oneCentInclusive.taxableBaseCents + oneCentInclusive.taxCents).toBe(
      1,
    );

    const maxSafeInclusive = calculateOrderTotals({
      subtotalCents: MAX_SAFE_CENTS,
      discountCents: 0,
      shippingCents: 500,
      taxRatePercent: 15,
      pricesIncludeTax: true,
    });
    expect(
      maxSafeInclusive.taxableBaseCents +
        maxSafeInclusive.taxCents +
        maxSafeInclusive.shippingCents,
    ).toBe(maxSafeInclusive.totalCents);
  });
});

describe("buildWhatsAppUrl", () => {
  it("normaliza el número oficial de Brenki Ecuador y codifica el mensaje", () => {
    const url = buildWhatsAppUrl(
      "0979612674",
      "Hola Brenki, quiero consultar mi pedido #BRK-001 (talla L & color negro)",
    );

    expect(url).toBe(
      "https://wa.me/593979612674?text=Hola%20Brenki%2C%20quiero%20consultar%20mi%20pedido%20%23BRK-001%20(talla%20L%20%26%20color%20negro)",
    );
  });

  it("acepta múltiples formatos telefónicos válidos de Ecuador", () => {
    expect(buildWhatsAppUrl("+593 97 961 2674", "Hola")).toBe(
      "https://wa.me/593979612674?text=Hola",
    );
    expect(buildWhatsAppUrl("593979612674", "Hola")).toBe(
      "https://wa.me/593979612674?text=Hola",
    );
    expect(buildWhatsAppUrl("5930979612674", "Hola")).toBe(
      "https://wa.me/593979612674?text=Hola",
    );
    expect(buildWhatsAppUrl("979612674", "Hola")).toBe(
      "https://wa.me/593979612674?text=Hola",
    );
    expect(buildWhatsAppUrl("097-961-2674", "Hola")).toBe(
      "https://wa.me/593979612674?text=Hola",
    );
    expect(buildWhatsAppUrl("052621234", "Hola")).toBe(
      "https://wa.me/59352621234?text=Hola",
    );
  });

  it("omite el parámetro text cuando el mensaje está vacío o solo contiene espacios", () => {
    expect(buildWhatsAppUrl("0979612674", "")).toBe(
      "https://wa.me/593979612674",
    );
    expect(buildWhatsAppUrl("0979612674", "   ")).toBe(
      "https://wa.me/593979612674",
    );
  });

  it("lanza error si el número telefónico de Ecuador es inválido o contiene caracteres maliciosos", () => {
    expect(() => buildWhatsAppUrl("", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("12345", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("0812345678", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("sin-numeros", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("javascript:0979612674", "Hola")).toThrow(
      Error,
    );
    expect(() => buildWhatsAppUrl("abc0979612674xyz", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("+0979612674", "Hola")).toThrow(Error);
    expect(() => buildWhatsAppUrl("+1 097 961 2674", "Hola")).toThrow(Error);
  });
});
