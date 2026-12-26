/** QA-43 · «¿Ya pagaste el sueldo de esta semana fuera de Tlamx?» en Pago fuera de ciclo. */

import { useId, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Checkbox } from "@shared/ui/checkbox";
import { FieldInlineError } from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type {
  PeriodBlockConcept,
  PeriodBlockConceptAmount,
} from "../../../domain/externalPayments";
import { externalPaymentsCopy, type PeriodNoun } from "../../copy/externalPaymentsCopy";
import type { SalaryAnswer } from "../../utils/salaryPaidOutside";

const copy = externalPaymentsCopy.question;

export interface SalaryPaidOutsideQuestionProps {
  noun: PeriodNoun;
  /** «Pagos en el sistema desde», solo si el periodo terminó antes. */
  startDate: string | null;
  answer: SalaryAnswer | null;
  onAnswer: (answer: SalaryAnswer) => void;
  concepts: readonly PeriodBlockConceptAmount[];
  uncovered: ReadonlySet<PeriodBlockConcept>;
  onToggleConcept: (concept: PeriodBlockConcept, paidOutside: boolean) => void;
  conceptsError?: string;
  /** `null` = recalculando. */
  amounts: Record<SalaryAnswer, number | null>;
  tripOnlyDisabledReason: string | null;
  disabled?: boolean;
  /** Salida «¿También pagaste el viaje?». */
  footer?: ReactNode;
}

export function SalaryPaidOutsideQuestion({
  noun,
  startDate,
  answer,
  onAnswer,
  concepts,
  uncovered,
  onToggleConcept,
  conceptsError,
  amounts,
  tripOnlyDisabledReason,
  disabled = false,
  footer,
}: SalaryPaidOutsideQuestionProps) {
  const id = useId();
  const noticeId = `${id}-notice`;
  const conceptsId = `${id}-concepts`;

  const renderOption = (
    value: SalaryAnswer,
    title: string,
    hint: string,
    isDisabled: boolean,
    children?: ReactNode,
  ) => {
    const selected = answer === value;
    const optionId = `${id}-${value}`;
    const amount = amounts[value];
    return (
      <div
        className={cn(
          "rounded-lg border transition-colors has-[input[type=radio]:focus-visible]:ring-2 has-[input[type=radio]:focus-visible]:ring-ring has-[input[type=radio]:focus-visible]:ring-offset-2",
          selected ? "border-primary bg-primary/5" : "border-border bg-card",
          isDisabled && "bg-muted/40",
        )}
      >
        <label
          htmlFor={optionId}
          className={cn(
            "flex items-start gap-3 px-3 py-2.5 text-sm",
            isDisabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer",
          )}
        >
          <input
            id={optionId}
            type="radio"
            name={`${id}-answer`}
            value={value}
            checked={selected}
            disabled={isDisabled}
            onChange={() => onAnswer(value)}
            aria-describedby={`${optionId}-hint`}
            className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-none"
          />
          <span className="min-w-0 flex-1">
            <span className={cn("block font-semibold", !isDisabled && "text-foreground")}>
              {title}
            </span>
            <span id={`${optionId}-hint`} className="block text-xs text-muted-foreground">
              {hint}
            </span>
          </span>
          {amount === null ? (
            <Skeleton className="h-4 w-20" />
          ) : (
            <span className="shrink-0 font-mono font-semibold tabular-nums">
              {formatMxCurrency(amount)}
            </span>
          )}
        </label>
        {children}
      </div>
    );
  };

  return (
    <div className="space-y-3" data-testid="salary-paid-outside-question">
      {startDate ? (
        <Alert variant="warning" id={noticeId}>
          <AlertTriangle aria-hidden />
          <AlertDescription>{copy.beforeStartDate(noun, startDate)}</AlertDescription>
        </Alert>
      ) : null}
      <fieldset
        className="min-w-0 space-y-2"
        disabled={disabled}
        aria-describedby={startDate ? noticeId : undefined}
      >
        <legend className="mb-2 text-sm font-semibold text-foreground">{copy.legend(noun)}</legend>
        {renderOption("include", copy.include, copy.includeHint(noun), false)}
        {renderOption(
          "trip_only",
          copy.tripOnly,
          tripOnlyDisabledReason ?? copy.tripOnlyHint,
          tripOnlyDisabledReason !== null,
          answer === "trip_only" ? (
            <div
              role="group"
              aria-labelledby={conceptsId}
              className="mb-2.5 ml-10 mr-3 space-y-2 border-t border-border pt-2.5"
            >
              <p id={conceptsId} className="text-xs text-muted-foreground">
                {copy.conceptsHint}
              </p>
              {concepts.map(({ concept, amount }) => {
                const paidOutside = !uncovered.has(concept);
                const checkboxId = `${id}-${concept}`;
                return (
                  <div key={concept} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      id={checkboxId}
                      checked={paidOutside}
                      disabled={disabled}
                      onCheckedChange={(checked) => onToggleConcept(concept, checked === true)}
                    />
                    <Label htmlFor={checkboxId} className="flex-1 cursor-pointer font-normal">
                      {externalPaymentsCopy.concepts[concept]}
                      {!paidOutside ? (
                        <span className="text-muted-foreground"> · {copy.conceptIncluded}</span>
                      ) : null}
                    </Label>
                    <span className="font-mono tabular-nums">{formatMxCurrency(amount)}</span>
                  </div>
                );
              })}
              <FieldInlineError fieldId={conceptsId} message={conceptsError} />
            </div>
          ) : null,
        )}
      </fieldset>
      {footer}
    </div>
  );
}
