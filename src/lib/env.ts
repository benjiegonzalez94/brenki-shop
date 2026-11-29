import { z } from "zod";

/**
 * Valida cadenas de URL permitiendo exclusivamente protocolos HTTP/HTTPS
 * para evitar inyección de esquemas peligrosos (`javascript:`, `data:`, etc.).
 */
const httpUrlSchema = (variableName: string) =>
  z.url({
    protocol: /^https?$/,
    message: `La variable ${variableName} debe ser una URL válida con protocolo http:// o https://.`,
  });

/**
 * Normaliza cadenas vacías o con solo espacios a `undefined` para facilitar
 * valores por defecto y campos opcionales en archivos `.env`.
 */
const emptyStringToUndefined = (value: unknown): unknown => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

/**
 * Valida un remitente de correo en formato simple (`pedidos@brenki.ec`)
 * o con nombre visible RFC (`Brenki Shop <pedidos@brenki.ec>`).
 */
const emailAddressSchema = z.email({
  message: "Debe contener una dirección de correo electrónico válida.",
});

const resendFromEmailSchema = z
  .string()
  .trim()
  .refine(
    (value) => !/[\r\n\0]/.test(value),
    "La variable RESEND_FROM_EMAIL no puede contener saltos de línea ni caracteres de control.",
  )
  .refine((value) => {
    const bracketMatch = /^.+<([^<>]+)>$/.exec(value);
    const extractedEmail = bracketMatch ? bracketMatch[1].trim() : value;
    return emailAddressSchema.safeParse(extractedEmail).success;
  }, "La variable RESEND_FROM_EMAIL debe tener formato 'correo@dominio.com' o 'Nombre <correo@dominio.com>'.");

const supabasePublicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: httpUrlSchema("NEXT_PUBLIC_SUPABASE_URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string({
      message: "Falta configurar NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    })
    .trim()
    .min(1, "La variable NEXT_PUBLIC_SUPABASE_ANON_KEY no puede estar vacía."),
});

const publicEnvSchema = supabasePublicSchema.extend({
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyStringToUndefined,
    httpUrlSchema("NEXT_PUBLIC_APP_URL").default("http://localhost:3000"),
  ),
});

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string({
      message: "Falta configurar SUPABASE_SERVICE_ROLE_KEY.",
    })
    .trim()
    .min(1, "La variable SUPABASE_SERVICE_ROLE_KEY no puede estar vacía."),
  PAYPHONE_TOKEN: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().min(1).optional(),
  ),
  PAYPHONE_STORE_ID: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().min(1).optional(),
  ),
  PAYPHONE_API_URL: z.preprocess(
    emptyStringToUndefined,
    httpUrlSchema("PAYPHONE_API_URL").default(
      "https://pay.payphonetodoesposible.com",
    ),
  ),
  RESEND_API_KEY: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().min(1).optional(),
  ),
  RESEND_FROM_EMAIL: z.preprocess(
    emptyStringToUndefined,
    resendFromEmailSchema.optional(),
  ),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Formatea errores de validación de entorno sin imprimir jamás el valor de los secretos.
 */
function formatEnvIssues(issues: z.core.$ZodIssue[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "entorno";
      return `- ${path}: ${issue.message}`;
    })
    .join("\n");
}

/**
 * Lee las variables públicas usando accesos estáticos `process.env.NEXT_PUBLIC_*`
 * para que Next.js/Turbopack las reemplace correctamente en el bundle del navegador.
 */
function readRawPublicEnv() {
  return {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/**
 * URL pública de respaldo usada para metadatos SEO/OpenGraph cuando `NEXT_PUBLIC_APP_URL`
 * aún no está definida en el entorno (por ejemplo, durante compilaciones limpias en CI).
 */
const DEFAULT_METADATA_BASE_URL = "https://brenki.ec";

/**
 * Retorna una instancia segura de `URL` para `metadataBase` de Next.js.
 * Valida `NEXT_PUBLIC_APP_URL` con Zod (solo `http:` o `https:`) y recurre al dominio
 * oficial de Brenki ante cadenas vacías o malformadas sin romper el renderizado ni el build.
 */
export function getMetadataBaseUrl(): URL {
  const rawAppUrl = emptyStringToUndefined(process.env.NEXT_PUBLIC_APP_URL);
  const parsed = httpUrlSchema("NEXT_PUBLIC_APP_URL").safeParse(rawAppUrl);

  return new URL(parsed.success ? parsed.data : DEFAULT_METADATA_BASE_URL);
}

/**
 * Verifica de forma segura si Supabase ya cuenta con URL y llave anónima válidas.
 * Permite compilar (`next build`) y renderizar rutas públicas antes de configurar `.env.local`.
 */
export function isSupabaseConfigured(): boolean {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    readRawPublicEnv();

  return supabasePublicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }).success;
}

/**
 * Valida y retorna las variables de entorno públicas requeridas en cliente y servidor.
 * Se ejecuta bajo demanda (lazy) para no romper `next build` sin archivo `.env.local`.
 *
 * @throws {Error} Si faltan variables públicas obligatorias o tienen formato inválido.
 */
export function getPublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse(readRawPublicEnv());

  if (!result.success) {
    throw new Error(
      `Configuración pública incompleta o inválida. Revisa tu archivo .env.local:\n${formatEnvIssues(result.error.issues)}`,
    );
  }

  return result.data;
}

/**
 * Valida y retorna las variables exclusivas de servidor (Service Role, PayPhone y Resend).
 * Bloquea cualquier intento de ejecución en el navegador como defensa contra fugas de secretos.
 *
 * @throws {Error} Si se invoca desde el cliente o si faltan variables críticas del servidor.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "Error de seguridad: getServerEnv() solo puede ejecutarse en el servidor.",
    );
  }

  const result = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    PAYPHONE_TOKEN: process.env.PAYPHONE_TOKEN,
    PAYPHONE_STORE_ID: process.env.PAYPHONE_STORE_ID,
    PAYPHONE_API_URL: process.env.PAYPHONE_API_URL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  });

  if (!result.success) {
    throw new Error(
      `Configuración de servidor incompleta o inválida. Verifica tus variables de entorno:\n${formatEnvIssues(result.error.issues)}`,
    );
  }

  return result.data;
}
