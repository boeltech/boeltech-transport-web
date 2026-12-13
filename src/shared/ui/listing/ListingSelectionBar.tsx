/**
 * Barra de lote Operate: sticky al pie del viewport, superficie opaca (P7).
 * Misma pieza para Envíos, Facturas a crédito y Cobros sin factura.
 */

import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";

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
        "sticky bottom-4 z-20 rounded-xl border border-primary/30 bg-card text-card-foreground shadow-md",
        className,
      )}
    >
      <div className="p-4">{children}</div>
    </div>
  );
}
