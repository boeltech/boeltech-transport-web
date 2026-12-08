import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { cn } from "@shared/lib/utils/cn";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
  compensationTemplateFichaPath,
} from "@features/compensation/application/compensationRoutes";
import type { OperatorPaymentReadiness } from "../../domain/entities";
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

const copy = settlementsCopy.operatorsList.panel;
const listCopy = settlementsCopy.operatorsList;

type StepState = "ok" | "todo" | "warn";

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

/** V-M6: wayfinding a Empleados como link DS (no texto bold suelto). */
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

interface OperatorPaymentReadinessPanelProps {
  operator: OperatorPaymentReadiness | null;
  canAssign: boolean;
  onAssignTariff: (employeeId: string) => void;
}

/**
 * Ficha canónica de tarifa del operador (D18 / D22 · CA-U1…U5).
 * Above-the-fold: vigente, ritmo, «Se puede cambiar desde», CTA.
 */
export function OperatorPaymentReadinessPanel({
  operator,
  canAssign,
  onAssignTariff,
}: OperatorPaymentReadinessPanelProps) {
  const changeHint = useOperatorChangeFromHint(operator?.employeeId, {
    enabled: Boolean(operator),
    preferredTemplateId: operator?.template?.id,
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

  return (
    <aside
      className="space-y-4 border-t px-4 py-4 lg:border-t-0 lg:pt-9"
      data-testid="operators-readiness-panel"
    >
      <div>
        <h2 className="text-base font-semibold leading-6">{operator.fullName}</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {operatorPanelSubtitle(operator)}
        </p>
      </div>

      {/* CA-U1 / CA-U3 / CA-U5 — above the fold */}
      <section
        className="space-y-2 rounded-md border border-border p-3"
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
        <p className="text-[13px] text-muted-foreground" data-testid="operators-panel-rhythm">
          {copy.rhythmLabel}:{" "}
          {salary.period ? copy.rhythmValue(salary.period) : copy.rhythmMissing}
        </p>
        {changeHint.isLoading ? (
          <Skeleton className="h-4 w-48" data-testid="operators-panel-change-from-loading" />
        ) : changeHint.suggestedFrom ? (
          <p
            className="text-[13px] font-medium"
            data-testid="operators-panel-change-from"
            title={copy.canChangeFromHint}
          >
            {copy.canChangeFrom(formatPayDay(changeHint.suggestedFrom))}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {isDraftNotPayable ? (
            <p
              className="w-full text-[13px] text-muted-foreground"
              data-testid="operators-panel-draft-hint"
            >
              {copy.stepTariffDraftHint}
            </p>
          ) : null}
          {isNotPayable ? (
            <Button asChild size="sm" data-testid="operators-panel-go-tariffs">
              <Link to={tariffsHref}>{copy.goToTariffs}</Link>
            </Button>
          ) : null}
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
          {currentTariffHref && !hasNoTariff ? (
            <Button asChild variant="outline" size="sm" data-testid="operators-panel-open-tariff">
              <Link to={currentTariffHref}>{listCopy.openCurrentTariff}</Link>
            </Button>
          ) : null}
          <Button asChild variant="ghost" size="sm" data-testid="operators-panel-employees">
            <Link to={employeeHref}>{listCopy.viewInEmployees}</Link>
          </Button>
        </div>
      </section>

      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-[28px_1fr] gap-3">
          <StepGlyph state={tariffState} index={1} />
          <div>
            <div className="text-sm font-semibold">{copy.stepTariff}</div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              {tariff.muted ? copy.stepTariffEmpty : tariff.title}
              {tariff.subtitle ? ` · ${tariff.subtitle}` : ""}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[28px_1fr] gap-3">
          <StepGlyph state={salaryState} index={2} />
          <div>
            <div className="text-sm font-semibold">{copy.stepSalary}</div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              {salary.amount ? (
                <>
                  {salary.amount}
                  {salary.period ? ` ${salary.period}` : ""}
                  {" · "}
                  <EmployeesLink
                    to={employeeHref}
                    testId="operators-panel-salary-link"
                  >
                    {copy.stepSalaryEdit}
                  </EmployeesLink>
                </>
              ) : (
                <>
                  {copy.stepSalaryEmpty}{" "}
                  <EmployeesLink
                    to={employeeHref}
                    testId="operators-panel-salary-link"
                  >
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
                  <EmployeesLink
                    to={employeeHref}
                    testId="operators-panel-clabe-link"
                  >
                    {copy.stepAccountEdit}
                  </EmployeesLink>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <OperatorTariffTimeline employeeId={operator.employeeId} />
      <OperatorAssignmentHistory employeeId={operator.employeeId} />

      {showAdvances ? (
        <p
          className="text-[13px] text-muted-foreground"
          data-testid="operators-panel-advances"
        >
          {listCopy.columns.advances}:{" "}
          <span className="font-mono tabular-nums">{advances}</span>
        </p>
      ) : null}

      {operator.status === "no_template" ? (
        <Alert variant="info" data-testid="operators-assign-info">
          <AlertTitle>{copy.assignInfoTitle}</AlertTitle>
          <AlertDescription>{copy.assignInfoDescription}</AlertDescription>
        </Alert>
      ) : null}
    </aside>
  );
}
