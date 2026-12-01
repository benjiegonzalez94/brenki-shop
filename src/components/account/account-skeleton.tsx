/**
 * Esqueleto de carga accesible para fronteras `<Suspense>` dentro del panel `/cuenta`.
 */
export function AccountSectionSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando información de tu cuenta"
      className="space-y-4 border border-bg-dark/20 bg-bg-surface p-5 sm:p-8"
    >
      <div className="h-4 w-40 bg-bg-editorial/60" />
      <div className="h-7 w-64 bg-bg-primary" />
      <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
        <div className="h-24 border border-bg-dark/15 bg-bg-primary" />
        <div className="h-24 border border-bg-dark/15 bg-bg-primary" />
      </div>
      <span className="sr-only">Cargando datos de tu cuenta Brenki...</span>
    </div>
  );
}
