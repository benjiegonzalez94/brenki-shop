import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Crea un cliente tipado de Supabase aislado por petición para Server Components,
 * Server Actions y Route Handlers usando la API asíncrona `cookies()` de Next.js 16.
 * Nunca reutilizar una misma instancia entre peticiones para evitar fuga de sesiones.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicEnv();

  return createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // En Next.js, los Server Components no pueden modificar cabeceras HTTP
            // durante el renderizado. Se ignora de forma segura porque `src/proxy.ts`
            // ya refresca y sincroniza las cookies de sesión antes de renderizar la ruta.
          }
        },
      },
    },
  );
}
