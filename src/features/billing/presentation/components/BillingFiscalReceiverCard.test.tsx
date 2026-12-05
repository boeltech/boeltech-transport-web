import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { billingCopy } from "../copy/billingCopy";
import { BillingFiscalReceiverCard } from "./BillingFiscalReceiverCard";
import { fiscalReceiverFixtures } from "./BillingFiscalReceiverSheet.fixtures";

const copy = billingCopy.fiscalReceiver;

describe("BillingFiscalReceiverCard (FS3 · P4)", () => {
  it("con error de razón social en el GET muestra «Revisa la razón social» bajo el badge", () => {
    render(
      <BillingFiscalReceiverCard
        receiver={fiscalReceiverFixtures.legalNameError}
        canEdit
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(copy.badgeIncomplete)).toBeInTheDocument();
    expect(screen.getByTestId("billing-fiscal-receiver-review-legal-name")).toHaveTextContent(
      copy.reviewLegalName,
    );
  });

  it("sin errores no muestra la línea y conserva sus etiquetas", () => {
    render(
      <BillingFiscalReceiverCard
        receiver={fiscalReceiverFixtures.complete}
        canEdit
        onEdit={vi.fn()}
      />,
    );
    expect(
      screen.queryByTestId("billing-fiscal-receiver-review-legal-name"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(copy.fields.postalCode)).toBeInTheDocument();
    expect(screen.getByText(copy.badgeComplete)).toBeInTheDocument();
  });
});
