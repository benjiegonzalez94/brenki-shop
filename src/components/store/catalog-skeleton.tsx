/**
 * Skeletons accesibles de carga progresiva para el catálogo (`/tienda`),
 * productos destacados de portada y detalle de producto (`/producto/[slug]`).
 */

function ProductCardPlaceholder() {
  return (
    <div className="flex flex-col border border-bg-dark/15 bg-bg-surface">
      <div className="aspect-[4/5] w-full animate-pulse border-b border-bg-dark/15 bg-bg-editorial/55" />
      <div className="space-y-3 p-4 sm:p-5">
        <div className="h-3 w-28 animate-pulse bg-bg-editorial/65" />
        <div className="h-5 w-4/5 animate-pulse bg-bg-dark/15" />
        <div className="h-4 w-20 animate-pulse bg-bg-dark/15" />
        <div className="border-t border-bg-dark/15 pt-3">
          <div className="flex gap-1.5">
            <span className="h-4 w-4 animate-pulse bg-bg-editorial/70" />
            <span className="h-4 w-4 animate-pulse bg-bg-editorial/70" />
            <span className="h-4 w-4 animate-pulse bg-bg-editorial/70" />
            <span className="h-4 w-4 animate-pulse bg-bg-editorial/70" />
          </div>
          <div className="mt-2.5 h-3 w-24 animate-pulse bg-bg-editorial/60" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton accesible para la cuadrícula completa de `/tienda` con barra de búsqueda y filtros.
 */
export function CatalogGridSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando productos..."
      className="space-y-6"
    >
      <span className="sr-only">Cargando productos del catálogo...</span>

      {/* Barra superior simulada de búsqueda y ordenamiento */}
      <div className="flex flex-col gap-3 border border-bg-dark/15 bg-bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-11 w-full animate-pulse bg-bg-primary sm:max-w-md" />
        <div className="flex gap-3">
          <div className="h-11 w-36 animate-pulse bg-bg-primary lg:hidden" />
          <div className="h-11 w-48 animate-pulse bg-bg-primary" />
        </div>
      </div>

      {/* Layout de barra lateral + cuadrícula de tarjetas */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="hidden space-y-5 border border-bg-dark/15 bg-bg-surface p-5 lg:col-span-3 lg:block">
          <div className="h-4 w-28 animate-pulse bg-bg-dark/15" />
          <div className="space-y-2 border-t border-bg-dark/15 pt-4">
            <div className="h-9 w-full animate-pulse bg-bg-primary" />
            <div className="h-9 w-full animate-pulse bg-bg-primary" />
            <div className="h-9 w-full animate-pulse bg-bg-primary" />
          </div>
          <div className="space-y-2 border-t border-bg-dark/15 pt-4">
            <div className="grid grid-cols-4 gap-2">
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
            </div>
          </div>
          <div className="space-y-2 border-t border-bg-dark/15 pt-4">
            <div className="flex flex-wrap gap-2">
              <div className="h-9 w-9 animate-pulse bg-bg-editorial/65" />
              <div className="h-9 w-9 animate-pulse bg-bg-editorial/65" />
              <div className="h-9 w-9 animate-pulse bg-bg-editorial/65" />
              <div className="h-9 w-9 animate-pulse bg-bg-editorial/65" />
              <div className="h-9 w-9 animate-pulse bg-bg-editorial/65" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-9 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ProductCardPlaceholder key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton accesible de 4 tarjetas para la sección de Destacados en la portada.
 */
export function FeaturedProductsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando productos..."
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
    >
      <span className="sr-only">Cargando productos destacados...</span>
      {Array.from({ length: 4 }).map((_, index) => (
        <ProductCardPlaceholder key={index} />
      ))}
    </div>
  );
}

/**
 * Skeleton accesible para la vista de detalle `/producto/[slug]`.
 */
export function ProductDetailSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando productos..."
      className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-12 lg:px-8"
    >
      <span className="sr-only">Cargando información del producto...</span>

      {/* Migas de pan simuladas */}
      <div className="flex items-center gap-2">
        <div className="h-4 w-16 animate-pulse bg-bg-editorial/65" />
        <div className="h-4 w-4 animate-pulse bg-bg-editorial/50" />
        <div className="h-4 w-16 animate-pulse bg-bg-editorial/65" />
        <div className="h-4 w-4 animate-pulse bg-bg-editorial/50" />
        <div className="h-4 w-40 animate-pulse bg-bg-dark/15" />
      </div>

      {/* Grid principal de galería y configuración de compra */}
      <div className="grid grid-cols-1 gap-8 border border-bg-dark/15 bg-bg-surface p-4 sm:p-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-3 lg:col-span-6">
          <div className="aspect-[4/5] w-full animate-pulse border border-bg-dark/15 bg-bg-editorial/55" />
          <div className="flex gap-2.5">
            <div className="h-16 w-14 animate-pulse border border-bg-dark/15 bg-bg-editorial/45" />
            <div className="h-16 w-14 animate-pulse border border-bg-dark/15 bg-bg-editorial/45" />
            <div className="h-16 w-14 animate-pulse border border-bg-dark/15 bg-bg-editorial/45" />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-6">
          <div className="space-y-3">
            <div className="h-4 w-36 animate-pulse bg-bg-editorial/70" />
            <div className="h-9 w-4/5 animate-pulse bg-bg-dark/15" />
            <div className="h-7 w-28 animate-pulse bg-bg-dark/15" />
            <div className="h-16 w-full animate-pulse bg-bg-primary" />
          </div>

          <div className="space-y-3 border-t border-bg-dark/15 pt-5">
            <div className="h-4 w-32 animate-pulse bg-bg-dark/15" />
            <div className="flex flex-wrap gap-2.5">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-11 w-11 animate-pulse bg-bg-editorial/65"
                />
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-bg-dark/15 pt-5">
            <div className="h-4 w-24 animate-pulse bg-bg-dark/15" />
            <div className="grid max-w-xs grid-cols-4 gap-2">
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
              <div className="h-11 animate-pulse bg-bg-primary" />
            </div>
          </div>

          <div className="space-y-3 border-t border-bg-dark/15 pt-5">
            <div className="h-12 w-full animate-pulse bg-bg-dark/20" />
            <div className="h-12 w-full animate-pulse bg-bg-editorial/60" />
          </div>
        </div>
      </div>
    </div>
  );
}
