import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";

export interface OpsListFilterBarProps extends HTMLAttributes<HTMLDivElement> {
  /** Controles de filtro (inputs/selects) en fila flex items-end. */
  children: ReactNode;
  /** Segunda fila: chips clearables + Limpiar. Omitir o null si no hay filtros activos. */
  chips?: ReactNode;
}

/**
 * Shell presentational de toolbar de listados ops (Cuentas / Cobranza).
 * Sin lógica URL: solo layout flex + slot de chips.
 */
export function OpsListFilterBar({
  children,
  chips,
  className,
  ...props
}: OpsListFilterBarProps) {
  return (
    <div className={cn("space-y-2", className)} {...props}>
      <div className="flex flex-wrap items-end gap-3">{children}</div>
      {chips ? <div className="flex flex-wrap items-center gap-1.5">{chips}</div> : null}
    </div>
  );
}
