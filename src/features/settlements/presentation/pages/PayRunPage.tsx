import { useCallback, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Button, type ButtonProps } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { AlertTriangle, CalendarCog, MoreHorizontal } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@shared/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@shared/ui/tooltip";
import { useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { ApiError, getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  usePayRun,
  usePayRunOpenAdvances,
  usePayRunWrite,
} from "../../application/hooks/usePayRuns";
import { useBatchApproveSettlements } from "../../application/hooks/useSettlementBatch";
import {
  SETTLEMENTS_LIST_PATH,
  payRunPath,
  settlementCreatePath,
} from "../../application/settlementsRoutes";
import {
  PAY_RUNS_START_DATE_REQUIRED_CODE,
  type PayRunAcknowledgement,
  type PayRunOperator,
} from "../../domain/payRun";
import {
  payRunAdvancesToApply,
  type PayRunAdvanceDeduction,
  type PayRunAdvancesSource,
} from "../../domain/payRunAdvances";
import {
  acknowledgementsFor,
  buildAcknowledgement,
  buildPayRunView,
  hasOlderPeriods,
  linesToCreate,
  needsStartDateToWrite,
  payRunCutTotals,
  payRunStages,
  payRunStartDateArrears,
  pendingAckCodes,
  type PayRunOperatorView,
} from "../../domain/payRunGroups";
import {
  PayRunCutSummary,
  PayRunCutTable,
  PayRunCutToolbar,
  type PayRunCutFilter,
} from "../components/pay-run/PayRunSections";
import { PayRunChangeTariff } from "../components/pay-run/PayRunChangeTariff";
import { PayRunOperatorSheet } from "../components/pay-run/PayRunOperatorSheet";
import { PayRunRegisterSheet } from "../components/pay-run/PayRunRegisterSheet";
import {
  PayRunScheduleSheet,
  type PayRunScheduleSaved,
} from "../components/pay-run/PayRunScheduleSheet";
import { AdvancePeriodDeductionSheet } from "../components/AdvancePeriodDeductionSheet";
import { payRunCopy } from "../copy/payRunCopy";
import {
  formatPayDayLong,
  formatPeriodShort,
  isPayRunPeriod,
  payRunTitle,
} from "../utils/payRunFormat";
import { advancePeriodLabel } from "../utils/payRunReasons";
import {
  resolvePayRunPrimaryAction,
  type PayRunPrimaryAction,
  type PayRunStageCounts,
} from "../utils/payRunPrimaryAction";

const copy = payRunCopy;

/**
 * Armar corte desde la corrida por ritmo: Revisa / Entran / Quedan fuera.
 * El anticipo que se muestra, se resta y se envía sale de la misma vista (QA-16 / QA-12).
 */
export default function PayRunPage() {
  const { salaryPeriod } = useParams<{ salaryPeriod: string }>();
  if (!isPayRunPeriod(salaryPeriod)) return <Navigate to={SETTLEMENTS_LIST_PATH} replace />;
  return <PayRunScreen key={salaryPeriod} salaryPeriod={salaryPeriod} />;
}

function PayRunScreen({ salaryPeriod }: { salaryPeriod: "weekly" | "biweekly" | "monthly" }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const payDate = searchParams.get("pay_date") ?? undefined;
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const runQuery = usePayRun(salaryPeriod, payDate, { refreshOnOpen: true });
  const write = usePayRunWrite();
  const approve = useBatchApproveSettlements();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerKey, setRegisterKey] = useState(0);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleKey, setScheduleKey] = useState(0);
  /** Tras guardar los ajustes no se envía hasta ver el corte recalculado (QA-37). */
  const [awaitsRecalculation, setAwaitsRecalculation] = useState(false);
  const [cutFilter, setCutFilter] = useState<PayRunCutFilter>("all");
  const [reviewAndPayOpen, setReviewAndPayOpen] = useState(false);
  const [reviewAndPayError, setReviewAndPayError] = useState<string | null>(null);
  /** Copia fija al abrir «Repartir»: un refresco no debe borrar lo escrito. */
  const [repartirAdvance, setRepartirAdvance] =
    useState<PayRunAdvanceDeduction | null>(null);
  const [assignTariffOperator, setAssignTariffOperator] =
    useState<PayRunOperator | null>(null);
  const canConfigure = hasPermission("settlements", "update");
  const canCreate = hasPermission("settlements", "create");
  const [acknowledged, setAcknowledged] = useState<Map<string, PayRunAcknowledgement>>(new Map());
  const [openEmployeeId, setOpenEmployeeId] = useState<string | null>(null);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const run = runQuery.data;
  const refetchRun = runQuery.refetch;
  const hasSuggestedAdvances = run
    ? [...run.groups.attention, ...run.groups.ready].some(
        (operator) => operator.suggestedAdvanceDeduction > 0,
      )
    : false;
  const advancesQuery = usePayRunOpenAdvances(hasSuggestedAdvances);
  // Un refresco con error cuenta como error aunque queden datos anteriores.
  const advancesSource = useMemo<PayRunAdvancesSource>(() => {
    if (advancesQuery.isError) {
      return { status: advancesQuery.isFetching ? "loading" : "error" };
    }
    return advancesQuery.data
      ? { status: "ready", advances: advancesQuery.data }
      : { status: "loading" };
  }, [advancesQuery.data, advancesQuery.isError, advancesQuery.isFetching]);
  const view = useMemo(
    () => (run ? buildPayRunView(run, acknowledged, advancesSource) : null),
    [run, acknowledged, advancesSource],
  );
  /** Con anticipos de por medio no se envía mientras algo se carga o se actualiza. */
  const sendBlocked =
    (awaitsRecalculation && runQuery.isFetching) ||
    (hasSuggestedAdvances &&
      (runQuery.isFetching ||
        advancesQuery.isFetching ||
        advancesSource.status === "loading"));
  // La capacidad del anticipo viene de la corrida: se piden juntas.
  const refreshCut = () => {
    void runQuery.refetch();
    if (hasSuggestedAdvances) void advancesQuery.refetch();
  };
  const openSchedule = () => {
    setScheduleKey((key) => key + 1);
    setScheduleOpen(true);
  };
  const handleScheduleSaved = ({ payDayChanged }: PayRunScheduleSaved) => {
    setAwaitsRecalculation(true);
    idempotencyKey.current = crypto.randomUUID();
    // Lo confirmado era de los periodos vistos: no cubre los que reaparezcan (QA-44).
    setAcknowledged(new Map());
    // Con otro día de pago, la fecha de la URL ya no es un corte válido.
    if (payDayChanged && payDate) navigate(payRunPath(salaryPeriod), { replace: true });
  };

  const openOperator = useMemo<PayRunOperatorView | null>(() => {
    if (!view || !openEmployeeId) return null;
    return (
      [...view.groups.attention, ...view.groups.ready, ...view.groups.excluded].find(
        (operator) => operator.employeeId === openEmployeeId,
      ) ?? null
    );
  }, [view, openEmployeeId]);

  // P1-4 (V4): el paso sale de lo que hay en «Listos», no solo del estado de la corrida.
  const stages = useMemo(() => (view ? payRunStages(view.groups.ready) : null), [view]);
  const stageCounts = useMemo<PayRunStageCounts | null>(
    () =>
      stages
        ? {
            toWrite: stages.toWrite.length,
            toApprove: stages.toApprove.length,
            toRegister: stages.toRegister.length,
            paid: stages.paidCount,
          }
        : null,
    [stages],
  );
  const toWrite = useMemo(() => stages?.toWrite ?? [], [stages]);
  const primary = run && stageCounts ? resolvePayRunPrimaryAction({ actions: run.actions, stages: stageCounts }) : null;
  const registerTotal = useMemo(
    () => Math.round((stages?.toRegister ?? []).reduce((sum, operator) => sum + operator.total, 0) * 100) / 100,
    [stages],
  );
  const toWriteOperators = useMemo(() => {
    const employeeIds = new Set(toWrite);
    return (view?.groups.ready ?? []).filter((operator) =>
      employeeIds.has(operator.employeeId),
    );
  }, [toWrite, view?.groups.ready]);
  const paymentsToCreate = useMemo(
    () => toWriteOperators.flatMap(linesToCreate),
    [toWriteOperators],
  );
  const toWritePaymentCount = paymentsToCreate.length;
  const toWriteTotal = useMemo(
    () =>
      Math.round(
        paymentsToCreate.reduce(
          (total, line) => total + (line.estimatedNet ?? 0),
          0,
        ) * 100,
      ) / 100,
    [paymentsToCreate],
  );
  const startDateMissing = needsStartDateToWrite(toWriteOperators);
  const startDateArrears = run ? payRunStartDateArrears(run) : null;
  const olderPeriodsCount = toWriteOperators.filter(hasOlderPeriods).length;
  const toWriteAdvances = useMemo(
    () => payRunCutTotals(toWriteOperators),
    [toWriteOperators],
  );

  const handleAcknowledge = useCallback((operator: PayRunOperatorView) => {
    const codes = pendingAckCodes(operator);
    if (codes.length === 0) return;
    setAcknowledged((prev) => {
      const next = new Map(prev);
      next.set(operator.employeeId, {
        ...prev.get(operator.employeeId),
        ...buildAcknowledgement(operator.employeeId, codes),
      });
      return next;
    });
  }, []);

  const writeCut = useCallback(async (
    mode: "create" | "review_and_pay",
    submitForApproval: boolean,
    keepErrorInDialog = false,
  ) => {
    if (!run || !view || !stages || toWrite.length === 0 || sendBlocked || startDateMissing) return false;
    try {
      const result = await write.mutateAsync({
        mode,
        salaryPeriod,
        idempotencyKey: idempotencyKey.current,
        payload: {
          payDate: run.payDate,
          employeeIds: [...toWrite],
          submitForApproval,
          acknowledgements: acknowledgementsFor(
            view.groups.ready,
            acknowledged,
          ),
          advancesToApply: payRunAdvancesToApply(view.groups.ready),
        },
      });
      idempotencyKey.current = crypto.randomUUID();
      setAcknowledged(new Map());
      setReviewAndPayError(null);
      toast({
        title: result.idempotentReplay
          ? copy.toast.replay
          : mode === "review_and_pay"
            ? copy.toast.reviewed
            : submitForApproval
              ? copy.toast.submitted
              : copy.toast.drafted,
        description:
          result.omitted.length > 0
            ? `${copy.toast.partial(result.omitted.length)}: ${result.omitted[0]!.message}`
            : result.message,
        variant: result.omitted.length > 0 ? "warning" : "success",
      });
      return true;
    } catch (error) {
      const description = getErrorMessage(error);
      if (error instanceof ApiError && error.code === PAY_RUNS_START_DATE_REQUIRED_CODE) {
        setAwaitsRecalculation(true);
        void refetchRun();
      }
      if (keepErrorInDialog) {
        setReviewAndPayError(description);
      } else {
        toast({
          title: payRunTitle(salaryPeriod),
          description,
          variant: "destructive",
        });
      }
      return false;
    }
  }, [
    acknowledged,
    run,
    salaryPeriod,
    refetchRun,
    sendBlocked,
    startDateMissing,
    stages,
    toWrite,
    toast,
    view,
    write,
  ]);

  const runPrimary = useCallback(async () => {
    if (!run || !view || !stages || !primary?.enabled) return;
    if (primary.kind === "approve") {
      try {
        const result = await approve.mutateAsync({ settlementIds: stages.toApprove });
        void runQuery.refetch();
        toast({
          title: copy.toast.approved(result.processed.length),
          description:
            result.omitted.length > 0
              ? `${copy.toast.approveOmitted(result.omitted.length)}: ${result.omitted[0]!.reason}`
              : undefined,
          variant: result.omitted.length > 0 ? "warning" : "success",
        });
      } catch (error) {
        toast({ title: payRunTitle(salaryPeriod), description: getErrorMessage(error), variant: "destructive" });
      }
      return;
    }
    if (primary.kind === "register") {
      setRegisterKey((key) => key + 1);
      setRegisterOpen(true);
      return;
    }
    if (primary.kind === "review_and_pay") {
      setReviewAndPayError(null);
      setReviewAndPayOpen(true);
      return;
    }
    if (primary.kind === "submit") {
      await writeCut("create", true);
    }
  }, [
    approve,
    primary,
    run,
    runQuery,
    salaryPeriod,
    stages,
    toast,
    view,
    writeCut,
  ]);

  const saveDrafts = useCallback(async () => {
    await writeCut("create", false);
  }, [writeCut]);

  const confirmReviewAndPay = useCallback(async () => {
    const saved = await writeCut("review_and_pay", true, true);
    if (saved) setReviewAndPayOpen(false);
  }, [writeCut]);

  const crumbs = [
    { label: copy.breadcrumbRoot, to: SETTLEMENTS_LIST_PATH },
    { label: copy.breadcrumbPagos },
  ];

  if (runQuery.isError) {
    return (
      <DetailPageShell isLoading={false} header={{ title: payRunTitle(salaryPeriod), crumbs }}>
        <EmptyState
          icon={<AlertTriangle aria-hidden className="h-6 w-6" />}
          title={copy.run.error}
          description={getErrorMessage(runQuery.error)}
          cta={{ label: copy.run.retry, onClick: refreshCut, variant: "outline" }}
        />
      </DetailPageShell>
    );
  }

  const busy = write.isPending || approve.isPending;
  const primaryLabel =
    primary && view && stages
      ? primaryText(primary, {
          toWrite: toWritePaymentCount,
          toApprove: stages.toApprove.length,
          registerTotal,
        })
      : null;
  const primaryButton =
    primary && primary.kind !== "none" && primaryLabel ? (
      <ActionButton
        label={busy ? copy.primary.working : primaryLabel}
        disabled={
          !primary.enabled ||
          busy ||
          ((sendBlocked || startDateMissing) &&
            (primary.kind === "submit" || primary.kind === "review_and_pay"))
        }
        disabledReason={
          primary.disabledReason ??
          (startDateMissing ? copy.startDateNotice.disabledReason : null)
        }
        onClick={runPrimary}
      />
    ) : null;

  return (
    <TooltipProvider>
      <DetailPageShell
        isLoading={runQuery.isLoading || !run || !view}
        header={{
          title: run
            ? payRunTitle(salaryPeriod, run.currentPeriod)
            : payRunTitle(salaryPeriod),
          crumbs,
          subtitle: run
            ? copy.header.subtitle(
                formatPayDayLong(run.payDate),
                rhythmPlural(salaryPeriod),
              )
            : undefined,
          actions: (
            <div className="flex flex-wrap justify-end gap-2">
              {canCreate && toWrite.length > 0 ? (
                <ActionButton
                  variant="outline"
                  size="sm"
                  label={copy.primary.saveDrafts}
                  disabled={busy || sendBlocked || startDateMissing}
                  disabledReason={
                    startDateMissing ? copy.startDateNotice.disabledReason : null
                  }
                  onClick={() => void saveDrafts()}
                />
              ) : null}
              {primaryButton}
              {canConfigure ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="shrink-0 gap-1" aria-label={copy.header.moreSr}>
                      <MoreHorizontal aria-hidden className="h-4 w-4" />
                      <span>{copy.header.more}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => {
                        // Diferir apertura tras cerrar el menú (sheet-from-menu-focus).
                        window.setTimeout(openSchedule, 0);
                      }}
                    >
                      <CalendarCog aria-hidden className="mr-2 h-4 w-4" />
                      {copy.header.schedule}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ),
        }}
        preStats={
          run && view ? (
            <PayRunCutSummary
              run={run}
              attention={view.groups.attention}
              ready={view.groups.ready}
            />
          ) : null
        }
      >
        {run && view ? (
          <div className="space-y-4">
            {startDateArrears && startDateArrears.count > 0 ? (
              <Alert variant="warning" data-testid="pay-run-start-date-notice">
                <AlertTriangle aria-hidden />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AlertDescription>
                    {copy.startDateNotice.text(
                      startDateArrears.count,
                      startDateArrears.total === null
                        ? null
                        : formatMxCurrency(startDateArrears.total),
                    )}
                    {canConfigure ? null : ` ${copy.startDateNotice.askPermission}`}
                  </AlertDescription>
                  {canConfigure ? (
                    <Button variant="outline" size="sm" onClick={openSchedule}>
                      {copy.startDateNotice.action}
                    </Button>
                  ) : null}
                </div>
              </Alert>
            ) : run.payDateSource !== "configured" ? (
              <div
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
                data-testid="pay-run-schedule-notice"
              >
                <span className="text-muted-foreground">{copy.scheduleNotice.text}</span>
                {canConfigure ? (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={openSchedule}
                  >
                    {copy.scheduleNotice.action}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {run.state === "paid" ? (
              <p className="text-sm text-muted-foreground">{copy.run.paid}</p>
            ) : null}
            {toWritePaymentCount > 0 ? (
              <p className="border-l border-border pl-3 text-xs text-muted-foreground">
                {run.actions.singleStep.allowed
                  ? copy.note.singleStep(periodNoun(salaryPeriod))
                  : copy.note.approval(
                      toWritePaymentCount,
                      periodNoun(salaryPeriod),
                    )}
              </p>
            ) : null}
            <PayRunCutToolbar
              salaryPeriod={salaryPeriod}
              periodLabel={formatPeriodShort(
                run.currentPeriod.periodStart,
                run.currentPeriod.periodEnd,
              )}
              filter={cutFilter}
              counts={{
                all: run.operatorsCount,
                attention: view.groups.attention.length,
                arrears: view.groups.ready.filter(
                  (operator) => operator.arrearsPeriods > 0,
                ).length,
                excluded: view.groups.excluded.length,
              }}
              onSalaryPeriodChange={(period) =>
                navigate(payRunPath(period))
              }
              onFilterChange={setCutFilter}
            />
            {view.groups.attention.length === 0 &&
            view.groups.ready.length === 0 &&
            view.groups.excluded.length === 0 ? (
              <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                {copy.run.empty}
              </p>
            ) : (
              <PayRunCutTable
                attention={view.groups.attention}
                ready={view.groups.ready}
                excluded={view.groups.excluded}
                salaryPeriod={salaryPeriod}
                filter={cutFilter}
                outOfCycleHref={settlementCreatePath()}
                onOpen={(operator) =>
                  setOpenEmployeeId(operator.employeeId)
                }
                onAcknowledge={handleAcknowledge}
                onChangeAmount={(operator) => {
                  if (operator.advance.kind === "exceeds" && canConfigure) {
                    setRepartirAdvance(operator.advance);
                    return;
                  }
                  setOpenEmployeeId(operator.employeeId);
                }}
                onRetryAdvances={refreshCut}
                canSplitAdvance={canConfigure}
                onAssignTariff={setAssignTariffOperator}
              />
            )}
          </div>
        ) : null}
      </DetailPageShell>

      {run ? (
        <Dialog
          open={reviewAndPayOpen}
          onOpenChange={(open) => {
            if (!write.isPending) {
              setReviewAndPayOpen(open);
              if (!open) setReviewAndPayError(null);
            }
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{copy.reviewAndPayDialog.title}</DialogTitle>
              <DialogDescription>
                {`${periodLabel(salaryPeriod)} ${formatPeriodShort(run.currentPeriod.periodStart, run.currentPeriod.periodEnd)} · ${toWriteOperators.length} ${toWriteOperators.length === 1 ? "operador" : "operadores"} · ${copy.summary.payments(toWritePaymentCount)} · ${formatMxCurrency(toWriteTotal)}`}
              </DialogDescription>
            </DialogHeader>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>{copy.reviewAndPayDialog.creates(toWritePaymentCount)}</li>
              {toWriteAdvances.deductions > 0 ? (
                <li>
                  {copy.reviewAndPayDialog.deducts(
                    formatMxCurrency(toWriteAdvances.deductions),
                    toWriteAdvances.deductedOperators,
                  )}
                </li>
              ) : null}
              {toWriteAdvances.zeroPayments > 0 ? (
                <li>
                  {copy.reviewAndPayDialog.zeroPayments(
                    toWriteAdvances.zeroPayments,
                  )}
                </li>
              ) : null}
              {olderPeriodsCount > 0 ? (
                <li>{copy.reviewAndPayDialog.olderPeriods(olderPeriodsCount)}</li>
              ) : null}
              <li>{copy.reviewAndPayDialog.authorized}</li>
              <li>{copy.reviewAndPayDialog.later}</li>
            </ul>
            <p className="text-xs text-muted-foreground">
              {copy.reviewAndPayDialog.note}
            </p>
            {reviewAndPayError ? (
              <Alert variant="destructive">
                <AlertTitle>{copy.reviewAndPayDialog.failed}</AlertTitle>
                <AlertDescription>{reviewAndPayError}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={write.isPending}
                onClick={() => setReviewAndPayOpen(false)}
              >
                {copy.reviewAndPayDialog.cancel}
              </Button>
              <ActionButton
                label={
                  write.isPending
                    ? copy.primary.working
                    : copy.reviewAndPayDialog.confirm
                }
                disabled={
                  write.isPending ||
                  sendBlocked ||
                  startDateMissing ||
                  toWrite.length === 0
                }
                disabledReason={
                  startDateMissing ? copy.startDateNotice.disabledReason : null
                }
                onClick={() => void confirmReviewAndPay()}
              />
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {run && stages ? (
        <PayRunRegisterSheet
          key={`register-${registerKey}`}
          open={registerOpen}
          onOpenChange={(open) => {
            setRegisterOpen(open);
            if (!open) void runQuery.refetch();
          }}
          payDate={run.payDate}
          operators={stages.toRegister}
        />
      ) : null}

      {canConfigure ? (
        <PayRunScheduleSheet
          key={`schedule-${scheduleKey}`}
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          run={run ?? null}
          onSaved={handleScheduleSaved}
        />
      ) : null}

      {run ? (
        <PayRunOperatorSheet
          operator={openOperator}
          salaryPeriod={salaryPeriod}
          acknowledged={openOperator ? acknowledged.has(openOperator.employeeId) : false}
          canSplitAdvance={canConfigure}
          onRetryAdvances={refreshCut}
          onOpenChange={(open) => {
            if (!open) setOpenEmployeeId(null);
          }}
          onAcknowledge={(operator) => {
            handleAcknowledge(operator);
          }}
          onResolved={refreshCut}
          onRepartirAdvance={(advance) => {
            setOpenEmployeeId(null);
            setRepartirAdvance(advance);
          }}
        />
      ) : null}
      {run && assignTariffOperator ? (
        <PayRunChangeTariff
          employeeId={assignTariffOperator.employeeId}
          employeeName={assignTariffOperator.employeeFullName}
          mode="assign"
          variant="sheet"
          currentPeriod={run.currentPeriod}
          lines={assignTariffOperator.lines}
          onCancel={() => setAssignTariffOperator(null)}
          onDone={() => {
            setAssignTariffOperator(null);
            refreshCut();
          }}
        />
      ) : null}
      <AdvancePeriodDeductionSheet
        advance={repartirAdvance?.advance ?? null}
        periodCapacity={repartirAdvance?.capacity}
        paymentPeriodLabel={
          repartirAdvance ? advancePeriodLabel(repartirAdvance) : undefined
        }
        open={Boolean(repartirAdvance)}
        onOpenChange={(open) => {
          if (!open) setRepartirAdvance(null);
        }}
      />
    </TooltipProvider>
  );
}

function periodNoun(period: "weekly" | "biweekly" | "monthly"): string {
  if (period === "weekly") return "semana";
  if (period === "biweekly") return "quincena";
  return "mes";
}

function periodLabel(period: "weekly" | "biweekly" | "monthly"): string {
  if (period === "weekly") return "Semana";
  if (period === "biweekly") return "Quincena";
  return "Mes";
}

function rhythmPlural(period: "weekly" | "biweekly" | "monthly"): string {
  if (period === "weekly") return "semanales";
  if (period === "biweekly") return "quincenales";
  return "mensuales";
}

function primaryText(
  primary: PayRunPrimaryAction,
  counts: { toWrite: number; toApprove: number; registerTotal: number },
): string {
  switch (primary.kind) {
    case "review_and_pay":
      return copy.primary.reviewAndPay(counts.toWrite);
    case "submit":
      return counts.toWrite > 0
        ? copy.primary.submit(counts.toWrite)
        : copy.primary.nothingReady;
    case "approve":
      return copy.primary.approveN(counts.toApprove);
    case "register":
      return copy.primary.registerTotal(formatMxCurrency(counts.registerTotal));
    default:
      return "";
  }
}

function ActionButton({
  label,
  disabled,
  disabledReason,
  onClick,
  variant,
  size,
}: Pick<ButtonProps, "variant" | "size"> & {
  label: string;
  disabled: boolean;
  disabledReason: string | null;
  onClick: () => void;
}) {
  const button = (
    <Button type="button" variant={variant} size={size} onClick={onClick} disabled={disabled}>
      {label}
    </Button>
  );
  if (!disabled || !disabledReason) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{button}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{disabledReason}</TooltipContent>
    </Tooltip>
  );
}
