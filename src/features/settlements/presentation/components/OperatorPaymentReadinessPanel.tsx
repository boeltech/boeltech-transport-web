import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import {
  COMPENSATION_TEMPLATES_PATH,
  compensationTemplateBuildPath,
} from "@features/compensation/application/compensationRoutes";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorTariffTimeline } from "./OperatorTariffTimeline";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  formatOperatorAdvancesLabel,
  formatOperatorSalaryLabel,
  formatOperatorTariffLabel,
  operatorPanelSubtitle,
} from "../utils/operatorPaymentDisplay";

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
 * Inspector de readiness (sin card anidada dentro del T1).
 * Cabecera alineada al body de la tabla en lg (`pt-9` ≈ thead h-9).
 */
export function OperatorPaymentReadinessPanel({
  operator,
  canAssign,
  onAssignTariff,
}: OperatorPaymentReadinessPanelProps) {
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
  const tariffState: StepState =
    operator.status === "no_template"
      ? "todo"
      : operator.status === "dual_template" ||
          operator.status === "version_superseded" ||
          isNotPayable ||
          isScheduled
        ? "warn"
        : "ok";
  const salaryState: StepState = salary.amount ? "ok" : "warn";
  /** Sin CLABE = warn (mismo tono que badge); destructive solo sin tarifa / bloqueo. */
  const accountState: StepState = operator.hasClabe ? "ok" : "warn";
  /** Prohibido CTA «Asignar tarifa» cuando ya hay asignación no pagable / programada. */
  const showAssignCta =
    canAssign &&
    tariffState !== "ok" &&
    !isNotPayable &&
    !isScheduled;
  const tariffsHref = operator.template
    ? compensationTemplateBuildPath(operator.template.id)
    : COMPENSATION_TEMPLATES_PATH;
  const isDraftNotPayable =
    isNotPayable && operator.template?.payability === "draft";

  return (
    <aside
      className="space-y-3 border-t px-4 py-4 lg:border-t-0 lg:pt-9"
      data-testid="operators-readiness-panel"
    >
      <div>
        <h2 className="text-base font-semibold leading-6">{operator.fullName}</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {operatorPanelSubtitle(operator)}
        </p>
      </div>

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
              <p
                className="mt-1 text-[13px] text-muted-foreground"
                data-testid="operators-panel-draft-hint"
              >
                {copy.stepTariffDraftHint}
              </p>
            ) : null}
            {isNotPayable ? (
              <Button
                asChild
                size="sm"
                className="mt-2"
                data-testid="operators-panel-go-tariffs"
              >
                <Link to={tariffsHref}>{copy.goToTariffs}</Link>
              </Button>
            ) : null}
            {showAssignCta ? (
              <Button
                type="button"
                size="sm"
                className="mt-2"
                data-testid="operators-panel-assign"
                onClick={() => onAssignTariff(operator.employeeId)}
              >
                {settlementsCopy.operatorsList.assignSingle}
              </Button>
            ) : null}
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
