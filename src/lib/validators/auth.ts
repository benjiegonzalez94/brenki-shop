import { z } from "zod";

import {
  isValidEcuadorPhone,
  normalizeEcuadorPhone,
  sanitizeAccountText,
} from "./account";

/**
 * Esquema reutilizable para direcciones de correo electrónico:
 * recorta espacios laterales, convierte a minúsculas y valida sintaxis estándar RFC.
 */
const normalizedEmailSchema = z
  .string({ error: "Ingresa tu correo electrónico." })
  .trim()
  .toLowerCase()
  .max(254, "El correo electrónico no puede superar los 254 caracteres.")
  .pipe(
    z.email({
      error: "Ingresa una dirección de correo electrónico válida.",
    }),
  );

/**
 * Política de contraseña segura para clientes de Brenki Shop:
 * mínimo 8 caracteres, máximo 128 caracteres, al menos una letra y al menos un número.
 */
const strongPasswordSchema = z
  .string({ error: "Ingresa una contraseña." })
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(128, "La contraseña no puede superar los 128 caracteres.")
  .refine(
    (password) => /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(password),
    "La contraseña debe contener al menos una letra.",
  )
  .refine(
    (password) => /\d/.test(password),
    "La contraseña debe contener al menos un número.",
  );

/**
 * Parámetro opcional de ruta de retorno post-autenticación.
 * Nota de seguridad: la prevención efectiva contra Open Redirect se aplica siempre con `isSafeRelativePath`.
 */
const optionalNextPathSchema = z
  .string()
  .optional()
  .transform((rawValue) => {
    if (rawValue === undefined) {
      return undefined;
    }
    const trimmed = rawValue.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  });

/**
 * Teléfono opcional en registro: admite cadena vacía o `undefined` sin bloquear el alta,
 * pero exige formato ecuatoriano válido si el comprador decide ingresarlo.
 */
const optionalEcuadorSignUpPhoneSchema = z
  .string()
  .optional()
  .transform((rawValue) => {
    if (rawValue === undefined) {
      return undefined;
    }
    const trimmed = sanitizeAccountText(rawValue);
    return trimmed.length === 0 ? undefined : trimmed;
  })
  .refine(
    (value) => value === undefined || isValidEcuadorPhone(value),
    "Ingresa un número de teléfono válido de Ecuador (ej. 0991234567 o +593991234567).",
  )
  .transform((value) =>
    value === undefined ? undefined : normalizeEcuadorPhone(value),
  );

/**
 * Esquema Zod para inicio de sesión con correo y contraseña (`/login`).
 */
export const signInSchema = z.object({
  email: normalizedEmailSchema,
  password: z
    .string({ error: "Ingresa tu contraseña." })
    .min(1, "Ingresa tu contraseña.")
    .max(128, "La contraseña excede la longitud máxima permitida."),
  next: optionalNextPathSchema,
});

/**
 * Esquema Zod para registro de nueva cuenta (`/registro`) con consentimiento explícito LOPDP Ecuador.
 */
export const signUpSchema = z.object({
  fullName: z
    .string({ error: "Ingresa tu nombre completo." })
    .transform(sanitizeAccountText)
    .pipe(
      z
        .string()
        .min(2, "El nombre completo debe tener al menos 2 caracteres.")
        .max(100, "El nombre completo no puede superar los 100 caracteres."),
    ),
  phone: optionalEcuadorSignUpPhoneSchema,
  email: normalizedEmailSchema,
  password: strongPasswordSchema,
  acceptPrivacyPolicy: z.literal(true, {
    error:
      "Debes aceptar la política de protección de datos personales (LOPDP).",
  }),
  next: optionalNextPathSchema,
});

/**
 * Esquema Zod para solicitar enlace de recuperación de contraseña (`/recuperar-clave`).
 */
export const passwordResetRequestSchema = z.object({
  email: normalizedEmailSchema,
});

/**
 * Esquema Zod para establecer una nueva contraseña verificando coincidencia exacta (`/actualizar-clave`).
 */
export const passwordUpdateSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z
      .string({ error: "Confirma tu nueva contraseña." })
      .min(1, "Confirma tu nueva contraseña."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas ingresadas no coinciden.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type PasswordResetRequestInput = z.infer<
  typeof passwordResetRequestSchema
>;
export type PasswordUpdateInput = z.infer<typeof passwordUpdateSchema>;
