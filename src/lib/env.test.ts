import { afterEach, describe, expect, it } from "vitest";

import { getMetadataBaseUrl, getServerEnv, isSupabaseConfigured } from "@/lib/env";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("getMetadataBaseUrl", () => {
  it("usa NEXT_PUBLIC_APP_URL cuando es una URL HTTP/HTTPS válida", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://shop.brenki.ec";
    expect(getMetadataBaseUrl().toString()).toBe("https://shop.brenki.ec/");
  });

  it("recurre de forma segura a https://brenki.ec ante valores vacíos o inválidos", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(getMetadataBaseUrl().toString()).toBe("https://brenki.ec/");

    process.env.NEXT_PUBLIC_APP_URL = "   ";
    expect(getMetadataBaseUrl().toString()).toBe("https://brenki.ec/");

    process.env.NEXT_PUBLIC_APP_URL = "javascript:alert(1)";
    expect(getMetadataBaseUrl().toString()).toBe("https://brenki.ec/");

    process.env.NEXT_PUBLIC_APP_URL = "brenki.ec";
    expect(getMetadataBaseUrl().toString()).toBe("https://brenki.ec/");
  });
});

describe("isSupabaseConfigured y getServerEnv", () => {
  it("reporta false si faltan variables públicas de Supabase o son inválidas", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(isSupabaseConfigured()).toBe(false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "ftp://invalido.example.com";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-de-prueba";
    expect(isSupabaseConfigured()).toBe(false);
  });

  it("rechaza RESEND_FROM_EMAIL con inyección de saltos de línea (CRLF)", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-solo-test";
    process.env.RESEND_FROM_EMAIL =
      "Brenki\r\nBcc: atacante@evil.com <pedidos@brenki.ec>";

    expect(() => getServerEnv()).toThrow(/RESEND_FROM_EMAIL/);
  });

  it("nunca expone el valor real de secretos en mensajes de error", () => {
    const secretSentinel = "SECRET_VALUE_MUST_NOT_LEAK_12345";
    process.env.SUPABASE_SERVICE_ROLE_KEY = secretSentinel;
    process.env.PAYPHONE_API_URL = "javascript:alert(1)";

    expect(() => getServerEnv()).toThrow(/PAYPHONE_API_URL/);
    try {
      getServerEnv();
    } catch (error) {
      expect(String(error)).not.toContain(secretSentinel);
    }
  });
});
