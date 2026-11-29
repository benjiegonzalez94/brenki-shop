import type { NextConfig } from "next";

/**
 * Extrae de forma segura los orígenes HTTP/HTTPS y WebSocket de `NEXT_PUBLIC_SUPABASE_URL`
 * cuando está configurada, permitiendo instancias locales en desarrollo o dominios propios
 * sin debilitar la política con comodines amplios.
 */
function getConfiguredSupabaseOrigins(): {
  httpOrigin: string | null;
  wsOrigin: string | null;
} {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl) {
    return { httpOrigin: null, wsOrigin: null };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { httpOrigin: null, wsOrigin: null };
    }

    // Si ya está cubierto por el patrón estándar `https://*.supabase.co`, evita duplicados.
    if (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".supabase.co")
    ) {
      return { httpOrigin: null, wsOrigin: null };
    }

    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return {
      httpOrigin: parsed.origin,
      wsOrigin: `${wsProtocol}//${parsed.host}`,
    };
  } catch {
    return { httpOrigin: null, wsOrigin: null };
  }
}

/**
 * Construye la política Content-Security-Policy (CSP) siguiendo recomendaciones OWASP.
 * Se mantiene estricta en producción y habilita únicamente orígenes autorizados
 * para Supabase, la pasarela PayPhone Ecuador y herramientas de preview fuera de producción.
 */
function buildContentSecurityPolicy(): string {
  const isDevelopment = process.env.NODE_ENV !== "production";
  const isNonProduction = isDevelopment || process.env.VERCEL_ENV === "preview";
  const { httpOrigin: customSupabaseOrigin, wsOrigin: customSupabaseWsOrigin } =
    getConfiguredSupabaseOrigins();

  // En desarrollo React requiere 'unsafe-eval' para reconstruir stack traces de depuración;
  // en producción se prohíbe estrictamente para mitigar inyección de código (XSS).
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ...(isNonProduction ? ["https://vercel.live"] : []),
  ];

  const styleSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isNonProduction ? ["https://vercel.live"] : []),
  ];

  const imgSrc = [
    "'self'",
    "data:",
    "blob:",
    "https://*.supabase.co",
    ...(customSupabaseOrigin ? [customSupabaseOrigin] : []),
    ...(isNonProduction ? ["https://vercel.live", "https://vercel.com"] : []),
  ];

  const fontSrc = [
    "'self'",
    "data:",
    ...(isNonProduction
      ? ["https://vercel.live", "https://assets.vercel.com"]
      : []),
  ];

  const connectSrc = [
    "'self'",
    "https://*.supabase.co",
    "wss://*.supabase.co",
    ...(customSupabaseOrigin ? [customSupabaseOrigin] : []),
    ...(customSupabaseWsOrigin ? [customSupabaseWsOrigin] : []),
    "https://pay.payphonetodoesposible.com",
    ...(isNonProduction
      ? ["https://vercel.live", "wss://ws-us3.pusher.com"]
      : []),
  ];

  const frameSrc = [
    "'self'",
    "https://pay.payphonetodoesposible.com",
    ...(isNonProduction ? ["https://vercel.live"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    `style-src ${styleSrc.join(" ")}`,
    `img-src ${imgSrc.join(" ")}`,
    `font-src ${fontSrc.join(" ")}`,
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${frameSrc.join(" ")}`,
    // Bloquea plugins heredados (Flash/ActiveX) y previene clickjacking embebido.
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    // Permite únicamente envíos de formularios propios o hacia el checkout seguro de PayPhone.
    "form-action 'self' https://pay.payphonetodoesposible.com",
    // En producción/preview HTTPS exige actualización automática de subrecursos inseguros.
    ...(!isDevelopment ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

const securityHeaders = [
  {
    // Fuerza HTTPS durante 2 años incluyendo subdominios (HSTS preload).
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    // Protección adicional contra clickjacking para navegadores que no evalúen frame-ancestors.
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    // Evita MIME-sniffing de archivos subidos o respuestas sin tipo explícito.
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    // Envía solo el origen al navegar a dominios externos, protegiendo rutas y tokens en URL.
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Desactiva APIs sensibles del navegador no utilizadas por la tienda.
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Content-Security-Policy",
    value: buildContentSecurityPolicy(),
  },
];

const nextConfig: NextConfig = {
  // Oculta la cabecera X-Powered-By para reducir exposición de huella tecnológica.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
