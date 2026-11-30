import { afterEach, describe, expect, it } from "vitest";

import {
  buildCatalogFilterQueryString,
  extractCatalogFacets,
  filterAndSortCatalogProducts,
  normalizeSearchText,
  parseCatalogSearchParams,
  resolveProductImageUrl,
} from "@/lib/catalog/filters";
import type {
  CatalogBrand,
  CatalogCategory,
  CatalogProductDetail,
} from "@/types/catalog";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

const MOCK_BRANDS: CatalogBrand[] = [
  {
    id: "brand-2",
    name: "Pacífico Studio",
    slug: "pacifico-studio",
    description: "Marca aliada invitada",
    logoUrl: null,
  },
  {
    id: "brand-1",
    name: "Brenki",
    slug: "brenki",
    description: "Esenciales urbanos hechos en Ecuador",
    logoUrl: "/brand/logo-wordmark-dark.webp",
  },
];

const MOCK_CATEGORIES: CatalogCategory[] = [
  {
    id: "cat-3",
    name: "Accesorios",
    slug: "accesorios",
    description: "Gorras y bolsos urbanos",
    sortOrder: 3,
    parentId: null,
  },
  {
    id: "cat-1",
    name: "Camisetas Oversize",
    slug: "camisetas-oversize",
    description: "Corte amplio estructurado",
    sortOrder: 1,
    parentId: null,
  },
  {
    id: "cat-2",
    name: "Ropa Urbana",
    slug: "ropa-urbana",
    description: "Prendas diarias",
    sortOrder: 2,
    parentId: null,
  },
];

function createCatalogFixtures(): CatalogProductDetail[] {
  return [
    {
      id: "prod-1",
      slug: "camiseta-oversize-basica-brenki",
      name: "Camiseta Oversize Básica Brenki",
      description: "Cuello reforzado en rib y caída estructurada.",
      composition: "80% Algodón / 20% Poliéster",
      basePriceCents: 2500,
      compareAtPriceCents: null,
      minEffectivePriceCents: 2500,
      isFeatured: true,
      totalStock: 13,
      inStock: true,
      brand: {
        id: "brand-1",
        name: "Brenki",
        slug: "brenki",
      },
      category: {
        id: "cat-1",
        name: "Camisetas Oversize",
        slug: "camisetas-oversize",
      },
      primaryImage: {
        id: "img-1",
        url: "/brand/brenki-basics-hero.webp",
        altText: "Camiseta Oversize Básica Brenki",
        colorName: null,
        sortOrder: 0,
        isPrimary: true,
      },
      secondaryImage: null,
      colors: [
        { colorName: "Negro", colorHex: "#0D0D0D", availableStock: 5 },
        { colorName: "Café", colorHex: "#9E725B", availableStock: 0 },
        { colorName: "Blanco", colorHex: "#FFFFFF", availableStock: 8 },
      ],
      availableSizes: ["M", "L"],
      createdAt: "2026-10-10T12:00:00.000Z",
      careInstructions: [
        {
          code: "wash_30",
          icon: "wash-30",
          label: "Lavar a máquina máx. 30°C",
        },
      ],
      sizeGuide: [
        {
          size: "M",
          chest_width_cm: 59,
          length_cm: 74,
          shoulder_cm: 56,
          sleeve_cm: 24,
        },
      ],
      images: [
        {
          id: "img-1",
          url: "/brand/brenki-basics-hero.webp",
          altText: "Camiseta Oversize Básica Brenki",
          colorName: null,
          sortOrder: 0,
          isPrimary: true,
        },
      ],
      variants: [
        {
          id: "var-1",
          sku: "BRK-BAS-NEGRO-M",
          colorName: "Negro",
          colorHex: "#0D0D0D",
          size: "M",
          stockQuantity: 5,
          lowStockThreshold: 3,
          effectivePriceCents: 2500,
          priceOverrideCents: null,
          isActive: true,
        },
        {
          id: "var-2",
          sku: "BRK-BAS-CAFE-L",
          colorName: "Café",
          colorHex: "#9E725B",
          size: "L",
          stockQuantity: 0,
          lowStockThreshold: 3,
          effectivePriceCents: 2500,
          priceOverrideCents: null,
          isActive: true,
        },
        {
          id: "var-3",
          sku: "BRK-BAS-BLANCO-L",
          colorName: "Blanco",
          colorHex: "#FFFFFF",
          size: "L",
          stockQuantity: 8,
          lowStockThreshold: 3,
          effectivePriceCents: 2500,
          priceOverrideCents: null,
          isActive: true,
        },
        {
          id: "var-inactive",
          sku: "BRK-BAS-ROSA-XXL",
          colorName: "Rosa",
          colorHex: "#F7C5C8",
          size: "XXL",
          stockQuantity: 20,
          lowStockThreshold: 3,
          effectivePriceCents: 2500,
          priceOverrideCents: null,
          isActive: false,
        },
      ],
    },
    {
      id: "prod-2",
      slug: "gorra-estructurada-manta",
      name: "Gorra Estructurada Manta",
      description: "Visera curva minimalista de algodón peinado.",
      composition: "100% Algodón",
      basePriceCents: 1800,
      compareAtPriceCents: 2200,
      minEffectivePriceCents: 1800,
      isFeatured: false,
      totalStock: 4,
      inStock: true,
      brand: {
        id: "brand-1",
        name: "Brenki",
        slug: "brenki",
      },
      category: {
        id: "cat-3",
        name: "Accesorios",
        slug: "accesorios",
      },
      primaryImage: null,
      secondaryImage: null,
      colors: [{ colorName: "negro", colorHex: "#0D0D0D", availableStock: 4 }],
      availableSizes: ["UNICA"],
      createdAt: "2026-11-15T15:30:00.000Z",
      careInstructions: [],
      sizeGuide: [],
      images: [],
      variants: [
        {
          id: "var-4",
          sku: "BRK-ACC-NEGRO-UNI",
          colorName: "negro",
          colorHex: "#0D0D0D",
          size: "UNICA",
          stockQuantity: 4,
          lowStockThreshold: 2,
          effectivePriceCents: 1800,
          priceOverrideCents: null,
          isActive: true,
        },
      ],
    },
    {
      id: "prod-3",
      slug: "hoodie-pesado-pacifico",
      name: "Hoodie Pesado Pacífico",
      description: "Felpa francesa de alto gramaje.",
      composition: "90% Algodón / 10% Poliéster",
      basePriceCents: 4800,
      compareAtPriceCents: null,
      minEffectivePriceCents: 4500,
      isFeatured: true,
      totalStock: 0,
      inStock: false,
      brand: {
        id: "brand-2",
        name: "Pacífico Studio",
        slug: "pacifico-studio",
      },
      category: {
        id: "cat-2",
        name: "Ropa Urbana",
        slug: "ropa-urbana",
      },
      primaryImage: null,
      secondaryImage: null,
      colors: [{ colorName: "Olivo", colorHex: "#6E961E", availableStock: 0 }],
      availableSizes: [],
      createdAt: "2026-11-28T18:00:00.000Z",
      careInstructions: [],
      sizeGuide: [],
      images: [],
      variants: [
        {
          id: "var-5",
          sku: "PAC-HOO-OLIVO-XS",
          colorName: "Olivo",
          colorHex: "#6E961E",
          size: "XS",
          stockQuantity: 0,
          lowStockThreshold: 2,
          effectivePriceCents: 4500,
          priceOverrideCents: 4500,
          isActive: true,
        },
        {
          id: "var-6",
          sku: "PAC-HOO-OLIVO-XL",
          colorName: "Olivo",
          colorHex: "#6E961E",
          size: "XL",
          stockQuantity: 0,
          lowStockThreshold: 2,
          effectivePriceCents: 5200,
          priceOverrideCents: 5200,
          isActive: true,
        },
      ],
    },
  ];
}

describe("normalizeSearchText", () => {
  it("elimina tildes, convierte a minúsculas y colapsa espacios múltiples", () => {
    expect(normalizeSearchText("  Camiseta   Básica   Café  ")).toBe(
      "camiseta basica cafe",
    );
    expect(normalizeSearchText("ALGODÓN PEINADO")).toBe("algodon peinado");
  });
});

describe("parseCatalogSearchParams", () => {
  it("retorna valores por defecto seguros cuando no recibe parámetros", () => {
    expect(parseCatalogSearchParams()).toEqual({
      inStockOnly: false,
      sort: "featured",
    });
  });

  it("valida, normaliza y sanea todos los parámetros válidos", () => {
    const parsed = parseCatalogSearchParams({
      q: "  camiseta\u0000\r\n  oversize  ",
      category: "  Camisetas-Oversize ",
      brand: "brenki",
      size: "xl",
      color: "  Café  ",
      minPriceDollars: "15",
      maxPriceDollars: "40.5",
      inStockOnly: "1",
      sort: "price_asc",
    });

    expect(parsed).toEqual({
      q: "camiseta oversize",
      category: "camisetas-oversize",
      brand: "brenki",
      size: "XL",
      color: "Café",
      minPriceDollars: 15,
      maxPriceDollars: 40.5,
      inStockOnly: true,
      sort: "price_asc",
    });
  });

  it("intercambia amigablemente minPriceDollars y maxPriceDollars cuando vienen invertidos", () => {
    const parsed = parseCatalogSearchParams({
      minPriceDollars: "60",
      maxPriceDollars: "20",
    });

    expect(parsed.minPriceDollars).toBe(20);
    expect(parsed.maxPriceDollars).toBe(60);
  });

  it("acota q a 80 caracteres y descarta parámetros malformados sin perder los válidos", () => {
    const longQuery = "a".repeat(120);
    const parsed = parseCatalogSearchParams({
      q: longQuery,
      category: "../etc/passwd",
      brand: "--invalido--",
      size: "XXXL",
      color: "<script>alert(1)</script>",
      minPriceDollars: "-5",
      maxPriceDollars: "99999",
      inStockOnly: "yes",
      sort: "random_order",
    });

    expect(parsed).toEqual({
      q: "a".repeat(80),
      inStockOnly: false,
      sort: "featured",
    });
  });

  it("toma el primer elemento cuando Next.js entrega arreglos de strings", () => {
    const parsed = parseCatalogSearchParams({
      category: ["accesorios", "ropa-urbana"],
      inStockOnly: ["true", "false"],
    });

    expect(parsed.category).toBe("accesorios");
    expect(parsed.inStockOnly).toBe(true);
  });
});

describe("buildCatalogFilterQueryString", () => {
  it("omite valores por defecto y retorna cadena vacía si no hay filtros activos", () => {
    expect(
      buildCatalogFilterQueryString({
        inStockOnly: false,
        sort: "featured",
        q: "   ",
      }),
    ).toBe("");
  });

  it("serializa únicamente filtros activos y mantiene simetría con parseCatalogSearchParams", () => {
    const queryString = buildCatalogFilterQueryString({
      q: "cafe",
      category: "camisetas-oversize",
      size: "L",
      minPriceDollars: 50,
      maxPriceDollars: 25,
      inStockOnly: true,
      sort: "price_desc",
    });

    expect(queryString).toBe(
      "?q=cafe&category=camisetas-oversize&size=L&minPriceDollars=25&maxPriceDollars=50&inStockOnly=true&sort=price_desc",
    );

    const rawRecord = Object.fromEntries(
      new URLSearchParams(queryString.slice(1)).entries(),
    );
    expect(parseCatalogSearchParams(rawRecord)).toEqual({
      q: "cafe",
      category: "camisetas-oversize",
      size: "L",
      minPriceDollars: 25,
      maxPriceDollars: 50,
      inStockOnly: true,
      sort: "price_desc",
    });
  });
});

describe("resolveProductImageUrl", () => {
  it("conserva rutas locales en public/ y URLs HTTPS de subdominios autorizados *.supabase.co", () => {
    expect(resolveProductImageUrl(" /brand/brenki-basics-hero.webp ")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(
      resolveProductImageUrl(
        "https://xyzcompany.supabase.co/storage/v1/object/public/product-images/oversize/negro.webp",
      ),
    ).toBe(
      "https://xyzcompany.supabase.co/storage/v1/object/public/product-images/oversize/negro.webp",
    );
  });

  it("construye URL pública del bucket product-images codificando segmentos relativos", () => {
    expect(
      resolveProductImageUrl(
        "oversize/camiseta café 1.webp",
        "https://xyzcompany.supabase.co/",
      ),
    ).toBe(
      "https://xyzcompany.supabase.co/storage/v1/object/public/product-images/oversize/camiseta%20caf%C3%A9%201.webp",
    );
  });

  it("degrada al fallback local ante dominios externos no autorizados para evitar errores 500 en next/image y bloqueos CSP", () => {
    expect(
      resolveProductImageUrl("https://sitio-no-autorizado.com/img.png"),
    ).toBe("/brand/brenki-basics-hero.webp");
    expect(
      resolveProductImageUrl("https://cdn.brenki.ec/fotos/negro.webp"),
    ).toBe("/brand/brenki-basics-hero.webp");
    expect(resolveProductImageUrl("https://evil-supabase.co/img.webp")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(resolveProductImageUrl("https://supabase.co/img.webp")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(
      resolveProductImageUrl("http://xyzcompany.supabase.co/img.webp"),
    ).toBe("/brand/brenki-basics-hero.webp");
    expect(
      resolveProductImageUrl(
        "https://user:pass@xyzcompany.supabase.co/img.webp",
      ),
    ).toBe("/brand/brenki-basics-hero.webp");
    expect(
      resolveProductImageUrl(
        "oversize/negro.webp",
        "https://sitio-no-autorizado.com",
      ),
    ).toBe("/brand/brenki-basics-hero.webp");
  });

  it("recurre a la imagen de respaldo ante esquemas inseguros, backslashes, saltos de directorio o falta de URL base", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    expect(resolveProductImageUrl("oversize/negro-1.webp")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(resolveProductImageUrl("javascript:alert(1)")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(resolveProductImageUrl("//evil.example.com/foto.webp")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(resolveProductImageUrl("/\\evil.example.com/foto.webp")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(resolveProductImageUrl("/brand/../secret.txt")).toBe(
      "/brand/brenki-basics-hero.webp",
    );
    expect(
      resolveProductImageUrl(
        "oversize/../secret.webp",
        "https://xyzcompany.supabase.co",
      ),
    ).toBe("/brand/brenki-basics-hero.webp");
  });
});

describe("filterAndSortCatalogProducts", () => {
  it("encuentra productos mediante búsqueda sin tildes en nombre, color y SKU activo", () => {
    const fixtures = createCatalogFixtures();

    const byColorWithoutAccent = filterAndSortCatalogProducts(fixtures, {
      q: "cafe",
      inStockOnly: false,
      sort: "featured",
    });
    expect(byColorWithoutAccent.map((p) => p.slug)).toEqual([
      "camiseta-oversize-basica-brenki",
    ]);

    const byNameWithoutAccent = filterAndSortCatalogProducts(fixtures, {
      q: "basica",
      inStockOnly: false,
      sort: "featured",
    });
    expect(byNameWithoutAccent.map((p) => p.slug)).toEqual([
      "camiseta-oversize-basica-brenki",
    ]);

    const bySku = filterAndSortCatalogProducts(fixtures, {
      q: "brk-acc-negro",
      inStockOnly: false,
      sort: "featured",
    });
    expect(bySku.map((p) => p.slug)).toEqual(["gorra-estructurada-manta"]);

    // Las variantes inactivas (Rosa XXL) no deben generar falsos positivos de búsqueda.
    const byInactiveVariant = filterAndSortCatalogProducts(fixtures, {
      q: "brk-bas-rosa-xxl",
      inStockOnly: false,
      sort: "featured",
    });
    expect(byInactiveVariant).toHaveLength(0);
  });

  it("evalúa la intersección exacta de variante (color + size + inStockOnly)", () => {
    const fixtures = createCatalogFixtures();

    // Existe variante Café en talla L activa, pero su stock es 0:
    // Con `inStockOnly: false` coincide; con `inStockOnly: true` debe excluirse aunque Blanco L tenga stock 8.
    const outOfStockAllowed = filterAndSortCatalogProducts(fixtures, {
      color: "cafe",
      size: "L",
      inStockOnly: false,
      sort: "featured",
    });
    expect(outOfStockAllowed.map((p) => p.slug)).toEqual([
      "camiseta-oversize-basica-brenki",
    ]);

    const exactIntersectionInStock = filterAndSortCatalogProducts(fixtures, {
      color: "cafe",
      size: "L",
      inStockOnly: true,
      sort: "featured",
    });
    expect(exactIntersectionInStock).toHaveLength(0);

    // Negro existe en talla M (stock 5), pero NO existe en talla L:
    const nonExistentColorSizePair = filterAndSortCatalogProducts(fixtures, {
      color: "Negro",
      size: "L",
      inStockOnly: false,
      sort: "featured",
    });
    expect(nonExistentColorSizePair).toHaveLength(0);

    // Blanco en talla L tiene stock 8 -> coincide con intersección estricta.
    const availableIntersection = filterAndSortCatalogProducts(fixtures, {
      color: "blanco",
      size: "L",
      inStockOnly: true,
      sort: "featured",
    });
    expect(availableIntersection.map((p) => p.slug)).toEqual([
      "camiseta-oversize-basica-brenki",
    ]);
  });

  it("filtra con exactitud por rango de precios en centavos y proyecta a CatalogProductSummary", () => {
    const fixtures = createCatalogFixtures();

    const midRange = filterAndSortCatalogProducts(fixtures, {
      minPriceDollars: 20,
      maxPriceDollars: 30,
      inStockOnly: false,
      sort: "featured",
    });

    expect(midRange).toHaveLength(1);
    expect(midRange[0].slug).toBe("camiseta-oversize-basica-brenki");
    expect("variants" in midRange[0]).toBe(false);
    expect("images" in midRange[0]).toBe(false);
  });

  it("ordena correctamente según featured, newest, price_asc y price_desc", () => {
    const fixtures = createCatalogFixtures();

    // featured: isFeatured desc -> inStock desc -> createdAt desc
    // prod-1 (featured=true, inStock=true) -> prod-3 (featured=true, inStock=false) -> prod-2 (featured=false, inStock=true)
    expect(
      filterAndSortCatalogProducts(fixtures, {
        inStockOnly: false,
        sort: "featured",
      }).map((p) => p.id),
    ).toEqual(["prod-1", "prod-3", "prod-2"]);

    // newest: prod-3 (28 nov) -> prod-2 (15 nov) -> prod-1 (10 oct)
    expect(
      filterAndSortCatalogProducts(fixtures, {
        inStockOnly: false,
        sort: "newest",
      }).map((p) => p.id),
    ).toEqual(["prod-3", "prod-2", "prod-1"]);

    // price_asc: prod-2 (1800) -> prod-1 (2500) -> prod-3 (4500)
    expect(
      filterAndSortCatalogProducts(fixtures, {
        inStockOnly: false,
        sort: "price_asc",
      }).map((p) => p.id),
    ).toEqual(["prod-2", "prod-1", "prod-3"]);

    // price_desc: prod-3 (4500) -> prod-1 (2500) -> prod-2 (1800)
    expect(
      filterAndSortCatalogProducts(fixtures, {
        inStockOnly: false,
        sort: "price_desc",
      }).map((p) => p.id),
    ).toEqual(["prod-3", "prod-1", "prod-2"]);
  });
});

describe("extractCatalogFacets", () => {
  it("extrae categorías, marcas, colores consolidados, tallas ordenadas y rango de precios", () => {
    const fixtures = createCatalogFixtures();
    const facets = extractCatalogFacets(
      fixtures,
      MOCK_CATEGORIES,
      MOCK_BRANDS,
    );

    expect(facets.categories.map((c) => c.slug)).toEqual([
      "camisetas-oversize",
      "ropa-urbana",
      "accesorios",
    ]);

    expect(facets.brands.map((b) => b.slug)).toEqual([
      "brenki",
      "pacifico-studio",
    ]);

    // Tallas activas ordenadas según escala oficial (XXL está inactiva y S no existe en fixtures)
    expect(facets.sizes).toEqual(["XS", "M", "L", "XL", "UNICA"]);

    // Negro en prod-1 (5) + negro en prod-2 (4) se consolidan en 9 unidades
    const negroSwatch = facets.colors.find(
      (swatch) => normalizeSearchText(swatch.colorName) === "negro",
    );
    expect(negroSwatch).toEqual({
      colorName: "Negro",
      colorHex: "#0D0D0D",
      availableStock: 9,
    });

    // Rosa pertenece a una variante inactiva y no debe aparecer en facetas
    expect(
      facets.colors.some(
        (swatch) => normalizeSearchText(swatch.colorName) === "rosa",
      ),
    ).toBe(false);

    // Mínimo: 1800 (Gorra), Máximo: 5200 (variante XL con override en Hoodie)
    expect(facets.minCatalogPriceCents).toBe(1800);
    expect(facets.maxCatalogPriceCents).toBe(5200);
  });

  it("retorna límites de precio en 0 cuando no existen productos activos", () => {
    const emptyFacets = extractCatalogFacets([], MOCK_CATEGORIES, MOCK_BRANDS);
    expect(emptyFacets.minCatalogPriceCents).toBe(0);
    expect(emptyFacets.maxCatalogPriceCents).toBe(0);
    expect(emptyFacets.colors).toEqual([]);
    expect(emptyFacets.sizes).toEqual([]);
  });
});
