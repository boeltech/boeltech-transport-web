/**
 * Barra de lote Operate: sticky al pie del viewport.
 * Superficie = `bg-primary-50` (mismo token que el bucket activo de
 * WorkbenchPageShell). `--primary-50` es oklch opaco en claro y oscuro.
 */

import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";

/** Misma clase de fondo que el bucket `isActive` del workbench. */
export const listingSelectionBarSurfaceClass = "bg-primary-50";

export type ListingSelectionBarProps = {
  children: ReactNode;
  className?: string;
};

export function ListingSelectionBar({
  children,
  className,
}: ListingSelectionBarProps) {
  return (
    <div
      className={cn(
        "sticky bottom-4 z-20 rounded-xl border border-primary/30 text-card-foreground shadow-md",
        listingSelectionBarSurfaceClass,
        className,
      )}
    >
      <div className="p-4">{children}</div>
    </div>
  );
}
