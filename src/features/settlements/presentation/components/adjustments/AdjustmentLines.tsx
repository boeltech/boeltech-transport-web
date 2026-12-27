import { Controller, useFieldArray, type UseFormReturn } from "react-hook-form";
import { Plus } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { FieldInlineError, MoneyInput, getFieldErrorAriaProps } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { roundCents } from "../../../domain/settlementTotals";
import type { AdjustmentContext, AdjustmentLine } from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import {
  ADJUSTMENT_NEW_ITEMS_MAX,
  EMPTY_NEW_ITEM,
  type AdjustmentFormValues,
} from "../../utils/adjustmentForm";
import { COMPLEMENT_CONCEPT_MAX } from "../../utils/complementForm";
import { SignedMoney } from "./SignedMoney";

const copy = adjustmentCopy.lines;
const NO_TRIP = "__none__";
/** Escrito y sin guardar. El foco lo dice el anillo del campo, no este estilo. */
const MODIFIED_FIELD = "border-primary bg-primary-50";
/** Cuatro columnas; en móvil el concepto ocupa su renglón y los importes van debajo. */
const ROW =
  "grid grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_7.5rem_6.5rem] sm:items-center";
const MOBILE_LABEL = "block text-xs text-muted-foreground sm:sr-only";

function lineTitle(line: AdjustmentLine): { title: string; detail: string | null } {
  if (line.itemType === "trip_commission" && line.tripCode) {
    const detail = line.concept.includes(line.tripCode) ? null : line.concept;
    return { title: copy.trip(line.tripCode), detail };
  }
  return { title: line.concept, detail: line.tripCode ? copy.trip(line.tripCode) : null };
}

/** «1. Escribe lo que debió pagarse»: las partidas del pago y los conceptos que faltaron. */
export function AdjustmentLines({
  form,
  context,
  values,
  disabled,
}: {
  form: UseFormReturn<AdjustmentFormValues>;
  context: AdjustmentContext;
  values: AdjustmentFormValues;
  disabled: boolean;
}) {
  const { control, setFocus } = form;
  const items = useFieldArray({ control, name: "items" });
  const hasPrevious = context.lines.some((line) => line.currentAmount !== line.originalAmount);
  const paidLabel = hasPrevious ? copy.current : copy.paid;
  const trips = [
    ...new Map(
      context.lines.flatMap((line) =>
        line.tripId && line.tripCode ? [[line.tripId, line.tripCode] as const] : [],
      ),
    ),
  ];

  return (
    <section className="space-y-2" aria-labelledby="adjust-lines-title">
      <h3 id="adjust-lines-title" className="text-sm font-semibold">
        {copy.title}
      </h3>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div
          aria-hidden
          className="hidden grid-cols-[minmax(0,1fr)_6rem_7.5rem_6.5rem] gap-x-3 border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground sm:grid"
        >
          <span>{copy.concept}</span>
          <span className="text-right">{paidLabel}</span>
          <span className="text-right">{copy.shouldBe}</span>
          <span className="text-right">{copy.difference}</span>
        </div>
        <ul className="divide-y divide-border text-sm">
          {context.lines.map((line, index) => (
            <LineRow
              key={line.itemId}
              form={form}
              line={line}
              index={index}
              paidLabel={paidLabel}
              amount={values.lines[index]?.amount}
              disabled={disabled}
            />
          ))}
          {items.fields.map((item, index) => (
            <NewItemRow
              key={item.id}
              form={form}
              index={index}
              value={values.items[index]}
              trips={trips}
              disabled={disabled}
              onRemove={() => items.remove(index)}
            />
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {items.fields.length < ADJUSTMENT_NEW_ITEMS_MAX ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto gap-1 px-0"
            disabled={disabled}
            onClick={() => {
              const index = items.fields.length;
              items.append(EMPTY_NEW_ITEM, { shouldFocus: false });
              window.setTimeout(() => setFocus(`items.${index}.description`), 0);
            }}
          >
            <Plus aria-hidden className="h-3.5 w-3.5" />
            {copy.add}
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">{copy.lateTrip}</p>
      </div>
    </section>
  );
}

function LineRow({
  form,
  line,
  index,
  paidLabel,
  amount,
  disabled,
}: {
  form: UseFormReturn<AdjustmentFormValues>;
  line: AdjustmentLine;
  index: number;
  paidLabel: string;
  amount: number | undefined;
  disabled: boolean;
}) {
  const id = `adjust-line-${index}`;
  const { title, detail } = lineTitle(line);
  const error = form.formState.errors.lines?.[index]?.amount?.message;
  const changed = roundCents((amount ?? 0) - line.currentAmount);
  // Bajar un descuento es a favor del operador.
  const difference = amount === undefined ? null : line.isDeduction ? -changed : changed;
  const shown = line.isDeduction ? -line.currentAmount : line.currentAmount;
  const secondary = [
    line.isDeduction ? copy.deduction : null,
    detail,
    line.editable ? null : line.lockedReason ? copy.locked[line.lockedReason] : copy.lockedOther,
  ].filter(Boolean);

  return (
    <li className={ROW} data-testid="adjust-line">
      <div className="col-span-3 min-w-0 sm:col-span-1">
        <p className="break-words font-medium">{title}</p>
        {secondary.length > 0 ? (
          <p className="text-xs text-muted-foreground">{secondary.join(" · ")}</p>
        ) : null}
      </div>
      <div className="min-w-0 sm:text-right">
        <span className={MOBILE_LABEL}>{paidLabel}</span>
        <span className="whitespace-nowrap font-mono tabular-nums leading-9 sm:leading-normal">
          {shown < 0 ? `−${formatMxCurrency(-shown)}` : formatMxCurrency(shown)}
        </span>
        {line.currentAmount !== line.originalAmount ? (
          <span className="block text-xs text-muted-foreground">
            {adjustmentCopy.paid}{" "}
            <span className="whitespace-nowrap font-mono">
              {formatMxCurrency(line.originalAmount)}
            </span>
          </span>
        ) : null}
      </div>
      {line.editable ? (
        <div className="min-w-0 space-y-1">
          <Label htmlFor={id} className={MOBILE_LABEL}>
            {copy.shouldBe}
            <span className="sr-only"> {title}</span>
          </Label>
          <Controller
            control={form.control}
            name={`lines.${index}.amount`}
            render={({ field }) => (
              <MoneyInput
                id={id}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                currencyCode=""
                disabled={disabled}
                error={Boolean(error)}
                className={cn(
                  "h-9 font-mono",
                  amount !== undefined && changed !== 0 && !error && MODIFIED_FIELD,
                )}
                {...getFieldErrorAriaProps(id, error)}
              />
            )}
          />
        </div>
      ) : (
        <span aria-hidden className="text-center text-muted-foreground sm:text-right">
          —
        </span>
      )}
      <div className="min-w-0 text-right">
        <span className={MOBILE_LABEL}>{copy.difference}</span>
        {difference === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <SignedMoney value={difference} className="leading-9 sm:leading-normal" />
        )}
      </div>
      {error ? (
        <div className="col-span-full sm:text-right">
          <FieldInlineError fieldId={id} message={error} />
        </div>
      ) : null}
    </li>
  );
}

function NewItemRow({
  form,
  index,
  value,
  trips,
  disabled,
  onRemove,
}: {
  form: UseFormReturn<AdjustmentFormValues>;
  index: number;
  value: AdjustmentFormValues["items"][number] | undefined;
  trips: ReadonlyArray<readonly [string, string]>;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { control, formState, register } = form;
  const base = `adjust-new-${index}`;
  const errors = formState.errors.items?.[index];
  const label = value?.isDeduction ? copy.missingDeduction : copy.missing;
  const amount = value?.amount === undefined ? null : value.amount;

  return (
    <li className={cn(ROW, "sm:items-start")} data-testid="adjust-new-item">
      <div className="col-span-3 min-w-0 space-y-1.5 sm:col-span-1">
        <Label htmlFor={`${base}-description`} className="sr-only">
          {label}
        </Label>
        <Input
          id={`${base}-description`}
          maxLength={COMPLEMENT_CONCEPT_MAX}
          disabled={disabled}
          placeholder={label}
          error={Boolean(errors?.description)}
          className={cn("h-9", value?.description.trim() && !errors?.description && MODIFIED_FIELD)}
          {...register(`items.${index}.description`)}
          {...getFieldErrorAriaProps(`${base}-description`, errors?.description?.message)}
        />
        <FieldInlineError fieldId={`${base}-description`} message={errors?.description?.message} />
        {trips.length > 0 ? (
          <Controller
            control={control}
            name={`items.${index}.tripId`}
            render={({ field }) => (
              <Select
                value={field.value ?? NO_TRIP}
                onValueChange={(next) => field.onChange(next === NO_TRIP ? null : next)}
                disabled={disabled}
              >
                <SelectTrigger aria-label={copy.missingTrip} className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TRIP}>{copy.noTrip}</SelectItem>
                  {trips.map(([id, code]) => (
                    <SelectItem key={id} value={id}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        ) : null}
        <p className="text-xs text-muted-foreground">
          {label} ·{" "}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            aria-label={copy.removeSr(index + 1)}
            disabled={disabled}
            onClick={onRemove}
          >
            {copy.remove}
          </Button>
        </p>
      </div>
      <span
        aria-hidden
        className="self-end leading-9 text-muted-foreground sm:self-auto sm:text-right"
      >
        —
      </span>
      <div className="min-w-0 space-y-1">
        <Label htmlFor={`${base}-amount`} className={MOBILE_LABEL}>
          {copy.shouldBe}
          <span className="sr-only"> · {copy.missingAmount}</span>
        </Label>
        <Controller
          control={control}
          name={`items.${index}.amount`}
          render={({ field }) => (
            <MoneyInput
              id={`${base}-amount`}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              currencyCode=""
              disabled={disabled}
              error={Boolean(errors?.amount)}
              className={cn("h-9 font-mono", amount && !errors?.amount && MODIFIED_FIELD)}
              {...getFieldErrorAriaProps(`${base}-amount`, errors?.amount?.message)}
            />
          )}
        />
        <FieldInlineError fieldId={`${base}-amount`} message={errors?.amount?.message} />
      </div>
      <div className="min-w-0 text-right">
        <span className={MOBILE_LABEL}>{copy.difference}</span>
        {amount === null ? (
          <span className="leading-9 text-muted-foreground">—</span>
        ) : (
          <SignedMoney value={value?.isDeduction ? -amount : amount} className="leading-9" />
        )}
      </div>
    </li>
  );
}
