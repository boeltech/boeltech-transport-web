/**
 * Barra de lote Operate: sticky al pie del viewport.
 * Superficie = tinte original `primary/5` **opaco** (color-mix sobre card, P7).
 * Misma pieza para Envíos, Facturas a crédito y Cobros sin factura.
 */

import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";

/** Equivalente sólido de `bg-primary/5` sobre `--card` (claro y oscuro). */
export const listingSelectionBarSurfaceClass =
  "bg-[color-mix(in_oklch,var(--primary)_5%,var(--card))]";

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
