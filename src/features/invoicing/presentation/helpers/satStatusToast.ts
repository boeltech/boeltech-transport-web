import type { SatStatusResult } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.expediente;

/** Descripción del toast de `POST /sat-status` según el estado que quedó. */
export function satStatusToastDescription(result: SatStatusResult): string {
  if (result.syncedToCancelled || result.outcome === "cancelled") {
    return copy.satSyncedCancelled;
  }
  if (result.outcome === "pending_receiver") {
    if (result.satState === "rejected") return copy.satOutcomeRejected;
    if (result.satState === "unconfirmed") return copy.satOutcomeUnconfirmed;
    return copy.satOutcomeInProcess;
  }
  if (result.outcome === "no_change") return copy.satOutcomeNoChange;
  return result.message || copy.satStillPending;
}
