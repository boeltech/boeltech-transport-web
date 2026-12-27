import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import { settlementsCopy } from "../copy/settlementsCopy";
import { SettlementOpenAdvancesBridge } from "./SettlementOpenAdvancesBridge";

const copy = settlementsCopy.workbench.openAdvancesBridge;

describe("SettlementOpenAdvancesBridge (TEC-B F7)", () => {
  it("enlaza a Anticipos en etapa Abiertos", () => {
    renderWithTheme(
      <SettlementOpenAdvancesBridge
        openAdvances={4}
        advancesDeductibleEstimate={18_500}
      />,
    );

    expect(screen.getByTestId("settlement-open-advances-bridge")).toHaveTextContent(
      "4 anticipos por descontar",
    );
    expect(
      screen.getByRole("link", { name: copy.viewLink }),
    ).toHaveAttribute("href", "/finance/operator-payments/advances?stage=open");
  });

  it("no renderiza si openAdvances es 0", () => {
    const { container } = renderWithTheme(
      <SettlementOpenAdvancesBridge openAdvances={0} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("H5: nombra aparte los pagos de más, cada uno con su importe", () => {
    renderWithTheme(
      <SettlementOpenAdvancesBridge
        openAdvances={1}
        advancesDeductibleEstimate={300}
        openOverpayments={{ count: 1, amount: 250.05 }}
      />,
    );
    expect(screen.getByTestId("settlement-open-advances-bridge")).toHaveTextContent(
      "1 anticipo por descontar · $300.00 · 1 pago de más por descontar · $250.05 · se descuentan solos en el siguiente corte",
    );
  });

  it("H5: sin anticipos, un pago de más no se llama anticipo", () => {
    renderWithTheme(
      <SettlementOpenAdvancesBridge
        openAdvances={0}
        advancesDeductibleEstimate={0}
        openOverpayments={{ count: 1, amount: 250.05 }}
      />,
    );
    const bridge = screen.getByTestId("settlement-open-advances-bridge");
    expect(bridge).toHaveTextContent(
      "1 pago de más por descontar · $250.05 · se descuenta solo en el siguiente corte",
    );
    expect(bridge).not.toHaveTextContent("1 anticipo");
  });
});
