import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger, TabCount } from "@shared/ui/tabs";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
} from "@features/compensation/application/compensationRoutes";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import { useSettlements } from "../../application/hooks";
import type { DriverSettlement, OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentStatusBadge } from "../config/operatorPaymentStatusConfig";
import { OperatorAssignmentHistory } from "./OperatorAssignmentHistory";
import { OperatorTariffTimeline } from "./OperatorTariffTimeline";
import { useOperatorChangeFromHint } from "../hooks/useOperatorChangeFromHint";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  formatOperatorAdvancesLabel,
  formatOperatorSalaryLabel,
  formatOperatorTariffLabel,
  operatorPanelSubtitle,
} from "../utils/operatorPaymentDisplay";
import { formatPayDay } from "../utils/payRunFormat";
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
  children,
  testId,
}: {
  to: string;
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
      <Link to={to} data-testid={testId}>
        {children}
      </Link>
    </Button>
  );
}

function PaymentHowCalculated({ settlement }: { settlement: DriverSettlement }) {
  const tpl = settlement.templateSnapshot;
  const tariffLabel =
    tpl?.templateName != null
      ? tpl.version != null
        ? listCopy.tariffVersion(tpl.templateName, tpl.version)
        : tpl.templateName
      : "—";

  return (
    <div
      className="space-y-3 rounded-md border border-border bg-card p-3"
      data-testid={`operators-payment-how-${settlement.id}`}
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {copy.paymentsHowTitle}
          </p>
          <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
            <span>{copy.stepSalary}</span>
            <span className="font-mono tabular-nums">
              {formatMxCurrency(settlement.totalBaseSalary)}
            </span>
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
            <span>Viajes / comisión</span>
            <span className="font-mono tabular-nums">
              {formatMxCurrency(settlement.totalTripsCommission)}
            </span>
          </div>
          {settlement.totalAdvancesDeducted > 0 ? (
            <div className="flex justify-between gap-3 border-b border-border py-1.5 text-[13px]">
              <span>Descuento de anticipo</span>
              <span className="font-mono tabular-nums text-destructive">
                −{formatMxCurrency(settlement.totalAdvancesDeducted)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t-2 border-foreground py-1.5 text-[13px] font-semibold">
            <span>Total</span>
            <span className="font-mono tabular-nums">
              {formatMxCurrency(settlement.netAmount)}
            </span>
          </div>
        </div>
        <dl className="grid grid-cols-[88px_1fr] gap-x-2 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Tarifa</dt>
          <dd>{tariffLabel}</dd>
          <dt className="text-muted-foreground">Periodo</dt>
          <dd>
            {formatPayDay(settlement.periodStart)} – {formatPayDay(settlement.periodEnd)}
          </dd>
          <dt className="text-muted-foreground">Pagado</dt>
          <dd>
            {settlement.disbursedAt
              ? formatPayDay(settlement.disbursedAt.slice(0, 10))
              : settlement.status}
          </dd>
        </dl>
      </div>
      <p className="text-xs text-muted-foreground">{copy.paymentsHowHint}</p>
    </div>
  );
}

interface OperatorPaymentReadinessPanelProps {
  operator: OperatorPaymentReadiness | null;
  canAssign: boolean;
  onAssignTariff: (employeeId: string) => void;
  onManageScheduled?: (employeeId: string) => void;
}

/**
 * Ficha canónica F3: pestañas Resumen · Tarifas · Pagos (D18 / D22 · Asig-Ficha-*).
 */
export function OperatorPaymentReadinessPanel({
  operator,
  canAssign,
  onAssignTariff,
  onManageScheduled,
}: OperatorPaymentReadinessPanelProps) {
  const [tab, setTab] = useState<PanelTab>("resumen");
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const changeHint = useOperatorChangeFromHint(operator?.employeeId, {
    enabled: Boolean(operator),
    preferredTemplateId: operator?.template?.id,
  });
  const assignments = useTemplateAssignments({
    employeeId: operator?.employeeId,
    pageSize: 50,
    enabled: Boolean(operator),
  });
  const payments = useSettlements({
    employeeId: operator?.employeeId,
    page: 1,
    pageSize: tab === "pagos" ? 25 : 5,
    enabled: Boolean(operator),
  });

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
  const salary = formatOperatorSalaryLabel(operator);
  const advances = formatOperatorAdvancesLabel(operator);
  const showAdvances = advances !== listCopy.advancesNone;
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
  const primaryLabel = hasNoTariff ? listCopy.assignSingle : listCopy.changeTariff;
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
  const paymentRows = payments.data?.data ?? [];
  const paymentTotal = payments.data?.pagination?.total ?? paymentRows.length;
  const lastPayment = paymentRows[0] ?? null;
  const badgeStatus =
    hasNextChange && operator.status !== "template_scheduled"
      ? ("template_scheduled" as const)
      : operator.status;

  return (
    <aside
      className="space-y-3 border-t px-4 py-4 lg:border-t-0 lg:pt-6"
      data-testid="operators-readiness-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold leading-6">{operator.fullName}</h2>
            <OperatorPaymentStatusBadge status={badgeStatus} size="sm" />
          </div>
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
                className={cn("text-sm font-semibold", tariff.muted && "text-muted-foreground")}
                data-testid="operators-panel-current-tariff-name"
              >
                {hasNoTariff ? copy.noTariffAssigned : tariff.title}
              </p>
              {tariff.subtitle ? (
                <p className="text-[13px] text-muted-foreground">{tariff.subtitle}</p>
              ) : null}
              <div className="flex flex-wrap gap-3 pt-1 text-[13px]">
                {currentTariffHref && !hasNoTariff ? (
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
                    {listCopy.tariffFrom(formatPayDay(operator.nextChange.effectiveFrom))}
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
                    ) : (
                      <>
                        {copy.stepAccountMissing}{" "}
                        <EmployeesLink to={employeeHref} testId="operators-panel-clabe-link">
                          {copy.stepAccountEdit}
                        </EmployeesLink>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-border p-3">
              <div className="text-xs text-muted-foreground">{copy.nextPayLabel}</div>
              {changeHint.isLoading ? (
                <Skeleton className="mt-1 h-4 w-24" data-testid="operators-panel-change-from-loading" />
              ) : changeHint.suggestedFrom ? (
                <div className="mt-1 text-sm font-semibold" data-testid="operators-panel-change-from">
                  {formatPayDay(changeHint.suggestedFrom)}
                </div>
              ) : (
                <div className="mt-1 text-sm text-muted-foreground">—</div>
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
                    {formatPayDay(lastPayment.periodEnd)} ·{" "}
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
            {showAdvances ? (
              <div className="rounded-md border border-border p-3" data-testid="operators-panel-advances">
                <div className="text-xs text-muted-foreground">{listCopy.columns.advances}</div>
                <div className="mt-1 font-mono text-sm font-semibold">{advances}</div>
              </div>
            ) : null}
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
          {payments.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : paymentRows.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-4">
              <p className="text-sm font-medium">{copy.paymentsEmptyTitle}</p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                {copy.paymentsEmptyDescription}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {paymentRows.map((row) => {
                const expanded = expandedPaymentId === row.id;
                const tpl = row.templateSnapshot;
                const tariffUsed =
                  tpl?.templateName != null
                    ? tpl.version != null
                      ? listCopy.tariffVersion(tpl.templateName, tpl.version)
                      : tpl.templateName
                    : "—";
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/40",
                        expanded && "bg-primary-50",
                      )}
                      data-testid={`operators-payment-row-${row.id}`}
                      onClick={() =>
                        setExpandedPaymentId((prev) => (prev === row.id ? null : row.id))
                      }
                    >
                      <span className="font-mono text-[13px]">{row.settlementNumber}</span>
                      <span className="text-muted-foreground">
                        {formatPayDay(row.periodStart)} – {formatPayDay(row.periodEnd)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {tariffUsed}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatMxCurrency(row.netAmount)}
                      </span>
                    </button>
                    {expanded ? (
                      <div className="border-t border-border bg-primary-50/60 px-3 py-3">
                        <PaymentHowCalculated settlement={row} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </aside>
  );
}
