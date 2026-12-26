import { cn } from "@shared/lib/utils/cn";

export interface NavActiveRailProps {
  visible: boolean;
  /** Desplazamiento al borde del menú; debe igualar el padding del `<nav>`. */
  className?: string;
}

/**
 * Riel activo 3px — sidebar-primary (ámbar en paleta Patio).
 * Va al borde del menú, sobre `sidebar` y no sobre el fondo teal del ítem (SA2).
 */
export function NavActiveRail({ visible, className }: NavActiveRailProps) {
  if (!visible) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "absolute inset-y-0 -left-2 w-[3px] rounded-r-full bg-sidebar-primary",
        className,
      )}
    />
  );
}
