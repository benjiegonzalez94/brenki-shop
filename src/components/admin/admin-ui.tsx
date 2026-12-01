import type { ReactNode } from "react";

/**
 * Convierte un monto en centavos enteros USD a cadena editable (ej. `2500` -> `"25.00"`).
 */
export function centsToUsdInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return "";
  }
  return (cents / 100).toFixed(2);
}

/**
 * Convierte una cadena de precio en dólares USD ingresada por el usuario (ej. `"25.50"` o `"25,50"`)
 * a centavos enteros seguros. Retorna `null` si la cadena está vacía o es inválida.
 */
export function usdInputToCents(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (normalized.length === 0) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return Math.round(parsed * 100);
}

/**
 * Mensaje de retroalimentación accesible con soporte para lectores de pantalla.
 */
export function AdminFeedbackBanner({
  type,
  message,
}: {
  type: "success" | "error";
  message: string | null;
}) {
  if (!message) {
    return null;
  }

  return (
    <div
      role={type === "error" ? "alert" : "status"}
      aria-live="polite"
      className={
        type === "error"
          ? "border border-[#C83E1F] bg-[#F25835]/10 px-4 py-3 text-sm font-medium text-[#C83E1F]"
          : "border border-[#0367A6] bg-[#0367A6]/10 px-4 py-3 text-sm font-medium text-[#0D0D0D]"
      }
    >
      {message}
    </div>
  );
}

/**
 * Estado de carga uniforme para páginas administrativas dentro de `<Suspense>`.
 */
export function AdminPageSkeleton({ title }: { title: string }) {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <div className="border-b border-[#D9CDBF] pb-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#595959]">
          Cargando sección...
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#0D0D0D]">
          {title}
        </h1>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 animate-pulse border border-[#E0E0E0] bg-[#FFFFFF]" />
        <div className="h-28 animate-pulse border border-[#E0E0E0] bg-[#FFFFFF]" />
        <div className="h-28 animate-pulse border border-[#E0E0E0] bg-[#FFFFFF]" />
      </div>
    </div>
  );
}

/**
 * Contenedor de error claro cuando una consulta administrativa falla en el servidor.
 */
export function AdminLoadError({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-[#C83E1F] bg-[#FFFFFF] p-6" role="alert">
      <h1 className="font-display text-xl font-bold text-[#0D0D0D]">{title}</h1>
      <p className="mt-2 text-sm text-[#C83E1F]">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
