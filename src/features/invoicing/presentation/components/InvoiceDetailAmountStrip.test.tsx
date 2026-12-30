import { describe, expect, it } from "vitest";
import type { Invoice } from "@features/invoicing/domain";
import { getTodayString } from "@shared/utils/dateUtils";
import { invoicingCopy } from "../copy/invoicingCopy";
import { buildInvoiceStripCells } from "./InvoiceDetailAmountStrip";

const copy = invoicingCopy.detail.strip;

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    serie: "F",
    folio: 1,
    status: "stamped",
    satCancellationStatus: "none",
    paymentMethod: "PPD",
    total: 1160,
    totalPaid: 500,
    balanceDue: 660,
    issuedAt: "2026-11-10T12:00:00.000Z",
    dispatchSentAt: null,
    dueDate: null,
    payments: [],
    trips: [],
    concepts: [],
    ...overrides,
  } as unknown as Invoice;
}

const keys = (cells: { key: string }[]) => cells.map((c) => c.key);

describe("buildInvoiceStripCells (W7 / W8 / A8)", () => {
  it("staff: Total · Cobrado · Por cobrar · Envío", () => {
    expect(keys(buildInvoiceStripCells(invoice()))).toEqual([
      "total",
      "paid",
      "balance",
      "dispatch",
    ]);
  });

  it("portal: Total · Pagado · Por pagar · Vence con due_date (A3)", () => {
    const cells = buildInvoiceStripCells(invoice({ dueDate: "2026-12-09" }), {
      isClientPortal: true,
    });
    expect(keys(cells)).toEqual(["total", "paid", "balance", "due"]);
    expect(cells.find((c) => c.key === "due")?.value).not.toBe(copy.noValue);
  });

  it("cancelada: sin Por cobrar", () => {
    expect(
      keys(buildInvoiceStripCells(invoice({ status: "cancelled" }))),
    ).not.toContain("balance");
  });

  it("cancelación pedida al receptor: sin Por cobrar (A8)", () => {
    expect(
      keys(
        buildInvoiceStripCells(
          invoice({ satCancellationStatus: "pending_receiver" }),
        ),
      ),
    ).not.toContain("balance");
  });

  it("borrador: solo Total", () => {
    expect(keys(buildInvoiceStripCells(invoice({ status: "draft" })))).toEqual(
      ["total"],
    );
  });
});

describe("Plazo SAT de una PUE sin cobros (HS-51)", () => {
  const today = getTodayString();
  const past = new Date(Date.parse(`${today}T12:00:00Z`) - 4 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const closed = (overrides: Partial<Invoice> = {}) =>
    invoice({
      paymentMethod: "PUE",
      paymentForm: "03",
      totalPaid: 0,
      balanceDue: 1160,
      dueDate: past,
      pueCollection: { phase: "overdue_unpaid", deadline: past },
      ...overrides,
    });
  const balance = (inv: Invoice, isClientPortal = false) =>
    buildInvoiceStripCells(inv, { isClientPortal }).find(
      (c) => c.key === "balance",
    );

  it("vencida: en rojo y con los días", () => {
    const cell = balance(closed());
    expect(cell?.detail).toMatch(/^Plazo SAT: .+ · venció hace 4 días$/);
    expect(cell?.detailTone).toBe("critical");
  });

  it("corregida: en ámbar", () => {
    const cell = balance(
      closed({
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: past,
          deadlineFromOriginal: true,
        },
      }),
    );
    expect(cell?.detailTone).toBe("warning");
  });

  it("no sale en el portal ni con cobro parcial", () => {
    expect(balance(closed(), true)?.detail).toBeUndefined();
    expect(
      balance(closed({ totalPaid: 500, balanceDue: 660 }))?.detail,
    ).toBeUndefined();
  });
});

describe("celda Envío · D9 factura global sin destinatarios (pulido H-1)", () => {
  const dispatchOf = (
    inv: Invoice,
    options?: Parameters<typeof buildInvoiceStripCells>[1],
  ) => buildInvoiceStripCells(inv, options).find((c) => c.key === "dispatch");

  it("enviada: gana «Enviada …» aunque sea global sin destinatarios", () => {
    const cell = dispatchOf(
      invoice({ dispatchSentAt: "2026-11-12T12:00:00.000Z" }),
      { dispatchNotRequired: true },
    );
    expect(cell?.value).toMatch(/^Enviada /);
  });

  it("global sin destinatarios: «Sin envío por correo · Público en general»", () => {
    const cell = dispatchOf(invoice(), { dispatchNotRequired: true });
    expect(cell?.value).toBe(copy.notRequired);
    expect(cell?.detail).toBe(copy.notRequiredDetail);
  });

  it("global sin destinatarios gana sobre «Envío falló»", () => {
    const failed = invoice({
      autoDispatch: { lastItemStatus: "failed" },
    } as unknown as Partial<Invoice>);
    expect(dispatchOf(failed, { dispatchNotRequired: true })?.value).toBe(
      copy.notRequired,
    );
    expect(dispatchOf(failed)?.value).toBe(copy.dispatchFailed);
  });

  it("sin el dato (cargando, error o no global): «Sin enviar»", () => {
    expect(dispatchOf(invoice())?.value).toBe(copy.unsent);
    expect(dispatchOf(invoice(), { dispatchNotRequired: false })?.value).toBe(
      copy.unsent,
    );
  });
});
