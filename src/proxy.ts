import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Proxy principal de Next.js 16 (runtime Node.js por defecto).
 * Intercepta las peticiones de páginas para refrescar la sesión de Supabase
 * y bloquear accesos no autenticados a `/cuenta` y `/admin`.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Ejecuta el proxy en todas las rutas excepto:
     * - _next/static (archivos estáticos compilados)
     * - _next/image (optimizador de imágenes de Next.js)
     * - favicon.ico, sitemap.xml, robots.txt (archivos de metadatos)
     * - recursos estáticos multimedia y fuentes (svg, png, jpg, webp, avif, woff2, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2)$).*)",
  ],
};
