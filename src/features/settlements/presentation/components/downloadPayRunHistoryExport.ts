import type { PayRunExportFormat, PayRunHistoryRow } from "../../domain/payRun";
import { settlementsApi } from "../../infrastructure/settlementsApi";

export type PayRunDocumentKind = PayRunExportFormat | "receipts";

export async function downloadPayRunHistoryExport(
  row: PayRunHistoryRow,
  kind: PayRunDocumentKind,
): Promise<void> {
  if (kind === "receipts") {
    await settlementsApi.exportPayRunReceipts(row.salaryPeriod, row.payDate);
    return;
  }
  await settlementsApi.exportPayRun(row.salaryPeriod, row.payDate, kind);
}
