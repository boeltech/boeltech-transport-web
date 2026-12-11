import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PayRunLine, PayRunOperator } from "../../../domain/payRun";
import { PayRunReadyGroup } from "./PayRunSections";

function line(periodStart: string, periodEnd: string, estimatedNet: number): PayRunLine {
  return {
    periodStart,
    periodEnd,
    isArrears: true,
    settlementId: null,
    settlementNumber: null,
    status: null,
    payRunDate: null,
    estimatedNet,
    estimatedGross: estimatedNet,
    suggestedAdvanceDeduction: null,
    tripIds: [],
    warnings: [],
    effect: "created",
    primaryReason: null,
  };
}

const felix: PayRunOperator = {
  employeeId: "e1",
  employeeFullName: "Félix Andrade",
  employmentType: "employee",
  salaryType: "weekly",
  paymentMethod: "cash",
  group: "ready",
  lines: [
    line("2026-11-16", "2026-11-22", 2800),
    line("2026-11-23", "2026-11-29", 2800),
    line("2026-11-30", "2026-12-06", 2800),
  ],
  arrearsPeriods: 3,
  estimatedNet: 8400,
  suggestedAdvanceDeduction: 0,
  warnings: [],
  primaryReason: null,
};

describe("PayRunReadyGroup · F3 Armar corte", () => {
  it("muestra el operador y despliega una subfila por periodo", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <PayRunReadyGroup
        operators={[felix]}
        salaryPeriod="weekly"
        total={8400}
        byMethod={{ bank_transfer: 0, cash: 8400 }}
        action={null}
        onOpen={onOpen}
      />,
    );
    const rows = screen.getAllByTestId("pay-run-ready-row");
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(within(row).getByText(/Atrasado 3 semanas/)).toBeInTheDocument();
    expect(within(row).getByText("$8,400.00")).toBeInTheDocument();
    expect(screen.queryByText("$2,800.00")).not.toBeInTheDocument();

    await user.click(
      within(row).getByRole("button", {
        name: "Mostrar periodos de Félix Andrade",
      }),
    );
    expect(screen.getAllByTestId("pay-run-period-row")).toHaveLength(3);
    expect(screen.getAllByText("$2,800.00")).toHaveLength(3);

    await user.click(within(row).getByRole("button", { name: "Félix Andrade" }));
    expect(onOpen).toHaveBeenCalledWith(felix);
  });
});
