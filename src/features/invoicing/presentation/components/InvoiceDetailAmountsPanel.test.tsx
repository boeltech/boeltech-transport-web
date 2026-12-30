import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  getInvoiceDisplayAmounts,
  type Invoice,
} from "@features/invoicing/domain";
import { InvoiceDetailAmountsPanel } from "./InvoiceDetailFiscalLabels";

function renderPanel(pueCollection: Invoice["pueCollection"]) {
  const invoice = {
    status: "stamped",
    paymentMethod: "PUE",
    paymentForm: "03",
    subtotal: 3000,
    discount: 0,
    totalTax: 480,
    retainedTax: 0,
    total: 3480,
    totalPaid: 0,
    balanceDue: 3480,
    pueCollection,
  } as unknown as Invoice;
  render(
    <InvoiceDetailAmountsPanel
      invoice={invoice}
      displayAmounts={getInvoiceDisplayAmounts(invoice)}
    />,
  );
}

describe("InvoiceDetailAmountsPanel · plazo de una PUE (HS-51)", () => {
  it("corregida: dice el plazo de la primera PUE, no el de su mes de emisión", () => {
    renderPanel({
      phase: "overdue_unpaid",
      deadline: "2026-12-31",
      deadlineFromOriginal: true,
    });
    expect(
      screen.getByText(/registra el cobro a más tardar el 31 dic; si no/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/mes de emisión/)).not.toBeInTheDocument();
  });

  it("sin corregir: conserva el texto del mes de emisión", () => {
    renderPanel({ phase: "overdue_unpaid", deadline: "2026-12-31" });
    expect(screen.getByText(/fin del mes de emisión/)).toBeInTheDocument();
  });
});
