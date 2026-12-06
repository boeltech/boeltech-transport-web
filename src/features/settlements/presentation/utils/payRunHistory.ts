import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";

const copy = payRunCopy.history;

export type PayRunHistoryTone = "success" | "warning" | "info" | "neutral";

export interface PayRunHistoryResult {
  readonly label: string;
  readonly tone: PayRunHistoryTone;
}

/** CA-7: «A tiempo», «N días tarde» (ámbar), «Pagado en parte», «Falta registrar». */
export function payRunHistoryResult(row: PayRunHistoryRow): PayRunHistoryResult {
  if (row.state === "partial") return { label: copy.partial, tone: "info" };
  if (row.state === "pending" || row.daysLate === null) return { label: copy.pending, tone: "neutral" };
  if (row.daysLate > 0) return { label: copy.late(row.daysLate), tone: "warning" };
  if (row.daysLate < 0) return { label: copy.early(-row.daysLate), tone: "success" };
  return { label: copy.onTime, tone: "success" };
}
