import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PayRunHistoryRow } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import { PayRunHistoryTable } from "./PayRunHistoryTable";

const { exportPayRun, exportPayRunReceipts, toast } = vi.hoisted(() => ({
  toast: vi.fn(),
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
  useToast: () => ({ toast }),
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
    toast.mockReset();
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
    expect(screen.getAllByText("34 operadores · 34 pagos")).toHaveLength(2);
    expect(screen.getByText(copy.footerOnTime)).toBeInTheDocument();
  });

  it.each([
    ["todo pagado", { paidCount: 42, paidOperatorsCount: 33 }, "33 operadores · 42 pagos"],
    ["en parte", { paidCount: 30, paidOperatorsCount: 25 }, "25 operadores · 30 de 42 pagos"],
    ["nada pagado", { paidCount: 0, paidOperatorsCount: 0 }, "0 operadores · 0 de 42 pagos"],
    ["API anterior", {}, "33 operadores · 42 pagos"],
  ])("ST-17: %s", (_case, paid, text) => {
    render(
      <PayRunHistoryTable
        rows={[{ ...row, operatorsCount: 33, settlementsCount: 42, ...paid }]}
        isLoading={false}
      />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  const TRIGGER = "pay-run-history-export-weekly-2026-11-30";

  it("Exportar ofrece PDF, Excel y recibos, sin CSV", async () => {
    const user = userEvent.setup();
    render(<PayRunHistoryTable rows={[row]} isLoading={false} />);

    await user.click(screen.getByTestId(TRIGGER));
    const items = within(await screen.findByRole("menu")).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Corte en PDFPagos por operador, totales y espacio para firmas",
      "Excel del corteResumen, pagos y cada concepto en hojas aparte",
      "Recibos para firmaUno por operador, con todos sus periodos. Para cualquier forma de pago.",
    ]);
  });

  it.each([
    ["pdf", exportPayRun, ["weekly", "2026-11-30", "pdf"]],
    ["xlsx", exportPayRun, ["weekly", "2026-11-30", "xlsx"]],
    ["receipts", exportPayRunReceipts, ["weekly", "2026-11-30"]],
  ] as const)("descarga %s del corte de la fila", async (kind, request, args) => {
    const user = userEvent.setup();
    render(<PayRunHistoryTable rows={[row]} isLoading={false} />);

    await user.click(screen.getByTestId(TRIGGER));
    await user.click(await screen.findByText(copy.exportOptions[kind].label));

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(...args);
  });

  it("mientras prepara el archivo lo dice, bloquea otra descarga y luego se libera", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    exportPayRun.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    render(<PayRunHistoryTable rows={[row]} isLoading={false} />);

    await user.click(screen.getByTestId(TRIGGER));
    await user.click(await screen.findByText(copy.exportOptions.xlsx.label));

    expect(screen.getByTestId(TRIGGER)).toHaveTextContent(copy.exportWorking);
    expect(screen.getByTestId(TRIGGER)).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByTestId(TRIGGER)).toBeEnabled());
    expect(screen.getByTestId(TRIGGER)).toHaveTextContent(copy.export);
  });

  it("si falla, avisa qué documento no se descargó y permite reintentar", async () => {
    const user = userEvent.setup();
    exportPayRunReceipts.mockRejectedValue(new Error("Sin pagos registrados."));
    render(<PayRunHistoryTable rows={[row]} isLoading={false} />);

    await user.click(screen.getByTestId(TRIGGER));
    await user.click(await screen.findByText(copy.exportOptions.receipts.label));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({
        title: "No se pudieron descargar los recibos",
        description: "Sin pagos registrados.",
        variant: "destructive",
      }),
    );
    expect(screen.getByTestId(TRIGGER)).toBeEnabled();
  });
});
