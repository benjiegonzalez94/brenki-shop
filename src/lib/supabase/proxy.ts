import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";

/**
 * Prefijos de rutas que requieren una sesión autenticada válida.
 * Nota de defensa en profundidad: este proxy verifica autenticación;
 * la verificación del rol `admin` se refuerza además en `requireAdmin()` y en RLS de PostgreSQL.
 */
const PROTECTED_ROUTE_PREFIXES = ["/cuenta", "/admin"] as const;

/**
 * Origen ficticio inerte usado exclusivamente para verificar mediante el parser WHATWG URL
 * que una ruta relativa jamás resuelva hacia un host externo.
 */
const SAFE_ORIGIN_SENTINEL = "https://brenki.invalid";

/**
 * Determina si la ruta solicitada corresponde a un área privada o administrativa.
 * Normaliza a minúsculas y compara coincidencia exacta o prefijo con `/` para evitar
 * evasiones por capitalización o falsos positivos en rutas similares.
 */
export function isProtectedPath(pathname: string): boolean {
  const normalizedPathname = pathname.toLowerCase();
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) =>
      normalizedPathname === prefix ||
      normalizedPathname.startsWith(`${prefix}/`),
  );
}

/**
 * Valida estrictamente que una ruta de retorno post-login sea relativa al mismo origen
 * para mitigar redirecciones abiertas (Open Redirect / CWE-601) y ataques CRLF.
 *
 * Bloquea vectores conocidos: `//evil.com`, `/\evil.com`, `/\t/evil.com`,
 * caracteres de control ASCII (`\r`, `\n`, `\t`, `\0`) y esquemas absolutos (`https:`, `javascript:`).
 */
export function isSafeRelativePath(candidate: string): boolean {
  if (candidate.length === 0 || candidate !== candidate.trim()) {
    return false;
  }

  // Rechaza caracteres de control ASCII (CRLF, tabs, null bytes) y barras invertidas,
  // ya que los navegadores normalizan `\` a `/` e ignoran tabs/newlines en URLs.
  if (/[\u0000-\u001F\u007F\\]/.test(candidate)) {
    return false;
  }

  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return false;
  }

  try {
    const parsed = new URL(candidate, SAFE_ORIGIN_SENTINEL);
    return parsed.origin === SAFE_ORIGIN_SENTINEL;
  } catch {
    return false;
  }
}

/**
 * Aplica cabeceras anti-caché estrictas a respuestas de redirección vinculadas a autenticación
 * para impedir que proxies intermedios o CDNs almacenen redirecciones o cookies de sesión.
 */
function applyNoStoreHeaders(response: NextResponse): void {
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, must-revalidate, max-age=0",
  );
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
}

/**
 * Refresca la sesión de Supabase SSR en cada petición que atraviesa `src/proxy.ts`
 * y protege las rutas `/cuenta` y `/admin` contra accesos no autenticados.
 *
 * Si Supabase aún no está configurado en el entorno local, permite navegar el catálogo público
 * sin lanzar excepciones y redirige las rutas privadas a `/login?reason=not_configured`.
 */
export async function updateSession(
  request: NextRequest,
): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    if (isProtectedPath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("reason", "not_configured");

      const redirectResponse = NextResponse.redirect(loginUrl);
      applyNoStoreHeaders(redirectResponse);
      return redirectResponse;
    }

    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  // Acumulan cookies y cabeceras anti-caché a través de múltiples invocaciones de `setAll`:
  // `@supabase/ssr` entrega las cabeceras anti-caché solo en la primera escritura por cliente.
  const appliedCookies = new Map<
    string,
    { value: string; options: CookieOptions }
  >();
  const appliedHeaders = new Map<string, string>();

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicEnv();

  const supabase = createServerClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // Sincroniza cookies renovadas en la petición para que los Server Components
          // reciban el token actualizado en el mismo ciclo de renderizado.
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            appliedCookies.set(name, { value, options });
          });

          Object.entries(headers).forEach(([key, value]) => {
            appliedHeaders.set(key, value);
          });

          supabaseResponse = NextResponse.next({ request });

          appliedCookies.forEach(({ value, options }, name) => {
            supabaseResponse.cookies.set(name, value, options);
          });

          // Reaplica todas las cabeceras anti-caché acumuladas de @supabase/ssr para impedir
          // que un CDN almacene respuestas con cookies de sesión incluso tras varias escrituras.
          appliedHeaders.forEach((value, key) => {
            supabaseResponse.headers.set(key, value);
          });
        },
      },
    },
  );

  // Se utiliza `getUser()` y nunca `getSession()` en servidor porque `getUser()`
  // revalida criptográficamente el JWT contra Supabase Auth en cada petición.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";

    if (isSafeRelativePath(pathname)) {
      loginUrl.searchParams.set("next", pathname);
    }

    const redirectResponse = NextResponse.redirect(loginUrl);

    // Preserva cualquier cookie limpiada o actualizada durante `getUser()` antes de redirigir.
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    appliedHeaders.forEach((value, key) => {
      redirectResponse.headers.set(key, value);
    });
    applyNoStoreHeaders(redirectResponse);

    return redirectResponse;
  }

  return supabaseResponse;
}
