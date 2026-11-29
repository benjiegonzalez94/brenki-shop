import { createBrowserClient } from "@supabase/ssr";

import { getPublicEnv } from "@/lib/env";

/**
 * Crea un cliente de Supabase para componentes ejecutados en el navegador (Client Components).
 * Utiliza únicamente la llave pública anónima (`NEXT_PUBLIC_SUPABASE_ANON_KEY`);
 * toda la seguridad de acceso a datos depende de Row Level Security (RLS) en PostgreSQL.
 */
export function createClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicEnv();

  return createBrowserClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
