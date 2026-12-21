import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatDate } from "@shared/utils/dateUtils";
import type { BillingSaasInvoice } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import { BillingSaasInvoiceHistoryCard } from "./BillingSaasInvoiceHistoryCard";

const PAID: BillingSaasInvoice = {
  id: "inv-paid",
  periodKey: "2026-07",
  status: "paid",
  totalCents: 215424,
  amountDueCents: 0,
  issuedAt: "2026-08-01T16:00:00.000Z",
  dueDate: "2026-08-15T05:59:59.999Z",
  paidAt: "2026-08-03T18:00:00.000Z",
  origin: "auto_period_issue",
  lastPayment: {
    paidAt: "2026-08-03T18:00:00.000Z",
    method: "stripe",
  },
};

const VOID_INVOICE: BillingSaasInvoice = {
  id: "inv-void",
  periodKey: "2026-06",
  status: "void",
  totalCents: 98000,
  amountDueCents: 0,
  issuedAt: "2026-07-01T12:00:00.000Z",
  dueDate: "2026-07-15T05:59:59.999Z",
  paidAt: null,
  origin: "manual",
  lastPayment: null,
};

describe("BillingSaasInvoiceHistoryCard", () => {
  it("renders paid row with month, amount, payment and factura status", () => {
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID]} />);

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatBillingPeriodKeyLong("2026-07")),
    ).toBeInTheDocument();
    expect(screen.getByText("Sin factura")).toBeInTheDocument();
    expect(
      screen.getByText(formatBillingPriceCents(215424)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatDate("2026-08-03T18:00:00.000Z")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.methods.stripe),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.payNow),
    ).not.toBeInTheDocument();
  });

  it("never paints due_date on paid or void rows (D2)", () => {
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID, VOID_INVOICE]} />);

    expect(
      screen.queryByText(formatDate("2026-08-15T05:59:59.999Z")),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(formatDate("2026-07-15T05:59:59.999Z")),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/vence/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.status.void),
    ).toBeInTheDocument();
  });

  it("maps Cómo labels and em dash when last_payment is null", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          { ...PAID, id: "spei", lastPayment: { ...PAID.lastPayment!, method: "spei" } },
          {
            ...PAID,
            id: "manual",
            lastPayment: { ...PAID.lastPayment!, method: "manual" },
          },
          {
            ...PAID,
            id: "other",
            lastPayment: { ...PAID.lastPayment!, method: "other" },
          },
          {
            ...PAID,
            id: "card-ext",
            lastPayment: { ...PAID.lastPayment!, method: "card_external" },
          },
          { ...VOID_INVOICE, lastPayment: null },
        ]}
      />,
    );

    expect(screen.getByText("Transferencia")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();
    expect(screen.getByText("Otro")).toBeInTheDocument();
    expect(screen.getAllByText("Tarjeta").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(billingCopy.saasInvoiceHistory.methodUnknown).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state instead of a mute hole", () => {
    render(<BillingSaasInvoiceHistoryCard invoices={[]} />);

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.empty),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", {
        name: billingCopy.saasInvoiceHistory.columns.period,
      }),
    ).not.toBeInTheDocument();
  });

  it("shows loading and error copy", () => {
    const { rerender } = render(
      <BillingSaasInvoiceHistoryCard invoices={[]} isLoading />,
    );
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.loading),
    ).toBeInTheDocument();

    rerender(<BillingSaasInvoiceHistoryCard invoices={[]} isError />);
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.unavailable),
    ).toBeInTheDocument();
  });

  it("does not list open invoices even if they leak into props", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-open",
            status: "open" as BillingSaasInvoice["status"],
          },
          PAID,
        ]}
      />,
    );

    expect(
      screen.getAllByText(formatBillingPeriodKeyLong("2026-07")),
    ).toHaveLength(1);
    expect(
      screen.queryByText(billingCopy.arrears.pendingPayment),
    ).not.toBeInTheDocument();
  });

  it("keeps Tlamx disclaimer and does not talk CFDI/flete in the table", () => {
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID]} />);

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.footer),
    ).toBeInTheDocument();
    expect(screen.queryByText(/CFDI/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pagar ahora/)).not.toBeInTheDocument();
  });

  it("S4: folio solo, Serie y folio · UUID", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            folio: "SAAS-2607-0001",
            cfdi: {
              statusView: "invoiced_cash",
              series: "TLX",
              folio: 12,
              hasPdf: true,
              hasXml: true,
              repCount: 0,
              creditNote: false,
              id: "cfdi-1",
              uuid: "11111111-2222-3333-4444-555555555555",
            },
          },
        ]}
      />,
    );

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.chargeFolioLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("SAAS-2607-0001")).toBeInTheDocument();
    expect(screen.getByText(/Serie y folio/)).toBeInTheDocument();
    expect(screen.getByText("TLX 12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: billingCopy.saasInvoiceHistory.copyUuid })).toHaveTextContent(
      "11111111-2222-3333-4444-555555555555",
    );
  });

  it("F2: CTAs PDF/XML solo con has_* && id; sin botones disabled falsos", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-ready",
            cfdi: {
              statusView: "credit_open",
              series: "TLX",
              folio: 1,
              hasPdf: true,
              hasXml: true,
              repCount: 0,
              creditNote: false,
              id: "cfdi-ready",
              uuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            },
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.queryByText(billingCopy.saasInvoiceHistory.downloadAvailableSoon),
    ).not.toBeInTheDocument();
  });

  it("F2: has_* sin id → «Descarga disponible pronto» (PRD D2)", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-hole",
            cfdi: {
              statusView: "credit_open",
              series: "TLX",
              folio: 1,
              hasPdf: true,
              hasXml: true,
              repCount: 0,
              creditNote: false,
            },
          },
        ]}
      />,
    );

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.downloadAvailableSoon),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Ingreso`,
      }),
    ).not.toBeInTheDocument();
  });

  it("F2: credit_open note D5 sin eco Serie·Folio; UUID copiable", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-credit",
            folio: "SAAS-2609-0003",
            cfdi: {
              statusView: "credit_open",
              series: "TLX",
              folio: 1,
              hasPdf: true,
              hasXml: true,
              repCount: 0,
              creditNote: false,
              id: "cfdi-credit",
              uuid: "11111111-2222-3333-4444-555555555555",
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Factura a crédito")).toBeInTheDocument();
    expect(
      screen.getByText((_, node) => {
        return (
          node?.tagName === "P" &&
          node.textContent === "Cargo pagado · complemento de pago pendiente"
        );
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("TLX 1")).toBeInTheDocument();
    // Una sola aparición del folio CFDI (línea etiquetada; note sin eco).
    expect(screen.getAllByText("TLX 1")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: billingCopy.saasInvoiceHistory.copyUuid }),
    ).toHaveTextContent("11111111-2222-3333-4444-555555555555");
    expect(screen.getByText("SAAS-2609-0003")).toBeInTheDocument();
  });

  it("F2 Q1=A defense: in_review no pinta Serie·Folio aunque el wire lo filtre mal", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-review",
            cfdi: {
              statusView: "in_review",
              series: "TLX",
              folio: 9,
              hasPdf: false,
              hasXml: false,
              repCount: 0,
              creditNote: false,
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("En revisión")).toBeInTheDocument();
    expect(screen.queryByText(/Serie y folio/)).not.toBeInTheDocument();
    expect(screen.queryByText("TLX 9")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).not.toBeInTheDocument();
  });

  it("W-11: devolución open dice en trámite; done dice Devuelto", () => {
    const amount = formatBillingPriceCents(259028);
    const dateLabel = formatDate("2026-12-03T18:00:00.000Z");
    const { rerender } = render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: null,
                status: "open",
                duplicate: false,
                coveredByCreditNote: true,
              },
            ],
          },
        ]}
      />,
    );
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.refundOpen(amount, dateLabel)),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Devuelto:/)).not.toBeInTheDocument();
    expect(
      screen.getByText(formatBillingPeriodKeyLong("2026-07")),
    ).toBeInTheDocument();
    expect(screen.getByTestId("billing-history-reversal")).toBeInTheDocument();

    rerender(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: "2026-12-04T18:00:00.000Z",
                status: "done",
                duplicate: false,
                coveredByCreditNote: false,
              },
            ],
          },
        ]}
      />,
    );
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.refunded(amount, dateLabel)),
    ).toBeInTheDocument();
  });

  it("W-11: cobro repetido open y D27 solo oculta el cierre", () => {
    const amount = formatBillingPriceCents(259028);
    const dateLabel = formatDate("2026-12-03T18:00:00.000Z");
    const { rerender } = render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: null,
                status: "open",
                duplicate: true,
                coveredByCreditNote: false,
              },
            ],
          },
        ]}
      />,
    );
    expect(
      screen.getByText(
        billingCopy.saasInvoiceHistory.duplicateRefundOpen(amount, dateLabel),
      ),
    ).toBeInTheDocument();

    rerender(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: "2026-12-04T18:00:00.000Z",
                status: "done",
                duplicate: false,
                coveredByCreditNote: true,
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.queryByText(/Devuelto:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/en trámite/)).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("billing-history-reversal"),
    ).not.toBeInTheDocument();
  });

  it("P2-6: Con nota de crédito usa tono info", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            cfdi: {
              statusView: "with_credit_note",
              series: "TLX",
              folio: 9,
              hasPdf: true,
              hasXml: true,
              repCount: 0,
              creditNote: true,
              id: "cfdi-note",
            },
          },
        ]}
      />,
    );

    const badge = screen.getByText("Con nota de crédito");
    expect(badge.className).toMatch(/info/);
    expect(badge.className).not.toMatch(/success/);
  });

  it("F4: I+P+E labels and aria-label per comprobante; Folio de cobro", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            folio: "SAAS-2610-0007",
            cfdi: {
              statusView: "with_credit_note",
              series: "TLX",
              folio: 7,
              hasPdf: true,
              hasXml: true,
              repCount: 1,
              creditNote: true,
              id: "cfdi-i",
              uuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
              documents: [
                {
                  id: "cfdi-i",
                  kind: "I",
                  series: "TLX",
                  folio: 7,
                  uuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
                  stampedAt: "2026-10-01T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-p",
                  kind: "P",
                  series: "TLX",
                  folio: 8,
                  uuid: "bbbbbbbb-cccc-dddd-eeee-ffffffffffff",
                  stampedAt: "2026-10-05T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-e",
                  kind: "E",
                  series: "TLX",
                  folio: 9,
                  uuid: "cccccccc-dddd-eeee-ffff-000000000000",
                  stampedAt: "2026-10-06T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
              ],
            },
          },
        ]}
      />,
    );

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.chargeFolioLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("SAAS-2610-0007")).toBeInTheDocument();
    expect(screen.getByText("Ingreso")).toBeInTheDocument();
    expect(screen.getByText("Complemento de pago")).toBeInTheDocument();
    expect(screen.getByText("Nota de crédito")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Complemento de pago`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Nota de crédito`,
      }),
    ).toBeEnabled();
    expect(screen.getByTestId("saas-cfdi-document-downloads")).toBeInTheDocument();
  });
});

const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

function mockPlanWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function mockRect(this: HTMLElement) {
      if (this.classList.contains("@container")) {
        return {
          width,
          height: 40,
          top: 0,
          left: 0,
          bottom: 40,
          right: width,
          x: 0,
          y: 0,
          toJSON() {
            return {};
          },
        };
      }
      return originalGetBoundingClientRect.call(this);
    },
  );
}

const PAID_WITH_DOCS: BillingSaasInvoice = {
  ...PAID,
  folio: "SAAS-2607-0001",
  lastPayment: {
    paidAt: "2026-08-03T18:00:00.000Z",
    method: "stripe",
    cardLast4: "4242",
  },
  cfdi: {
    statusView: "invoiced_cash",
    series: "TLX",
    folio: 12,
    hasPdf: true,
    hasXml: true,
    repCount: 0,
    creditNote: false,
    id: "cfdi-1",
    uuid: "11111111-2222-3333-4444-555555555555",
  },
};

describe("BillingSaasInvoiceHistoryCard · 390", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("apila tras la carga cuando el contenedor mide menos de 618 px", () => {
    mockPlanWidth(350);
    const { rerender } = render(
      <BillingSaasInvoiceHistoryCard invoices={[]} isLoading />,
    );
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.loading),
    ).toBeInTheDocument();

    rerender(<BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />);

    expect(
      screen.queryByRole("columnheader", {
        name: billingCopy.saasInvoiceHistory.columns.period,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("billing-history-stacked")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Ingreso`,
      }),
    ).toBeInTheDocument();
  });

  it("ordena mes, monto, pago, factura con PDF/XML y reverso; fecha e importe no se parten", () => {
    mockPlanWidth(350);
    const amount = formatBillingPriceCents(259028);
    const dateLabel = formatDate("2026-12-03T18:00:00.000Z");
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID_WITH_DOCS,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: "2026-12-04T18:00:00.000Z",
                status: "done",
                duplicate: false,
                coveredByCreditNote: false,
              },
            ],
          },
        ]}
      />,
    );

    const stacked = screen.getByTestId("billing-history-stacked");
    const text = stacked.textContent ?? "";
    const monthAt = text.indexOf(formatBillingPeriodKeyLong("2026-07"));
    const amountAt = text.indexOf(formatBillingPriceCents(PAID.totalCents));
    const payAt = text.indexOf(billingCopy.saasInvoiceHistory.cardLast4("4242"));
    const invoiceAt = text.indexOf("Facturado");
    const pdfAt = text.indexOf(billingCopy.saasInvoiceHistory.downloadPdf);
    const reversalAt = text.indexOf(
      billingCopy.saasInvoiceHistory.refunded(amount, dateLabel),
    );
    expect(monthAt).toBeGreaterThanOrEqual(0);
    expect(amountAt).toBeGreaterThan(monthAt);
    expect(payAt).toBeGreaterThan(amountAt);
    expect(invoiceAt).toBeGreaterThan(payAt);
    expect(pdfAt).toBeGreaterThan(invoiceAt);
    expect(reversalAt).toBeGreaterThan(pdfAt);

    expect(
      screen.getByText(formatBillingPriceCents(PAID.totalCents)).className,
    ).toMatch(/whitespace-nowrap/);
    expect(screen.getByText(formatDate("2026-08-03T18:00:00.000Z")).className).toMatch(
      /whitespace-nowrap/,
    );
    const reversal = screen.getByTestId("billing-history-reversal");
    expect(reversal).toHaveTextContent(
      billingCopy.saasInvoiceHistory.refunded(amount, dateLabel),
    );
    expect(reversal.querySelector(".whitespace-nowrap")?.textContent).toBe(
      amount,
    );
  });

  it("deja a la vista el reverso de duplicado, disputa y nota de crédito", () => {
    mockPlanWidth(350);
    const amount = formatBillingPriceCents(259028);
    const dateLabel = formatDate("2026-12-03T18:00:00.000Z");
    const { rerender } = render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID_WITH_DOCS,
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: null,
                status: "open",
                duplicate: true,
                coveredByCreditNote: false,
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByTestId("billing-history-reversal")).toHaveTextContent(
      billingCopy.saasInvoiceHistory.duplicateRefundOpen(amount, dateLabel),
    );
    expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();

    rerender(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID_WITH_DOCS,
            reversals: [
              {
                kind: "dispute",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: null,
                status: "open",
                duplicate: false,
                coveredByCreditNote: false,
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByTestId("billing-history-reversal")).toHaveTextContent(
      billingCopy.saasInvoiceHistory.disputeOpen(dateLabel),
    );

    rerender(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID_WITH_DOCS,
            cfdi: {
              ...PAID_WITH_DOCS.cfdi!,
              statusView: "with_credit_note",
              creditNote: true,
            },
            reversals: [
              {
                kind: "refund",
                amountCents: 259028,
                at: "2026-12-03T18:00:00.000Z",
                closedAt: "2026-12-04T18:00:00.000Z",
                status: "done",
                duplicate: false,
                coveredByCreditNote: true,
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByText("Con nota de crédito")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeInTheDocument();
  });

  it("C6: Factura 170 px, Documentos 116 px y la nota parte antes del ·", () => {
    const { container } = render(
      <BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />,
    );
    const cols = container.querySelectorAll("colgroup col");
    expect(cols[3]?.className).toMatch(/w-\[170px\]/);
    expect(cols[4]?.className).toMatch(/w-\[116px\]/);
    const note = screen.getByText((_, node) => {
      return node?.tagName === "P" && node.textContent === "Pagado al emitirse · contado";
    });
    const parts = [...note.querySelectorAll(".whitespace-nowrap")].map((el) => el.textContent);
    expect(parts).toEqual(["Pagado al emitirse", " · contado"]);
  });

  it("C6: a 390 el historial apilado usa 13 px", () => {
    mockPlanWidth(350);
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />);
    const stacked = screen.getByTestId("billing-history-stacked");
    expect(stacked.className).toMatch(/text-\[13px\]/);
    expect(stacked.className).toMatch(/leading-5/);
  });
});
