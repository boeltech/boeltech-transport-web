/**
 * A1-18 — CTA por fila en Correo del periodo.
 */

import type { BillingDispatchRunListItem } from "../../domain/billingDispatchRun.types";
import { isEmptyScheduledCancelled } from "./dispatchRunStatusPresentation";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.tab.actions;

export type DispatchRunRowActionKind = "reviewAndSend" | "viewResult" | "view";

export function resolveDispatchRunRowAction(
  run: Pick<
    BillingDispatchRunListItem,
    "status" | "origin" | "documents" | "needsAction"
  >,
): {
  kind: DispatchRunRowActionKind;
  label: string;
  variant: "default" | "outline" | "ghost";
} {
  if (run.status === "draft" || run.status === "previewed") {
    return {
      kind: "reviewAndSend",
      label: copy.reviewAndSend,
      variant: "default",
    };
  }
  if (run.status === "failed") {
    return {
      kind: "viewResult",
      label: copy.viewResult,
      variant: "outline",
    };
  }
  if (run.status === "completed") {
    return {
      kind: "viewResult",
      label: copy.viewResult,
      variant: "outline",
    };
  }
  if (isEmptyScheduledCancelled(run.origin, run.status)) {
    return { kind: "view", label: copy.view, variant: "ghost" };
  }
  const invoices = run.documents?.invoices ?? 0;
  const reps = run.documents?.reps ?? 0;
  if (run.status === "cancelled" || (invoices === 0 && reps === 0)) {
    return { kind: "view", label: copy.view, variant: "ghost" };
  }
  return { kind: "view", label: copy.view, variant: "ghost" };
}
