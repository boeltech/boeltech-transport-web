/**
 * Umbrales de cuota de la consola Ops (ops-ds · CEO 2026-11-29, V5 F-V5-6 / dictamen 4A):
 * tinta < 90 %, aviso (warn) 90–99 %, alerta (danger) ≥ 100 %. Mismos umbrales que el
 * indicador secundario de la lista de Cuentas (API `account-stage.ts`).
 *
 * Solo aplica a `/platform/*`. Las pantallas de billing del ERP (tenant) siguen con los
 * umbrales del SoT comercial §4.7 (70/80/100) en `stampUsageThresholds.ts`.
 */
import { computeStampUsagePercent } from "@features/billing/presentation/utils/stampUsageThresholds";

export const OPS_QUOTA_WATCH_PERCENT = 70;
export const OPS_QUOTA_WARN_PERCENT = 90;
export const OPS_QUOTA_DANGER_PERCENT = 100;

export type OpsQuotaLevel = "none" | "watch" | "warning" | "exhausted";

export { computeStampUsagePercent as computeOpsQuotaPercent };

/** Nivel más alto cruzado (un solo aviso). */
export function resolveOpsQuotaLevel(percent: number): OpsQuotaLevel {
  if (percent >= OPS_QUOTA_DANGER_PERCENT) return "exhausted";
  if (percent >= OPS_QUOTA_WARN_PERCENT) return "warning";
  if (percent >= OPS_QUOTA_WATCH_PERCENT) return "watch";
  return "none";
}
