import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import {
  getCatalogSearchResults,
  getFeaturedProducts,
  getProductDetailBySlug,
  getPublicStoreSettings,
  getRelatedProducts,
} from "@/lib/catalog/queries";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("queries — Validación estricta de slugs y resiliencia en CI sin .env.local", () => {
  it("retorna null de forma segura ante slugs con %, espacios, mayúsculas o caracteres especiales", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://xyzcompany.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";

    const invalidSlugs = [
      "",
      "   ",
      "Camiseta-Oversize-Basica-Brenki",
      "camiseta oversize",
      "camiseta%20oversize",
      "%E0%A4%A",
      "100%",
      "../etc/passwd",
      "-camiseta",
      "camiseta-",
      "camiseta--oversize",
      "camiseta_oversize",
      "a".repeat(121),
    ];

    for (const badSlug of invalidSlugs) {
      await expect(getProductDetailBySlug(badSlug)).resolves.toBeNull();
    }
  });

  it("opera sin errores cuando NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY están vacías (GitHub Actions CI)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";

    const searchResult = await getCatalogSearchResults({
      q: "oversize",
      sort: "newest",
    });
    expect(searchResult.products).toEqual([]);
    expect(searchResult.totalCount).toBe(0);
    expect(searchResult.appliedFilters).toEqual({
      q: "oversize",
      inStockOnly: false,
      sort: "newest",
    });

    await expect(
      getProductDetailBySlug("camiseta-oversize-basica-brenki"),
    ).resolves.toBeNull();
    await expect(getFeaturedProducts(4)).resolves.toEqual([]);
    await expect(
      getRelatedProducts(
        "550e8400-e29b-41d4-a716-446655440000",
        "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      ),
    ).resolves.toEqual([]);

    const settings = await getPublicStoreSettings();
    expect(settings.storeName).toBe("Brenki");
    expect(settings.whatsappEnabled).toBe(false);
    expect(settings.whatsapp).toBe("");
  });
});
