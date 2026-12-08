import { ChangeTariffSheet } from "@features/compensation/presentation/components/tariff-change/ChangeTariffSheet";

/**
 * D20 / CA-U6: embebe el mismo ChangeTariffSheet (panel) — sin flujo paralelo.
 */
export function PayRunChangeTariff({
  employeeId,
  employeeName,
  onDone,
  onCancel,
}: {
  employeeId: string;
  employeeName?: string | null;
  /** Conservados por compat con el panel de corrida; el Sheet canónico fija el rango. */
  rangeStart?: string;
  rangeEnd?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  return (
    <ChangeTariffSheet
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      operators={[{ employeeId, fullName: employeeName ?? null }]}
      mode="change"
      variant="panel"
      onDone={onDone}
    />
  );
}
