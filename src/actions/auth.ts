"use server";

import type { User } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { getMetadataBaseUrl, isSupabaseConfigured } from "@/lib/env";
import { isSafeRelativePath } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";
import { extractZodFieldErrors } from "@/lib/validators/account";
import {
  passwordResetRequestSchema,
  passwordUpdateSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validators/auth";
import type { SessionUserSummary } from "@/types/account";
import type { Database } from "@/types/database.types";
import type { ActionResult, UserRole } from "@/types/domain";

type ProfileRow = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "email" | "full_name" | "phone" | "id_number" | "role"
>;

/**
 * Construye el resumen de usuario combinando la fila de `public.profiles` con respaldos
 * seguros desde `auth.users` sin elevar jamás privilegios por defecto.
 */
function buildSessionUserSummary(
  authUser: User,
  profileRow: ProfileRow | null,
): SessionUserSummary {
  const metadataFullName =
    typeof authUser.user_metadata?.full_name === "string" &&
    authUser.user_metadata.full_name.trim().length > 0
      ? authUser.user_metadata.full_name.trim()
      : null;

  const metadataPhone =
    typeof authUser.user_metadata?.phone === "string" &&
    authUser.user_metadata.phone.trim().length > 0
      ? authUser.user_metadata.phone.trim()
      : null;

  const resolvedRole: UserRole =
    profileRow?.role === "admin" ? "admin" : "customer";

  return {
    id: profileRow?.id ?? authUser.id,
    email: profileRow?.email ?? authUser.email ?? "",
    fullName: profileRow?.full_name ?? metadataFullName,
    phone: profileRow?.phone ?? metadataPhone,
    idNumber: profileRow?.id_number ?? null,
    role: resolvedRole,
  };
}

/**
 * Resuelve de forma segura la ruta de redirección posterior al inicio de sesión o registro,
 * bloqueando cualquier intento de redirección abierta hacia dominios externos.
 */
function resolveSafePostAuthRedirect(candidate?: string): string {
  if (candidate && isSafeRelativePath(candidate)) {
    return candidate;
  }
  return "/cuenta";
}

/**
 * Obtiene el resumen de sesión actual del usuario autenticado leyendo `auth.getUser()`
 * y su perfil comercial en `public.profiles`. Si Supabase no está configurado o no hay sesión,
 * retorna `{ ok: true, data: null }`.
 */
export async function getSessionSummaryAction(): Promise<
  ActionResult<SessionUserSummary | null>
> {
  if (!isSupabaseConfigured()) {
    return { ok: true, data: null };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { ok: true, data: null };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, phone, id_number, role")
      .eq("id", user.id)
      .maybeSingle();

    return {
      ok: true,
      data: buildSessionUserSummary(user, profile ?? null),
    };
  } catch {
    return { ok: true, data: null };
  }
}

/**
 * Inicia sesión con correo electrónico y contraseña validando credenciales contra Supabase Auth.
 * Emplea mensajes genéricos ante fallos de autenticación para mitigar enumeración de cuentas (OWASP).
 */
export async function signInAction(input: {
  email: string;
  password: string;
  next?: string;
}): Promise<ActionResult<{ redirectTo: string; user: SessionUserSummary }>> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los datos ingresados para iniciar sesión.",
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
          "El servicio de autenticación no está disponible en este momento.",
      },
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      if (error?.status === 429 || error?.code === "over_request_rate_limit") {
        return {
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message:
              "Demasiados intentos de inicio de sesión. Espera unos minutos e inténtalo nuevamente.",
          },
        };
      }

      if (
        error?.code === "email_not_confirmed" ||
        error?.message?.toLowerCase().includes("email not confirmed")
      ) {
        return {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message:
              "Debes confirmar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada o spam.",
          },
        };
      }

      return {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "El correo electrónico o la contraseña son incorrectos.",
        },
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, phone, id_number, role")
      .eq("id", data.user.id)
      .maybeSingle();

    const redirectTo = resolveSafePostAuthRedirect(parsed.data.next);
    revalidatePath("/", "layout");

    return {
      ok: true,
      data: {
        redirectTo,
        user: buildSessionUserSummary(data.user, profile ?? null),
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos procesar tu inicio de sesión en este momento. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Registra una nueva cuenta de cliente exigiendo consentimiento explícito LOPDP Ecuador.
 * El trigger `handle_new_user` en PostgreSQL crea el perfil con rol `customer` de forma segura.
 */
export async function signUpAction(input: {
  fullName: string;
  phone?: string;
  email: string;
  password: string;
  acceptPrivacyPolicy: boolean;
  next?: string;
}): Promise<
  ActionResult<{ requiresEmailConfirmation: boolean; redirectTo: string }>
> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los campos del formulario de registro.",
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
          "El registro de cuentas no está disponible temporalmente en este entorno.",
      },
    };
  }

  try {
    const safeNext = resolveSafePostAuthRedirect(parsed.data.next);
    const origin = getMetadataBaseUrl().origin;
    const supabase = await createClient();

    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          phone: parsed.data.phone || null,
        },
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      },
    });

    if (error) {
      if (error.status === 429 || error.code === "over_request_rate_limit") {
        return {
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message:
              "Has realizado demasiados intentos seguidos. Por favor espera unos minutos antes de continuar.",
          },
        };
      }

      if (
        error.code === "user_already_exists" ||
        error.message.toLowerCase().includes("already registered")
      ) {
        return {
          ok: false,
          error: {
            code: "CONFLICT",
            message:
              "Ya existe una cuenta registrada con este correo electrónico. Inicia sesión o recupera tu contraseña.",
          },
        };
      }

      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No fue posible completar el registro en este momento. Inténtalo nuevamente.",
        },
      };
    }

    const requiresEmailConfirmation = !data.session;
    if (!requiresEmailConfirmation) {
      revalidatePath("/", "layout");
    }

    return {
      ok: true,
      data: {
        requiresEmailConfirmation,
        redirectTo: safeNext,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un inconveniente inesperado al crear tu cuenta. Inténtalo nuevamente.",
      },
    };
  }
}

/**
 * Cierra la sesión activa del usuario limpiando las cookies de autenticación SSR.
 */
export async function signOutAction(): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured()) {
    return { ok: true, data: null };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos cerrar tu sesión correctamente. Inténtalo de nuevo.",
        },
      };
    }

    revalidatePath("/", "layout");
    return { ok: true, data: null };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "No pudimos cerrar tu sesión correctamente. Inténtalo de nuevo.",
      },
    };
  }
}

/**
 * Envía el enlace de restablecimiento de contraseña hacia `/auth/callback?next=/actualizar-clave`.
 * Retorna siempre un mensaje uniforme para evitar enumeración de usuarios registrados (OWASP).
 */
export async function requestPasswordResetAction(input: {
  email: string;
}): Promise<ActionResult<{ message: string }>> {
  const parsed = passwordResetRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Ingresa una dirección de correo electrónico válida.",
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
          "El servicio de recuperación de contraseña no está disponible en este momento.",
      },
    };
  }

  const genericSafeMessage =
    "Si el correo electrónico está registrado en Brenki Shop, te enviaremos un enlace seguro para restablecer tu contraseña en los próximos minutos.";

  try {
    const origin = getMetadataBaseUrl().origin;
    const supabase = await createClient();

    const { error } = await supabase.auth.resetPasswordForEmail(
      parsed.data.email,
      {
        redirectTo: `${origin}/auth/callback?next=/actualizar-clave`,
      },
    );

    if (error?.status === 429 || error?.code === "over_request_rate_limit") {
      return {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message:
            "Has solicitado demasiados enlaces en poco tiempo. Espera unos minutos antes de volver a intentarlo.",
        },
      };
    }

    return {
      ok: true,
      data: {
        message: genericSafeMessage,
      },
    };
  } catch {
    return {
      ok: true,
      data: {
        message: genericSafeMessage,
      },
    };
  }
}

/**
 * Actualiza la contraseña del usuario autenticado (tras validar su enlace de recuperación o desde su sesión).
 */
export async function updatePasswordAction(input: {
  password: string;
  confirmPassword: string;
}): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = passwordUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          parsed.error.issues[0]?.message ??
          "Verifica la nueva contraseña y su confirmación.",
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
          "El servicio de autenticación no está disponible en este momento.",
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
            "Tu sesión de recuperación expiró o no es válida. Solicita un nuevo enlace para cambiar tu contraseña.",
        },
      };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (updateError) {
      if (
        updateError.code === "same_password" ||
        updateError.message.toLowerCase().includes("different from the old")
      ) {
        return {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message:
              "La nueva contraseña debe ser diferente a la que utilizabas anteriormente.",
          },
        };
      }

      return {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            "No pudimos actualizar tu contraseña en este momento. Inténtalo nuevamente.",
        },
      };
    }

    revalidatePath("/cuenta");
    return {
      ok: true,
      data: {
        redirectTo: "/cuenta",
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          "Ocurrió un error inesperado al actualizar tu contraseña. Inténtalo nuevamente.",
      },
    };
  }
}
