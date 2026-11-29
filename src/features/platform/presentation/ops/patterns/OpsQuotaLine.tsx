import {
  computeStampUsagePercent,
  resolveStampUsageAlertLevel,
  type StampUsageAlertLevel,
} from "@features/billing/presentation/utils/stampUsageThresholds";
import { opsCopy } from "../opsCopy";
import { OpsHint } from "../ui/OpsHint";

type StampFill = "ink" | "warn" | "danger";

export interface OpsQuotaStampsProps {
  kind: "stamps";
  label: string;
  used: number;
  included: number;
  /** Definición del glosario (POL-07): muestra `OpsHint` junto a la etiqueta. */
  hint?: string;
}

export interface OpsQuotaBranchesProps {
  kind: "branches";
  label: string;
  usage: number | null;
  granted: number | null;
  /** Tick danger solo si este flag ya viene en true. */
  overQuota: boolean;
}

export interface OpsQuotaHistoryProps {
  kind: "history";
  label: string;
  granted: number | null;
}

export type OpsQuotaLineProps =
  | OpsQuotaStampsProps
  | OpsQuotaBranchesProps
  | OpsQuotaHistoryProps;

/** POL-08: tinta < 80 %, warn 80–99 %, danger ≥ 100 % (sin lime). */
function stampFill(level: StampUsageAlertLevel): StampFill {
  switch (level) {
    case "warning":
      return "warn";
    case "exhausted":
      return "danger";
    default:
      return "ink";
  }
}

function ratio(used: number, included: number): string {
  return `${used} / ${included}`;
}

/**
 * Cupo ya existente. Timbres usan los umbrales 80/100 del paquete de billing.
 * Sucursales no inventan un porcentaje. Meses solo muestran el granted.
 */
export function OpsQuotaLine(props: OpsQuotaLineProps) {
  if (props.kind === "stamps") {
    const percent = computeStampUsagePercent(props.used, props.included);
    const level = resolveStampUsageAlertLevel(percent);
    const fill = stampFill(level);
    return (
      <div
        className="ops-quota-line"
        data-testid="ops-quota-line"
        data-ops-quota-kind="stamps"
        data-ops-tick={level === "exhausted" ? "danger" : undefined}
      >
        <span className="ops-quota-label">
          {props.label}
          {props.hint ? (
            <OpsHint term={props.label}>{props.hint}</OpsHint>
          ) : null}
        </span>
        <span className="ops-quota-value">
          {ratio(props.used, props.included)}
        </span>
        <div className="ops-quota-track" aria-hidden>
          <div
            className="ops-quota-fill"
            data-ops-quota-fill={fill}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    );
  }

  if (props.kind === "branches") {
    const { usage, granted, overQuota, label } = props;
    const hasRatio = usage != null && granted != null;
    return (
      <div
        className="ops-quota-line"
        data-testid="ops-quota-line"
        data-ops-quota-kind="branches"
        data-ops-tick={overQuota ? "danger" : undefined}
      >
        <span className="ops-quota-label">{label}</span>
        <span className="ops-quota-value">
          {hasRatio ? ratio(usage, granted) : opsCopy.quota.unknown}
        </span>
      </div>
    );
  }

  return (
    <div
      className="ops-quota-line"
      data-testid="ops-quota-line"
      data-ops-quota-kind="history"
    >
      <span className="ops-quota-label">{props.label}</span>
      <span className="ops-quota-value">
        {props.granted == null ? opsCopy.quota.unknown : String(props.granted)}
      </span>
    </div>
  );
}
