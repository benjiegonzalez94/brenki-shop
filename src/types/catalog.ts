import type { ClothingSize } from "@/types/domain";

/**
 * Instrucción individual de cuidado textil ISO renderizada en la ficha estilo etiqueta Brenki.
 */
export interface CareInstructionItem {
  code: string;
  icon: string;
  label: string;
}

/**
 * Fila de medidas en centímetros para la guía de tallas oversize.
 */
export interface SizeGuideRow {
  size: string;
  chest_width_cm: number;
  length_cm: number;
  shoulder_cm: number;
  sleeve_cm: number;
  fit_note?: string;
}

/**
 * Marca pública activa en el catálogo (soporta Brenki y futuras marcas aliadas).
 */
export interface CatalogBrand {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
}

/**
 * Categoría activa de productos para navegación y filtrado.
 */
export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  parentId: string | null;
}

/**
 * Variante física vendible (`Color × Talla`) con precio efectivo en centavos e inventario real.
 */
export interface CatalogVariant {
  id: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  stockQuantity: number;
  lowStockThreshold: number;
  effectivePriceCents: number;
  priceOverrideCents: number | null;
  isActive: boolean;
}

/**
 * Imagen resuelta de producto lista para renderizar con `next/image`.
 */
export interface CatalogImage {
  id: string;
  url: string;
  altText: string;
  colorName: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

/**
 * Resumen de color disponible en un producto o en las facetas del catálogo.
 */
export interface CatalogColorSwatch {
  colorName: string;
  colorHex: string;
  availableStock: number;
}

/**
 * Resumen de producto optimizado para tarjetas del listado `/tienda` y secciones destacadas.
 */
export interface CatalogProductSummary {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  composition: string | null;
  basePriceCents: number;
  compareAtPriceCents: number | null;
  minEffectivePriceCents: number;
  isFeatured: boolean;
  totalStock: number;
  inStock: boolean;
  brand: {
    id: string;
    name: string;
    slug: string;
  };
  category: {
    id: string;
    name: string;
    slug: string;
  };
  primaryImage: CatalogImage | null;
  secondaryImage: CatalogImage | null;
  colors: CatalogColorSwatch[];
  availableSizes: ClothingSize[];
  createdAt: string;
}

/**
 * Detalle completo de producto para la vista `/producto/[slug]`.
 */
export interface CatalogProductDetail extends CatalogProductSummary {
  careInstructions: CareInstructionItem[];
  sizeGuide: SizeGuideRow[];
  images: CatalogImage[];
  variants: CatalogVariant[];
}

/**
 * Criterios de ordenamiento soportados en el catálogo `/tienda`.
 */
export type CatalogSortOption =
  | "featured"
  | "newest"
  | "price_asc"
  | "price_desc";

/**
 * Parámetros normalizados y validados de filtrado en `/tienda`.
 */
export interface CatalogFilterParams {
  q?: string;
  category?: string;
  brand?: string;
  size?: ClothingSize;
  color?: string;
  minPriceDollars?: number;
  maxPriceDollars?: number;
  inStockOnly: boolean;
  sort: CatalogSortOption;
}

/**
 * Facetas dinámicas extraídas del catálogo activo para poblar los controles de filtro.
 */
export interface CatalogFacets {
  categories: CatalogCategory[];
  brands: CatalogBrand[];
  colors: CatalogColorSwatch[];
  sizes: ClothingSize[];
  minCatalogPriceCents: number;
  maxCatalogPriceCents: number;
}

/**
 * Resultado completo de consulta y filtrado para la página `/tienda`.
 */
export interface CatalogSearchResult {
  products: CatalogProductSummary[];
  totalCount: number;
  appliedFilters: CatalogFilterParams;
  facets: CatalogFacets;
}

/**
 * Configuración pública de tienda obtenida desde `public.store_settings`.
 */
export interface PublicStoreSettings {
  storeName: string;
  city: string;
  whatsappEnabled: boolean;
  whatsapp: string;
  contactEmail: string;
  instagram: string;
  instagramUrl: string;
  originBadge: string;
  announcementEnabled: boolean;
  announcementText: string;
  freeShippingThresholdCents: number;
  shippingRatesCents: {
    manta: number;
    manabi: number;
    national: number;
  };
}
