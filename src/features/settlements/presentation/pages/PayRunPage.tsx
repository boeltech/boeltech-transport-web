import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import { useToast, useUnsavedChangesGuard } from "@shared/hooks";
import { UnsavedChangesDialog } from "@shared/ui/form";
import { usePermissions } from "@shared/permissions";
import { ApiError, getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  usePayRun,
  usePayRunOpenAdvances,
  usePayRunWrite,
} from "../../application/hooks/usePayRuns";
import { usePayRunOperatorPreviews } from "../../application/hooks/usePayRunPreviews";
import { useBatchApproveSettlements } from "../../application/hooks/useSettlementBatch";
import {
  SETTLEMENTS_LIST_PATH,
  payRunPath,
  settlementCreatePath,
} from "../../application/settlementsRoutes";
import {
  PAY_RUN_CHANGED_CODE,
  PAY_RUN_LINE_ALREADY_CREATED_CODE,
  PAY_RUNS_START_DATE_REQUIRED_CODE,
  type PayRunAcknowledgement,
  type PayRunDetail,
  type PayRunLine,
  type PayRunOperator,
} from "../../domain/payRun";
import {
  activeAdjustments,
  adjustmentsToPreview,
  applyPayRunAdjustments,
  countAdjustments,
  filterAdjustments,
  isAdjustableLine,
  isSamePeriod,
  lineAdjustmentsToSend,
  payRunLineKey,
  setLineAdjustment,
  type PayRunAdjustments,
  type PayRunLineAdjustment,
} from "../../domain/payRunAdjustments";
import { settlementsQueryKeys } from "../../domain";
import {
  payRunAdvancesToApply,
  type PayRunAdvanceDeduction,
  type PayRunAdvancesSource,
} from "../../domain/payRunAdvances";
import {
  acknowledgementsFor,
  buildAcknowledgement,
  buildPayRunView,
  hasArrearsInCut,
  hasOlderPeriods,
  isPayRunSent,
  linesToCreate,
  needsStartDateToWrite,
  payRunCutTotals,
  payRunPaymentKeys,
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
import { PayRunAdjustSheet } from "../components/pay-run/PayRunAdjustSheet";
import { PayRunChangeTariff } from "../components/pay-run/PayRunChangeTariff";
import { PayRunOperatorSheet } from "../components/pay-run/PayRunOperatorSheet";
import { PayRunTripsBeforeStartNotice } from "../components/pay-run/PayRunTripsBeforeStartNotice";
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
  resolvePayRunActions,
  type PayRunPrimaryAction,
  type PayRunStageCounts,
} from "../utils/payRunPrimaryAction";

const copy = payRunCopy;

const NO_ADJUSTMENTS: PayRunAdjustments = new Map();
const NO_KEYS: ReadonlySet<string> = new Set();
/** Pagos a la vista al confirmar lo que se quedó fuera del corte. */
const LEFT_OUT_LIMIT = 5;

/** Semana abierta en «Ajustar». */
interface AdjustingLine {
  readonly employeeId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  /** Al cerrar se vuelve al panel del operador. */
  readonly fromPanel: boolean;
}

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
  /** Con el corte ya enviado, lo que falta por armar se confirma antes de enviarlo. */
  const [confirmLeftOut, setConfirmLeftOut] = useState<"submit" | "drafts" | null>(null);
  const [reviewAndPayError, setReviewAndPayError] = useState<string | null>(null);
  /** El corte trae pagos no revisados (409 del envío o refresco solo, QA-41): se avisa en el diálogo si está abierto; si no, en la página. */
  const [cutChanged, setCutChanged] = useState(false);
  /** Copia fija al abrir «Repartir»: un refresco no debe borrar lo escrito. */
  const [repartirAdvance, setRepartirAdvance] =
    useState<PayRunAdvanceDeduction | null>(null);
  const [assignTariffOperator, setAssignTariffOperator] =
    useState<PayRunOperator | null>(null);
  const canConfigure = hasPermission("settlements", "update");
  const canCreate = hasPermission("settlements", "create");
  const [acknowledged, setAcknowledged] = useState<Map<string, PayRunAcknowledgement>>(new Map());
  const [openEmployeeId, setOpenEmployeeId] = useState<string | null>(null);
  /** Semanas ajustadas o sacadas: solo viven aquí y viajan con el envío. */
  const [adjustments, setAdjustments] = useState<PayRunAdjustments>(NO_ADJUSTMENTS);
  /** Semanas sacadas de un corte que ya se envió: siguen fuera, pero no hay nada por enviar. */
  const [sentRemovals, setSentRemovals] = useState<ReadonlySet<string>>(NO_KEYS);
  const [droppedAdjustments, setDroppedAdjustments] = useState(0);
  const [adjusting, setAdjusting] = useState<AdjustingLine | null>(null);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const run = runQuery.data;
  const refetchRun = runQuery.refetch;
  const active = useMemo(
    () => (run ? activeAdjustments(adjustments, run) : adjustments),
    [adjustments, run],
  );
  const previewRequests = useMemo(
    () => (run ? adjustmentsToPreview(active, run) : []),
    [active, run],
  );
  const { previews, fetching: previewsFetching } = usePayRunOperatorPreviews(
    salaryPeriod,
    run?.payDate,
    previewRequests,
  );
  /** El corte con los importes que el API dio para lo ajustado. */
  const cut = useMemo(
    () => (run ? applyPayRunAdjustments(run, active, previews) : null),
    [active, previews, run],
  );
  const hasSuggestedAdvances = cut
    ? [...cut.run.groups.attention, ...cut.run.groups.ready].some(
        (operator) => operator.suggestedAdvanceDeduction > 0,
      )
    : false;
  // Un ajuste puede abrirle lugar a un anticipo que hoy no cabe.
  const advancesQuery = usePayRunOpenAdvances(hasSuggestedAdvances || adjusting !== null);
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
    () =>
      cut ? buildPayRunView(cut.run, acknowledged, advancesSource, cut.byEmployee) : null,
    [cut, acknowledged, advancesSource],
  );
  /** Con anticipos de por medio no se envía mientras algo se carga o se actualiza. */
  const sendBlocked =
    // La copia en caché se ve, pero no se envía hasta tener la primera respuesta (QA-56).
    !runQuery.isFetchedAfterMount ||
    (awaitsRecalculation && runQuery.isFetching) ||
    (active.size > 0 &&
      (runQuery.isFetching ||
        previewsFetching ||
        [...(cut?.byEmployee.values() ?? [])].some(({ status }) => status === "loading"))) ||
    (hasSuggestedAdvances &&
      (runQuery.isFetching ||
        advancesQuery.isFetching ||
        advancesSource.status === "loading"));
  // La capacidad del anticipo viene de la corrida: se piden juntas.
  const refetchAdvances = advancesQuery.refetch;
  const refreshCut = useCallback(() => {
    void refetchRun();
    if (hasSuggestedAdvances) void refetchAdvances();
  }, [hasSuggestedAdvances, refetchAdvances, refetchRun]);
  // QA-51 y QA-56: el corte también se recarga solo (p. ej. al volver a la ventana). Si trae
  // pagos o viajes que no estaban, u otra fecha de pago, se revisa otra vez, salvo que
  // venga de un cambio hecho en esta página.
  const queryClient = useQueryClient();
  const reviewed = useRef<{ requested?: string; run: PayRunDetail; at: number } | null>(null);
  /** Lo que la próxima recarga trae por un cambio hecho aquí: todo el corte o un operador. */
  const ownChange = useRef<{ employeeId: string | null } | null>(null);
  const expectOwnChange = useCallback((employeeId: string | null) => {
    // Sin recarga en curso, la marca taparía un cambio ajeno posterior.
    const reloading =
      queryClient.isFetching({ queryKey: settlementsQueryKeys.payRun(salaryPeriod, payDate) }) > 0;
    ownChange.current = reloading ? { employeeId } : null;
  }, [payDate, queryClient, salaryPeriod]);
  const { dataUpdatedAt, isFetchedAfterMount } = runQuery;
  useEffect(() => {
    if (!run || !isFetchedAfterMount) return;
    const previous = reviewed.current;
    const sameCut = previous?.requested === payDate;
    if (previous && sameCut && previous.run === run && previous.at === dataUpdatedAt) return;
    reviewed.current = { requested: payDate, run, at: dataUpdatedAt };
    const own = ownChange.current;
    ownChange.current = null;

    if (!previous || !sameCut) {
      // Primera respuesta: lo confirmado sobre la copia en caché no cuenta.
      setAcknowledged((current) => (current.size > 0 ? new Map() : current));
      return;
    }
    const seen = payRunPaymentKeys(previous.run);
    const changedEmployees = [...payRunPaymentKeys(run)]
      .filter((key) => !seen.has(key))
      .map((key) => key.split("|", 1)[0]!);
    const payDateChanged = previous.run.payDate !== run.payDate;
    if (changedEmployees.length === 0 && !payDateChanged) return;

    idempotencyKey.current = crypto.randomUUID();
    const expected =
      own !== null &&
      !reviewAndPayOpen &&
      confirmLeftOut === null &&
      (own.employeeId === null ||
        (!payDateChanged && changedEmployees.every((id) => id === own.employeeId)));
    if (expected) {
      setAcknowledged(
        (current) => new Map([...current].filter(([id]) => !changedEmployees.includes(id))),
      );
      return;
    }
    setAcknowledged(new Map());
    setCutChanged(true);
  }, [run, payDate, dataUpdatedAt, isFetchedAfterMount, reviewAndPayOpen, confirmLeftOut]);
  // Con otro corte, los importes ajustados se vuelven a pedir y sobra lo que ya no aplica.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.payRunPreviews() });
  }, [dataUpdatedAt, queryClient]);
  useEffect(() => {
    if (active === adjustments) return;
    const count = (map: PayRunAdjustments) => [...map.values()].flat().length;
    idempotencyKey.current = crypto.randomUUID();
    setDroppedAdjustments(count(adjustments) - count(active));
    setAdjustments(active);
  }, [active, adjustments]);

  const adjustingOperator =
    run && adjusting
      ? [...run.groups.attention, ...run.groups.ready, ...run.groups.excluded].find(
          (operator) => operator.employeeId === adjusting.employeeId,
        )
      : undefined;
  const adjustingLine = adjusting
    ? adjustingOperator?.lines.find(
        (line) => isSamePeriod(line, adjusting) && isAdjustableLine(line),
      )
    : undefined;
  const adjustingLost = adjusting !== null && run !== undefined && !adjustingLine;
  useEffect(() => {
    if (!adjustingLost) return;
    // Alguien creó ese pago mientras se ajustaba.
    setAdjusting(null);
    setDroppedAdjustments((current) => Math.max(1, current));
  }, [adjustingLost]);

  const openAdjust = (operator: PayRunOperatorView, line: PayRunLine, fromPanel: boolean) => {
    setOpenEmployeeId(null);
    setAdjusting({
      employeeId: operator.employeeId,
      periodStart: line.periodStart,
      periodEnd: line.periodEnd,
      fromPanel,
    });
  };
  const closeAdjust = () => {
    if (adjusting?.fromPanel) setOpenEmployeeId(adjusting.employeeId);
    setAdjusting(null);
  };
  const changeAdjustments = (
    change: (current: PayRunAdjustments) => PayRunAdjustments,
    changedKeys: readonly string[],
  ) => {
    // Con otro contenido la misma llave daría 409.
    idempotencyKey.current = crypto.randomUUID();
    setAdjustments(change);
    setSentRemovals((current) => new Set([...current].filter((key) => !changedKeys.includes(key))));
    setDroppedAdjustments(0);
  };
  const saveAdjustment = (next: PayRunLineAdjustment | null) => {
    if (!adjusting) return;
    changeAdjustments(
      (current) => setLineAdjustment(current, adjusting.employeeId, adjusting, next),
      [payRunLineKey(adjusting.employeeId, adjusting)],
    );
    closeAdjust();
  };
  const restoreOperator = (operator: PayRunOperatorView) => {
    const isTheirs = (line: PayRunLineAdjustment) => line.employeeId === operator.employeeId;
    changeAdjustments(
      (current) => filterAdjustments(current, (line) => !(isTheirs(line) && line.exclude)),
      (active.get(operator.employeeId) ?? []).map((line) =>
        payRunLineKey(operator.employeeId, line),
      ),
    );
  };

  const unsentAdjustments = useMemo(
    () =>
      [...active.values()]
        .flat()
        .filter((line) => !sentRemovals.has(payRunLineKey(line.employeeId, line))),
    [active, sentRemovals],
  );
  const unsentCounts = countAdjustments(unsentAdjustments);
  const unsentLabel = copy.adjust.counts(unsentCounts.adjusted, unsentCounts.removed);
  const { blocker, allowLeave, resetAllowLeave } = useUnsavedChangesGuard({
    isDirty: unsentAdjustments.length > 0,
  });
  const leaveDialog = (
    <UnsavedChangesDialog
      blocker={blocker}
      title={copy.adjust.leave.title}
      description={copy.adjust.leave.description(unsentLabel)}
      confirmLabel={copy.adjust.leave.confirm}
      keepEditingLabel={copy.adjust.leave.keep}
    />
  );
  const openSchedule = () => {
    setScheduleKey((key) => key + 1);
    setScheduleOpen(true);
  };
  const handleScheduleSaved = ({ payDayChanged }: PayRunScheduleSaved) => {
    expectOwnChange(null);
    setAwaitsRecalculation(true);
    idempotencyKey.current = crypto.randomUUID();
    // Lo confirmado era de los periodos vistos: no cubre los que reaparezcan (QA-44).
    setAcknowledged(new Map());
    // Con otro día de pago, la fecha de la URL ya no es un corte válido.
    // Es el mismo corte: los ajustes se conservan y no hay de qué avisar.
    if (payDayChanged && payDate) {
      allowLeave();
      void navigate(payRunPath(salaryPeriod), { replace: true });
      resetAllowLeave();
    }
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
  const sent = run ? isPayRunSent(run) : false;
  const cutActions =
    run && stageCounts
      ? resolvePayRunActions({ actions: run.actions, stages: stageCounts, sent })
      : [];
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
  const startDateArrears = cut ? payRunStartDateArrears(cut.run) : null;
  const olderPeriodsCount = toWriteOperators.filter(hasOlderPeriods).length;
  const adjustmentsToSend = useMemo(
    () => lineAdjustmentsToSend(active, toWrite),
    [active, toWrite],
  );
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
    setCutChanged(false);
    setDroppedAdjustments(0);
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
          ...(adjustmentsToSend.length > 0 ? { lineAdjustments: adjustmentsToSend } : {}),
          reviewedPayments: toWriteOperators.flatMap((operator) =>
            linesToCreate(operator).map(({ periodStart, periodEnd }) => ({
              employeeId: operator.employeeId,
              periodStart,
              periodEnd,
            })),
          ),
        },
      });
      expectOwnChange(null);
      idempotencyKey.current = crypto.randomUUID();
      setAcknowledged(new Map());
      // Lo creado ya lleva su ajuste. Lo sacado sigue fuera: si volviera al corte, otro clic
      // lo pagaría. Lo que no entró conserva lo escrito.
      const written = new Set(
        [...result.created, ...result.existing].map((row) => payRunLineKey(row.employeeId, row)),
      );
      setAdjustments((current) =>
        filterAdjustments(
          current,
          (line) => line.exclude === true || !written.has(payRunLineKey(line.employeeId, line)),
        ),
      );
      setSentRemovals(
        new Set(
          [...active.values()]
            .flat()
            .filter(
              (line) =>
                line.exclude &&
                (toWrite.includes(line.employeeId) ||
                  cut?.byEmployee.get(line.employeeId)?.status === "removed"),
            )
            .map((line) => payRunLineKey(line.employeeId, line)),
        ),
      );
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
      if (
        error instanceof ApiError &&
        (error.code === PAY_RUN_CHANGED_CODE || error.code === PAY_RUN_LINE_ALREADY_CREATED_CODE)
      ) {
        // Nunca se reenvía sola: la persona revisa el corte nuevo y vuelve a enviar.
        setAcknowledged(new Map());
        idempotencyKey.current = crypto.randomUUID();
        setReviewAndPayError(null);
        setCutChanged(true);
        setAwaitsRecalculation(true);
        refreshCut();
        return false;
      }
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
    active,
    adjustmentsToSend,
    cut,
    expectOwnChange,
    run,
    salaryPeriod,
    refetchRun,
    refreshCut,
    sendBlocked,
    startDateMissing,
    stages,
    toWrite,
    toWriteOperators,
    toast,
    view,
    write,
  ]);

  const runAction = async (action: PayRunPrimaryAction) => {
    if (!stages || !action.enabled) return;
    if (action.kind === "approve") {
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
    if (action.kind === "register") {
      setRegisterKey((key) => key + 1);
      setRegisterOpen(true);
      return;
    }
    if (action.kind === "review_and_pay") {
      setReviewAndPayError(null);
      setCutChanged(false);
      setReviewAndPayOpen(true);
      return;
    }
    if (action.kind === "submit") {
      if (sent) {
        setCutChanged(false);
        setConfirmLeftOut("submit");
        return;
      }
      await writeCut("create", true);
    }
  };

  const saveDrafts = async () => {
    if (sent) {
      setCutChanged(false);
      setConfirmLeftOut("drafts");
      return;
    }
    await writeCut("create", false);
  };

  const sendLeftOut = async () => {
    const submitForApproval = confirmLeftOut === "submit";
    setConfirmLeftOut(null);
    await writeCut("create", submitForApproval);
  };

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
        {leaveDialog}
      </DetailPageShell>
    );
  }

  const busy = write.isPending || approve.isPending;
  const leftOut = toWriteOperators.flatMap((operator) =>
    linesToCreate(operator).map((line) => ({
      key: payRunLineKey(operator.employeeId, line),
      name: operator.employeeFullName,
      line,
    })),
  );
  const actionButtons = cutActions.map((action, index) => {
    const label = primaryText(action, {
      toWrite: toWritePaymentCount,
      toApprove: stages?.toApprove.length ?? 0,
      registerTotal,
    });
    if (!label) return null;
    const writes = action.kind === "submit" || action.kind === "review_and_pay";
    const working = writes ? write.isPending : approve.isPending;
    return (
      <ActionButton
        key={action.kind}
        {...(index > 0 ? { variant: "outline" as const } : {})}
        label={working ? copy.primary.working : label}
        disabled={!action.enabled || busy || (writes && (sendBlocked || startDateMissing))}
        disabledReason={
          action.disabledReason ??
          (writes && startDateMissing ? copy.startDateNotice.disabledReason : null)
        }
        onClick={() => void runAction(action)}
      />
    );
  });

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
              {actionButtons}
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
            {cutChanged && !reviewAndPayOpen ? (
              <Alert variant="warning" data-testid="pay-run-changed-notice">
                <AlertTriangle aria-hidden />
                <AlertDescription>
                  {active.size > 0
                    ? `${copy.cutChanged.text} ${copy.adjust.kept}`
                    : copy.cutChanged.text}
                </AlertDescription>
              </Alert>
            ) : null}
            {droppedAdjustments > 0 ? (
              <Alert variant="warning" data-testid="pay-run-adjustments-dropped">
                <AlertTriangle aria-hidden />
                <AlertDescription>{copy.adjust.dropped(droppedAdjustments)}</AlertDescription>
              </Alert>
            ) : null}
            {unsentAdjustments.length > 0 ? (
              <p
                className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
                data-testid="pay-run-adjustments-pending"
              >
                {copy.adjust.pending(unsentLabel)}
              </p>
            ) : null}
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
            {run.tripsBeforeStartDate && run.payRunsStartDate ? (
              <PayRunTripsBeforeStartNotice
                trips={run.tripsBeforeStartDate}
                startDate={run.payRunsStartDate}
              />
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
                arrears: view.groups.ready.filter(hasArrearsInCut).length,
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
                {...(canCreate
                  ? {
                      onAdjustLine: (operator: PayRunOperatorView, line: PayRunLine) =>
                        openAdjust(operator, line, false),
                      onRestore: restoreOperator,
                    }
                  : {})}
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
            {/* Tras el 409 nada se crea desde aquí: solo queda revisar el corte. */}
            {cutChanged ? null : (
              <>
                <ul className="list-disc space-y-1.5 pl-5 text-sm">
                  <li>{copy.reviewAndPayDialog.creates(toWritePaymentCount)}</li>
                  {sent ? <li>{copy.leftOutDialog.inPayDialog(toWritePaymentCount)}</li> : null}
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
                  {countAdjustments(adjustmentsToSend).adjusted > 0 ? (
                    <li>
                      {copy.adjust.dialogAdjusted(countAdjustments(adjustmentsToSend).adjusted)}
                    </li>
                  ) : null}
                  {unsentCounts.removed > 0 ? (
                    <li>{copy.adjust.dialogRemoved(unsentCounts.removed)}</li>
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
              </>
            )}
            {reviewAndPayError ? (
              <Alert variant="destructive">
                <AlertTitle>{copy.reviewAndPayDialog.failed}</AlertTitle>
                <AlertDescription>{reviewAndPayError}</AlertDescription>
              </Alert>
            ) : null}
            {cutChanged ? (
              <Alert variant="warning">
                <AlertTriangle aria-hidden />
                <AlertDescription>{copy.cutChanged.text}</AlertDescription>
              </Alert>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={write.isPending}
                onClick={() => setReviewAndPayOpen(false)}
              >
                {cutChanged ? copy.cutChanged.review : copy.reviewAndPayDialog.cancel}
              </Button>
              <ActionButton
                label={
                  write.isPending
                    ? copy.primary.working
                    : copy.reviewAndPayDialog.confirm
                }
                disabled={
                  write.isPending ||
                  cutChanged ||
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

      <Dialog
        open={confirmLeftOut !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmLeftOut(null);
        }}
      >
        <DialogContent className="sm:max-w-lg" data-testid="pay-run-left-out-dialog">
          <DialogHeader>
            <DialogTitle>
              {confirmLeftOut === "drafts"
                ? copy.leftOutDialog.titleDrafts(toWritePaymentCount)
                : copy.leftOutDialog.title(toWritePaymentCount)}
            </DialogTitle>
            <DialogDescription>
              {copy.leftOutDialog.description(toWritePaymentCount)}
            </DialogDescription>
          </DialogHeader>
          {/* Igual que en «Armar y pagar»: lo que llegó con el diálogo abierto se revisa antes. */}
          {cutChanged ? (
            <Alert variant="warning">
              <AlertTriangle aria-hidden />
              <AlertDescription>{copy.cutChanged.text}</AlertDescription>
            </Alert>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {leftOut.slice(0, LEFT_OUT_LIMIT).map(({ key, name, line }) => (
                <li key={key} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 break-words">
                    {name}
                    <span className="text-muted-foreground">
                      {` · ${formatPeriodShort(line.periodStart, line.periodEnd)}`}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {line.estimatedNet === null
                      ? copy.uncalculated
                      : formatMxCurrency(line.estimatedNet)}
                  </span>
                </li>
              ))}
              {leftOut.length > LEFT_OUT_LIMIT ? (
                <li className="px-3 py-2 text-muted-foreground">
                  {copy.leftOutDialog.more(leftOut.length - LEFT_OUT_LIMIT)}
                </li>
              ) : null}
            </ul>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setConfirmLeftOut(null)}>
              {cutChanged ? copy.cutChanged.review : copy.leftOutDialog.cancel}
            </Button>
            <Button
              type="button"
              disabled={
                busy || cutChanged || sendBlocked || startDateMissing || toWrite.length === 0
              }
              onClick={() => void sendLeftOut()}
            >
              {confirmLeftOut === "drafts"
                ? copy.primary.saveDrafts
                : copy.primary.submit(toWritePaymentCount)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
          run={cut?.run ?? null}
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
          onResolved={() => {
            refreshCut();
            expectOwnChange(openEmployeeId);
          }}
          onRepartirAdvance={(advance) => {
            setOpenEmployeeId(null);
            setRepartirAdvance(advance);
          }}
          {...(canCreate
            ? {
                onAdjustLine: (operator: PayRunOperatorView, line: PayRunLine) =>
                  openAdjust(operator, line, true),
              }
            : {})}
        />
      ) : null}
      {run && view && adjustingOperator && adjustingLine ? (
        <PayRunAdjustSheet
          key={payRunLineKey(adjustingOperator.employeeId, adjustingLine)}
          salaryPeriod={salaryPeriod}
          payDate={run.payDate}
          operator={adjustingOperator}
          line={adjustingLine}
          saved={active.get(adjustingOperator.employeeId)}
          current={
            [...view.groups.attention, ...view.groups.ready, ...view.groups.excluded].find(
              (operator) => operator.employeeId === adjustingOperator.employeeId,
            )!
          }
          acknowledgement={acknowledged.get(adjustingOperator.employeeId)}
          advances={advancesSource}
          onSave={saveAdjustment}
          onClose={closeAdjust}
          onRefreshCut={refreshCut}
        />
      ) : null}
      {leaveDialog}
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
            expectOwnChange(assignTariffOperator.employeeId);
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
