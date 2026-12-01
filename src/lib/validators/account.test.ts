import { describe, expect, it } from "vitest";

import {
  addressInputSchema,
  consolidateGuestCartItems,
  guestCartArraySchema,
  guestCartItemSchema,
  isValidEcuadorIdOrRuc,
  isValidEcuadorPhone,
  profileUpdateSchema,
} from "./account";
import {
  passwordResetRequestSchema,
  passwordUpdateSchema,
  signInSchema,
  signUpSchema,
} from "./auth";

const SAMPLE_UUID_A = "550e8400-e29b-41d4-a716-446655440000";
const SAMPLE_UUID_B = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

describe("signInSchema", () => {
  it("normaliza el correo electrónico a minúsculas y acepta credenciales válidas", () => {
    const parsed = signInSchema.safeParse({
      email: "  CLIENTE@Brenki.ec ",
      password: "MiPassword123",
      next: " /cuenta/pedidos ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("cliente@brenki.ec");
      expect(parsed.data.next).toBe("/cuenta/pedidos");
    }
  });

  it("rechaza correos inválidos o contraseñas vacías", () => {
    expect(
      signInSchema.safeParse({ email: "correo-invalido", password: "123" })
        .success,
    ).toBe(false);
    expect(
      signInSchema.safeParse({ email: "cliente@brenki.ec", password: "" })
        .success,
    ).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("valida un registro completo con teléfono ecuatoriano y aceptación LOPDP", () => {
    const parsed = signUpSchema.safeParse({
      fullName: "  María Fernanda Zambrano  ",
      phone: "+593 97 961 2674",
      email: "Maria@Brenki.ec",
      password: "Brenki2026",
      acceptPrivacyPolicy: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.fullName).toBe("María Fernanda Zambrano");
      expect(parsed.data.phone).toBe("0979612674");
      expect(parsed.data.email).toBe("maria@brenki.ec");
      expect(parsed.data.acceptPrivacyPolicy).toBe(true);
    }
  });

  it("permite omitir el teléfono opcional o enviarlo vacío", () => {
    const parsed = signUpSchema.safeParse({
      fullName: "Carlos Vera",
      phone: "   ",
      email: "carlos@brenki.ec",
      password: "ClaveSegura8",
      acceptPrivacyPolicy: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.phone).toBeUndefined();
    }
  });

  it("rechaza el registro si no se acepta la política de datos personales (LOPDP)", () => {
    const parsed = signUpSchema.safeParse({
      fullName: "Carlos Vera",
      email: "carlos@brenki.ec",
      password: "ClaveSegura8",
      acceptPrivacyPolicy: false,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) => issue.message.includes("LOPDP")),
      ).toBe(true);
    }
  });

  it("rechaza contraseñas débiles sin números, sin letras o menores a 8 caracteres", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "Ana Loor",
        email: "ana@brenki.ec",
        password: "Abc12",
        acceptPrivacyPolicy: true,
      }).success,
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        fullName: "Ana Loor",
        email: "ana@brenki.ec",
        password: "sololetraslargo",
        acceptPrivacyPolicy: true,
      }).success,
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        fullName: "Ana Loor",
        email: "ana@brenki.ec",
        password: "1234567890",
        acceptPrivacyPolicy: true,
      }).success,
    ).toBe(false);
  });
});

describe("passwordResetRequestSchema y passwordUpdateSchema", () => {
  it("valida solicitud de recuperación con correo normalizado", () => {
    const parsed = passwordResetRequestSchema.safeParse({
      email: " Ventas@Brenki.EC ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("ventas@brenki.ec");
    }
  });

  it("exige coincidencia exacta entre nueva contraseña y confirmación", () => {
    const mismatch = passwordUpdateSchema.safeParse({
      password: "NuevaClave2026",
      confirmPassword: "OtraClave2026",
    });

    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }

    const matching = passwordUpdateSchema.safeParse({
      password: "NuevaClave2026",
      confirmPassword: "NuevaClave2026",
    });
    expect(matching.success).toBe(true);
  });
});

describe("helpers de Ecuador y profileUpdateSchema", () => {
  it("valida teléfonos móviles y fijos del Ecuador en formato nacional e internacional", () => {
    expect(isValidEcuadorPhone("0979612674")).toBe(true);
    expect(isValidEcuadorPhone("+593 99 123 4567")).toBe(true);
    expect(isValidEcuadorPhone("05-262-1234")).toBe(true);
    expect(isValidEcuadorPhone("12345")).toBe(false);
    expect(isValidEcuadorPhone("0199999999")).toBe(false);
  });

  it("valida cédula (10 dígitos), RUC (13 dígitos) y pasaporte extranjero limpio", () => {
    expect(isValidEcuadorIdOrRuc("1312345678")).toBe(true);
    expect(isValidEcuadorIdOrRuc("1312345678001")).toBe(true);
    expect(isValidEcuadorIdOrRuc("AB1234567")).toBe(true);
    expect(isValidEcuadorIdOrRuc("1312345678000")).toBe(false);
    expect(isValidEcuadorIdOrRuc("12345678")).toBe(false);
    expect(isValidEcuadorIdOrRuc("0000000000")).toBe(false);
  });

  it("valida y sanea profileUpdateSchema convirtiendo campos vacíos opcionales a null", () => {
    const valid = profileUpdateSchema.safeParse({
      fullName: "  Andrés Delgado  ",
      phone: "099 876 5432",
      idNumber: "1309876543001",
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toEqual({
        fullName: "Andrés Delgado",
        phone: "0998765432",
        idNumber: "1309876543001",
      });
    }

    const cleared = profileUpdateSchema.safeParse({
      fullName: "Andrés Delgado",
      phone: "   ",
      idNumber: "",
    });
    expect(cleared.success).toBe(true);
    if (cleared.success) {
      expect(cleared.data.phone).toBeNull();
      expect(cleared.data.idNumber).toBeNull();
    }

    const omittedOptionals = profileUpdateSchema.safeParse({
      fullName: "Andrés Delgado",
    });
    expect(omittedOptionals.success).toBe(true);
    if (omittedOptionals.success) {
      expect(omittedOptionals.data.phone).toBeNull();
      expect(omittedOptionals.data.idNumber).toBeNull();
    }
  });
});

describe("addressInputSchema", () => {
  it("acepta una dirección ecuatoriana válida y canoniza el nombre de provincia", () => {
    const parsed = addressInputSchema.safeParse({
      label: "Casa",
      recipientName: "Daniela Macías",
      recipientIdNumber: "1312345678",
      phone: "+593 98 111 2233",
      province: "manabi",
      city: "Manta",
      streetAddress: "Av. Flavio Reyes y Calle 23",
      reference: "Edificio esquinero blanco frente a la farmacia",
      postalCode: "130203",
      isDefault: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.province).toBe("Manabí");
      expect(parsed.data.phone).toBe("0981112233");
      expect(parsed.data.isDefault).toBe(true);
    }
  });

  it("rechaza provincias fuera de Ecuador o referencias menores a 5 caracteres", () => {
    const invalidProvince = addressInputSchema.safeParse({
      label: "Oficina",
      recipientName: "Daniela Macías",
      recipientIdNumber: "1312345678",
      phone: "0981112233",
      province: "Bogotá",
      city: "Manta",
      streetAddress: "Av. Malecón Jaime Chávez",
      reference: "Junto al banco principal",
    });
    expect(invalidProvince.success).toBe(false);

    const shortReference = addressInputSchema.safeParse({
      label: "Casa",
      recipientName: "Daniela Macías",
      recipientIdNumber: "1312345678",
      phone: "0981112233",
      province: "Manabí",
      city: "Manta",
      streetAddress: "Av. Malecón Jaime Chávez",
      reference: "Casa",
    });
    expect(shortReference.success).toBe(false);
  });
});

describe("guestCartItemSchema y consolidateGuestCartItems", () => {
  it("valida límites de cantidad entre 1 y 50 por variante", () => {
    expect(
      guestCartItemSchema.safeParse({ variantId: SAMPLE_UUID_A, quantity: 3 })
        .success,
    ).toBe(true);
    expect(
      guestCartItemSchema.safeParse({ variantId: SAMPLE_UUID_A, quantity: 0 })
        .success,
    ).toBe(false);
    expect(
      guestCartItemSchema.safeParse({ variantId: SAMPLE_UUID_A, quantity: 51 })
        .success,
    ).toBe(false);
    expect(
      guestCartArraySchema.safeParse([
        { variantId: SAMPLE_UUID_A, quantity: 2 },
      ]).success,
    ).toBe(true);
  });

  it("suma variantes duplicadas, acota a 50 unidades e ignora entradas corruptas", () => {
    const consolidated = consolidateGuestCartItems([
      { variantId: SAMPLE_UUID_A.toUpperCase(), quantity: 30 },
      { variantId: SAMPLE_UUID_B, quantity: 2 },
      { variantId: SAMPLE_UUID_A, quantity: 25 },
      { variantId: "uuid-invalido", quantity: 4 },
      { variantId: SAMPLE_UUID_B, quantity: 0 },
    ]);

    expect(consolidated).toEqual([
      { variantId: SAMPLE_UUID_A, quantity: 50 },
      { variantId: SAMPLE_UUID_B, quantity: 2 },
    ]);
  });
});
