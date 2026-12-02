import { describe, expect, it } from "vitest";

import type { FinanceInvoiceListItem } from "@features/finance/domain";
import {
  countPortalPaymentBuckets,
  matchesPortalPaymentBucket,
  resolvePortalPaymentStatus,
} from "./portalInvoicePaymentBuckets";

function buildInvoice(
  overrides: Partial<FinanceInvoiceListItem> = {},
): FinanceInvoiceListItem {
  return {
    id: "inv-1",
    serie: "F",
    folio: 1,
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente",
    clientId: "client-1",
    issuedAt: "2026-11-01T12:00:00.000Z",
    dueDate: null,
    paymentMethod: "PPD",
    total: 1000,
    balanceDue: 1000,
    totalPaid: 0,
    tripCodes: ["TR-1"],
    status: "stamped",
    dispatchSentAt: null,
    ...overrides,
  };
}

describe("portalInvoicePaymentBuckets", () => {
  it("mapea portalPaymentStatus y agrupa vencida en Por pagar", () => {
    expect(
      resolvePortalPaymentStatus(
        buildInvoice({ portalPaymentStatus: "vencida" }),
      ),
    ).toBe("vencida");
    expect(
      matchesPortalPaymentBucket(
        buildInvoice({ portalPaymentStatus: "vencida" }),
        "por_pagar",
      ),
    ).toBe(true);
    expect(
      matchesPortalPaymentBucket(
        buildInvoice({ portalPaymentStatus: "pagada", balanceDue: 0 }),
        "pagadas",
      ),
    ).toBe(true);
  });

  it("cuenta buckets sin drafts", () => {
    const counts = countPortalPaymentBuckets([
      buildInvoice({ id: "a", portalPaymentStatus: "por_pagar" }),
      buildInvoice({ id: "b", portalPaymentStatus: "vencida" }),
      buildInvoice({
        id: "c",
        portalPaymentStatus: "pagada",
        balanceDue: 0,
        totalPaid: 1000,
      }),
      buildInvoice({
        id: "d",
        portalPaymentStatus: "cancelada",
        status: "cancelled",
      }),
      buildInvoice({ id: "e", status: "draft", portalPaymentStatus: null }),
    ]);
    expect(counts).toEqual({
      por_pagar: 2,
      pagadas: 1,
      canceladas: 1,
    });
  });
});
