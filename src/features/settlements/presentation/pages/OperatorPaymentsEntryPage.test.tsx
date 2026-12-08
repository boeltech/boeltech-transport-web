import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { PayRunSummary } from "../../domain/payRun";
import OperatorPaymentsEntryPage from "./OperatorPaymentsEntryPage";

const weekly: PayRunSummary = {
  salaryPeriod: "weekly",
  payDate: "2026-12-07",
  payDateSource: "configured",
  currentPeriod: { periodStart: "2026-11-30", periodEnd: "2026-12-06" },
  daysToPay: 0,
  operatorsCount: 5,
  attentionCount: 3,
  estimatedTotal: 194388.57,
  state: "to_register",
  nextPayDate: "2026-12-14",
};

vi.mock("../../application/hooks/useSettlementSettings", () => ({
  useSettlementSettings: () => ({
    isLoading: false,
    data: {
      payRunsEnabled: true,
      paySchedule: {
        pay_weekday_weekly: 1,
        pay_offset_days_biweekly: null,
        pay_offset_days_monthly: null,
        per_trip_pay_run: "weekly",
        pay_runs_start_date: null,
      },
    },
  }),
}));

vi.mock("../../application/hooks/usePayRuns", () => ({
  usePayRuns: () => ({ data: [weekly], isLoading: false, isError: false, isSuccess: true, refetch: vi.fn() }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock("../components/pay-run/PayRunScheduleSheet", () => ({
  PayRunScheduleSheet: ({ open }: { open: boolean }) =>
    open ? <div data-testid="schedule-sheet">Configurar días de pago</div> : null,
}));

vi.mock("./SettlementsListPage", () => ({
  SettlementsListPage: () => <div data-testid="workbench">Todos los pagos</div>,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/finance/operator-payments" element={<OperatorPaymentsEntryPage />} />
        <Route path="/finance/operator-payments/runs/:salaryPeriod" element={<div data-testid="pay-run">Corrida</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OperatorPaymentsEntryPage (A1-U, D1 enmendado)", () => {
  it("con un solo ritmo muestra la Portada con una tarjeta, sin saltar a la corrida", () => {
    renderAt("/finance/operator-payments");
    expect(screen.queryByTestId("pay-run")).not.toBeInTheDocument();
    const home = screen.getByTestId("pay-runs-home");
    const card = within(home).getByRole("link");
    expect(card).toHaveAttribute("href", "/finance/operator-payments/runs/weekly");
    expect(within(home).getAllByRole("listitem")[0]).toHaveClass("md:col-span-2");
  });

  it("«Todos los pagos» queda a un clic desde la Portada", async () => {
    renderAt("/finance/operator-payments");
    await userEvent.setup().click(screen.getByRole("link", { name: "Todos los pagos" }));
    expect(screen.getByTestId("workbench")).toBeInTheDocument();
  });

  it("«Configurar días de pago» se abre desde la Portada", async () => {
    renderAt("/finance/operator-payments");
    await userEvent.setup().click(screen.getByRole("button", { name: "Configurar días de pago" }));
    expect(screen.getByTestId("schedule-sheet")).toBeInTheDocument();
  });

  it("la tarjeta abre la corrida", async () => {
    renderAt("/finance/operator-payments");
    await userEvent.setup().click(within(screen.getByTestId("pay-runs-home")).getByRole("link"));
    expect(screen.getByTestId("pay-run")).toBeInTheDocument();
  });
});
