/**
 * Query `?stage=` del workbench de Anticipos (TEC-B F7).
 * Abiertos = `open` (default y puente del workbench).
 */

export const ADVANCE_PIPELINE_STAGES = [
  "pending_approval",
  "pending_disbursement",
  "open",
  "deducted",
] as const;

export type AdvancePipelineStage = (typeof ADVANCE_PIPELINE_STAGES)[number];

export const ADVANCE_OPEN_STAGE: AdvancePipelineStage = "open";

export function isAdvancePipelineStage(
  value: string | null | undefined,
): value is AdvancePipelineStage {
  return (
    typeof value === "string" &&
    (ADVANCE_PIPELINE_STAGES as readonly string[]).includes(value)
  );
}

/** Sin query o valor inválido → Abiertos (default del workbench). */
export function normalizeAdvancePipelineStage(
  value: string | null | undefined,
): AdvancePipelineStage {
  return isAdvancePipelineStage(value) ? value : ADVANCE_OPEN_STAGE;
}
