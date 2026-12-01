import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isSupabaseConfigured } from "@/lib/env";
import { isSafeRelativePath } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";

/**
 * Tipos de verificación OTP por correo soportados por Supabase Auth
 * (confirmación de alta, recuperación de contraseña, enlace mágico y cambio de correo).
 */
const emailOtpTypeSchema = z.enum([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Construye una respuesta de redirección HTTP con cabeceras anti-caché estrictas
 * para impedir que CDNs o proxies intermedios almacenen cookies de sesión recién emitidas.
 */
function buildNoStoreRedirect(destination: URL): NextResponse {
  const response = NextResponse.redirect(destination);
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, must-revalidate, max-age=0",
  );
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

/**
 * Route Handler de retorno para flujos PKCE (`code`) y enlaces verificados (`token_hash` + `type`)
 * de Supabase Auth. Valida estrictamente el destino `next` contra Open Redirect (CWE-601).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const fallbackErrorUrl = new URL("/login?error=auth_callback_failed", origin);

  if (!isSupabaseConfigured()) {
    return buildNoStoreRedirect(fallbackErrorUrl);
  }

  const rawCode = searchParams.get("code")?.trim() ?? "";
  const rawTokenHash = searchParams.get("token_hash")?.trim() ?? "";
  const rawOtpType = searchParams.get("type")?.trim() ?? "";
  const rawNext = searchParams.get("next");

  // Solo permite rutas internas relativas del mismo origen; cualquier intento externo cae en `/cuenta`.
  const safeDestinationPath =
    rawNext && isSafeRelativePath(rawNext) ? rawNext : "/cuenta";

  try {
    const supabase = await createClient();

    if (rawCode.length > 0) {
      const { error } = await supabase.auth.exchangeCodeForSession(rawCode);
      if (error) {
        return buildNoStoreRedirect(fallbackErrorUrl);
      }

      return buildNoStoreRedirect(new URL(safeDestinationPath, origin));
    }

    if (rawTokenHash.length > 0 && rawOtpType.length > 0) {
      const parsedType = emailOtpTypeSchema.safeParse(rawOtpType);
      if (!parsedType.success) {
        return buildNoStoreRedirect(fallbackErrorUrl);
      }

      const otpType: EmailOtpType = parsedType.data;
      const { error } = await supabase.auth.verifyOtp({
        token_hash: rawTokenHash,
        type: otpType,
      });

      if (error) {
        return buildNoStoreRedirect(fallbackErrorUrl);
      }

      return buildNoStoreRedirect(new URL(safeDestinationPath, origin));
    }

    return buildNoStoreRedirect(fallbackErrorUrl);
  } catch {
    return buildNoStoreRedirect(fallbackErrorUrl);
  }
}
