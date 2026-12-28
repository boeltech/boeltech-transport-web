import { useMemo } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, AlertTriangle, Plus, X } from "lucide-react";
import { ApiError, getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useDebounce } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { usePayRunOperatorPreview } from "../../../application/hooks/usePayRunPreviews";
import {
  PAY_RUN_CHANGED_CODE,
  PAY_RUN_LINE_ALREADY_CREATED_CODE,
  type PayRunAcknowledgement,
  type PayRunLine,
  type PayRunOperator,
  type PayRunPeriod,
} from "../../../domain/payRun";
import {
  PAY_RUN_CUSTOM_ITEMS_MAX,
  isFullyRemoved,
  isSamePeriod,
  previewWithoutRemoved,
  withLineAdjustment,
  type PayRunLineAdjustment,
} from "../../../domain/payRunAdjustments";
import { pickAdvanceTargetLine, type PayRunAdvancesSource } from "../../../domain/payRunAdvances";
import {
  isAdjustmentUnresolved,
  payRunOperatorAmounts,
  toOperatorView,
  type PayRunOperatorView,
} from "../../../domain/payRunGroups";
import { SETTLEMENT_DEDUCTIONS_EXCEED_GROSS } from "../../../domain/settlementTotals";
import { payRunCopy } from "../../copy/payRunCopy";
import {
  EMPTY_ADJUSTMENT_ITEM,
  adjustmentFormDefaults,
  adjustmentFormSchema,
  toLineAdjustment,
  type AdjustmentFormValues,
  type AdjustmentItemValues,
} from "../../utils/payRunAdjustmentForm";
import { PERIOD_WORDS, formatPeriodShort } from "../../utils/payRunFormat";
import { advancePeriodLabel } from "../../utils/payRunReasons";
import { PayRunLineBreakdown } from "./PayRunLineBreakdown";

const copy = payRunCopy.adjust;
const NO_LINES: readonly PayRunLineAdjustment[] = [];
/** Escrito y sin guardar. El foco lo dice el anillo del campo, no este estilo. */
const MODIFIED_FIELD = "border-primary bg-primary-50";

interface PayRunAdjustSheetProps {
  salaryPeriod: PayRunPeriod;
  payDate: string;
  /** El operador y la semana como los calculó Tlamx, sin ajustes. */
  operator: PayRunOperator;
  line: PayRunLine;
  /** Ajustes ya guardados del operador, incluido el de esta semana. */
  saved?: readonly PayRunLineAdjustment[];
  /** El operador como se ve hoy en el corte. */
  current: PayRunOperatorView;
  acknowledgement: PayRunAcknowledgement | undefined;
  advances: PayRunAdvancesSource;
  onSave: (adjustment: PayRunLineAdjustment | null) => void;
  onClose: () => void;
  onRefreshCut: () => void;
}

/** «Ajustar» una semana del corte: sumar o restar conceptos, o sacarla. */
export function PayRunAdjustSheet(props: PayRunAdjustSheetProps) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <AdjustSheetContent {...props} />
    </Sheet>
  );
}

function AdjustSheetContent({
  salaryPeriod,
  payDate,
  operator,
  line,
  saved = NO_LINES,
  current,
  acknowledgement,
  advances,
  onSave,
  onClose,
  onRefreshCut,
}: PayRunAdjustSheetProps) {
  const words = PERIOD_WORDS[salaryPeriod];
  const period = formatPeriodShort(line.periodStart, line.periodEnd);
  const firstName = operator.employeeFullName.trim().split(/\s+/)[0] ?? "";
  const payable = operator.lines.filter((item) => item.effect !== "excluded");
  const otherPayments = payable.length - 1;
  const savedLine = saved.find((item) => isSamePeriod(item, line)) ?? null;

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: adjustmentFormDefaults(savedLine),
  });
  const { control, formState, handleSubmit, setFocus } = form;
  const items = useFieldArray({ control, name: "items" });
  const watched = useWatch({ control }) as AdjustmentFormValues;
  const { employeeId } = operator;

  // Ajustes del operador como quedarían; `null` mientras falta completar algo.
  const draftJson = useMemo(() => {
    const next = toLineAdjustment(watched, {
      employeeId,
      periodStart: line.periodStart,
      periodEnd: line.periodEnd,
    });
    return next === undefined ? null : JSON.stringify(withLineAdjustment(saved, line, next));
  }, [employeeId, line, saved, watched]);
  const settledJson = useDebounce(draftJson, 350);
  const draftLines = useMemo(
    () => (settledJson === null ? null : (JSON.parse(settledJson) as PayRunLineAdjustment[])),
    [settledJson],
  );
  const operatorOut = draftLines !== null && isFullyRemoved(operator, draftLines);
  const needsPreview = draftLines !== null && draftLines.length > 0 && !operatorOut;
  const preview = usePayRunOperatorPreview(
    needsPreview ? { salaryPeriod, payDate, employeeId, lineAdjustments: draftLines } : null,
  );

  const incomplete = draftJson === null;
  const pending =
    !incomplete && (settledJson !== draftJson || (needsPreview && preview.isFetching));
  const failed = !incomplete && !pending && needsPreview && preview.isError;
  const previewed = needsPreview ? preview.data : operator;
  const draftView = useMemo(
    () =>
      draftLines !== null && !operatorOut && previewed
        ? toOperatorView(
            previewWithoutRemoved(previewed, draftLines),
            acknowledgement,
            advances,
          )
        : null,
    [acknowledgement, advances, draftLines, operatorOut, previewed],
  );
  const originalView = useMemo(
    () => toOperatorView(operator, acknowledgement, advances),
    [acknowledgement, advances, operator],
  );

  const save = handleSubmit((values) => {
    if (pending || failed) return;
    const next = toLineAdjustment(values, {
      employeeId,
      periodStart: line.periodStart,
      periodEnd: line.periodEnd,
    });
    if (next !== undefined) onSave(next);
  });

  const included = watched.included;

  return (
    <SheetContent
      className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]"
      data-testid="pay-run-adjust-sheet"
      // Se abre desde la tabla o desde el panel del operador, que se cierra a la vez.
      onFocusOutside={(event) => event.preventDefault()}
      // Un clic fuera no debe borrar lo escrito; Escape, la X y «Cancelar» sí cierran.
      onInteractOutside={(event) => {
        if (formState.isDirty) event.preventDefault();
      }}
    >
      <SheetHeader className="shrink-0 space-y-1 border-b border-border px-6 py-4 pr-12 text-left">
        <SheetTitle>{copy.title(words.the, period)}</SheetTitle>
        <SheetDescription>
          {copy.position(
            operator.employeeFullName,
            payable.findIndex((item) => isSamePeriod(item, line)) + 1,
            payable.length,
          )}
        </SheetDescription>
      </SheetHeader>

      <form
        id="pay-run-adjust-form"
        noValidate
        onSubmit={(event) => void save(event)}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4"
        data-testid="pay-run-adjust-body"
      >
        <div className="flex gap-3 rounded-lg border border-border bg-card p-3">
          <Controller
            control={control}
            name="included"
            render={({ field }) => (
              <Checkbox
                id="pay-run-adjust-included"
                ref={field.ref}
                className="mt-0.5"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                aria-describedby="pay-run-adjust-included-hint"
              />
            )}
          />
          <div className="space-y-0.5">
            <Label htmlFor="pay-run-adjust-included">{copy.include(words.this)}</Label>
            <p id="pay-run-adjust-included-hint" className="text-xs text-muted-foreground">
              {copy.includeHint(
                words.thisOne,
                line.isArrears,
                otherPayments === 0
                  ? null
                  : otherPayments === 1
                    ? copy.otherWeek
                    : copy.otherWeeks(otherPayments),
                firstName,
              )}
            </p>
          </div>
        </div>

        <PayRunLineBreakdown employeeId={employeeId} line={line} />

        {included ? (
          <section className="space-y-3" aria-label={copy.itemsTitle(words.this)}>
            <p className="text-sm font-semibold">{copy.itemsTitle(words.this)}</p>
            {items.fields.map((item, index) => (
              <AdjustmentItemRow
                key={item.id}
                form={form}
                index={index}
                saved={savedLine}
                values={watched.items?.[index]}
                onRemove={() => items.remove(index)}
              />
            ))}
            {items.fields.length < PAY_RUN_CUSTOM_ITEMS_MAX ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto gap-1 px-0"
                onClick={() => {
                  items.append(EMPTY_ADJUSTMENT_ITEM, { shouldFocus: false });
                  const index = items.fields.length;
                  window.setTimeout(() => setFocus(`items.${index}.description`), 0);
                }}
              >
                <Plus aria-hidden className="h-3.5 w-3.5" />
                {items.fields.length === 0 ? copy.addFirst : copy.addAnother}
              </Button>
            ) : null}
          </section>
        ) : null}

        {failed ? (
          <PreviewError
            error={preview.error}
            period={words.this}
            onRetry={() => void preview.refetch()}
            onRefreshCut={onRefreshCut}
          />
        ) : (
          <AdjustResult
            words={words}
            firstName={firstName}
            line={line}
            included={included}
            state={incomplete ? "incomplete" : pending ? "calculating" : "ready"}
            operatorOut={operatorOut}
            draft={draftView}
            original={originalView}
            current={current}
          />
        )}
      </form>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-3">
        {savedLine ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto"
            onClick={() => onSave(null)}
          >
            {copy.clear}
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {copy.cancel}
        </Button>
        <Button type="submit" form="pay-run-adjust-form" size="sm" disabled={pending || failed}>
          {copy.save}
        </Button>
      </div>
    </SheetContent>
  );
}

function AdjustmentItemRow({
  form,
  index,
  saved,
  values,
  onRemove,
}: {
  form: ReturnType<typeof useForm<AdjustmentFormValues>>;
  index: number;
  saved: PayRunLineAdjustment | null;
  values: AdjustmentItemValues | undefined;
  onRemove: () => void;
}) {
  const { control, formState, register } = form;
  const base = `pay-run-adjust-item-${index}`;
  const errors = formState.errors.items?.[index];
  const before =
    values?.savedIndex === undefined ? undefined : saved?.customItems?.[values.savedIndex];
  const modified = {
    kind: before !== undefined && (before.itemType === "bonus") !== (values?.kind === "add"),
    description: (values?.description.trim() ?? "") !== (before?.description ?? ""),
    amount: values?.amount !== before?.amount,
  };
  const mark = (changed: boolean, error: unknown) => (changed && !error ? MODIFIED_FIELD : null);
  // Los títulos de columna se leen una vez; en móvil cada campo lleva el suyo.
  const label = cn("block text-xs", index > 0 && "sm:sr-only");

  return (
    <fieldset
      className="m-0 grid min-w-0 grid-cols-[minmax(0,1fr)_2.25rem] items-start gap-2 border-0 p-0 sm:grid-cols-[7.25rem_minmax(0,1fr)_7.5rem_2.25rem]"
      aria-label={`${copy.concept} ${index + 1}`}
      data-testid="pay-run-adjust-item"
    >
      <div className="col-span-2 space-y-1 sm:col-span-1">
        <Label htmlFor={`${base}-kind`} className={label}>
          {copy.type}
        </Label>
        <Controller
          control={control}
          name={`items.${index}.kind`}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id={`${base}-kind`} className={cn(mark(modified.kind, null))}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="add">{copy.add}</SelectItem>
                <SelectItem value="subtract">{copy.subtract}</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="col-span-2 space-y-1 sm:col-span-1">
        <Label htmlFor={`${base}-description`} className={label}>
          {copy.concept}
        </Label>
        <Input
          id={`${base}-description`}
          maxLength={255}
          error={Boolean(errors?.description)}
          className={cn("h-9", mark(modified.description, errors?.description))}
          {...register(`items.${index}.description`)}
          {...getFieldErrorAriaProps(`${base}-description`, errors?.description?.message)}
        />
        <FieldInlineError
          fieldId={`${base}-description`}
          message={errors?.description?.message}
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
              error={Boolean(errors?.amount)}
              className={cn("h-9 font-mono", mark(modified.amount, errors?.amount))}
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
          aria-label={copy.remove(index + 1)}
          onClick={onRemove}
        >
          <X aria-hidden className="h-4 w-4" />
        </Button>
      </div>
    </fieldset>
  );
}

function PreviewError({
  error,
  period,
  onRetry,
  onRefreshCut,
}: {
  error: unknown;
  period: string;
  onRetry: () => void;
  onRefreshCut: () => void;
}) {
  const code = error instanceof ApiError ? error.code : undefined;
  const exceeds = code === SETTLEMENT_DEDUCTIONS_EXCEED_GROSS;
  const changed = code === PAY_RUN_CHANGED_CODE || code === PAY_RUN_LINE_ALREADY_CREATED_CODE;
  return (
    <Alert variant="destructive" data-testid="pay-run-adjust-error">
      <AlertCircle aria-hidden />
      <div className="space-y-2">
        <AlertTitle className="mb-0">
          {exceeds ? copy.exceedsTitle : copy.previewFailed}
        </AlertTitle>
        <AlertDescription>
          {exceeds ? copy.exceedsGross(period) : changed ? copy.changed : getErrorMessage(error)}
        </AlertDescription>
        {exceeds ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-foreground"
            onClick={changed ? onRefreshCut : onRetry}
          >
            {changed ? copy.refreshCut : copy.retry}
          </Button>
        )}
      </div>
    </Alert>
  );
}

/** Lo que se paga por la semana; `null` si no se sabe (anticipo sin cargar, sin tarifa). */
function lineNet(view: PayRunOperatorView, period: PayRunLine): number | null {
  const target = pickAdvanceTargetLine(view.lines);
  const line = view.lines.find((item) => isSamePeriod(item, period));
  if (!line) return null;
  if (line === target && (view.advance.kind === "loading" || view.advance.kind === "unavailable")) {
    return null;
  }
  return line.estimatedNet;
}

function Money({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("whitespace-nowrap font-mono tabular-nums", className)}>
      {formatMxCurrency(value)}
    </span>
  );
}

function AdjustResult({
  words,
  firstName,
  line,
  included,
  state,
  operatorOut,
  draft,
  original,
  current,
}: {
  words: (typeof PERIOD_WORDS)[PayRunPeriod];
  firstName: string;
  line: PayRunLine;
  included: boolean;
  state: "incomplete" | "calculating" | "ready";
  operatorOut: boolean;
  draft: PayRunOperatorView | null;
  original: PayRunOperatorView;
  current: PayRunOperatorView;
}) {
  const ready = state === "ready";
  const before = lineNet(original, line);
  const after = draft ? lineNet(draft, line) : null;
  const calculating = state === "calculating" || (ready && draft?.advance.kind === "loading");
  const comparable = !isAdjustmentUnresolved(current);
  // Lo que falta crear del operador, igual que en su fila del corte (ST-2).
  const total = draft ? payRunOperatorAmounts(draft).toCreate.total : null;
  const currentTotal = payRunOperatorAmounts(current).toCreate.total;
  const direction =
    total === null || !comparable || total === currentTotal
      ? copy.totalSame
      : total > currentTotal
        ? copy.totalUp
        : copy.totalDown;
  // Reembolsos o anticipo que cambian de semana: se ven antes de guardar.
  const moved =
    ready && draft && comparable
      ? draft.lines.flatMap((item) => {
          if (isSamePeriod(item, line)) return [];
          const from = lineNet(current, item);
          const to = lineNet(draft, item);
          return from !== null && to !== null && from !== to ? [{ item, from, to }] : [];
        })
      : [];
  const targetsThis =
    draft?.advance.kind === "fits" && isSamePeriod(draft.advance.target, line)
      ? draft.advance.amount
      : null;

  return (
    <div className="space-y-3">
      <div
        role="status"
        className="rounded-lg bg-secondary px-4 py-3 text-secondary-foreground"
        data-testid="pay-run-adjust-result"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-semibold">
            {included ? copy.toPay(words.this) : copy.notPaid(words.this)}
          </p>
          {state === "incomplete" || !included ? null : calculating ? (
            <span className="text-sm text-muted-foreground">{copy.calculating}</span>
          ) : after === null ? (
            <span className="text-sm text-muted-foreground">{payRunCopy.uncalculated}</span>
          ) : (
            <Money value={after} className="text-xl font-bold" />
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {state === "incomplete" ? (
            copy.incomplete
          ) : (
            <>
              {before !== null ? (
                <>
                  {copy.before} <Money value={before} />.{" "}
                </>
              ) : null}
              {operatorOut ? (
                copy.operatorOut(firstName)
              ) : calculating || !ready ? (
                included ? null : copy.calculating
              ) : total !== null ? (
                <>
                  {copy.totalOf(firstName)} {direction} <Money value={total} />.
                </>
              ) : null}
            </>
          )}
        </p>
        {ready && targetsThis !== null ? (
          <p className="text-xs text-muted-foreground">
            {copy.advanceIncluded(formatMxCurrency(targetsThis))}
          </p>
        ) : null}
        {moved.length > 0 ? (
          <div className="mt-2 border-t border-border pt-2 text-xs">
            <p>{copy.alsoChanges}</p>
            <ul>
              {moved.map(({ item, from, to }) => (
                <li key={item.periodStart}>
                  {formatPeriodShort(item.periodStart, item.periodEnd)}: {copy.from}{" "}
                  <Money value={from} /> {copy.to} <Money value={to} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {ready && draft?.advance.kind === "exceeds" ? (
        <Alert variant="warning">
          <AlertTriangle aria-hidden />
          <AlertDescription>
            {copy.advanceDoesNotFit(
              formatMxCurrency(draft.advance.amount),
              advancePeriodLabel(draft.advance),
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      {ready && draft?.advance.kind === "unavailable" ? (
        <Alert variant="warning">
          <AlertTriangle aria-hidden />
          <AlertDescription>{copy.advanceUnavailable}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
