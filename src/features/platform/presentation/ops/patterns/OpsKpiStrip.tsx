import type { ReactNode } from "react";
import { OpsHint } from "../ui/OpsHint";
import { OPS_STATUS_ICON } from "../ui/opsStatusIcons";

/**
 * `ok` solo para ejes con banda sana explícita (Salud). Conteos y montos se
 * quedan en tinta cuando no hay estado.
 */
export type OpsKpiTone = "default" | "ok" | "warn" | "danger";

export interface OpsKpiCell {
  id: string;
  /** Caption superior muted (p. ej. «Saldo vencido»). */
  label: string;
  /** Definición del glosario (POL-07): muestra `OpsHint` junto a la etiqueta. */
  hint?: string;
  /** Número / monto protagonista (≥28–32px vía CSS). */
  value: ReactNode;
  /** Caption inferior muted. */
  caption?: string;
  /** Estado del valor (ok/warn/danger) con icono por significado. Default = tinta. */
  tone?: OpsKpiTone;
  /** Texto accesible del estado (p. ej. «Vigilar»); se lee tras el valor. */
  toneLabel?: string;
  /** Desglose mono bajo una hairline (p. ej. «Tlamx $31.2k · B $5.4k», Hoy H1). */
  split?: string;
}

export interface OpsKpiStripProps {
  cells: readonly OpsKpiCell[];
  /** Etiqueta accesible del strip (default «Indicadores»). */
  "aria-label"?: string;
}

/**
 * Franja KPI Hoy (estructura C · M6): 4 celdas hairline, radio 3px,
 * número mono tabular. Semánticos solo en el valor cuando hay estado, y
 * siempre con icono de forma propia (POL-04): el estado no depende del color.
 */
export function OpsKpiStrip({
  cells,
  "aria-label": ariaLabel = "Indicadores",
}: OpsKpiStripProps) {
  return (
    <div
      className="ops-kpi-strip"
      role="group"
      aria-label={ariaLabel}
      data-testid="ops-kpi-strip"
    >
      {cells.map((cell) => {
        const tone = cell.tone === "default" ? undefined : cell.tone;
        const Icon = tone ? OPS_STATUS_ICON[tone] : null;
        return (
          <div
            key={cell.id}
            className="ops-kpi-cell"
            data-ops-kpi-cell={cell.id}
          >
            <p className="ops-kpi-label">
              <span>{cell.label}</span>
              {cell.hint ? (
                <OpsHint term={cell.label}>{cell.hint}</OpsHint>
              ) : null}
            </p>
            <p
              className="ops-kpi-value"
              data-tone={tone}
              data-ops-status-icon={tone}
              data-testid={`ops-kpi-value-${cell.id}`}
            >
              {Icon ? (
                <Icon className="ops-status-icon" strokeWidth={2} aria-hidden />
              ) : null}
              {cell.value}
              {tone && cell.toneLabel ? (
                <span className="sr-only">{` · ${cell.toneLabel}`}</span>
              ) : null}
            </p>
            {cell.caption ? (
              <p className="ops-kpi-caption">{cell.caption}</p>
            ) : null}
            {cell.split ? (
              <p className="ops-kpi-split" data-testid={`ops-kpi-split-${cell.id}`}>
                {cell.split}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
