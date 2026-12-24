import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { FIXED_ALLOWANCE_PERIOD_LABELS, type FixedAllowancePeriod } from "../../domain/enums";

interface BuilderReadOnlyConceptsProps {
  concepts: readonly {
    label?: string;
    amount?: number;
    period?: FixedAllowancePeriod;
  }[];
  emptyLabel: string;
}

/** Fijos y descuentos de una versión bloqueada: texto, sin campos ni botones. */
export function BuilderReadOnlyConcepts({ concepts, emptyLabel }: BuilderReadOnlyConceptsProps) {
  if (concepts.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {concepts.map((concept, index) => (
        <li key={index} className="flex items-baseline gap-3 px-3.5 py-3">
          <span className="min-w-0 flex-1 break-words font-medium">{concept.label}</span>
          {concept.period ? (
            <span className="text-xs text-muted-foreground">
              {FIXED_ALLOWANCE_PERIOD_LABELS[concept.period]}
            </span>
          ) : null}
          <span className="font-mono tabular-nums">{formatMxCurrency(concept.amount ?? 0)}</span>
        </li>
      ))}
    </ul>
  );
}
