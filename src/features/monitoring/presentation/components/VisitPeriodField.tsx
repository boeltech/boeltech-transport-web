import type { ComponentPropsWithRef } from "react";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { VisitPeriod } from "../utils/visitFilters";

const copy = monitoringCopy.visits.filters;

/** Botón del grupo «7 días · 30 días · Personalizado». */
export function VisitPeriodButton({
  pressed,
  className,
  ...props
}: ComponentPropsWithRef<"button"> & { readonly pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        "h-full cursor-pointer border-r border-input px-3.5 text-sm first:rounded-l-md last:rounded-r-md last:border-r-0 max-md:flex-1 max-md:px-1.5",
        "focus-visible:relative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        pressed
          ? "bg-primary-50 font-semibold text-primary-700 shadow-[inset_0_0_0_1px_var(--primary)]"
          : "hover:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

export const VISIT_PERIOD_GROUP_CLASS =
  "flex h-9 rounded-md border border-input bg-card max-md:h-11 md:w-fit";

/** Los dos periodos de un toque; «Personalizado» lo pone quien use el grupo. */
export function VisitQuickPeriods({
  period,
  onSelect,
}: {
  readonly period: VisitPeriod["kind"];
  readonly onSelect: (kind: "last7" | "last30") => void;
}) {
  return (["last7", "last30"] as const).map((kind) => (
    <VisitPeriodButton
      key={kind}
      pressed={period === kind}
      onClick={() => onSelect(kind)}
    >
      {copy[kind]}
    </VisitPeriodButton>
  ));
}
