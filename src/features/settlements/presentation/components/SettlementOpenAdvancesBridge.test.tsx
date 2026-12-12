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
});
