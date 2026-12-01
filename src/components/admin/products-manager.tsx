"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  GripVertical,
  ImagePlus,
  Plus,
  Trash2,
} from "lucide-react";

import {
  addProductImageRecordAction,
  deleteProductImageAction,
  getAdminCatalogDataAction,
  reorderProductImagesAction,
  saveAdminProductAction,
  saveAdminVariantAction,
  toggleProductActiveAction,
} from "@/actions/admin-catalog";
import {
  AdminFeedbackBanner,
  centsToUsdInput,
  usdInputToCents,
} from "@/components/admin/admin-ui";
import { createClient } from "@/lib/supabase/client";
import { formatUsdFromCents } from "@/lib/utils/currency";
import { slugifyText } from "@/lib/validators/admin";
import type {
  AdminBrandItem,
  AdminCategoryItem,
  AdminProductItem,
  AdminVariantItem,
} from "@/types/admin";
import type { ClothingSize } from "@/types/domain";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const CLOTHING_SIZES: ClothingSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "UNICA",
];

interface ProductFormState {
  id?: string;
  brandId: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  composition: string;
  basePriceUsd: string;
  compareAtPriceUsd: string;
  isFeatured: boolean;
  isActive: boolean;
}

interface VariantFormState {
  id?: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: ClothingSize;
  stockQuantity: string;
  lowStockThreshold: string;
  priceOverrideUsd: string;
  isActive: boolean;
}

const EMPTY_VARIANT_FORM: VariantFormState = {
  sku: "",
  colorName: "Negro",
  colorHex: "#0D0D0D",
  size: "M",
  stockQuantity: "10",
  lowStockThreshold: "3",
  priceOverrideUsd: "",
  isActive: true,
};

export interface ProductsManagerProps {
  /** Lista inicial de productos con sus variantes e imágenes. */
  initialProducts: AdminProductItem[];
  /** Marcas disponibles para asignar a cada producto. */
  brands: AdminBrandItem[];
  /** Categorías disponibles para clasificar cada producto. */
  categories: AdminCategoryItem[];
}

/**
 * Gestor integral de catálogo (`/admin/productos`):
 * productos, variantes (SKU/color/talla/stock) y subida directa de imágenes a Supabase Storage.
 */
export function ProductsManager({
  initialProducts,
  brands,
  categories,
}: ProductsManagerProps) {
  const defaultBrandId = brands[0]?.id ?? "";
  const defaultCategoryId = categories[0]?.id ?? "";

  const createEmptyProductForm = (): ProductFormState => ({
    brandId: defaultBrandId,
    categoryId: defaultCategoryId,
    name: "",
    slug: "",
    description: "",
    composition: "100% Algodón peinado 240 gsm",
    basePriceUsd: "25.00",
    compareAtPriceUsd: "",
    isFeatured: false,
    isActive: true,
  });

  const [products, setProducts] = useState<AdminProductItem[]>(initialProducts);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(
    createEmptyProductForm,
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null,
  );

  // Estado del formulario de variante dentro del producto expandido.
  const [variantForm, setVariantForm] =
    useState<VariantFormState>(EMPTY_VARIANT_FORM);

  // Estado para subida de imágenes al bucket `product-images`.
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAltText, setImageAltText] = useState("");
  const [imageColorName, setImageColorName] = useState("");
  const [imageIsPrimary, setImageIsPrimary] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [draggingImage, setDraggingImage] = useState<{
    productId: string;
    imageId: string;
  } | null>(null);
  const [dragOverImageId, setDragOverImageId] = useState<string | null>(null);
  const [isReorderingImages, setIsReorderingImages] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleOpenCreateProduct = () => {
    setFeedback(null);
    setProductForm(createEmptyProductForm());
    setSlugTouched(false);
    setShowProductForm((prev) => !prev);
  };

  const handleEditProduct = (product: AdminProductItem) => {
    setFeedback(null);
    setProductForm({
      id: product.id,
      brandId: product.brandId,
      categoryId: product.categoryId,
      name: product.name,
      slug: product.slug,
      description: product.description ?? "",
      composition: product.composition ?? "",
      basePriceUsd: centsToUsdInput(product.basePriceCents),
      compareAtPriceUsd: centsToUsdInput(product.compareAtPriceCents),
      isFeatured: product.isFeatured,
      isActive: product.isActive,
    });
    setSlugTouched(true);
    setShowProductForm(true);
  };

  const handleSaveProduct = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const basePriceCents = usdInputToCents(productForm.basePriceUsd);
    if (basePriceCents === null) {
      setFeedback({
        type: "error",
        message: "Ingresa un precio base válido en dólares (ej. 25.00).",
      });
      return;
    }

    const compareAtPriceCents =
      productForm.compareAtPriceUsd.trim() === ""
        ? null
        : usdInputToCents(productForm.compareAtPriceUsd);

    if (
      productForm.compareAtPriceUsd.trim() !== "" &&
      compareAtPriceCents === null
    ) {
      setFeedback({
        type: "error",
        message: "El precio anterior debe ser un número válido en dólares.",
      });
      return;
    }

    startTransition(async () => {
      const result = await saveAdminProductAction({
        id: productForm.id,
        brandId: productForm.brandId,
        categoryId: productForm.categoryId,
        name: productForm.name,
        slug: productForm.slug || slugifyText(productForm.name),
        description:
          productForm.description.trim() === ""
            ? null
            : productForm.description,
        composition:
          productForm.composition.trim() === ""
            ? null
            : productForm.composition,
        basePriceCents,
        compareAtPriceCents,
        isFeatured: productForm.isFeatured,
        isActive: productForm.isActive,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const refreshed = await getAdminCatalogDataAction();
      if (refreshed.ok) {
        setProducts(refreshed.data.products);
      }
      setShowProductForm(false);
      setExpandedProductId(result.data.productId);
      setFeedback({
        type: "success",
        message: productForm.id
          ? "Producto actualizado correctamente."
          : "Producto creado. Ahora puedes agregar variantes e imágenes.",
      });
    });
  };

  const handleToggleProductActive = (product: AdminProductItem) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await toggleProductActiveAction(
        product.id,
        !product.isActive,
      );
      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? { ...item, isActive: !product.isActive }
            : item,
        ),
      );
      setFeedback({
        type: "success",
        message: !product.isActive
          ? `Producto "${product.name}" activado en la tienda.`
          : `Producto "${product.name}" ocultado de la tienda.`,
      });
    });
  };

  const handleEditVariant = (variant: AdminVariantItem) => {
    setVariantForm({
      id: variant.id,
      sku: variant.sku,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      size: variant.size,
      stockQuantity: String(variant.stockQuantity),
      lowStockThreshold: String(variant.lowStockThreshold),
      priceOverrideUsd: centsToUsdInput(variant.priceOverrideCents),
      isActive: variant.isActive,
    });
  };

  const handleSaveVariant = (
    event: React.FormEvent<HTMLFormElement>,
    product: AdminProductItem,
  ) => {
    event.preventDefault();
    setFeedback(null);

    const priceOverrideCents =
      variantForm.priceOverrideUsd.trim() === ""
        ? null
        : usdInputToCents(variantForm.priceOverrideUsd);

    startTransition(async () => {
      const result = await saveAdminVariantAction({
        id: variantForm.id,
        productId: product.id,
        sku: variantForm.sku.trim().toUpperCase(),
        colorName: variantForm.colorName,
        colorHex: variantForm.colorHex,
        size: variantForm.size,
        stockQuantity: Math.max(0, Math.round(Number(variantForm.stockQuantity) || 0)),
        lowStockThreshold: Math.max(
          0,
          Math.round(Number(variantForm.lowStockThreshold) || 0),
        ),
        priceOverrideCents,
        isActive: variantForm.isActive,
      });

      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      const savedSku = variantForm.sku.trim().toUpperCase();
      const refreshed = await getAdminCatalogDataAction();
      if (refreshed.ok) {
        setProducts(refreshed.data.products);
      }

      setVariantForm(EMPTY_VARIANT_FORM);
      setFeedback({
        type: "success",
        message: variantForm.id
          ? `Variante ${savedSku} actualizada.`
          : `Variante ${savedSku} agregada.`,
      });
    });
  };

  const handleUploadImage = async (
    event: React.FormEvent<HTMLFormElement>,
    product: AdminProductItem,
  ) => {
    event.preventDefault();
    setFeedback(null);

    if (!imageFile) {
      setFeedback({
        type: "error",
        message: "Selecciona una imagen antes de subir.",
      });
      return;
    }

    if (imageFile.size > MAX_IMAGE_BYTES) {
      setFeedback({
        type: "error",
        message: "La imagen supera el límite máximo permitido de 5 MB.",
      });
      return;
    }

    const trimmedAlt = imageAltText.trim();
    if (trimmedAlt.length < 3) {
      setFeedback({
        type: "error",
        message:
          "El texto alternativo accesible es obligatorio (mínimo 3 caracteres).",
      });
      return;
    }

    setIsUploadingImage(true);
    try {
      const supabase = createClient();
      const extension =
        imageFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
        "webp";
      const storagePath = `products/${product.slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(storagePath, imageFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        setFeedback({
          type: "error",
          message: `No se pudo subir el archivo: ${uploadError.message}`,
        });
        return;
      }

      const recordResult = await addProductImageRecordAction({
        productId: product.id,
        storagePath,
        altText: trimmedAlt,
        colorName: imageColorName.trim() === "" ? null : imageColorName.trim(),
        isPrimary: imageIsPrimary || product.images.length === 0,
      });

      if (!recordResult.ok) {
        setFeedback({ type: "error", message: recordResult.error.message });
        return;
      }

      const refreshed = await getAdminCatalogDataAction();
      if (refreshed.ok) {
        setProducts(refreshed.data.products);
      }
      setImageFile(null);
      setImageAltText("");
      setImageColorName("");
      setImageIsPrimary(false);
      setFeedback({
        type: "success",
        message: "Imagen subida y vinculada al producto.",
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleDeleteImage = (productId: string, imageId: string) => {
    const confirmed = window.confirm(
      "¿Deseas eliminar esta imagen del producto?",
    );
    if (!confirmed) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const result = await deleteProductImageAction(imageId);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.error.message });
        return;
      }
      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId
            ? {
                ...item,
                images: item.images.filter((img) => img.id !== imageId),
              }
            : item,
        ),
      );
      setFeedback({
        type: "success",
        message: "Imagen eliminada correctamente.",
      });
    });
  };

  /**
   * Aplica de forma optimista el nuevo orden de imágenes (marcando la #1 como portada)
   * y lo persiste en Supabase mediante `reorderProductImagesAction`.
   */
  const persistImageOrder = (
    productId: string,
    nextImages: AdminProductItem["images"],
    previousImages: AdminProductItem["images"],
  ) => {
    const normalizedImages = nextImages.map((img, index) => ({
      ...img,
      sortOrder: index,
      isPrimary: index === 0,
    }));

    setFeedback(null);
    setIsReorderingImages(true);
    setProducts((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, images: normalizedImages } : item,
      ),
    );

    startTransition(async () => {
      const result = await reorderProductImagesAction({
        productId,
        orderedImageIds: normalizedImages.map((img) => img.id),
      });

      setIsReorderingImages(false);

      if (!result.ok) {
        // Revierte al orden anterior si falla el guardado en base de datos
        setProducts((prev) =>
          prev.map((item) =>
            item.id === productId ? { ...item, images: previousImages } : item,
          ),
        );
        setFeedback({ type: "error", message: result.error.message });
        return;
      }

      setFeedback({
        type: "success",
        message:
          "Orden de galería actualizado. La imagen #1 ahora es la portada del producto.",
      });
    });
  };

  const handleImageDrop = (
    product: AdminProductItem,
    targetImageId: string,
  ) => {
    setDragOverImageId(null);

    if (
      !draggingImage ||
      draggingImage.productId !== product.id ||
      draggingImage.imageId === targetImageId
    ) {
      setDraggingImage(null);
      return;
    }

    const fromIndex = product.images.findIndex(
      (img) => img.id === draggingImage.imageId,
    );
    const toIndex = product.images.findIndex((img) => img.id === targetImageId);
    setDraggingImage(null);

    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
      return;
    }

    const previousImages = [...product.images];
    const reordered = [...product.images];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    persistImageOrder(product.id, reordered, previousImages);
  };

  const handleMoveImageByOffset = (
    product: AdminProductItem,
    currentIndex: number,
    offset: -1 | 1,
  ) => {
    const targetIndex = currentIndex + offset;
    if (targetIndex < 0 || targetIndex >= product.images.length) {
      return;
    }

    const previousImages = [...product.images];
    const reordered = [...product.images];
    const [moved] = reordered.splice(currentIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    persistImageOrder(product.id, reordered, previousImages);
  };

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-[#D9CDBF] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
            Catálogo · Brenki Shop
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D] sm:text-3xl">
            Productos, variantes e imágenes
          </h1>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateProduct}
          className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#0D0D0D] bg-[#0D0D0D] px-4 py-2 text-sm font-medium text-[#F2F2F2] hover:bg-[#252126]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{showProductForm ? "Cerrar formulario" : "Nuevo producto"}</span>
        </button>
      </div>

      <AdminFeedbackBanner
        type={feedback?.type ?? "success"}
        message={feedback?.message ?? null}
      />

      {/* Formulario crear/editar producto */}
      {showProductForm ? (
        <form
          onSubmit={handleSaveProduct}
          className="space-y-5 border border-[#0D0D0D] bg-[#FFFFFF] p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#0D0D0D]">
            {productForm.id ? "Editar producto" : "Crear nuevo producto"}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prod-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Nombre del producto *
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={productForm.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setProductForm((prev) => ({
                    ...prev,
                    name: nextName,
                    slug: slugTouched ? prev.slug : slugifyText(nextName),
                  }));
                }}
                placeholder="Ej. Camiseta Oversize Básica"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="prod-slug"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Enlace amigable (slug) *
              </label>
              <input
                id="prod-slug"
                type="text"
                required
                value={productForm.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setProductForm({
                    ...productForm,
                    slug: slugifyText(e.target.value),
                  });
                }}
                placeholder="camiseta-oversize-basica"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="prod-brand"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Marca *
              </label>
              <select
                id="prod-brand"
                required
                value={productForm.brandId}
                onChange={(e) =>
                  setProductForm({ ...productForm, brandId: e.target.value })
                }
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
              >
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prod-category"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Categoría *
              </label>
              <select
                id="prod-category"
                required
                value={productForm.categoryId}
                onChange={(e) =>
                  setProductForm({ ...productForm, categoryId: e.target.value })
                }
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-sm text-[#0D0D0D]"
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prod-price"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Precio de venta (USD) *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={productForm.basePriceUsd}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    basePriceUsd: e.target.value,
                  })
                }
                placeholder="25.00"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>

            <div>
              <label
                htmlFor="prod-compare"
                className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
              >
                Precio anterior tachado (USD, opcional)
              </label>
              <input
                id="prod-compare"
                type="number"
                step="0.01"
                min="0"
                value={productForm.compareAtPriceUsd}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    compareAtPriceUsd: e.target.value,
                  })
                }
                placeholder="32.00"
                className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 font-mono text-sm text-[#0D0D0D]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prod-composition"
              className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
            >
              Composición textil (ficha técnica)
            </label>
            <input
              id="prod-composition"
              type="text"
              value={productForm.composition}
              onChange={(e) =>
                setProductForm({ ...productForm, composition: e.target.value })
              }
              placeholder="Ej. 100% Algodón peinado 240 gsm · Hecho en Ecuador"
              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-3 text-sm text-[#0D0D0D]"
            />
          </div>

          <div>
            <label
              htmlFor="prod-description"
              className="block text-xs font-semibold uppercase tracking-wider text-[#595959]"
            >
              Descripción
            </label>
            <textarea
              id="prod-description"
              rows={3}
              value={productForm.description}
              onChange={(e) =>
                setProductForm({ ...productForm, description: e.target.value })
              }
              className="mt-1 w-full border border-[#E0E0E0] p-3 text-sm text-[#0D0D0D]"
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <label
              htmlFor="prod-active"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[#0D0D0D]"
            >
              <input
                id="prod-active"
                type="checkbox"
                checked={productForm.isActive}
                onChange={(e) =>
                  setProductForm({ ...productForm, isActive: e.target.checked })
                }
                className="h-4 w-4 accent-[#0367A6]"
              />
              <span>Visible en la tienda</span>
            </label>

            <label
              htmlFor="prod-featured"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[#0D0D0D]"
            >
              <input
                id="prod-featured"
                type="checkbox"
                checked={productForm.isFeatured}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    isFeatured: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#0367A6]"
              />
              <span>Destacado en portada</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-[#E0E0E0] pt-4">
            <button
              type="submit"
              disabled={isPending}
              className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#252126] disabled:opacity-50"
            >
              {isPending ? "Guardando..." : "Guardar producto"}
            </button>
            <button
              type="button"
              onClick={() => setShowProductForm(false)}
              className="min-h-11 border border-[#E0E0E0] bg-[#FFFFFF] px-4 text-sm font-medium text-[#0D0D0D] hover:bg-[#F2F2F2]"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}

      {/* Listado de productos */}
      <section aria-label="Listado de productos" className="space-y-4">
        {products.length === 0 ? (
          <div className="border border-[#E0E0E0] bg-[#FFFFFF] p-8 text-center">
            <p className="text-sm font-medium text-[#0D0D0D]">
              Aún no hay productos creados en el catálogo.
            </p>
          </div>
        ) : (
          products.map((product) => {
            const isExpanded = expandedProductId === product.id;

            return (
              <article
                key={product.id}
                className="border border-[#E0E0E0] bg-[#FFFFFF]"
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#0D0D0D]">
                        {product.name}
                      </h2>
                      <span
                        className={
                          product.isActive
                            ? "border border-[#0D0D0D] bg-[#0D0D0D] px-2 py-0.5 text-xs font-medium text-[#F2F2F2]"
                            : "border border-[#E0E0E0] bg-[#F2F2F2] px-2 py-0.5 text-xs font-medium text-[#595959]"
                        }
                      >
                        {product.isActive ? "Activo" : "Oculto"}
                      </span>
                    </div>

                    <p className="text-xs text-[#595959]">
                      {product.brandName} · {product.categoryName} ·{" "}
                      <span className="font-mono">/{product.slug}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-[#0D0D0D]">
                      <span>
                        Precio:{" "}
                        <strong>
                          {formatUsdFromCents(product.basePriceCents)}
                        </strong>
                      </span>
                      <span>
                        Stock total: <strong>{product.totalStock}</strong>
                      </span>
                      <span>
                        {product.variants.length} variantes ·{" "}
                        {product.images.length} imágenes
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleEditProduct(product)}
                      className="min-h-11 border border-[#0D0D0D] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0D0D0D] hover:bg-[#F2F2F2]"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleProductActive(product)}
                      className="min-h-11 border border-[#E0E0E0] bg-[#F2F2F2] px-3.5 text-sm font-medium text-[#0D0D0D] hover:border-[#0D0D0D]"
                    >
                      {product.isActive ? "Desactivar" : "Activar"}
                    </button>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => {
                        setVariantForm(EMPTY_VARIANT_FORM);
                        setExpandedProductId(isExpanded ? null : product.id);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 border border-[#0367A6] bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#0367A6] hover:bg-[#0367A6]/10"
                    >
                      <span>Variantes e imágenes</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Panel expandible de Variantes e Imágenes */}
                {isExpanded ? (
                  <div className="space-y-8 border-t border-[#E0E0E0] bg-[#F2F2F2]/60 p-5">
                    {/* Subsección Variantes */}
                    <div className="space-y-4">
                      <h3 className="font-display text-base font-bold text-[#0D0D0D]">
                        Variantes de talla y color ({product.variants.length})
                      </h3>

                      {product.variants.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {product.variants.map((variant) => (
                            <div
                              key={variant.id}
                              className="flex items-center justify-between gap-3 border border-[#E0E0E0] bg-[#FFFFFF] p-3"
                            >
                              <div className="min-w-0">
                                <p className="font-mono text-xs font-bold text-[#0D0D0D]">
                                  {variant.sku}
                                </p>
                                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#595959]">
                                  <span
                                    className="inline-block h-3 w-3 border border-[#0D0D0D]/30"
                                    style={{
                                      backgroundColor: variant.colorHex,
                                    }}
                                    aria-hidden="true"
                                  />
                                  {variant.colorName} · Talla {variant.size} ·
                                  Stock: {variant.stockQuantity}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleEditVariant(variant)}
                                className="min-h-11 border border-[#E0E0E0] px-3 text-xs font-semibold text-[#0367A6] hover:border-[#0367A6]"
                              >
                                Editar
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {/* Formulario de variante */}
                      <form
                        onSubmit={(e) => handleSaveVariant(e, product)}
                        className="space-y-3 border border-[#E0E0E0] bg-[#FFFFFF] p-4"
                      >
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#595959]">
                          {variantForm.id
                            ? "Editando variante"
                            : "Agregar nueva variante"}
                        </p>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                          <div>
                            <label
                              htmlFor={`var-sku-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              SKU *
                            </label>
                            <input
                              id={`var-sku-${product.id}`}
                              type="text"
                              required
                              value={variantForm.sku}
                              onChange={(e) =>
                                setVariantForm({
                                  ...variantForm,
                                  sku: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="BRK-NEG-M"
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 font-mono text-xs text-[#0D0D0D]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`var-color-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Color *
                            </label>
                            <input
                              id={`var-color-${product.id}`}
                              type="text"
                              required
                              value={variantForm.colorName}
                              onChange={(e) =>
                                setVariantForm({
                                  ...variantForm,
                                  colorName: e.target.value,
                                })
                              }
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 text-xs text-[#0D0D0D]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`var-hex-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Color hex *
                            </label>
                            <div className="mt-1 flex items-center gap-1.5">
                              <input
                                type="color"
                                aria-label="Selector visual de color"
                                value={variantForm.colorHex}
                                onChange={(e) =>
                                  setVariantForm({
                                    ...variantForm,
                                    colorHex: e.target.value.toUpperCase(),
                                  })
                                }
                                className="h-11 w-11 shrink-0 cursor-pointer border border-[#E0E0E0] bg-[#FFFFFF] p-1"
                              />
                              <input
                                id={`var-hex-${product.id}`}
                                type="text"
                                required
                                value={variantForm.colorHex}
                                onChange={(e) =>
                                  setVariantForm({
                                    ...variantForm,
                                    colorHex: e.target.value,
                                  })
                                }
                                className="min-h-11 w-full border border-[#E0E0E0] px-2 font-mono text-xs text-[#0D0D0D]"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`var-size-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Talla *
                            </label>
                            <select
                              id={`var-size-${product.id}`}
                              value={variantForm.size}
                              onChange={(e) =>
                                setVariantForm({
                                  ...variantForm,
                                  size: e.target.value as ClothingSize,
                                })
                              }
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] bg-[#FFFFFF] px-2 text-xs text-[#0D0D0D]"
                            >
                              {CLOTHING_SIZES.map((size) => (
                                <option key={size} value={size}>
                                  {size}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`var-stock-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Stock *
                            </label>
                            <input
                              id={`var-stock-${product.id}`}
                              type="number"
                              min="0"
                              required
                              value={variantForm.stockQuantity}
                              onChange={(e) =>
                                setVariantForm({
                                  ...variantForm,
                                  stockQuantity: e.target.value,
                                })
                              }
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 font-mono text-xs text-[#0D0D0D]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`var-min-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Alerta mín. *
                            </label>
                            <input
                              id={`var-min-${product.id}`}
                              type="number"
                              min="0"
                              required
                              value={variantForm.lowStockThreshold}
                              onChange={(e) =>
                                setVariantForm({
                                  ...variantForm,
                                  lowStockThreshold: e.target.value,
                                })
                              }
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 font-mono text-xs text-[#0D0D0D]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={isPending}
                            className="min-h-11 border border-[#0D0D0D] bg-[#0D0D0D] px-4 text-xs font-semibold text-[#F2F2F2] hover:bg-[#252126]"
                          >
                            {variantForm.id
                              ? "Actualizar variante"
                              : "Agregar variante"}
                          </button>
                          {variantForm.id ? (
                            <button
                              type="button"
                              onClick={() => setVariantForm(EMPTY_VARIANT_FORM)}
                              className="min-h-11 border border-[#E0E0E0] bg-[#FFFFFF] px-3 text-xs font-medium text-[#0D0D0D]"
                            >
                              Cancelar edición
                            </button>
                          ) : null}
                        </div>
                      </form>
                    </div>

                    {/* Subsección Imágenes */}
                    <div className="space-y-4 border-t border-[#D9CDBF] pt-6">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <h3 className="font-display text-base font-bold text-[#0D0D0D]">
                          Galería de imágenes ({product.images.length})
                        </h3>
                        {product.images.length > 1 ? (
                          <p className="text-xs text-[#595959]">
                            Arrastra las fotos o usa las flechas para ordenar.
                            La foto #1 es la portada.
                          </p>
                        ) : null}
                      </div>

                      {product.images.length > 0 ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {product.images.map((image, index) => {
                            const isDraggingThis =
                              draggingImage?.imageId === image.id;
                            const isDropTarget =
                              dragOverImageId === image.id &&
                              draggingImage?.productId === product.id &&
                              draggingImage.imageId !== image.id;

                            return (
                              <div
                                key={image.id}
                                draggable={
                                  product.images.length > 1 &&
                                  !isReorderingImages
                                }
                                onDragStart={(event) => {
                                  event.dataTransfer.effectAllowed = "move";
                                  event.dataTransfer.setData(
                                    "text/plain",
                                    image.id,
                                  );
                                  setDraggingImage({
                                    productId: product.id,
                                    imageId: image.id,
                                  });
                                }}
                                onDragOver={(event) => {
                                  if (
                                    draggingImage?.productId !== product.id ||
                                    draggingImage.imageId === image.id
                                  ) {
                                    return;
                                  }
                                  event.preventDefault();
                                  event.dataTransfer.dropEffect = "move";
                                  if (dragOverImageId !== image.id) {
                                    setDragOverImageId(image.id);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dragOverImageId === image.id) {
                                    setDragOverImageId(null);
                                  }
                                }}
                                onDrop={(event) => {
                                  event.preventDefault();
                                  handleImageDrop(product, image.id);
                                }}
                                onDragEnd={() => {
                                  setDraggingImage(null);
                                  setDragOverImageId(null);
                                }}
                                className={`border bg-[#FFFFFF] p-2 transition-all ${
                                  product.images.length > 1
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  isDropTarget
                                    ? "border-[#0367A6] ring-2 ring-[#0367A6]/30"
                                    : "border-[#E0E0E0]"
                                } ${isDraggingThis ? "opacity-50" : "opacity-100"}`}
                              >
                                <div className="mb-1.5 flex items-center justify-between gap-1">
                                  <span
                                    className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase ${
                                      index === 0
                                        ? "text-[#0367A6]"
                                        : "text-[#595959]"
                                    }`}
                                  >
                                    <GripVertical
                                      className="h-3.5 w-3.5 shrink-0 text-[#595959]"
                                      aria-hidden="true"
                                    />
                                    {index === 0
                                      ? "#1 · Portada"
                                      : `#${index + 1} · Galería`}
                                  </span>
                                  {image.colorName ? (
                                    <span className="truncate font-mono text-[10px] text-[#595959]">
                                      {image.colorName}
                                    </span>
                                  ) : null}
                                </div>

                                <div className="relative aspect-square w-full overflow-hidden bg-[#F2F2F2]">
                                  <Image
                                    src={image.resolvedUrl}
                                    alt={image.altText}
                                    fill
                                    sizes="(max-width: 640px) 50vw, 200px"
                                    className="pointer-events-none object-cover select-none"
                                  />
                                </div>

                                <p className="mt-2 truncate text-xs text-[#0D0D0D]">
                                  {image.altText}
                                </p>

                                <div className="mt-2 flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={
                                        index === 0 ||
                                        isPending ||
                                        isReorderingImages
                                      }
                                      onClick={() =>
                                        handleMoveImageByOffset(
                                          product,
                                          index,
                                          -1,
                                        )
                                      }
                                      aria-label={`Mover imagen ${image.altText} a la izquierda`}
                                      className="inline-flex min-h-9 min-w-9 items-center justify-center border border-[#E0E0E0] text-[#0D0D0D] hover:bg-[#F2F2F2] disabled:cursor-not-allowed disabled:opacity-35"
                                    >
                                      <ArrowLeft
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        index === product.images.length - 1 ||
                                        isPending ||
                                        isReorderingImages
                                      }
                                      onClick={() =>
                                        handleMoveImageByOffset(
                                          product,
                                          index,
                                          1,
                                        )
                                      }
                                      aria-label={`Mover imagen ${image.altText} a la derecha`}
                                      className="inline-flex min-h-9 min-w-9 items-center justify-center border border-[#E0E0E0] text-[#0D0D0D] hover:bg-[#F2F2F2] disabled:cursor-not-allowed disabled:opacity-35"
                                    >
                                      <ArrowRight
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isPending || isReorderingImages}
                                    onClick={() =>
                                      handleDeleteImage(product.id, image.id)
                                    }
                                    aria-label={`Eliminar imagen ${image.altText}`}
                                    className="inline-flex min-h-9 min-w-9 items-center justify-center text-[#C83E1F] hover:bg-[#F25835]/10 disabled:opacity-50"
                                  >
                                    <Trash2
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}

                      {/* Formulario de subida directa a Supabase Storage */}
                      <form
                        onSubmit={(e) => handleUploadImage(e, product)}
                        className="space-y-3 border border-[#E0E0E0] bg-[#FFFFFF] p-4"
                      >
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#595959]">
                          <ImagePlus
                            className="h-4 w-4 text-[#0367A6]"
                            aria-hidden="true"
                          />
                          <span>Subir nueva imagen (máx. 5 MB)</span>
                        </p>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label
                              htmlFor={`img-file-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Archivo de imagen *
                            </label>
                            <input
                              id={`img-file-${product.id}`}
                              type="file"
                              accept="image/webp,image/jpeg,image/png"
                              required
                              onChange={(e) =>
                                setImageFile(e.target.files?.[0] ?? null)
                              }
                              className="mt-1 block min-h-11 w-full border border-[#E0E0E0] p-2 text-xs text-[#0D0D0D]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`img-alt-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Texto alternativo accesible *
                            </label>
                            <input
                              id={`img-alt-${product.id}`}
                              type="text"
                              required
                              value={imageAltText}
                              onChange={(e) => setImageAltText(e.target.value)}
                              placeholder="Ej. Camiseta negra vista frontal"
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 text-xs text-[#0D0D0D]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`img-color-${product.id}`}
                              className="block text-xs text-[#595959]"
                            >
                              Color asociado (opcional)
                            </label>
                            <input
                              id={`img-color-${product.id}`}
                              type="text"
                              value={imageColorName}
                              onChange={(e) =>
                                setImageColorName(e.target.value)
                              }
                              placeholder="Ej. Negro"
                              className="mt-1 min-h-11 w-full border border-[#E0E0E0] px-2.5 text-xs text-[#0D0D0D]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label
                            htmlFor={`img-primary-${product.id}`}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-[#0D0D0D]"
                          >
                            <input
                              id={`img-primary-${product.id}`}
                              type="checkbox"
                              checked={imageIsPrimary}
                              onChange={(e) =>
                                setImageIsPrimary(e.target.checked)
                              }
                              className="h-4 w-4 accent-[#0367A6]"
                            />
                            <span>Usar como imagen principal del producto</span>
                          </label>

                          <button
                            type="submit"
                            disabled={isUploadingImage}
                            className="min-h-11 border border-[#0367A6] bg-[#0367A6] px-4 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0367A6]/90 disabled:opacity-50"
                          >
                            {isUploadingImage
                              ? "Subiendo imagen..."
                              : "Subir imagen"}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
