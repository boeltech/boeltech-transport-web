import { describe, expect, it } from "vitest";

import { financeCopy } from "./financeCopy";

describe("financeCopy — portal F7 / X22=A", () => {
  it("Mis facturas y estados por pago (sin orientación Borrador/Facturado)", () => {
    expect(financeCopy.page.portal.title).toBe("Mis facturas");
    expect(financeCopy.page.portal.invoicesTab).toBe("Facturas");
    expect(financeCopy.page.portal.paymentsTab).toBe("Pagos");
    expect(financeCopy.page.portal.paymentBucketLabels.por_pagar).toBe(
      "Por pagar",
    );
    expect(financeCopy.invoices.portalPaymentStatusLabels).toEqual({
      por_pagar: "Por pagar",
      vencida: "Vencida",
      pagada: "Pagada",
      cancelada: "Cancelada",
    });
    expect(financeCopy.invoices.empty.noDataClient).not.toMatch(
      /Nueva factura/i,
    );
    expect(financeCopy.page.portal.emptyBody).not.toMatch(
      /Nueva factura|Enviar|Cobrar/i,
    );
    expect(financeCopy.page.portal.title).not.toMatch(/Timbrada/i);
  });
});
