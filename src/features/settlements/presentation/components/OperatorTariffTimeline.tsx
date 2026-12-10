import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateAssignments } from "@features/compensation/application/hooks";
import { TariffTimelineBar } from "@features/compensation/presentation/components/tariff-change/TariffTimelineBar";
import { tariffCopy } from "@features/compensation/presentation/copy/tariffCopy";
import { getAssignmentDisplayStatus } from "@features/compensation/presentation/utils/getAssignmentDisplayStatus";
import { shiftTariffDay } from "@features/compensation/presentation/utils/tariffDates";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList.panel;

function shortTariffLabel(name: string | null | undefined): string {
  const raw = (name ?? settlementsCopy.operatorsList.columns.tariff).trim();
  return tariffCopy.change.versionShort(raw.replace(/\s*v\d+\s*$/i, "").trim() || raw, 0).replace(
    /\s*v0$/,
    "",
  );
}

/**
 * Línea de tiempo de tarifas del operador (D22 / CA-U2 / F3 Tarifas).
 * Etiquetas cortas (R2-5) como en Operate-Asig-Ficha-Tarifas.
 */
export function OperatorTariffTimeline({ employeeId }: { employeeId: string }) {
  const today = getTodayString();
  const rangeStart = shiftTariffDay(today, -120);
  const rangeEnd = shiftTariffDay(today, 45);
  const assignments = useTemplateAssignments({ employeeId, pageSize: 50 });
  if (assignments.isLoading || assignments.isError) return null;
  const rows = assignments.data?.data ?? [];
  const items = rows.map((assignment) => {
    const status = getAssignmentDisplayStatus(assignment, today);
    return {
      key: assignment.id,
      label: shortTariffLabel(assignment.templateName),
      from: assignment.effectiveFrom,
      to: assignment.effectiveTo ?? null,
      emphasis: status === "current" || status === "scheduled",
    };
  });
  return (
    <section className="space-y-2" aria-label={copy.timelineTitle} data-testid="operators-panel-timeline">
      <TariffTimelineBar
        items={items}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        emptyLabel={copy.timelineEmpty}
        endLabel="sin fin"
      />
    </section>
  );
}
