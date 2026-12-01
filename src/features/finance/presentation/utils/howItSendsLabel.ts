import type { DispatchHowItSends } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.workbench.howItSends;

export function howItSendsLabel(value: DispatchHowItSends): string {
  if (value === "auto") return copy.auto;
  if (value === "confirm") return copy.confirm;
  return copy.none;
}

/** Resolve group-level «Cómo sale» from document rows (prefer auto > confirm > none). */
export function resolveGroupHowItSends(
  values: ReadonlyArray<DispatchHowItSends>,
): DispatchHowItSends {
  if (values.includes("auto")) return "auto";
  if (values.includes("confirm")) return "confirm";
  return "none";
}
