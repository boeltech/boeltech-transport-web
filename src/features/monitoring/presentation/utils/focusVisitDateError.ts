import type { VisitRangeErrors } from "./visitFilters";

/** Lleva el foco al primer campo con error. */
export function focusVisitDateError(
  idPrefix: string,
  errors: VisitRangeErrors,
): void {
  document
    .getElementById(`${idPrefix}-${errors.from ? "from" : "to"}`)
    ?.focus();
}
