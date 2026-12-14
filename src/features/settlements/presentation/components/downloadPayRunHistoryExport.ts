import type { PayRunHistoryRow } from "../../domain/payRun";
import { settlementsApi } from "../../infrastructure/settlementsApi";

/** Expuesto para tests de wiring de export. */
export async function downloadPayRunHistoryExport(
  row: PayRunHistoryRow,
  kind: "pdf" | "csv" | "receipts",
): Promise<void> {
  if (kind === "receipts") {
    await settlementsApi.exportPayRunReceipts(row.salaryPeriod, row.payDate);
    return;
  }
  await settlementsApi.exportPayRun(row.salaryPeriod, row.payDate, kind);
}
