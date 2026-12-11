import { cn } from "@shared/lib/utils/cn";
import { payRunCopy } from "../copy/payRunCopy";

const copy = payRunCopy.history;

export type PaidViewMode = "by_cut" | "by_payment";

const OPTIONS: ReadonlyArray<{ value: PaidViewMode; label: string }> = [
  { value: "by_cut", label: copy.byCut },
  { value: "by_payment", label: copy.byPayment },
];

/** Operate-Pag-Pagados: «Por corte / Por pago» (patrón ApprovalQueueToggle). */
export function PaidViewToggle({
  value,
  onChange,
  className,
}: {
  value: PaidViewMode;
  onChange: (mode: PaidViewMode) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={copy.viewLabel}
      className={cn(
        "inline-flex items-center rounded-lg border bg-muted p-1",
        className,
      )}
      data-testid="paid-view-toggle"
    >
      {OPTIONS.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
