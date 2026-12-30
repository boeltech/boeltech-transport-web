import { Controller, type UseFormReturn } from "react-hook-form";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import { FieldInlineError, MoneyInput, getFieldErrorAriaProps } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { roundCents } from "../../../domain/settlementTotals";
import type { AdjustmentContext, AdjustmentPreview } from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import type { AdjustmentFormValues } from "../../utils/adjustmentForm";
import { formatPeriodShort } from "../../utils/payRunFormat";
import { CHOICE_GRID } from "../out-of-cycle/choiceGrid";
import { DeductionNotice } from "./DeductionNotice";

const copy = adjustmentCopy;
const PERIODS_SHOWN = 3;

interface AdjustmentResolutionFieldsProps {
  form: UseFormReturn<AdjustmentFormValues>;
  values: AdjustmentFormValues;
  direction: "owed" | "overpaid";
  context: AdjustmentContext;
  operatorName: string;
  /** Plan de descontar todo de una vez: dice cuánto baja el siguiente pago. */
  fullPlan: AdjustmentPreview | null;
  partsPlan: AdjustmentPreview | null;
  partsPending: boolean;
  disabled: boolean;
}

/** Paso 2: cuándo se le paga lo que faltó, o cómo se descuenta lo que se pagó de más. */
export function AdjustmentResolutionFields(props: AdjustmentResolutionFieldsProps) {
  return props.direction === "owed" ? <PayWhen {...props} /> : <DeductHow {...props} />;
}

/** El folio no se parte en dos renglones. */
function withFolio(text: string, folio: string) {
  const [before, after] = text.split(folio);
  return (
    <>
      {before}
      <span className="whitespace-nowrap">{folio}</span>
      {after}
    </>
  );
}

function PayWhen({ form, values, context, disabled }: AdjustmentResolutionFieldsProps) {
  const folio = context.settlement.settlementNumber;
  const { nextCut } = context;
  return (
    <div className="space-y-2">
      <ChoiceCardGroup
        name="adjust-pay-when"
        legend={<span className="font-semibold">{copy.pay.legend}</span>}
        value={values.payWhen}
        onChange={(next) => form.setValue("payWhen", next, { shouldDirty: true })}
        options={[
          {
            value: "separate_payment",
            title: copy.pay.now,
            hint: withFolio(copy.pay.nowHint(folio), folio),
          },
          {
            value: "next_cut",
            title: copy.pay.nextCut,
            disabled: !nextCut.available,
            hint: nextCut.available
              ? withFolio(copy.pay.nextCutHint(folio), folio)
              : copy.pay.nextCutUnavailable[nextCut.reason ?? "other"],
          },
        ]}
        columns={2}
        disabled={disabled}
        className={CHOICE_GRID}
      />
      <p className="text-xs text-muted-foreground">{copy.notice.tax}</p>
    </div>
  );
}

/** Si en un corte no cabe nada, el API lo manda en $0.00: ahí no hay descuento que mostrar. */
function deductions(plan: AdjustmentPreview | null): AdjustmentPreview["deductionPlan"] {
  return plan?.deductionPlan.filter((step) => step.amount > 0) ?? [];
}

function listPeriods(plan: AdjustmentPreview["deductionPlan"]): string {
  const labels = plan
    .slice(0, PERIODS_SHOWN)
    .map((step) => formatPeriodShort(step.periodStart, step.periodEnd));
  const more = plan.length - labels.length;
  if (more > 0) return `${labels.join(", ")} y ${more} más`;
  if (labels.length < 2) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} y ${labels.at(-1)}`;
}

function fullHint(plan: AdjustmentPreview | null): string | undefined {
  if (!plan) return undefined;
  const steps = deductions(plan);
  const [first] = steps;
  if (!first) return copy.deduct.fullUnknown;
  if (steps.length > 1) return copy.deduct.fullSplit(steps.length);
  if (first.estimatedNetBefore === null || first.estimatedNetAfter === null) return undefined;
  return copy.deduct.fullHint(
    formatMxCurrency(first.estimatedNetBefore),
    formatMxCurrency(first.estimatedNetAfter),
  );
}

function PartsPlan({ plan, pending }: { plan: AdjustmentPreview | null; pending: boolean }) {
  if (pending) return <>{copy.result.calculating}</>;
  if (!plan) return <>{copy.deduct.capHint}</>;
  const steps = deductions(plan);
  if (steps.length === 0) return <>{copy.deduct.noPlan}</>;
  const rest = roundCents(
    Math.abs(plan.delta) - steps.reduce((sum, step) => sum + step.amount, 0),
  );
  return (
    <>
      {copy.deduct.plan(steps.length, listPeriods(steps))}
      {rest > 0 ? `. ${copy.deduct.rest(formatMxCurrency(rest))}` : null}
    </>
  );
}

function DeductHow({
  form,
  values,
  context,
  operatorName,
  fullPlan,
  partsPlan,
  partsPending,
  disabled,
}: AdjustmentResolutionFieldsProps) {
  const [first] = deductions(fullPlan);
  const fullTitle = fullPlan?.startsInLaterCut ? copy.deduct.fullLater : copy.deduct.full;
  const capError = form.formState.errors.cap?.message;
  return (
    <section className="space-y-3" aria-labelledby="adjust-deduct-title">
      <h3 id="adjust-deduct-title" className="text-sm font-semibold">
        {copy.deduct.legend}
      </h3>
      <DeductionNotice notice={context.deductionNotice} operatorName={operatorName} />
      <ChoiceCardGroup
        name="adjust-deduct-how"
        legend={<span className="sr-only">{copy.deduct.legend}</span>}
        value={values.deductHow}
        onChange={(next) => form.setValue("deductHow", next, { shouldDirty: true })}
        options={[
          { value: "parts", title: copy.deduct.parts, hint: copy.deduct.partsHint },
          {
            value: "full",
            title: fullTitle(
              first ? formatPeriodShort(first.periodStart, first.periodEnd) : null,
            ),
            hint: fullHint(fullPlan),
          },
        ]}
        columns={2}
        disabled={disabled}
        className={CHOICE_GRID}
      />
      {fullPlan && fullPlan.otherOpenBalances.count > 0 ? (
        <p className="text-xs text-muted-foreground">{copy.deduct.singleBalance}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {values.deductHow === "parts" ? (
          <div className="space-y-1">
            <Label htmlFor="adjust-cap" className="block text-xs">
              {copy.deduct.cap}
            </Label>
            <Controller
              control={form.control}
              name="cap"
              render={({ field }) => (
                <MoneyInput
                  id="adjust-cap"
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  currencyCode=""
                  disabled={disabled}
                  error={Boolean(capError)}
                  className="h-9 font-mono"
                  {...getFieldErrorAriaProps("adjust-cap", capError)}
                />
              )}
            />
            <FieldInlineError fieldId="adjust-cap" message={capError} />
            <p
              className="text-xs text-muted-foreground"
              aria-live="polite"
              data-testid="adjust-plan"
            >
              {capError ? null : <PartsPlan plan={partsPlan} pending={partsPending} />}
            </p>
          </div>
        ) : null}
        <div className="space-y-1">
          <Label htmlFor="adjust-agreed-on" className="block text-xs">
            {copy.deduct.agreedOn}
          </Label>
          <Input
            id="adjust-agreed-on"
            type="date"
            className="h-9"
            disabled={disabled}
            aria-describedby={values.agreedOn ? undefined : "adjust-agreed-on-hint"}
            {...form.register("agreedOn")}
          />
          {values.agreedOn ? null : (
            <p id="adjust-agreed-on-hint" className="text-xs text-warning-soft-foreground">
              {copy.deduct.noAgreement}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
