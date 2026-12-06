import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DetailPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { AlertTriangle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@shared/ui/tooltip";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { usePayRun, usePayRunWrite } from "../../application/hooks/usePayRuns";
import {
  SETTLEMENTS_LIST_PATH,
  settlementsWorkbenchBucketPath,
} from "../../application/settlementsRoutes";
import type { PayRunAcknowledgement, PayRunOperator } from "../../domain/payRun";
import {
  ackCodesToConfirm,
  acknowledgementsFor,
  buildAcknowledgement,
  buildPayRunView,
  operatorsToWrite,
} from "../../domain/payRunGroups";
import {
  PayRunAttentionGroup,
  PayRunExcludedGroup,
  PayRunReadyGroup,
  PayRunSummaryCard,
} from "../components/pay-run/PayRunSections";
import { PayRunOperatorSheet } from "../components/pay-run/PayRunOperatorSheet";
import { payRunCopy } from "../copy/payRunCopy";
import { isPayRunPeriod, payRunTitle } from "../utils/payRunFormat";
import {
  payRunSteps,
  resolvePayRunPrimaryAction,
  type PayRunPrimaryAction,
} from "../utils/payRunPrimaryAction";

const copy = payRunCopy;

/**
 * Corrida del día de pago — pantalla ancla (B «Grupos con verbo» + panel de C).
 * Addendum ADR-0085 · pedido pagar-a-tiempo F6.
 */
export default function PayRunPage() {
  const { salaryPeriod } = useParams<{ salaryPeriod: string }>();
  if (!isPayRunPeriod(salaryPeriod)) return <Navigate to={SETTLEMENTS_LIST_PATH} replace />;
  return <PayRunScreen key={salaryPeriod} salaryPeriod={salaryPeriod} />;
}

function PayRunScreen({ salaryPeriod }: { salaryPeriod: "weekly" | "biweekly" | "monthly" }) {
  const [searchParams] = useSearchParams();
  const payDate = searchParams.get("pay_date") ?? undefined;
  const navigate = useNavigate();
  const { toast } = useToast();
  const runQuery = usePayRun(salaryPeriod, payDate);
  const write = usePayRunWrite();
  const [acknowledged, setAcknowledged] = useState<Map<string, PayRunAcknowledgement>>(new Map());
  const [openEmployeeId, setOpenEmployeeId] = useState<string | null>(null);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const run = runQuery.data;
  const view = useMemo(() => (run ? buildPayRunView(run, acknowledged) : null), [run, acknowledged]);

  const openOperator = useMemo<PayRunOperator | null>(() => {
    if (!run || !openEmployeeId) return null;
    return (
      [...run.groups.attention, ...run.groups.ready, ...run.groups.excluded].find(
        (operator) => operator.employeeId === openEmployeeId,
      ) ?? null
    );
  }, [run, openEmployeeId]);

  const toWrite = useMemo(() => (view ? operatorsToWrite(view.groups.ready) : []), [view]);
  const primary = run
    ? resolvePayRunPrimaryAction({ state: run.state, actions: run.actions, toWriteCount: toWrite.length })
    : null;
  const steps = run ? payRunSteps(run.state, run.actions.singleStep.allowed) : [];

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
    if (!run || !view || !primary?.enabled) return;
    if (primary.kind === "approve") {
      navigate(settlementsWorkbenchBucketPath("approval"));
      return;
    }
    if (primary.kind === "register") {
      navigate(settlementsWorkbenchBucketPath("payable"));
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
          employeeIds: toWrite,
          submitForApproval: true,
          acknowledgements: acknowledgementsFor(view.groups.ready, acknowledged),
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
  }, [acknowledged, navigate, primary, run, salaryPeriod, toWrite, toast, view, write]);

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

  const primaryLabel =
    primary && view ? primaryText(primary, toWrite.length, view.readyTotal) : null;
  const primaryButton =
    primary && primary.kind !== "none" && primaryLabel ? (
      <PrimaryButton
        label={write.isPending ? copy.primary.working : primaryLabel}
        disabled={!primary.enabled || write.isPending}
        disabledReason={primary.disabledReason}
        onClick={runPrimary}
      />
    ) : null;

  return (
    <TooltipProvider>
      <DetailPageShell
        isLoading={runQuery.isLoading || !run || !view}
        header={{ title: payRunTitle(salaryPeriod), crumbs }}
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
      </DetailPageShell>

      {view && primaryButton && !headerVisible ? (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur lg:left-[var(--sidebar-width,0px)]"
          data-testid="pay-run-action-bar"
        >
          <div className="mx-auto flex max-w-screen-2xl items-center gap-4 px-6 py-3">
            <span className="text-sm">
              <span className="font-semibold">{`${view.groups.ready.length} listos · `}</span>
              <span className="font-mono font-semibold tabular-nums">{formatMxCurrency(view.readyTotal)}</span>
            </span>
            <div className="ml-auto">{primaryButton}</div>
          </div>
        </div>
      ) : null}

      {run ? (
        <PayRunOperatorSheet
          operator={openOperator}
          salaryPeriod={salaryPeriod}
          acknowledged={openOperator ? acknowledged.has(openOperator.employeeId) : false}
          onOpenChange={(open) => {
            if (!open) setOpenEmployeeId(null);
          }}
          onAcknowledge={(operator) => {
            handleAcknowledge(operator);
          }}
          onResolved={() => {
            void runQuery.refetch();
          }}
        />
      ) : null}
    </TooltipProvider>
  );
}

function primaryText(primary: PayRunPrimaryAction, count: number, total: number): string {
  switch (primary.kind) {
    case "review_and_pay":
      return copy.primary.reviewAndPay(count, formatMxCurrency(total));
    case "submit":
      return count > 0 ? copy.primary.submit(count, formatMxCurrency(total)) : copy.primary.nothingReady;
    case "approve":
      return copy.primary.approve;
    case "register":
      return copy.primary.register;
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
