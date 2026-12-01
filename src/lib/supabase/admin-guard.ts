import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types/domain";

/**
 * Contexto verificado de administrador retornado por `requireAdmin()`.
 */
export interface VerifiedAdminContext {
  userId: string;
  email: string;
  fullName: string | null;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

/**
 * Verifica criptográficamente la sesión y el rol `admin` en `public.profiles`.
 * Constituye la segunda capa de defensa (junto a `src/proxy.ts` y RLS en PostgreSQL)
 * para todas las Server Actions administrativas.
 */
export async function requireAdmin(): Promise<
  ActionResult<VerifiedAdminContext>
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "El servicio de base de datos no está configurado.",
      },
    };
  }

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
        message: "Debes iniciar sesión como administrador para continuar.",
      },
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== "admin") {
    return {
      ok: false,
      error: {
        code: "FORBIDDEN",
        message: "No tienes permisos de administrador para realizar esta acción.",
      },
    };
  }

  return {
    ok: true,
    data: {
      userId: user.id,
      email: profile.email || user.email || "",
      fullName: profile.full_name,
      supabase,
    },
  };
}

/**
 * Guardia para Server Components dentro de `/admin/*`.
 * Redirige a `/login?next=/admin` si no hay sesión o a `/cuenta` si el usuario no es admin.
 */
export async function requireAdminPage(): Promise<VerifiedAdminContext> {
  if (!isSupabaseConfigured()) {
    redirect("/login?reason=not_configured");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/cuenta?error=admin_required");
  }

  return {
    userId: user.id,
    email: profile.email || user.email || "",
    fullName: profile.full_name,
    supabase,
  };
}
