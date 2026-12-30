import { ChangeTariffSheet } from "@features/compensation/presentation/components/tariff-change/ChangeTariffSheet";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { PayRunLine } from "../../../domain/payRun";
import { payRunTrips } from "../../../domain/payRunGroups";
import { payRunCopy } from "../../copy/payRunCopy";
import { formatPeriodShort } from "../../utils/payRunFormat";

/**
 * D20 / CA-U6: embebe el mismo ChangeTariffSheet (panel) — sin flujo paralelo.
 */
export function PayRunChangeTariff({
  employeeId,
  employeeName,
  mode = "change",
  variant = "panel",
  currentPeriod,
  lines = [],
  onDone,
  onCancel,
}: {
  employeeId: string;
  employeeName?: string | null;
  mode?: "assign" | "change";
  variant?: "sheet" | "panel";
  currentPeriod?: { periodStart: string; periodEnd: string };
  lines?: readonly PayRunLine[];
  /** Conservados por compat con el panel de corrida; el Sheet canónico fija el rango. */
  rangeStart?: string;
  rangeEnd?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const trips = payRunTrips(lines);
  const estimatedLines = lines.filter(
    (line): line is PayRunLine & { estimatedNet: number } =>
      line.settlementId === null && line.estimatedNet !== null,
  );
  const estimate =
    estimatedLines.length > 0
      ? formatMxCurrency(
          estimatedLines.reduce((total, line) => total + line.estimatedNet, 0),
        )
      : null;
  const contextBlock =
    mode === "assign" && currentPeriod ? (
      <section
        className="space-y-1 rounded-lg border border-info/40 bg-info-soft p-3 text-sm"
        aria-label={payRunCopy.directTariff.contextTitle}
        data-testid="pay-run-tariff-context"
      >
        <p className="font-semibold">{payRunCopy.directTariff.contextTitle}</p>
        <p>
          {payRunCopy.directTariff.context(
            formatPeriodShort(
              currentPeriod.periodStart,
              currentPeriod.periodEnd,
            ),
            trips,
            estimate,
          )}
        </p>
      </section>
    ) : null;

  return (
    <ChangeTariffSheet
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      operators={[{ employeeId, fullName: employeeName ?? null }]}
      mode={mode}
      variant={variant}
      contextBlock={contextBlock}
      confirmLabel={
        mode === "assign" ? payRunCopy.directTariff.submit : undefined
      }
      onDone={onDone}
    />
  );
}
