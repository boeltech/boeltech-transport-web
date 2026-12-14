import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import { downloadPayRunHistoryExport } from "./downloadPayRunHistoryExport";
import { PayRunHistoryTable } from "./PayRunHistoryTable";

const { exportPayRun, exportPayRunReceipts } = vi.hoisted(() => ({
  exportPayRun: vi.fn(),
  exportPayRunReceipts: vi.fn(),
}));

vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    exportPayRun: (...args: unknown[]) => exportPayRun(...args),
    exportPayRunReceipts: (...args: unknown[]) => exportPayRunReceipts(...args),
  },
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const copy = payRunCopy.history;

const row: PayRunHistoryRow = {
  salaryPeriod: "weekly",
  payDate: "2026-11-30",
  periodStart: "2026-11-23",
  periodEnd: "2026-11-29",
  operatorsCount: 34,
  settlementsCount: 34,
  totalNet: 402915,
  paidTotal: 402915,
  paidOn: "2026-11-30",
  daysLate: 0,
  state: "paid",
};

const lateRow: PayRunHistoryRow = {
  ...row,
  payDate: "2026-11-23",
  periodStart: "2026-11-16",
  periodEnd: "2026-11-22",
  paidOn: "2026-11-26",
  daysLate: 3,
  paidTotal: 391200,
};

describe("PayRunHistoryTable", () => {
  beforeEach(() => {
    exportPayRun.mockReset();
    exportPayRunReceipts.mockReset();
    exportPayRun.mockResolvedValue(undefined);
    exportPayRunReceipts.mockResolvedValue(undefined);
  });

  it("renderiza columnas Operate-Pag-Pagados y badge A tiempo / N días tarde", () => {
    render(
      <PayRunHistoryTable rows={[row, lateRow]} isLoading={false} />,
    );

    expect(
      screen.getByRole("columnheader", { name: copy.cut }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: copy.paidOnCol }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Semanal · 23 – 29 nov"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Semanal · 16 – 22 nov"),
    ).toBeInTheDocument();
    expect(screen.getAllByText(copy.onTime).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("3 días tarde")).toBeInTheDocument();
    expect(screen.getByText(copy.footerOnTime)).toBeInTheDocument();
  });

  it("Exportar llama C8 pdf / csv / receipts", async () => {
    const user = userEvent.setup();
    render(<PayRunHistoryTable rows={[row]} isLoading={false} />);

    await user.click(
      screen.getByTestId("pay-run-history-export-weekly-2026-11-30"),
    );
    const menu = await screen.findByRole("menu");
    await user.click(within(menu).getByText(copy.exportPdf));

    await waitFor(() => {
      expect(exportPayRun).toHaveBeenCalledWith("weekly", "2026-11-30", "pdf");
    });

    await user.click(
      screen.getByTestId("pay-run-history-export-weekly-2026-11-30"),
    );
    const menu2 = await screen.findByRole("menu");
    await user.click(within(menu2).getByText(copy.exportCsv));
    await waitFor(() => {
      expect(exportPayRun).toHaveBeenCalledWith("weekly", "2026-11-30", "csv");
    });

    await user.click(
      screen.getByTestId("pay-run-history-export-weekly-2026-11-30"),
    );
    const menu3 = await screen.findByRole("menu");
    await user.click(within(menu3).getByText(copy.exportReceipts));
    await waitFor(() => {
      expect(exportPayRunReceipts).toHaveBeenCalledWith(
        "weekly",
        "2026-11-30",
      );
    });
  });

  it("downloadPayRunHistoryExport cablea api", async () => {
    await downloadPayRunHistoryExport(row, "pdf");
    expect(exportPayRun).toHaveBeenCalledWith("weekly", "2026-11-30", "pdf");
    await downloadPayRunHistoryExport(row, "receipts");
    expect(exportPayRunReceipts).toHaveBeenCalledWith("weekly", "2026-11-30");
  });
});
