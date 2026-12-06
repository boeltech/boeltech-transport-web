import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import { TariffTimelineBar } from "@features/compensation/presentation/components/tariff-change/TariffTimelineBar";
import { shiftTariffDay } from "@features/compensation/presentation/utils/tariffDates";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatPayDay } from "../utils/payRunFormat";

const copy = settlementsCopy.operatorsList.panel;

/** Línea de tiempo de tarifas del operador en Operadores (addendum ADR-0085 F8, D15). */
export function OperatorTariffTimeline({ employeeId }: { employeeId: string }) {
  const today = getTodayString();
  const rangeStart = shiftTariffDay(today, -56);
  const rangeEnd = shiftTariffDay(today, 27);
  const assignments = useTemplateAssignments({ employeeId, pageSize: 20 });
  if (assignments.isLoading || assignments.isError) return null;
  const items = (assignments.data?.data ?? [])
    .filter((assignment) => assignment.isActive)
    .map((assignment) => ({
      key: assignment.id,
      label: `${assignment.templateName ?? settlementsCopy.operatorsList.columns.tariff} · ${
        assignment.effectiveTo
          ? copy.timelineUntil(formatPayDay(assignment.effectiveTo))
          : copy.timelineFrom(formatPayDay(assignment.effectiveFrom))
      }`,
      from: assignment.effectiveFrom,
      to: assignment.effectiveTo ?? null,
      emphasis: !assignment.effectiveTo || assignment.effectiveTo >= today,
    }));
  return (
    <section className="space-y-2" aria-label={copy.timelineTitle} data-testid="operators-panel-timeline">
      <p className="text-sm font-semibold">{copy.timelineTitle}</p>
      <TariffTimelineBar items={items} rangeStart={rangeStart} rangeEnd={rangeEnd} emptyLabel={copy.timelineEmpty} />
    </section>
  );
}
