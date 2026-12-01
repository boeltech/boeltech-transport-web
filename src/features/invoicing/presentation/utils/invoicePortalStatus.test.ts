import { describe, expect, it } from "vitest";

import { InvoiceStatusLabels } from "../../domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { resolveInvoicePortalStatusLabel } from "./invoicePortalStatus";

describe("resolveInvoicePortalStatusLabel", () => {
  it("usa estados por pago del API (X22=A)", () => {
    expect(resolveInvoicePortalStatusLabel("stamped", "por_pagar")).toBe(
      "Por pagar",
    );
    expect(resolveInvoicePortalStatusLabel("stamped", "vencida")).toBe(
      "Vencida",
    );
    expect(resolveInvoicePortalStatusLabel("stamped", "pagada")).toBe(
      "Pagada",
    );
    expect(
      resolveInvoicePortalStatusLabel("cancellation_pending", "cancelada"),
    ).toBe("Cancelada");
    expect(JSON.stringify(invoicingCopy.detail.portalPaymentStatusLabels)).not.toMatch(
      /Timbrada|Facturado|Borrador/,
    );
  });

  it("fallback legacy si falta portal_payment_status", () => {
    expect(resolveInvoicePortalStatusLabel("stamped")).toBe("Facturado");
    expect(resolveInvoicePortalStatusLabel("stamped")).not.toBe(
      InvoiceStatusLabels.stamped,
    );
  });
});
