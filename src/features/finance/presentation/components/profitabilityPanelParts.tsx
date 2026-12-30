/** Piezas de la fila abierta de Margen: tablas sin marco propio y renglones de celular. */

import type { ReactNode } from "react";
import { summaryMoney } from "./profitabilityCells";

/** Tabla sobre el fondo de la fila abierta: sin fondo de encabezado ni marco. */
export const PANEL_TABLE =
  "[&_table]:proportional-nums [&_thead_tr:last-child]:border-b [&_th]:bg-transparent [&_tr]:hover:bg-transparent [&_tfoot_tr]:bg-transparent dark:[&_tfoot_tr]:bg-transparent [&_td:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:first-child]:pl-0 [&_th:last-child]:pr-0";

export function PanelList({ children }: { children: ReactNode }) {
  return <ul className="divide-y">{children}</ul>;
}

export function PanelListItem({
  title,
  amount,
  lines,
  strong = false,
}: {
  title: ReactNode;
  amount: number | null;
  lines: readonly ReactNode[];
  strong?: boolean;
}) {
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <div className={strong ? "min-w-0 font-semibold" : "min-w-0"}>{title}</div>
        <span
          className={
            strong
              ? "shrink-0 font-mono font-semibold tabular-nums"
              : "shrink-0 font-mono tabular-nums"
          }
        >
          {summaryMoney(amount)}
        </span>
      </div>
      {lines.map((line, index) =>
        line ? (
          <p key={index} className="text-xs text-muted-foreground">
            {line}
          </p>
        ) : null,
      )}
    </li>
  );
}
