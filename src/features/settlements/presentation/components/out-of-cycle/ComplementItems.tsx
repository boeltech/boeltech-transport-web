import { Controller, useFieldArray, type UseFormReturn } from "react-hook-form";
import { Plus, X } from "lucide-react";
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
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import { useOperatorTripOptions, type AdvanceTripOption } from "../../hooks/useOperatorTripOptions";
import {
  COMPLEMENT_CONCEPT_MAX,
  COMPLEMENT_ITEMS_MAX,
  EMPTY_COMPLEMENT_ITEM,
  type ComplementFormValues,
} from "../../utils/complementForm";

const copy = outOfCycleCopy.complement;
const NO_TRIP = "__none__";

/** «Qué se le paga»: concepto, viaje opcional e importe. Siempre suma. */
export function ComplementItems({
  form,
  employeeId,
  title,
  disabled,
}: {
  form: UseFormReturn<ComplementFormValues>;
  employeeId: string;
  title: string;
  disabled: boolean;
}) {
  const { control, setFocus } = form;
  const items = useFieldArray({ control, name: "items" });
  const trips = useOperatorTripOptions(employeeId);

  const remove = (index: number) => {
    // Siempre queda un renglón donde escribir.
    if (items.fields.length === 1) items.replace([EMPTY_COMPLEMENT_ITEM]);
    else items.remove(index);
  };

  return (
    <section className="space-y-3" aria-labelledby="complement-items-title">
      <h2 id="complement-items-title" className="text-sm font-semibold">
        {title}
      </h2>
      <div className="grid gap-4 sm:gap-2">
        {items.fields.map((item, index) => (
          <ItemRow
            key={item.id}
            form={form}
            index={index}
            trips={trips.options}
            tripDisabled={!trips.hasDriver}
            disabled={disabled}
            onRemove={() => remove(index)}
          />
        ))}
      </div>
      {items.fields.length < COMPLEMENT_ITEMS_MAX ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto gap-1 px-0"
          disabled={disabled}
          onClick={() => {
            const index = items.fields.length;
            items.append(EMPTY_COMPLEMENT_ITEM, { shouldFocus: false });
            window.setTimeout(() => setFocus(`items.${index}.description`), 0);
          }}
        >
          <Plus aria-hidden className="h-3.5 w-3.5" />
          {copy.add}
        </Button>
      ) : null}
    </section>
  );
}

function ItemRow({
  form,
  index,
  trips,
  tripDisabled,
  disabled,
  onRemove,
}: {
  form: UseFormReturn<ComplementFormValues>;
  index: number;
  trips: readonly AdvanceTripOption[];
  tripDisabled: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { control, formState, register } = form;
  const base = `complement-item-${index}`;
  const errors = formState.errors.items?.[index];
  // Los títulos de columna se leen una vez; en móvil cada campo lleva el suyo.
  const label = cn("block text-xs text-muted-foreground", index > 0 && "sm:sr-only");

  return (
    <fieldset
      className="m-0 grid min-w-0 grid-cols-[minmax(0,1fr)_2.25rem] items-start gap-2 border-0 p-0 sm:grid-cols-[minmax(0,1fr)_10.5rem_8.5rem_2.25rem]"
      aria-label={copy.row(index + 1)}
      data-testid="complement-item"
    >
      <div className="col-span-2 space-y-1 sm:col-span-1">
        <Label htmlFor={`${base}-description`} className={label}>
          {copy.concept}
        </Label>
        <Input
          id={`${base}-description`}
          maxLength={COMPLEMENT_CONCEPT_MAX}
          disabled={disabled}
          error={Boolean(errors?.description)}
          className="h-9"
          {...register(`items.${index}.description`)}
          {...getFieldErrorAriaProps(`${base}-description`, errors?.description?.message)}
        />
        <FieldInlineError
          fieldId={`${base}-description`}
          message={errors?.description?.message}
        />
      </div>
      <div className="col-span-2 space-y-1 sm:col-span-1">
        <Label htmlFor={`${base}-trip`} className={label}>
          {copy.trip}
        </Label>
        <Controller
          control={control}
          name={`items.${index}.tripId`}
          render={({ field }) => (
            <Select
              value={field.value ?? NO_TRIP}
              onValueChange={(next) => field.onChange(next === NO_TRIP ? null : next)}
              disabled={disabled || tripDisabled}
            >
              <SelectTrigger id={`${base}-trip`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TRIP}>{copy.noTrip}</SelectItem>
                {trips.map((trip) => (
                  <SelectItem key={trip.tripId} value={trip.tripId}>
                    {trip.tripCode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${base}-amount`} className={cn(label, "sm:text-right")}>
          {copy.amount}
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
              className="h-9 font-mono"
              {...getFieldErrorAriaProps(`${base}-amount`, errors?.amount?.message)}
            />
          )}
        />
        <FieldInlineError fieldId={`${base}-amount`} message={errors?.amount?.message} />
      </div>
      <div className="space-y-1">
        <span aria-hidden className={cn("invisible block text-xs", index > 0 && "sm:hidden")}>
          {copy.amount}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          disabled={disabled}
          aria-label={copy.remove(index + 1)}
          onClick={onRemove}
        >
          <X aria-hidden className="h-4 w-4" />
        </Button>
      </div>
    </fieldset>
  );
}
