import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import { TariffTimelineBar } from "@features/compensation/presentation/components/tariff-change/TariffTimelineBar";
import { getAssignmentDisplayStatus } from "@features/compensation/presentation/utils/getAssignmentDisplayStatus";
import { shiftTariffDay } from "@features/compensation/presentation/utils/tariffDates";
import { settlementsCopy } from "../copy/settlementsCopy";
import { formatPayDay } from "../utils/payRunFormat";

const copy = settlementsCopy.operatorsList.panel;

/**
 * Línea de tiempo de tarifas del operador (D22 / CA-U2).
 * Incluye vigentes, programadas, concluidas y desactivadas — no solo `isActive`.
 */
export function OperatorTariffTimeline({ employeeId }: { employeeId: string }) {
  const today = getTodayString();
  const rangeStart = shiftTariffDay(today, -56);
  const rangeEnd = shiftTariffDay(today, 27);
  const assignments = useTemplateAssignments({ employeeId, pageSize: 50 });
  if (assignments.isLoading || assignments.isError) return null;
  const rows = assignments.data?.data ?? [];
  const items = rows.map((assignment) => {
    const status = getAssignmentDisplayStatus(assignment, today);
    const statusLabel = copy.historyStatus[status];
    return {
      key: assignment.id,
      label: `${assignment.templateName ?? settlementsCopy.operatorsList.columns.tariff} · ${statusLabel} · ${
        assignment.effectiveTo
          ? copy.timelineUntil(formatPayDay(assignment.effectiveTo))
          : copy.timelineFrom(formatPayDay(assignment.effectiveFrom))
      }`,
      from: assignment.effectiveFrom,
      to: assignment.effectiveTo ?? null,
      emphasis: status === "current" || status === "scheduled",
    };
  });
  return (
    <section className="space-y-2" aria-label={copy.timelineTitle} data-testid="operators-panel-timeline">
      <p className="text-sm font-semibold">{copy.timelineTitle}</p>
      <TariffTimelineBar items={items} rangeStart={rangeStart} rangeEnd={rangeEnd} emptyLabel={copy.timelineEmpty} />
    </section>
  );
}
