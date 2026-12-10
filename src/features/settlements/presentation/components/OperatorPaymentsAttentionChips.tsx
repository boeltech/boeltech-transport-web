import { cn } from "@shared/lib/utils/cn";
import type { OperatorPaymentListChip } from "../../domain/enums";
import type { OperatorPaymentReadinessSummary } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList.chips;

const OPTIONS: ReadonlyArray<{
  value: OperatorPaymentListChip;
  label: string;
  hint?: string;
  dotClass?: string;
}> = [
  { value: "all", label: copy.all },
  {
    value: "no_template",
    label: copy.noTemplate,
    hint: copy.noTemplateHint,
    dotClass: "bg-destructive",
  },
  {
    value: "scheduled",
    label: copy.scheduled,
    hint: copy.scheduledHint,
    dotClass: "bg-muted-foreground",
  },
  {
    value: "needs_attention",
    label: copy.needsAttention,
    hint: copy.needsAttentionHint,
    dotClass: "bg-warning",
  },
];

function countFor(
  chip: OperatorPaymentListChip,
  summary: OperatorPaymentReadinessSummary | null | undefined,
): number | undefined {
  if (!summary) return undefined;
  switch (chip) {
    case "all":
      return summary.all;
    case "no_template":
      return summary.noTemplate;
    case "scheduled":
      return summary.scheduled;
    case "needs_attention":
      return summary.needsAttention;
  }
}

export interface OperatorPaymentsAttentionChipsProps {
  value: OperatorPaymentListChip;
  onChange: (next: OperatorPaymentListChip) => void;
  summary?: OperatorPaymentReadinessSummary | null;
  /** F3-P3-1: fecha corta del próximo cambio («el próximo, 16 dic»). */
  nextScheduledDate?: string | null;
  className?: string;
}

/**
 * Tira de indicadores C4 (`summary`) — artboard Operadores / Tablet 2×2.
 */
export function OperatorPaymentsAttentionChips({
  value,
  onChange,
  summary,
  nextScheduledDate,
  className,
}: OperatorPaymentsAttentionChipsProps) {
  return (
    <div
      role="radiogroup"
      aria-label={copy.ariaLabel}
      className={cn(
        "grid grid-cols-2 gap-1.5 lg:flex lg:flex-wrap lg:items-stretch",
        className,
      )}
      data-testid="operators-attention-chips"
    >
      {OPTIONS.map((option) => {
        const active = option.value === value;
        const count = countFor(option.value, summary);
        const hint =
          option.value === "scheduled" && nextScheduledDate
            ? copy.scheduledHintWithDate(nextScheduledDate)
            : option.hint;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`operators-chip-${option.value}`}
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            className={cn(
              "flex min-h-[52px] flex-col items-start justify-center gap-0.5 rounded-md border px-3 py-2 text-left text-sm transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {option.dotClass ? (
                <span
                  aria-hidden
                  className={cn(
                    "inline-block h-2 w-2 shrink-0 rounded-full",
                    active ? "bg-background/80" : option.dotClass,
                  )}
                />
              ) : null}
              {option.label}
              {count !== undefined ? (
                <span className="font-mono text-xs opacity-75">{count}</span>
              ) : null}
            </span>
            {hint ? (
              <span
                className={cn(
                  "text-[11px] leading-tight",
                  active ? "text-background/75" : "text-muted-foreground",
                )}
              >
                {hint}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
