import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Info } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { Link } from "react-router-dom";
import { ApiError, getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useDebounce, useToast } from "@shared/hooks";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { FieldInlineError, getFieldErrorAriaProps } from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Skeleton } from "@shared/ui/skeleton/skeleton";
import { Textarea } from "@shared/ui/text-area/textarea";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  useAdjustmentContext,
  useAdjustmentPreview,
  useSaveAdjustment,
} from "../../../application/hooks/useAdjustments";
import { settlementDetailPath } from "../../../application/settlementsRoutes";
import type { DriverSettlement } from "../../../domain/entities";
import {
  ADJUSTMENT_ERROR,
  ADJUSTMENT_REASON_MAX,
  type AdjustmentAmounts,
  type AdjustmentContext,
  type AdjustmentPreview,
  type SettlementRef,
} from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import {
  adjustmentFormDefaults,
  adjustmentFormSchema,
  formDirection,
  isNewItemComplete,
  rebaseLines,
  toAdjustmentAmounts,
  toAdjustmentPayload,
  type AdjustmentFormValues,
} from "../../utils/adjustmentForm";
import { createIdempotencyKeys, isUncertainError } from "../../utils/complementForm";
import { formatPeriodShort } from "../../utils/payRunFormat";
import { isWeekPayment } from "../../utils/settlementPeriodText";
import { AdjustmentLines } from "./AdjustmentLines";
import { AdjustmentResolutionFields } from "./AdjustmentResolutionFields";
import { SignedMoney } from "./SignedMoney";

const copy = adjustmentCopy;

/** Falta completar · sin diferencia · calculando · no se pudo · listo. */
type ResultState = "incomplete" | "same" | "calculating" | "failed" | "ready";

export interface AdjustPaymentSheetProps {
  /** El pago original que se corrige. */
  original: SettlementRef;
  operatorName: string;
  /** Borrador que se está corrigiendo; sin él se crea un ajuste nuevo. */
  draft?: DriverSettlement | null;
  onClose: () => void;
  onSaved?: (adjustment: DriverSettlement) => void;
}

/** «Ajustar un pago ya hecho»: solo se escribe lo que debió pagarse. */
export function AdjustPaymentSheet({
  original,
  operatorName,
  draft = null,
  onClose,
  onSaved,
}: AdjustPaymentSheetProps) {
  const context = useAdjustmentContext(original.id);
  // Lo que la hoja sabe de sí misma y decide si un clic fuera la cierra.
  const lock = useRef({ dirty: false, saving: false });
  // Con la copia de una visita anterior la huella puede ser vieja: se espera la de ahora.
  const [loaded, setLoaded] = useState(false);
  if (!loaded && context.isSuccess && !context.isFetching) setLoaded(true);
  const data = loaded ? context.data : undefined;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !lock.current.saving) onClose();
      }}
    >
      <SheetContent
        className="flex w-full flex-col gap-0 overflow-hidden border-border p-0 sm:max-w-[700px]"
        data-testid="adjust-payment-sheet"
        onFocusOutside={(event) => event.preventDefault()}
        // Un clic fuera no debe borrar lo escrito; Escape, la X y «Cancelar» sí cierran.
        onInteractOutside={(event) => {
          if (lock.current.dirty) event.preventDefault();
        }}
      >
        <SheetHeader className="shrink-0 space-y-1 border-b border-border px-6 py-4 pr-12 text-left">
          <SheetTitle>
            {draft ? copy.editTitle(draft.settlementNumber) : copy.title}
          </SheetTitle>
          <SheetDescription>
            {operatorName} ·{" "}
            <span className="whitespace-nowrap font-mono">{original.settlementNumber}</span>
            {data ? <PaidLine context={data} /> : null}
          </SheetDescription>
        </SheetHeader>
        {data ? (
          <AdjustForm
            context={data}
            operatorName={operatorName}
            draft={draft}
            lock={lock}
            onRefresh={async () => (await context.refetch()).data ?? null}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : context.isError && !context.isFetching ? (
          <div className="p-6">
            <Alert variant="destructive">
              <AlertCircle aria-hidden />
              <div className="space-y-2">
                <AlertTitle className="mb-0">{copy.loadError}</AlertTitle>
                <AlertDescription>{getErrorMessage(context.error)}</AlertDescription>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-foreground"
                  onClick={() => void context.refetch()}
                >
                  {copy.retry}
                </Button>
              </div>
            </Alert>
          </div>
        ) : (
          <div className="space-y-4 p-6" role="status" aria-label={copy.loading}>
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PaidLine({ context }: { context: AdjustmentContext }) {
  const { settlement, currentNet } = context;
  return (
    <>
      {` · ${formatPeriodShort(settlement.periodStart, settlement.periodEnd)} · ${copy.paid} `}
      <span className="whitespace-nowrap font-mono">{formatMxCurrency(settlement.netAmount)}</span>
      {currentNet !== settlement.netAmount ? (
        <>
          {` · ${copy.today} `}
          <span className="whitespace-nowrap font-mono">{formatMxCurrency(currentNet)}</span>
        </>
      ) : null}
    </>
  );
}

function errorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

/** Los importes van como texto en la espera: así solo se pide cuando de verdad cambian. */
function useDebouncedAmounts(amounts: AdjustmentAmounts | null) {
  const json = amounts ? JSON.stringify(amounts) : null;
  const settledJson = useDebounce(json, 350);
  const settled = useMemo(
    () => (settledJson ? (JSON.parse(settledJson) as AdjustmentAmounts) : null),
    [settledJson],
  );
  return { settled: json === null ? null : settled, waiting: json !== settledJson };
}

function AdjustForm({
  context,
  operatorName,
  draft,
  lock,
  onRefresh,
  onClose,
  onSaved,
}: {
  context: AdjustmentContext;
  operatorName: string;
  draft: DriverSettlement | null;
  lock: RefObject<{ dirty: boolean; saving: boolean }>;
  onRefresh: () => Promise<AdjustmentContext | null>;
  onClose: () => void;
  onSaved?: (adjustment: DriverSettlement) => void;
}) {
  const { toast } = useToast();
  const { settlement } = context;
  const firstName = operatorName.trim().split(/\s+/)[0] || operatorName;
  const isWeek = isWeekPayment(settlement.periodStart, settlement.periodEnd);
  const save = useSaveAdjustment(settlement.id, draft?.id ?? null);
  const [keyFor] = useState(() => createIdempotencyKeys());
  const [sending, setSending] = useState<"draft" | "submit" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // El propio borrador también cuenta como «en proceso».
  const inProcess =
    context.inProcess && context.inProcess.id !== draft?.id ? context.inProcess : null;
  // Si ya había uno al abrir no se captura nada; si apareció después, no se borra lo escrito.
  const [blockedAtOpen] = useState(inProcess !== null);

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: adjustmentFormDefaults(context, draft),
  });
  const { control, formState, getValues, handleSubmit, register, setValue } = form;
  const values = useWatch({ control }) as AdjustmentFormValues;
  const { isDirty } = formState;

  useEffect(() => {
    lock.current.dirty = isDirty;
    lock.current.saving = save.isPending;
  }, [isDirty, lock, save.isPending]);

  const direction = formDirection(values);
  const overpaid = direction === "overpaid";
  // La diferencia sale de la opción completa, que siempre se puede calcular; el plan, de lo elegido.
  const total = useDebouncedAmounts(toAdjustmentAmounts(values, context.baselineRevision, "full"));
  const chosen = useDebouncedAmounts(
    overpaid && values.deductHow === "parts"
      ? toAdjustmentAmounts(values, context.baselineRevision)
      : null,
  );
  const totalPreview = useAdjustmentPreview(settlement.id, total.settled);
  const planPreview = useAdjustmentPreview(settlement.id, chosen.settled);

  const complete = toAdjustmentAmounts(values, context.baselineRevision, "full") !== null;
  const calculating = total.waiting || totalPreview.isFetching;
  const planCalculating = chosen.waiting || planPreview.isFetching;
  const state: ResultState = !complete
    ? direction === "same" && isFilled(values)
      ? "same"
      : "incomplete"
    : calculating
      ? "calculating"
      : totalPreview.isError
        ? "failed"
        : totalPreview.data
          ? "ready"
          : "calculating";
  const planFailed = chosen.settled !== null && !planCalculating && planPreview.isError;
  const previewError =
    state === "failed" ? totalPreview.error : planFailed ? planPreview.error : null;

  const refresh = async () => {
    setRefreshing(true);
    try {
      const next = await onRefresh();
      if (!next) return;
      setValue("lines", rebaseLines(getValues("lines"), next), { shouldDirty: true });
      if (!next.nextCut.available) setValue("payWhen", "separate_payment");
      save.reset();
    } finally {
      setRefreshing(false);
    }
  };

  const submit = (submitForApproval: boolean) =>
    handleSubmit(async (written) => {
      const payload = toAdjustmentPayload(written, context, submitForApproval);
      if (!payload || state !== "ready" || planFailed || planCalculating) return;
      setSending(submitForApproval ? "submit" : "draft");
      try {
        const result = await save.mutateAsync({ payload, idempotencyKey: keyFor(payload) });
        toast({
          title:
            submitForApproval && result.status !== "draft"
              ? copy.toast.submitted(result.settlementNumber)
              : copy.toast.draft(result.settlementNumber),
          variant: "success",
        });
        lock.current.saving = false;
        onSaved?.(result);
        onClose();
      } catch (error) {
        // El motivo queda sobre los botones. Con otro en proceso, el contexto trae cuál es.
        const code = errorCode(error);
        if (code === ADJUSTMENT_ERROR.inProcess) void onRefresh();
        if (code === ADJUSTMENT_ERROR.nextCutUnavailable) {
          setValue("payWhen", "separate_payment", { shouldDirty: true });
          void onRefresh();
        }
      } finally {
        setSending(null);
      }
    })();

  if (blockedAtOpen && inProcess) {
    return (
      <div className="p-6">
        <InProcessAlert inProcess={inProcess} />
      </div>
    );
  }

  const busy = save.isPending || refreshing;
  const problem = save.isError && !save.isPending ? save.error : previewError;
  const reasonError = formState.errors.reason?.message;

  return (
    <>
      <form
        id="adjust-payment-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit(true);
        }}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4"
        data-testid="adjust-payment-body"
      >
        <AdjustmentLines form={form} context={context} values={values} disabled={busy} />

        <AdjustResult
          state={state}
          preview={state === "ready" ? (totalPreview.data ?? null) : null}
          firstName={firstName}
          isWeek={isWeek}
        />

        {direction === "same" ? null : (
          <AdjustmentResolutionFields
            form={form}
            values={values}
            direction={direction}
            context={context}
            operatorName={operatorName}
            fullPlan={overpaid && state === "ready" ? (totalPreview.data ?? null) : null}
            partsPlan={planCalculating ? null : (planPreview.data ?? null)}
            partsPending={planCalculating && chosen.settled !== null}
            disabled={busy}
          />
        )}

        <div className="space-y-1.5">
          <Label htmlFor="adjust-reason" className="text-sm font-semibold">
            {copy.reason.label}
            <span aria-hidden className="text-destructive">
              {" "}
              *
            </span>
          </Label>
          <Textarea
            id="adjust-reason"
            rows={2}
            maxLength={ADJUSTMENT_REASON_MAX}
            required
            disabled={busy}
            error={Boolean(reasonError)}
            {...register("reason")}
            {...getFieldErrorAriaProps("adjust-reason", reasonError)}
          />
          <FieldInlineError fieldId="adjust-reason" message={reasonError} />
          <p className="text-xs text-muted-foreground">{copy.reason.hint}</p>
        </div>
      </form>

      <div className="shrink-0 space-y-3 border-t border-border px-6 py-3">
        {problem ? (
          <ProblemAlert
            error={problem}
            fromSave={problem === save.error}
            inProcess={inProcess}
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            onRetry={() => {
              if (totalPreview.isError) void totalPreview.refetch();
              if (planPreview.isError) void planPreview.refetch();
            }}
            onClose={onClose}
          />
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto min-w-0 basis-full text-xs text-muted-foreground sm:max-w-[16rem] sm:basis-auto">
            {overpaid ? copy.footer.overpaid : copy.footer.owed}
          </p>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>
            {copy.footer.cancel}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void submit(false)}
          >
            {sending === "draft" ? copy.footer.saving : copy.footer.saveDraft}
          </Button>
          <Button
            type="submit"
            form="adjust-payment-form"
            size="sm"
            disabled={busy || state === "same" || state === "calculating" || planCalculating}
          >
            {sending === "submit" ? copy.footer.submitting : copy.footer.submit}
          </Button>
        </div>
      </div>
    </>
  );
}

function isFilled(values: AdjustmentFormValues): boolean {
  return (
    values.lines.every((line) => !line.editable || line.amount !== undefined) &&
    values.items.every(isNewItemComplete)
  );
}

function AdjustResult({
  state,
  preview,
  firstName,
  isWeek,
}: {
  state: ResultState;
  preview: AdjustmentPreview | null;
  firstName: string;
  isWeek: boolean;
}) {
  const result = copy.result;
  // El error se explica junto a los botones; aquí solo se dice que no hay importe.
  const message =
    state === "calculating"
      ? result.calculating
      : state === "same"
        ? result.same
        : state === "failed"
          ? result.failed
          : result.incomplete;
  return (
    <div
      role="status"
      className="rounded-lg bg-secondary px-4 py-3 text-secondary-foreground"
      data-testid="adjust-payment-result"
    >
      {preview ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold">
              {(preview.delta > 0 ? result.owed : result.overpaid)(
                formatMxCurrency(Math.abs(preview.delta)),
                firstName,
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {preview.delta > 0
                ? isWeek
                  ? result.owedTotal
                  : result.owedTotalOther
                : isWeek
                  ? result.overpaidTotal
                  : result.overpaidTotalOther}{" "}
              <span className="whitespace-nowrap font-mono tabular-nums">
                {formatMxCurrency(preview.correctedNet)}
              </span>
            </p>
          </div>
          <SignedMoney value={preview.delta} className="text-xl font-bold" />
          {preview.offsetAmount > 0 ? (
            <p className="basis-full text-xs">
              {preview.resolution === "offset"
                ? result.offsetAll(formatMxCurrency(preview.offsetAmount))
                : result.offsetPart(
                    formatMxCurrency(preview.offsetAmount),
                    formatMxCurrency(preview.delta - preview.offsetAmount),
                  )}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{message}</p>
      )}
    </div>
  );
}

function InProcessAlert({ inProcess }: { inProcess: SettlementRef | null }) {
  return (
    <Alert
      variant="warning"
      className="[&>svg]:mt-0.5 [&>svg]:self-start"
      data-testid="adjust-in-process"
    >
      <Info aria-hidden />
      <div className="space-y-2">
        <AlertTitle className="mb-0">{copy.errors.inProcessTitle}</AlertTitle>
        <AlertDescription>
          {copy.errors.inProcess(inProcess?.settlementNumber ?? null)}
        </AlertDescription>
        {inProcess ? (
          <Button asChild size="sm" variant="outline" className="text-foreground">
            <Link to={settlementDetailPath(inProcess.id)}>{copy.errors.openInProcess}</Link>
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}

function ProblemAlert({
  error,
  fromSave,
  inProcess,
  refreshing,
  onRefresh,
  onRetry,
  onClose,
}: {
  error: unknown;
  fromSave: boolean;
  inProcess: SettlementRef | null;
  refreshing: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const code = errorCode(error);
  if (code === ADJUSTMENT_ERROR.inProcess) return <InProcessAlert inProcess={inProcess} />;

  const changed = code === ADJUSTMENT_ERROR.baselineChanged;
  const closed = code === ADJUSTMENT_ERROR.notAdjustable;
  const uncertain = fromSave && isUncertainError(error);
  const title = changed
    ? copy.errors.changedTitle
    : closed
      ? copy.errors.notAdjustableTitle
      : fromSave
        ? copy.errors.failed
        : copy.result.failed;
  const action = changed
    ? { label: copy.errors.refresh, run: onRefresh }
    : closed
      ? { label: copy.errors.close, run: onClose }
      : fromSave || !isUncertainError(error)
        ? null
        : { label: copy.retry, run: onRetry };

  return (
    <Alert
      variant={changed ? "warning" : "destructive"}
      className="[&>svg]:mt-0.5 [&>svg]:self-start"
      data-testid="adjust-payment-error"
    >
      <AlertCircle aria-hidden />
      <div className="space-y-2">
        {uncertain ? null : <AlertTitle className="mb-0">{title}</AlertTitle>}
        <AlertDescription>
          {uncertain
            ? copy.errors.uncertain
            : changed
              ? copy.errors.changed
              : getErrorMessage(error)}
        </AlertDescription>
        {action ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-foreground"
            disabled={refreshing}
            onClick={action.run}
          >
            {action.label}
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}
