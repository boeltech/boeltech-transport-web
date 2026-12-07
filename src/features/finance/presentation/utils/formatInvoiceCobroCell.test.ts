import { describe, expect, it } from "vitest";
import type { FinanceInvoiceListItem } from "@features/finance/domain";
import { formatInvoiceCobroCell } from "./formatInvoiceCobroCell";

function buildInvoice(
  overrides: Partial<FinanceInvoiceListItem> = {},
): FinanceInvoiceListItem {
  return {
    id: "inv-1",
    serie: "F",
    folio: 1,
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente",
    clientId: null,
    issuedAt: "2026-11-10T12:00:00.000Z",
    dueDate: null,
    paymentMethod: "PUE",
    total: 3480,
    balanceDue: 3480,
    totalPaid: 0,
    tripCodes: ["TR-1"],
    status: "stamped",
    dispatchSentAt: null,
    pueCollection: { phase: "in_term" },
    ...overrides,
  };
}

describe("formatInvoiceCobroCell", () => {
  it("shows Por cobrar · hasta deadline for PUE in term (X23)", () => {
    const cell = formatInvoiceCobroCell(
      buildInvoice({
        pueCollection: {
          phase: "approaching",
          deadline: "2026-11-30",
          daysRemaining: 2,
        },
      }),
    );
    expect(cell.method).toBe("PUE");
    expect(cell.primary).toMatch(/Por cobrar/);
    expect(cell.primary).toMatch(/hasta/);
    expect(cell.primary).not.toMatch(/Liquidada/);
    expect(cell.isPueOverdue).toBe(false);
  });

  it("shows Cobrada for PUE phase ok and never Liquidada al emitir", () => {
    const cell = formatInvoiceCobroCell(
      buildInvoice({
        balanceDue: 0,
        totalPaid: 3480,
        pueCollection: { phase: "ok" },
      }),
    );
    expect(cell.primary).toBe("Cobrada");
    expect(cell.primary).not.toMatch(/Liquidada/);
  });

  it("marks overdue_unpaid as isPueOverdue", () => {
    const cell = formatInvoiceCobroCell(
      buildInvoice({
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: "2026-10-31",
        },
      }),
    );
    expect(cell.isPueOverdue).toBe(true);
    expect(cell.primary).toMatch(/Por cobrar/);
  });

  it("shows PPD Por cobrar amount", () => {
    const cell = formatInvoiceCobroCell(
      buildInvoice({
        paymentMethod: "PPD",
        balanceDue: 23200,
        totalPaid: 0,
        pueCollection: null,
      }),
    );
    expect(cell.method).toBe("PPD");
    expect(cell.primary).toMatch(/Por cobrar/);
  });
});

describe("formatInvoiceCobroCell sin saldo (W8 / A8)", () => {
  it.each(["cancelled", "cancellation_pending", "draft"] as const)(
    "%s no muestra Por cobrar",
    (status) => {
      const cell = formatInvoiceCobroCell(buildInvoice({ status }));
      expect(cell.primary).not.toMatch(/Por cobrar/);
      expect(cell.isPueOverdue).toBe(false);
    },
  );

  it("W21: stamped con cancelación pedida al receptor no muestra Por cobrar", () => {
    const cell = formatInvoiceCobroCell(
      buildInvoice({
        status: "stamped",
        paymentMethod: "PPD",
        pueCollection: null,
        satCancellationStatus: "pending_receiver",
      }),
    );
    expect(cell.primary).not.toMatch(/Por cobrar/);
    expect(cell.isPueOverdue).toBe(false);
  });
});
