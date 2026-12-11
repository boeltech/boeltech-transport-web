import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { settlementsCopy } from "../copy/settlementsCopy";
import { SettlementMotiveBadge } from "./SettlementMotiveBadge";

describe("SettlementMotiveBadge", () => {
  it.each([
    ["finiquito", settlementsCopy.detailPage.motive.finiquito],
    ["adjustment", settlementsCopy.detailPage.motive.adjustment],
    ["reimbursement", settlementsCopy.detailPage.motive.reimbursement],
  ] as const)("muestra %s", (motive, label) => {
    render(<SettlementMotiveBadge motive={motive} />);
    expect(screen.getByTestId("settlement-motive-badge")).toHaveTextContent(label);
  });

  it.each([null, undefined] as const)("no muestra insignia para %s", (motive) => {
    render(<SettlementMotiveBadge motive={motive} />);
    expect(screen.queryByTestId("settlement-motive-badge")).not.toBeInTheDocument();
  });
});
