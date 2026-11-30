import { createClient } from "@supabase/supabase-js";

import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Crea un cliente público y sin estado (stateless) de Supabase para consultas
 * de solo lectura en el servidor (catálogo, facetas y configuración pública).
 *
 * Regla arquitectónica Next.js 16 (`cacheComponents: true`):
 * No accede a `cookies()` ni persiste sesiones en memoria, por lo que puede
 * invocarse de forma segura dentro de ámbitos `'use cache'` sin degradar el
 * prerenderizado estático ni provocar fugas de sesión entre usuarios.
 */
export function createPublicServerClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicEnv();

  return createClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
