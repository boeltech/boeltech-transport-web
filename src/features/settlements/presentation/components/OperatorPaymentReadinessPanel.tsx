import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger, TabCount } from "@shared/ui/tabs";
import {
  EntityListTable,
  TableCell,
  TableRow,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import { useListQueueFromState } from "@shared/utils/listQueueFrom";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
} from "@features/compensation/application/compensationRoutes";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import { getAssignmentDisplayStatus } from "@features/compensation/presentation/utils/getAssignmentDisplayStatus";
import { getTodayString } from "@shared/utils/dateUtils";
import { useSettlements } from "../../application/hooks";
import type { DriverSettlement, OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentStatusBadge } from "../config/operatorPaymentStatusConfig";
import { SettlementStatusBadge } from "../config/settlementStatusConfig";
import { OperatorAssignmentHistory } from "./OperatorAssignmentHistory";
import { OperatorTariffTimeline } from "./OperatorTariffTimeline";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  formatOperatorHeaderContext,
  formatOperatorSalaryLabel,
  formatOperatorCurrentTariffLabel,
  formatOperatorTariffLabel,
  operatorPanelSubtitle,
  resolveOperatorDisplayStatus,
} from "../utils/operatorPaymentDisplay";
import type { OperatorNextPayLabel } from "../utils/operatorPaySchedule";
import { formatDayShort, formatPeriodShort } from "../utils/payRunFormat";
import { settlementDetailPath } from "../../application/settlementsRoutes";

const copy = settlementsCopy.operatorsList.panel;
const listCopy = settlementsCopy.operatorsList;

type StepState = "ok" | "todo" | "warn";
type PanelTab = "resumen" | "tarifas" | "pagos";

function StepGlyph({ state, index }: { state: StepState; index: number }) {
  if (state === "ok") {
    return (
      <div
        className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-success text-success-foreground"
        aria-hidden
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </div>
    );
  }
  return (
    <div
      className={cn(
        "mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
        state === "todo"
          ? "bg-destructive text-destructive-foreground"
          : "bg-warning text-warning-foreground",
      )}
      aria-hidden
      data-testid={
        state === "warn" ? `operators-step-glyph-warn-${index}` : undefined
      }
    >
      {index}
    </div>
  );
}

function EmployeesLink({
  to,
  state,
  children,
  testId,
}: {
  to: string;
  state?: unknown;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto p-0 text-[13px] underline underline-offset-4"
      asChild
    >
      <Link to={to} state={state} data-testid={testId}>
        {children}
      </Link>
    </Button>
  );
}

function PaymentHowCalculated({
  settlement,
  assignmentEffectiveFrom,
  onViewAssignment,
}: {
  settlement: DriverSettlement;
  /** R2F3-3: `effective_from` real de la asignación; omitir fila si falta. */
  assignmentEffectiveFrom: string | null;
  onViewAssignment?: () => void;
}) {
  const tpl = settlement.templateSnapshot;
  const tariffLabel =
    tpl?.templateName != null
      ? tpl.version != null
        ? listCopy.tariffVersion(tpl.templateName, tpl.version)
        : tpl.templateName
      : "—";
  const tripsCount = settlement.tripsCount;
  const tripsLabel =
    typeof tripsCount === "number" && tripsCount > 0
      ? copy.paymentsTripsLine(tripsCount, formatMxCurrency(settlement.totalTripsCommission))
      : copy.paymentsTripsGeneric;
  const paidLabel = settlement.disbursedAt
    ? [
        formatDayShort(settlement.disbursedAt.slice(0, 10)),
        settlement.disbursedByName,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <div
      className="space-y-3 rounded-md border border-border bg-card p-3"
      data-testid={`operators-payment-how-${settlement.id}`}
    >
      {/* F3-P1-2: una columna en panel/sheet angosto; grid solo con espacio. */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(200px,260px)]">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {copy.paymentsHowTitle}
          </p>
          <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
            <span className="min-w-0">{copy.stepSalary}</span>
            <span className="shrink-0 font-mono tabular-nums">
              {formatMxCurrency(settlement.totalBaseSalary)}
            </span>
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
            <span className="min-w-0">{tripsLabel}</span>
            <span className="shrink-0 font-mono tabular-nums">
              {formatMxCurrency(settlement.totalTripsCommission)}
            </span>
          </div>
          {settlement.totalAdvancesDeducted > 0 ? (
            <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
              <span className="min-w-0">Descuento de anticipo</span>
              <span className="shrink-0 font-mono tabular-nums text-destructive">
                −{formatMxCurrency(settlement.totalAdvancesDeducted)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t-2 border-foreground py-1.5 text-[13px] font-semibold">
            <span>{copy.paymentsTotalPaid}</span>
            <span className="shrink-0 font-mono tabular-nums">
              {formatMxCurrency(settlement.netAmount)}
            </span>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Tarifa</dt>
          <dd className="min-w-0 break-words">{tariffLabel}</dd>
          {assignmentEffectiveFrom ? (
            <>
              <dt className="text-muted-foreground">Asignación</dt>
              <dd className="min-w-0">
                {copy.paymentsAssignmentFrom(formatDayShort(assignmentEffectiveFrom))}
                {onViewAssignment ? (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="underline underline-offset-4"
                      data-testid={`operators-payment-assignment-view-${settlement.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onViewAssignment();
                      }}
                    >
                      {copy.paymentsAssignmentView}
                    </button>
                  </>
                ) : null}
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">{copy.paymentsCalculated}</dt>
          <dd>
            {formatDayShort(
              (settlement.approvedAt ?? settlement.submittedAt ?? settlement.periodEnd).slice(
                0,
                10,
              ),
            )}
          </dd>
          <dt className="text-muted-foreground">{copy.paymentsPaid}</dt>
          <dd className="min-w-0 break-words">
            {paidLabel ?? (
              <SettlementStatusBadge status={settlement.status} size="sm" />
            )}
          </dd>
        </dl>
      </div>
      <p className="text-xs text-muted-foreground">{copy.paymentsHowHint}</p>
    </div>
  );
}

const PAYMENTS_TABLE_COLUMNS: EntityListColumnDef<DriverSettlement>[] = [
  {
    id: "folio",
    header: copy.paymentsColFolio,
    kind: "code",
    accessor: (row) => row.settlementNumber,
  },
  {
    id: "period",
    header: copy.paymentsColPeriod,
    kind: "meta",
    accessor: (row) => formatPeriodShort(row.periodStart, row.periodEnd),
  },
  {
    id: "tariff",
    header: copy.paymentsColTariff,
    kind: "text",
    className: "max-w-[14rem] whitespace-normal",
    accessor: (row) => {
      const tpl = row.templateSnapshot;
      if (tpl?.templateName == null) return null;
      return tpl.version != null
        ? listCopy.tariffVersion(tpl.templateName, tpl.version)
        : tpl.templateName;
    },
  },
  {
    id: "amount",
    header: copy.paymentsColAmount,
    kind: "money",
    accessor: (row) => row.netAmount,
  },
  {
    id: "status",
    header: copy.paymentsColStatus,
    kind: "status",
    accessor: (row) => <SettlementStatusBadge status={row.status} size="sm" />,
  },
];

interface OperatorPaymentReadinessPanelProps {
  operator: OperatorPaymentReadiness | null;
  canAssign: boolean;
  onAssignTariff: (employeeId: string) => void;
  onManageScheduled?: (employeeId: string) => void;
  /** «Próximo pago» del corte, el mismo dato que la tabla; `null` = no se sabe. */
  nextPay?: OperatorNextPayLabel | null;
  nextPayLoading?: boolean;
  /** El rol captura CLABE (Administrador o Contador). */
  canEditBankData?: boolean;
  /** Sheet overlay (F3-P1-3) vs aside legacy. */
  variant?: "sheet" | "aside";
}

/**
 * Ficha canónica F3: pestañas Resumen · Tarifas · Pagos (D18 / D22 · Asig-Ficha-*).
 */
export function OperatorPaymentReadinessPanel({
  operator,
  canAssign,
  onAssignTariff,
  onManageScheduled,
  nextPay = null,
  nextPayLoading = false,
  canEditBankData = false,
  variant = "aside",
}: OperatorPaymentReadinessPanelProps) {
  const [tab, setTab] = useState<PanelTab>("resumen");
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const [paymentTariffFilter, setPaymentTariffFilter] = useState("all");
  const [paymentYear, setPaymentYear] = useState(() => new Date().getFullYear());
  const today = getTodayString();
  const queueFrom = useListQueueFromState();
  const assignments = useTemplateAssignments({
    employeeId: operator?.employeeId,
    pageSize: 50,
    enabled: Boolean(operator),
  });
  /** Recientes (Resumen · último pago + badge Pagos all-time). */
  const recentPayments = useSettlements({
    employeeId: operator?.employeeId,
    page: 1,
    pageSize: 5,
    enabled: Boolean(operator),
  });
  /** R2F3-6: listado y tarjeta «En {año}» filtrados por año (no mezclar totales). */
  const yearPayments = useSettlements({
    employeeId: operator?.employeeId,
    page: 1,
    pageSize: 100,
    fromDate: `${paymentYear}-01-01`,
    toDate: `${paymentYear}-12-31`,
    enabled: Boolean(operator),
  });

  const currentAssignment = useMemo(() => {
    const rows = assignments.data?.data ?? [];
    return rows.find((row) => getAssignmentDisplayStatus(row, today) === "current") ?? null;
  }, [assignments.data?.data, today]);

  const assignmentsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of assignments.data?.data ?? []) {
      map.set(row.id, row.effectiveFrom);
    }
    return map;
  }, [assignments.data?.data]);

  if (!operator) {
    return (
      <aside
        className="border-t px-4 py-4 lg:border-t-0 lg:pt-9"
        data-testid="operators-readiness-panel-empty"
      >
        <h2 className="text-base font-semibold">{copy.emptyTitle}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{copy.emptyDescription}</p>
      </aside>
    );
  }

  const tariff = formatOperatorTariffLabel(operator);
  const currentTariff = formatOperatorCurrentTariffLabel(operator);
  const salary = formatOperatorSalaryLabel(operator);
  const employeeHref = `/employees/${operator.employeeId}`;
  const isNotPayable = operator.status === "template_not_payable";
  const isScheduled = operator.status === "template_scheduled";
  const hasNoTariff = operator.status === "no_template" || !operator.template;
  const hasNextChange = operator.nextChange != null;
  const tariffState: StepState =
    hasNoTariff
      ? "todo"
      : operator.status === "dual_template" ||
          operator.status === "version_superseded" ||
          isNotPayable ||
          isScheduled
        ? "warn"
        : "ok";
  const salaryState: StepState = salary.amount ? "ok" : "warn";
  const accountState: StepState = operator.hasClabe ? "ok" : "warn";

  const showPrimaryCta = canAssign && !isNotPayable;
  const primaryLabel = hasNoTariff
    ? operator.lastAssignment
      ? listCopy.reassign
      : listCopy.assignSingle
    : listCopy.changeTariff;
  const tariffsHref = operator.template
    ? compensationTemplateBuildPath(operator.template.id)
    : COMPENSATION_TEMPLATES_PATH;
  const currentTariffHref = operator.template
    ? compensationTemplateFichaPath(operator.template.id)
    : null;
  const isDraftNotPayable =
    isNotPayable && operator.template?.payability === "draft";

  const assignmentCount =
    assignments.data?.pagination?.total ?? assignments.data?.data?.length ?? 0;
  const recentRows = recentPayments.data?.data ?? [];
  const paymentTotal =
    recentPayments.data?.pagination?.total ?? recentRows.length;
  const lastPayment = recentRows[0] ?? null;

  const year = paymentYear;
  const yearPaymentRows = yearPayments.data?.data ?? [];
  const yearPaymentTotal =
    yearPayments.data?.pagination?.total ?? yearPaymentRows.length;
  const yearDistinctTariffs = new Set(
    yearPaymentRows
      .map((row) => row.templateSnapshot?.templateId ?? row.templateSnapshot?.templateName)
      .filter(Boolean),
  ).size;
  const paymentTariffOptions = [
    ...new Set(
      yearPaymentRows
        .map((row) => row.templateSnapshot?.templateName)
        .filter((name): name is string => Boolean(name)),
    ),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const filteredPayments = yearPaymentRows.filter((row) => {
    if (paymentTariffFilter !== "all") {
      if (row.templateSnapshot?.templateName !== paymentTariffFilter) return false;
    }
    return true;
  });
  const filteredTotalAmount = filteredPayments.reduce(
    (sum, row) => sum + row.netAmount,
    0,
  );
  const yearAmountComplete =
    paymentTariffFilter === "all" && yearPaymentTotal <= yearPaymentRows.length;

  const assignedWho = currentAssignment?.assignedByName?.trim()
    ? copy.assignedByShort(currentAssignment.assignedByName.trim())
    : null;

  return (
    <div
      className={cn(
        "space-y-3",
        variant === "sheet" ? "px-6 py-5" : "border-t px-4 py-4 lg:border-t-0 lg:pt-6",
      )}
      data-testid="operators-readiness-panel"
      data-variant={variant}
    >
      {/* R2F3-5: dejar hueco al ✕ absoluto del Sheet (`right-4 top-4`). */}
      <div
        className={cn(
          "flex flex-wrap items-start justify-between gap-2",
          variant === "sheet" && "pr-8",
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold leading-6">{operator.fullName}</h2>
            <OperatorPaymentStatusBadge
              status={resolveOperatorDisplayStatus(operator)}
              size="sm"
            />
          </div>
          <p
            className="mt-0.5 text-[13px] text-muted-foreground"
            data-testid="operators-panel-header-context"
          >
            {formatOperatorHeaderContext(operator)}
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {operatorPanelSubtitle(operator)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" data-testid="operators-panel-employees">
            <Link to={employeeHref}>{listCopy.viewInEmployees}</Link>
          </Button>
          {showPrimaryCta ? (
            <Button
              type="button"
              size="sm"
              data-testid="operators-panel-assign"
              onClick={() => onAssignTariff(operator.employeeId)}
            >
              {primaryLabel}
            </Button>
          ) : null}
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as PanelTab)}
        data-testid="operators-panel-tabs"
      >
        <TabsList aria-label={copy.tabsAriaLabel} className="w-full justify-start">
          <TabsTrigger value="resumen">{copy.tabResumen}</TabsTrigger>
          <TabsTrigger value="tarifas" className="gap-1.5">
            {copy.tabTarifas}
            <TabCount count={assignmentCount} />
          </TabsTrigger>
          <TabsTrigger value="pagos" className="gap-1.5">
            {copy.tabPagos}
            {tab === "pagos" || paymentTotal > 0 ? <TabCount count={paymentTotal} /> : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="space-y-3" data-testid="operators-panel-tab-resumen">
          <div className="grid gap-3 sm:grid-cols-2">
            <section
              className="space-y-1.5 rounded-md border border-border p-3"
              data-testid="operators-panel-current-tariff"
              aria-label={copy.currentTariff}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {copy.currentTariff}
              </p>
              <p
                className={cn("text-sm font-semibold", currentTariff.muted && "text-muted-foreground")}
                data-testid="operators-panel-current-tariff-name"
              >
                {hasNoTariff ? copy.noTariffAssigned : currentTariff.title}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {[currentTariff.subtitle, assignedWho].filter(Boolean).join(" · ")}
              </p>
              <div className="flex flex-wrap gap-3 pt-1 text-[13px]">
                {currentTariffHref && !hasNoTariff && !isScheduled ? (
                  <Button asChild variant="link" size="sm" className="h-auto p-0" data-testid="operators-panel-open-tariff">
                    <Link to={currentTariffHref}>{copy.viewTariff}</Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => setTab("tarifas")}
                >
                  {copy.viewHistory}
                </Button>
              </div>
            </section>

            <section
              className={cn(
                "space-y-1.5 rounded-md border p-3",
                hasNextChange ? "border-dashed border-border" : "border-border border-dashed",
              )}
              data-testid="operators-panel-next-change"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {copy.nextChange}
              </p>
              {operator.nextChange ? (
                <>
                  <p className="text-sm font-semibold">
                    {listCopy.tariffVersion(
                      operator.nextChange.templateName,
                      operator.nextChange.templateVersion,
                    )}
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {listCopy.tariffFrom(formatDayShort(operator.nextChange.effectiveFrom))}
                  </p>
                  {canAssign && onManageScheduled ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      data-testid="operators-panel-manage-scheduled"
                      onClick={() => onManageScheduled(operator.employeeId)}
                    >
                      {copy.nextChangeManage}
                    </Button>
                  ) : null}
                </>
              ) : (
                <p className="text-[13px] text-muted-foreground">—</p>
              )}
            </section>
          </div>

          <section className="space-y-3 rounded-md border border-border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {copy.readyChecklistTitle}
            </p>
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-[28px_1fr] gap-3">
                <StepGlyph state={tariffState} index={1} />
                <div>
                  <div className="text-sm font-semibold">{copy.stepTariff}</div>
                  <div className="mt-0.5 text-[13px] text-muted-foreground">
                    {tariff.muted ? copy.stepTariffEmpty : tariff.title}
                    {tariff.subtitle ? ` · ${tariff.subtitle}` : ""}
                  </div>
                  {isDraftNotPayable ? (
                    <p className="mt-1 text-[13px] text-muted-foreground" data-testid="operators-panel-draft-hint">
                      {copy.stepTariffDraftHint}
                    </p>
                  ) : null}
                  {isNotPayable ? (
                    <Button asChild size="sm" className="mt-2" data-testid="operators-panel-go-tariffs">
                      <Link to={tariffsHref}>{copy.goToTariffs}</Link>
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-[28px_1fr] gap-3">
                <StepGlyph state={salaryState} index={2} />
                <div>
                  <div className="text-sm font-semibold">{copy.stepSalary}</div>
                  <div className="mt-0.5 text-[13px] text-muted-foreground" data-testid="operators-panel-rhythm">
                    {salary.amount ? (
                      <>
                        {salary.amount}
                        {salary.period ? ` ${salary.period}` : ""}
                        {" · "}
                        <EmployeesLink to={employeeHref} testId="operators-panel-salary-link">
                          {copy.stepSalaryEdit}
                        </EmployeesLink>
                      </>
                    ) : (
                      <>
                        {copy.stepSalaryEmpty}{" "}
                        <EmployeesLink to={employeeHref} testId="operators-panel-salary-link">
                          {copy.stepSalaryEdit}
                        </EmployeesLink>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-[28px_1fr] gap-3">
                <StepGlyph state={accountState} index={3} />
                <div>
                  <div className="text-sm font-semibold">{copy.stepAccount}</div>
                  <div className="mt-0.5 text-[13px] text-muted-foreground">
                    {operator.hasClabe ? (
                      copy.stepAccountOk
                    ) : canEditBankData ? (
                      <>
                        {copy.stepAccountMissing}{" "}
                        <EmployeesLink
                          to={`${employeeHref}/edit`}
                          state={{ ...queueFrom, fromLabel: listCopy.title }}
                          testId="operators-panel-clabe-link"
                        >
                          {copy.stepAccountEdit}
                        </EmployeesLink>
                      </>
                    ) : (
                      copy.stepAccountMissingReadOnly
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-border p-3">
              <div className="text-xs text-muted-foreground">{copy.nextPayLabel}</div>
              {nextPayLoading ? (
                <Skeleton className="mt-1 h-4 w-24" data-testid="operators-panel-next-pay-loading" />
              ) : (
                <div
                  className={cn(
                    "mt-1 text-sm",
                    nextPay && !nextPay.muted ? "font-semibold" : "text-muted-foreground",
                  )}
                  data-testid="operators-panel-next-pay"
                >
                  {nextPay?.text ?? "—"}
                </div>
              )}
            </div>
            <div className="rounded-md border border-border p-3">
              <div className="text-xs text-muted-foreground">{copy.lastPayLabel}</div>
              {lastPayment ? (
                <>
                  <div className="mt-1 font-mono text-sm font-semibold">
                    {formatMxCurrency(lastPayment.netAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDayShort(lastPayment.periodEnd)} ·{" "}
                    <Link
                      to={settlementDetailPath(lastPayment.id)}
                      className="underline underline-offset-4"
                    >
                      ver
                    </Link>
                  </div>
                </>
              ) : (
                <div className="mt-1 text-sm text-muted-foreground">—</div>
              )}
            </div>
            <div
              className="rounded-md border border-border p-3"
              data-testid="operators-panel-year-payments"
            >
              <div className="text-xs text-muted-foreground">{copy.yearPayLabel(year)}</div>
              <div className="mt-1 text-sm font-semibold">
                <span className="font-mono">{yearPaymentTotal}</span>{" "}
                {copy.yearPayCount(yearPaymentTotal).replace(/^\d+\s/, "")}
              </div>
              <div className="text-xs text-muted-foreground">
                {/* TB3-P3-2: no mezclar saldo de anticipos bajo «N pagos». */}
                {yearDistinctTariffs > 0
                  ? copy.yearPayTariffs(yearDistinctTariffs)
                  : null}
              </div>
            </div>
          </div>

          {operator.status === "no_template" ? (
            <Alert variant="info" data-testid="operators-assign-info">
              <AlertTitle>{copy.assignInfoTitle}</AlertTitle>
              <AlertDescription>{copy.assignInfoDescription}</AlertDescription>
            </Alert>
          ) : null}
        </TabsContent>

        <TabsContent value="tarifas" className="space-y-4" data-testid="operators-panel-tab-tarifas">
          <OperatorTariffTimeline employeeId={operator.employeeId} />
          <OperatorAssignmentHistory
            employeeId={operator.employeeId}
            onManageScheduled={
              canAssign && onManageScheduled
                ? () => onManageScheduled(operator.employeeId)
                : undefined
            }
          />
        </TabsContent>

        <TabsContent value="pagos" className="space-y-3" data-testid="operators-panel-tab-pagos">
          {yearPayments.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : yearPaymentTotal === 0 && paymentTariffFilter === "all" ? (
            <div className="rounded-md border border-dashed border-border p-4">
              <p className="text-sm font-medium">{copy.paymentsEmptyTitle}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {copy.paymentsEmptyDescription}
              </p>
            </div>
          ) : (
            <>
              <div
                className="flex flex-wrap items-center gap-2"
                data-testid="operators-payments-toolbar"
              >
                <select
                  className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={paymentTariffFilter}
                  aria-label={copy.paymentsFilterTariffAll}
                  onChange={(event) => setPaymentTariffFilter(event.target.value)}
                >
                  <option value="all">{copy.paymentsFilterTariffAll}</option>
                  {paymentTariffOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  className="flex h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={String(paymentYear)}
                  aria-label={copy.paymentsFilterYear(paymentYear)}
                  onChange={(event) => setPaymentYear(Number(event.target.value))}
                >
                  {[year, year - 1, year - 2].map((y) => (
                    <option key={y} value={y}>
                      {copy.paymentsFilterYear(y)}
                    </option>
                  ))}
                </select>
                <span className="ml-auto text-[13px] text-muted-foreground">
                  {paymentTariffFilter === "all"
                    ? yearAmountComplete
                      ? copy.paymentsSummary(
                          yearPaymentTotal,
                          formatMxCurrency(filteredTotalAmount),
                        )
                      : copy.paymentsSummaryPartial(
                          filteredPayments.length,
                          yearPaymentTotal,
                          formatMxCurrency(filteredTotalAmount),
                        )
                    : copy.paymentsSummary(
                        filteredPayments.length,
                        formatMxCurrency(filteredTotalAmount),
                      )}
                </span>
              </div>
              {filteredPayments.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-4">
                  <p className="text-sm font-medium">{copy.paymentsEmptyTitle}</p>
                </div>
              ) : (
                <EntityListTable
                  columns={PAYMENTS_TABLE_COLUMNS}
                  rows={filteredPayments}
                  getRowId={(row) => row.id}
                  density="compact"
                  aria-label={copy.tabPagos}
                  onRowActivate={(row) =>
                    setExpandedPaymentId((prev) => (prev === row.id ? null : row.id))
                  }
                  getRowClassName={(row) =>
                    expandedPaymentId === row.id ? "bg-primary-50" : undefined
                  }
                  getRowProps={(row) => ({
                    "data-testid": `operators-payment-row-${row.id}`,
                    "aria-expanded": expandedPaymentId === row.id,
                  })}
                  renderAfterRow={(row) =>
                    expandedPaymentId === row.id ? (
                      <TableRow
                        className="bg-primary-50/60 hover:bg-primary-50/60"
                        data-testid={`operators-payment-expand-${row.id}`}
                      >
                        <TableCell colSpan={PAYMENTS_TABLE_COLUMNS.length} className="p-3">
                          <PaymentHowCalculated
                            settlement={row}
                            assignmentEffectiveFrom={
                              row.templateSnapshot?.assignmentId
                                ? (assignmentsById.get(row.templateSnapshot.assignmentId) ??
                                  null)
                                : null
                            }
                            onViewAssignment={
                              row.templateSnapshot?.assignmentId
                                ? () => setTab("tarifas")
                                : undefined
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ) : null
                  }
                />
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
