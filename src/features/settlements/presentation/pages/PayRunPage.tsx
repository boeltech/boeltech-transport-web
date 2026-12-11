import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { AlertTriangle, CalendarCog, FilePlus2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@shared/ui/tooltip";
import { useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  usePayRun,
  usePayRunOpenAdvances,
  usePayRunWrite,
} from "../../application/hooks/usePayRuns";
import { useBatchApproveSettlements } from "../../application/hooks/useSettlementBatch";
import { useSettlementSettings } from "../../application/hooks/useSettlementSettings";
import {
  SETTLEMENTS_LIST_PATH,
  settlementCreatePath,
} from "../../application/settlementsRoutes";
import type { DriverAdvance } from "../../domain/entities";
import type { PayRunAcknowledgement, PayRunOperator } from "../../domain/payRun";
import {
  payRunAdvancesToApply,
  resolvePayRunAdvanceSelections,
} from "../../domain/payRunAdvances";
import {
  ackCodesToConfirm,
  acknowledgementsFor,
  buildAcknowledgement,
  buildPayRunView,
  payRunStages,
} from "../../domain/payRunGroups";
import {
  PayRunAttentionGroup,
  PayRunExcludedGroup,
  PayRunReadyGroup,
  PayRunSummaryCard,
} from "../components/pay-run/PayRunSections";
import { PayRunOperatorSheet } from "../components/pay-run/PayRunOperatorSheet";
import { PayRunRegisterSheet } from "../components/pay-run/PayRunRegisterSheet";
import { PayRunScheduleSheet } from "../components/pay-run/PayRunScheduleSheet";
import { AdvancePeriodDeductionSheet } from "../components/AdvancePeriodDeductionSheet";
import { payRunCopy } from "../copy/payRunCopy";
import { isPayRunPeriod, payRunTitle } from "../utils/payRunFormat";
import {
  payRunSteps,
  resolvePayRunPrimaryAction,
  type PayRunPrimaryAction,
  type PayRunStageCounts,
} from "../utils/payRunPrimaryAction";

const copy = payRunCopy;

/**
 * Armar corte desde la corrida por ritmo: Revisa / Entran / Quedan fuera.
 * C5 aplica anticipos sugeridos al crear y conserva el panel contextual.
 */
export default function PayRunPage() {
  const { salaryPeriod } = useParams<{ salaryPeriod: string }>();
  if (!isPayRunPeriod(salaryPeriod)) return <Navigate to={SETTLEMENTS_LIST_PATH} replace />;
  return <PayRunScreen key={salaryPeriod} salaryPeriod={salaryPeriod} />;
}

function PayRunScreen({ salaryPeriod }: { salaryPeriod: "weekly" | "biweekly" | "monthly" }) {
  const [searchParams] = useSearchParams();
  const payDate = searchParams.get("pay_date") ?? undefined;
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const runQuery = usePayRun(salaryPeriod, payDate);
  const settingsQuery = useSettlementSettings();
  const write = usePayRunWrite();
  const approve = useBatchApproveSettlements();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerKey, setRegisterKey] = useState(0);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleKey, setScheduleKey] = useState(0);
  const [repartirAdvance, setRepartirAdvance] =
    useState<DriverAdvance | null>(null);
  const canConfigure = hasPermission("settlements", "update");
  const canCreate = hasPermission("settlements", "create");
  const [acknowledged, setAcknowledged] = useState<Map<string, PayRunAcknowledgement>>(new Map());
  const [openEmployeeId, setOpenEmployeeId] = useState<string | null>(null);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const run = runQuery.data;
  const view = useMemo(() => (run ? buildPayRunView(run, acknowledged) : null), [run, acknowledged]);
  const hasSuggestedAdvances =
    view?.groups.ready.some(
      (operator) => operator.suggestedAdvanceDeduction > 0,
    ) ?? false;
  const advancesQuery = usePayRunOpenAdvances(hasSuggestedAdvances);
  const advanceSelections = useMemo(
    () =>
      resolvePayRunAdvanceSelections(
        view?.groups.ready ?? [],
        advancesQuery.data ?? [],
      ),
    [advancesQuery.data, view?.groups.ready],
  );
  const advanceSelectionByEmployee = useMemo(
    () =>
      new Map(
        advanceSelections.map((selection) => [
          selection.employeeId,
          selection,
        ]),
      ),
    [advanceSelections],
  );

  const openOperator = useMemo<PayRunOperator | null>(() => {
    if (!run || !openEmployeeId) return null;
    return (
      [...run.groups.attention, ...run.groups.ready, ...run.groups.excluded].find(
        (operator) => operator.employeeId === openEmployeeId,
      ) ?? null
    );
  }, [run, openEmployeeId]);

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
  const advancesToApply = useMemo(() => {
    const employeeIds = new Set(toWrite);
    return payRunAdvancesToApply(
      advanceSelections.filter((selection) =>
        employeeIds.has(selection.employeeId),
      ),
    );
  }, [advanceSelections, toWrite]);
  const primary = run && stageCounts ? resolvePayRunPrimaryAction({ actions: run.actions, stages: stageCounts }) : null;
  const steps = run ? payRunSteps(run.state, run.actions.singleStep.allowed, stageCounts ?? undefined) : [];
  const registerTotal = useMemo(
    () => Math.round((stages?.toRegister ?? []).reduce((sum, operator) => sum + operator.total, 0) * 100) / 100,
    [stages],
  );

  const handleAcknowledge = useCallback((operator: PayRunOperator) => {
    const codes = ackCodesToConfirm(operator);
    if (!codes) return;
    setAcknowledged((prev) => {
      const next = new Map(prev);
      next.set(operator.employeeId, buildAcknowledgement(operator.employeeId, codes));
      return next;
    });
  }, []);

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
    if (primary.kind !== "review_and_pay" && primary.kind !== "submit") return;
    try {
      const result = await write.mutateAsync({
        mode: primary.kind === "review_and_pay" ? "review_and_pay" : "create",
        salaryPeriod,
        idempotencyKey: idempotencyKey.current,
        payload: {
          payDate: run.payDate,
          employeeIds: [...toWrite],
          submitForApproval: true,
          acknowledgements: acknowledgementsFor(view.groups.ready, acknowledged),
          advancesToApply,
        },
      });
      idempotencyKey.current = crypto.randomUUID();
      setAcknowledged(new Map());
      toast({
        title: result.idempotentReplay
          ? copy.toast.replay
          : primary.kind === "review_and_pay"
            ? copy.toast.reviewed
            : copy.toast.submitted,
        description:
          result.omitted.length > 0
            ? `${copy.toast.partial(result.omitted.length)}: ${result.omitted[0]!.message}`
            : result.message,
        variant: result.omitted.length > 0 ? "warning" : "success",
      });
    } catch (error) {
      toast({ title: payRunTitle(salaryPeriod), description: getErrorMessage(error), variant: "destructive" });
    }
  }, [acknowledged, advancesToApply, approve, primary, run, runQuery, salaryPeriod, stages, toWrite, toast, view, write]);

  // H3: la barra fija aparece cuando el encabezado de «Listos» sale de la vista.
  const readyHeaderRef = useRef<HTMLElement | null>(null);
  const [headerVisible, setHeaderVisible] = useState(true);
  useEffect(() => {
    const node = readyHeaderRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setHeaderVisible(entry?.isIntersecting ?? true));
    observer.observe(node);
    return () => observer.disconnect();
  }, [view]);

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
          cta={{ label: copy.run.retry, onClick: () => void runQuery.refetch(), variant: "outline" }}
        />
      </DetailPageShell>
    );
  }

  const busy =
    write.isPending ||
    approve.isPending ||
    (hasSuggestedAdvances && advancesQuery.isLoading);
  const primaryLabel =
    primary && view && stages
      ? primaryText(primary, {
          toWrite: toWrite.length,
          toApprove: stages.toApprove.length,
          registerTotal,
        })
      : null;
  const primaryButton =
    primary && primary.kind !== "none" && primaryLabel ? (
      <PrimaryButton
        label={busy ? copy.primary.working : primaryLabel}
        disabled={!primary.enabled || busy}
        disabledReason={primary.disabledReason}
        onClick={runPrimary}
      />
    ) : null;
  const openAdvanceSelection = openOperator
    ? advanceSelectionByEmployee.get(openOperator.employeeId)
    : undefined;

  return (
    <TooltipProvider>
      <DetailPageShell
        isLoading={runQuery.isLoading || !run || !view}
        header={{
          title: run
            ? payRunTitle(salaryPeriod, run.currentPeriod)
            : payRunTitle(salaryPeriod),
          crumbs,
          actions: (
            <div className="flex flex-nowrap gap-2">
              {canCreate ? (
                <Button variant="outline" size="sm" asChild>
                  <Link to={settlementCreatePath()} data-testid="pay-run-out-of-cycle">
                    <FilePlus2 aria-hidden className="mr-1.5 h-4 w-4" />
                    {copy.header.outOfCycle}
                  </Link>
                </Button>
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
                        window.setTimeout(() => {
                          setScheduleKey((key) => key + 1);
                          setScheduleOpen(true);
                        }, 0);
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
            <PayRunSummaryCard
              run={run}
              steps={steps}
              attentionCount={view.groups.attention.length}
              uncalculatedCount={view.uncalculatedCount}
            />
          ) : null
        }
        className="pb-24"
      >
        {run && view ? (
          <div className="space-y-4">
            {run.payDateSource !== "configured" ? (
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
                    onClick={() => {
                      setScheduleKey((key) => key + 1);
                      setScheduleOpen(true);
                    }}
                  >
                    {copy.scheduleNotice.action}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {run.state === "paid" ? (
              <p className="text-sm text-muted-foreground">{copy.run.paid}</p>
            ) : null}
            <PayRunAttentionGroup
              operators={view.groups.attention}
              onOpen={(operator) => setOpenEmployeeId(operator.employeeId)}
            />
            {view.groups.attention.length === 0 && view.groups.ready.length === 0 ? (
              <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                {copy.run.empty}
              </p>
            ) : (
              <PayRunReadyGroup
                operators={view.groups.ready}
                salaryPeriod={salaryPeriod}
                total={view.readyTotal}
                byMethod={view.readyByMethod}
                headerRef={readyHeaderRef}
                action={primaryButton}
                onOpen={(operator) => setOpenEmployeeId(operator.employeeId)}
              />
            )}
            <PayRunExcludedGroup operators={view.groups.excluded} />
          </div>
        ) : null}
        {/* A1-2: barra dentro de la columna de contenido (sticky), no fija sobre el menú lateral. */}
        {view && primaryButton && !headerVisible ? (
          <div
            className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-6 sm:px-6"
            data-testid="pay-run-action-bar"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-sm">
                <span className="font-semibold">{`${view.groups.ready.length} listos · `}</span>
                <span className="font-mono font-semibold tabular-nums">{formatMxCurrency(view.readyTotal)}</span>
              </span>
              <div className="ml-auto">{primaryButton}</div>
            </div>
          </div>
        ) : null}
      </DetailPageShell>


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
          schedule={settingsQuery.data?.paySchedule ?? null}
        />
      ) : null}

      {run ? (
        <PayRunOperatorSheet
          operator={openOperator}
          salaryPeriod={salaryPeriod}
          acknowledged={openOperator ? acknowledged.has(openOperator.employeeId) : false}
          advanceSelection={
            openAdvanceSelection
              ? {
                  advance: openAdvanceSelection.advance,
                  needsPlan: !openAdvanceSelection.canApply,
                }
              : null
          }
          onOpenChange={(open) => {
            if (!open) setOpenEmployeeId(null);
          }}
          onAcknowledge={(operator) => {
            handleAcknowledge(operator);
          }}
          onResolved={() => {
            void runQuery.refetch();
          }}
          onRepartirAdvance={(advance) => {
            setOpenEmployeeId(null);
            setRepartirAdvance(advance);
          }}
        />
      ) : null}
      <AdvancePeriodDeductionSheet
        advance={repartirAdvance}
        open={Boolean(repartirAdvance)}
        onOpenChange={(open) => {
          if (!open) setRepartirAdvance(null);
        }}
      />
    </TooltipProvider>
  );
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

function PrimaryButton({
  label,
  disabled,
  disabledReason,
  onClick,
}: {
  label: string;
  disabled: boolean;
  disabledReason: string | null;
  onClick: () => void;
}) {
  const button = (
    <Button onClick={onClick} disabled={disabled}>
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
