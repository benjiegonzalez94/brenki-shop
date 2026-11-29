import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combina clases de Tailwind CSS resolviendo conflictos de utilidad de forma segura.
 * Permite componer variantes de componentes accesibles sin duplicar clases CSS.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
