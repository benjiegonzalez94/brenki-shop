import { cn } from "@/lib/utils/cn";

export interface InstagramIconProps {
  /** Clases CSS adicionales para dimensionar y colorear el ícono. */
  className?: string;
}

/**
 * Ícono vectorial geométrico de Instagram con trazo coherente con Lucide.
 * Se marca decorativo por defecto para acompañarse siempre de texto o aria-label.
 */
export function InstagramIcon({ className }: InstagramIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn("h-4 w-4", className)}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}
