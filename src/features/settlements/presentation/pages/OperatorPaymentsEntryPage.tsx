import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { HubPageShell } from "@shared/ui/page-shells";
import { Badge } from "@shared/ui/badge";
import { Skeleton } from "@shared/ui/skeleton";
import { EmptyState, LoadingPageState } from "@shared/ui/feedback-states";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { usePermissions } from "@shared/permissions";
import { useSettlementSettings } from "../../application/hooks/useSettlementSettings";
import { usePayRuns } from "../../application/hooks/usePayRuns";
import {
  PAY_RUN_HISTORY_PATH,
  payRunPath,
  settlementCreatePath,
  settlementsWorkbenchBucketPath,
} from "../../application/settlementsRoutes";
import type { PayRunSummary } from "../../domain/payRun";
import type { SettlementPaySchedule } from "../../domain/entities";
import { payRunCopy } from "../copy/payRunCopy";
import { formatDaysToPay, formatPayDay, payRunTitle } from "../utils/payRunFormat";
import { SettlementsListPage } from "./SettlementsListPage";
import { PayRunScheduleSheet } from "../components/pay-run/PayRunScheduleSheet";

const copy = payRunCopy;

const STATE_LABEL: Record<PayRunSummary["state"], string> = {
  empty: "Sin operadores",
  to_review: "Por revisar",
  in_approval: "En autorización",
  to_register: "Por registrar",
  paid: "Pagada",
};

/**
 * Entrada de Pagos (TEC C.3, PRD D1): con `operator_pay_runs_enabled` encendido abre en
 * los próximos días de pago; apagado, o con `?bucket=` («Todos los pagos»), el workbench.
 * A1-U (D1 enmendado por el CEO, 2026-12-08): la Portada se muestra siempre, también con
 * un solo ritmo (una tarjeta); ya no redirige a la corrida.
 */
export default function OperatorPaymentsEntryPage() {
  const { search } = useLocation();
  const hasWorkbenchParams = new URLSearchParams(search).size > 0;
  const settings = useSettlementSettings();

  if (hasWorkbenchParams) return <SettlementsListPage />;
  if (settings.isLoading) return <LoadingPageState variant="list" />;
  if (!settings.data?.payRunsEnabled) return <SettlementsListPage />;
  return <PayRunsHome schedule={settings.data.paySchedule ?? null} />;
}

function PayRunsHome({ schedule }: { schedule: SettlementPaySchedule | null }) {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "create");
  // A1-U: el día de pago es de todo el módulo; también se configura desde aquí.
  const canConfigure = hasPermission("settlements", "update");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleKey, setScheduleKey] = useState(0);
  const runsQuery = usePayRuns();
  const runs = runsQuery.data ?? [];
  const single = runs.length === 1;

  return (
    <>
      <HubPageShell
        title={copy.home.title}
        description={copy.home.description}
        secondaryActions={[
          {
            id: "all-payments",
            label: copy.home.allPayments,
            href: settlementsWorkbenchBucketPath("pending"),
            variant: "outline",
          },
          {
            id: "history",
            label: copy.header.history,
            href: PAY_RUN_HISTORY_PATH,
            variant: "outline",
          },
          ...(canCreate
            ? [
                {
                  id: "out-of-cycle",
                  label: copy.header.outOfCycle,
                  href: settlementCreatePath(),
                  variant: "outline" as const,
                },
              ]
            : []),
          ...(canConfigure
            ? [
                {
                  id: "pay-schedule",
                  label: copy.header.schedule,
                  onClick: () => {
                    setScheduleKey((key) => key + 1);
                    setScheduleOpen(true);
                  },
                  variant: "outline" as const,
                },
              ]
            : []),
        ]}
      >
        {runsQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1].map((key) => (
              <Skeleton key={key} className="h-40 rounded-lg" />
            ))}
          </div>
        ) : runsQuery.isError ? (
          <EmptyState
            icon={<AlertTriangle aria-hidden className="h-6 w-6" />}
            title={copy.home.error}
            cta={{ label: copy.run.retry, onClick: () => void runsQuery.refetch(), variant: "outline" }}
          />
        ) : runs.length === 0 ? (
          <EmptyState
            icon={<CalendarClock aria-hidden className="h-6 w-6" />}
            title={copy.home.emptyTitle}
            description={copy.home.emptyBody}
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="pay-runs-home">
            {runs.map((run) => (
              // A1-U: con una sola tarjeta, ocupa 2 columnas para no verse perdida.
              <li key={run.salaryPeriod} className={single ? "md:col-span-2" : undefined}>
                <PayRunCard run={run} />
              </li>
            ))}
          </ul>
        )}
      </HubPageShell>
      {canConfigure ? (
        <PayRunScheduleSheet
          key={`schedule-${scheduleKey}`}
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          schedule={schedule}
        />
      ) : null}
    </>
  );
}

function PayRunCard({ run }: { run: PayRunSummary }) {
  const due = formatDaysToPay(run.daysToPay);
  return (
    <Link
      to={payRunPath(run.salaryPeriod)}
      className="flex h-full flex-col gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-base font-semibold">{payRunTitle(run.salaryPeriod)}</span>
        <Badge variant="neutral" tone="soft">
          {STATE_LABEL[run.state]}
        </Badge>
      </div>
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">{copy.summary.payDay}</span>
          <span className="text-xl font-semibold">{formatPayDay(run.payDate)}</span>
          <span className={cn("text-xs", due.overdue ? "font-medium text-warning" : "text-muted-foreground")}>
            {due.text}
          </span>
        </div>
        <div className="flex flex-col text-right">
          <span className="text-xs text-muted-foreground">{copy.summary.total}</span>
          <span className="font-mono text-2xl font-semibold tabular-nums">
            {formatMxCurrency(run.estimatedTotal)}
          </span>
          <span className="text-xs text-muted-foreground">
            {`${run.operatorsCount} operadores`}
            {run.attentionCount > 0 ? ` · ${copy.summary.toResolve(run.attentionCount)}` : ""}
          </span>
        </div>
      </div>
      {run.payDateSource === "period_end" ? (
        <span className="text-xs text-muted-foreground">{copy.summary.periodEndDefault}</span>
      ) : null}
    </Link>
  );
}
