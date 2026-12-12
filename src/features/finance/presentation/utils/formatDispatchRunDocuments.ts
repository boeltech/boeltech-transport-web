/**
 * A1-F4 — «5 facturas · 2 comprobantes · 3 clientes» / «Nada listo».
 */

import type { BillingDispatchRunDocuments } from "../../domain/billingDispatchRun.types";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.tab.documents;

export function formatDispatchRunDocuments(
  documents: BillingDispatchRunDocuments | null | undefined,
): string {
  const invoices = documents?.invoices ?? 0;
  const reps = documents?.reps ?? 0;
  const clients = documents?.clients ?? 0;
  if (invoices === 0 && reps === 0) return copy.empty;
  // Q-15: omitir «0 facturas» / «0 comprobantes».
  return copy.summaryOmitZero(invoices, reps, clients);
}

export function countNeedsActionRuns(
  runs: ReadonlyArray<{ needsAction?: boolean }>,
): number {
  return runs.reduce((n, run) => n + (run.needsAction ? 1 : 0), 0);
}
