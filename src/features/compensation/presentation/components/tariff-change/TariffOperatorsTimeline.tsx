import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateAssignments } from "../../../application/hooks";
import { tariffCopy } from "../../copy/tariffCopy";
import { formatTariffDay, shiftTariffDay } from "../../utils/tariffDates";
import { TariffTimelineBar } from "./TariffTimelineBar";

const copy = tariffCopy.detail.timeline;

/** Cuántos operadores se dibujan en la ficha; el resto se ve en la tabla de abajo. */
export const TARIFF_TIMELINE_MAX_OPERATORS = 5;

export interface TariffTimelineOperator {
  readonly employeeId: string;
  readonly fullName: string | null;
}

/**
 * Línea de tiempo por operador en la ficha de la tarifa (VP-8, CV-8): de 8 semanas atrás a
 * 4 hacia adelante, con todas sus tarifas, no solo esta.
 */
export function TariffOperatorsTimeline({
  operators,
  templateId,
}: {
  operators: readonly TariffTimelineOperator[];
  templateId: string;
}) {
  if (operators.length === 0) return null;
  const shown = operators.slice(0, TARIFF_TIMELINE_MAX_OPERATORS);
  const rest = operators.length - shown.length;
  return (
    <div className="mb-4 space-y-3" data-testid="tariff-operators-timeline">
      <p className="text-sm font-medium">{copy.title}</p>
      <ul className="space-y-3">
        {shown.map((operator) => (
          <li key={operator.employeeId} className="space-y-1">
            <p className="text-sm">{operator.fullName ?? copy.unnamed}</p>
            <OperatorTimeline employeeId={operator.employeeId} templateId={templateId} />
          </li>
        ))}
      </ul>
      {rest > 0 ? <p className="text-xs text-muted-foreground">{copy.more(rest)}</p> : null}
    </div>
  );
}

function OperatorTimeline({ employeeId, templateId }: { employeeId: string; templateId: string }) {
  const today = getTodayString();
  const rangeStart = shiftTariffDay(today, -56);
  const rangeEnd = shiftTariffDay(today, 27);
  const assignments = useTemplateAssignments({ employeeId, pageSize: 20 });
  if (assignments.isLoading || assignments.isError) return null;
  const items = (assignments.data?.data ?? [])
    .filter((assignment) => assignment.isActive)
    .map((assignment) => ({
      key: assignment.id,
      label: `${assignment.templateName ?? copy.unnamedTariff} · ${
        assignment.effectiveTo
          ? copy.until(formatTariffDay(assignment.effectiveTo))
          : copy.from(formatTariffDay(assignment.effectiveFrom))
      }`,
      from: assignment.effectiveFrom,
      to: assignment.effectiveTo ?? null,
      emphasis: assignment.templateId === templateId,
    }));
  return (
    <TariffTimelineBar items={items} rangeStart={rangeStart} rangeEnd={rangeEnd} emptyLabel={copy.empty} />
  );
}
