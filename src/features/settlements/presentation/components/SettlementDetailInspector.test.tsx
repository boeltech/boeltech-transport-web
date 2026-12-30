import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { DriverSettlement } from "../../domain/entities";
import { SettlementDetailInspector } from "./SettlementDetailInspector";

const settlement = {
  id: "s1",
  employeeFullName: "Pedro Infante",
  agreementSnapshot: { currency: "MXN" },
  status: "disbursed",
  totalTripsCommission: 2500,
  totalBaseSalary: 0,
  totalReimbursableExpenses: 0,
  totalBonuses: 0,
  totalAdvancesDeducted: 0,
  totalOtherDeductions: 0,
  grossAmount: 2500,
  netAmount: 2500,
  items: [],
} as unknown as DriverSettlement;

function renderPaid(
  disbursementMethod: DriverSettlement["disbursementMethod"],
  disbursementReference: string | null,
) {
  render(
    <MemoryRouter>
      <SettlementDetailInspector
        settlement={{ ...settlement, disbursementMethod, disbursementReference }}
      />
    </MemoryRouter>,
  );
}

describe("SettlementDetailInspector: forma de pago (ST-9)", () => {
  it.each([
    ["bank_transfer", "RASTREO-1234", "Cuenta", "SPEI ·· 1234"],
    ["cash", "REC-1234", "Forma de pago", "Efectivo · recibo ·· 1234"],
    ["cash", null, "Forma de pago", "Efectivo"],
    ["check", "CH-1234", "Forma de pago", "Cheque"],
    ["electronic_wallet", "W-1234", "Forma de pago", "Monedero / Tarjeta"],
    [null, null, "Cuenta", "Sin CLABE"],
  ] as const)("%s con referencia %s", (method, reference, label, value) => {
    renderPaid(method, reference);

    expect(screen.getByText(label).nextElementSibling).toHaveTextContent(value);
  });

  it("un pago en efectivo no muestra «SPEI» ni «Cuenta»", () => {
    renderPaid("cash", "REC-1234");

    expect(screen.queryByText(/SPEI/)).not.toBeInTheDocument();
    expect(screen.queryByText("Cuenta")).not.toBeInTheDocument();
  });
});
