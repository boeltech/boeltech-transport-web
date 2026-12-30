/* eslint-disable react-refresh/only-export-components */
/** Piezas que comparten las tablas de Margen: primera columna fija, total y porcentaje. */

import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { formatMarginPct } from "../utils/profitabilityCostView";
import { tripCountLabel } from "../utils/profitabilityScopeHelpers";

/**
 * Primera columna fija; opaca para que las cifras pasen por debajo. La línea va
 * en `after` (la de arriba, en `before`) porque el borde de una celda fija se pierde al desplazar la tabla.
 */
const PINNED =
  "sticky left-0 z-10 first:pl-1 before:absolute before:inset-x-0 before:-top-px before:h-px before:bg-border after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border";

export const PINNED_CELL = `${PINNED} w-40 min-w-40 bg-card bg-clip-padding pr-1 group-hover/row:bg-muted group-[.is-open]/row:bg-background`;
export const PINNED_HEAD = `${PINNED} h-11 w-40 min-w-40 first:pl-12`;
/** Con nombres largos (ruta, cliente, operador). */
export const PINNED_WIDE = "w-47 min-w-47 max-w-47";

/** En angosto el encabezado se parte en renglones; en ancho va en uno. */
export function headerClass(narrow: boolean): string {
  return narrow
    ? "h-11 min-w-28 text-right [&_button]:text-right"
    : "whitespace-nowrap text-right";
}

/** Celda fija de angosto: el botón de abrir va primero, siempre a la vista. */
export function PinnedCell({
  action,
  children,
}: {
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center">
      <span className="w-11 shrink-0">{action}</span>
      {children}
    </div>
  );
}

/** Nombre de ruta, cliente u operador; en angosto, con sus viajes debajo. */
export function GroupName({
  name,
  trips,
}: {
  name: string;
  /** Si falta, los viajes tienen su propia columna. */
  trips?: number;
}) {
  return (
    <div className="min-w-0">
      <p className="line-clamp-2 font-medium" title={name}>
        {name}
      </p>
      {trips != null ? (
        <p className="text-xs text-muted-foreground">{tripCountLabel(trips)}</p>
      ) : null}
    </div>
  );
}

export function MarginPct({
  margin,
  revenue,
}: {
  margin: number | null | undefined;
  revenue: number;
}) {
  const pct = margin == null ? null : formatMarginPct(margin, revenue);
  if (pct == null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn(margin! < 0 && "text-destructive")}>{pct}</span>
  );
}

/** «—» con el motivo debajo: en angosto, la columna que lo explica queda fuera de vista. */
export function MissingValue({ reason }: { reason: string | null }) {
  if (!reason) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-col items-end font-normal text-muted-foreground">
      —
      <span
        className="line-clamp-2 whitespace-normal text-balance text-right font-sans text-xs"
        title={reason}
      >
        {reason}
      </span>
    </div>
  );
}

export function SummaryLabel({
  narrow,
  trips,
  children,
}: {
  narrow: boolean;
  trips: number;
  children: ReactNode;
}) {
  return (
    <>
      <span className="whitespace-nowrap">{children}</span>
      {narrow ? (
        <span className="block text-xs font-normal text-muted-foreground">
          {tripCountLabel(trips)}
        </span>
      ) : null}
    </>
  );
}

/** En la fila de total solo la cifra protagonista va en semibold. */
export function summaryPlain(value: ReactNode): ReactNode {
  return <div className="font-normal">{value ?? "—"}</div>;
}

export function summaryMoney(value: number | null | undefined): ReactNode {
  if (value == null) return "—";
  return value < 0 ? (
    <span className="text-destructive">{formatMxCurrency(value)}</span>
  ) : (
    formatMxCurrency(value)
  );
}
