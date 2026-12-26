import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate } from "@shared/utils/dateUtils";
import type { BillingSaasInvoice } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import {
  formatBillingPeriodKeyLong,
  formatBillingPriceCents,
} from "../utils/billingFormatters";
import { BillingSaasInvoiceHistoryCard } from "./BillingSaasInvoiceHistoryCard";

const copyToClipboard = vi.fn();

vi.mock("@shared/utils/copyToClipboard", () => ({
  copyToClipboard: (...args: unknown[]) => copyToClipboard(...args),
}));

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

  it("does not talk CFDI/flete in the table and omits the old footer", () => {
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID]} />);

    expect(
      screen.queryByText("Cargos de tu suscripción Tlamx con su factura cuando exista."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/CFDI/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pagar ahora/)).not.toBeInTheDocument();
  });

  it("S4: folio de cobro sin etiqueta; UUID solo en el detalle", async () => {
    const user = userEvent.setup();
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

    expect(screen.queryByText(/Folio de cobro/)).not.toBeInTheDocument();
    expect(screen.getByText("SAAS-2607-0001")).toBeInTheDocument();
    expect(screen.queryByText(/Serie y folio/)).not.toBeInTheDocument();
    expect(screen.getByText("TLX 12")).toBeInTheDocument();
    expect(
      screen.queryByText("11111111-2222-3333-4444-555555555555"),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de julio 2026" }),
    );
    expect(
      screen.getByText("11111111-2222-3333-4444-555555555555"),
    ).toBeInTheDocument();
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

  it("cuenta sin activar: «Sin factura» sin el motivo interno", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            cfdi: {
              statusView: "no_invoice",
              series: null,
              folio: null,
              hasPdf: false,
              hasXml: false,
              repCount: 0,
              creditNote: false,
              noInvoiceReason: "account_not_enabled",
            },
          },
        ]}
      />,
    );
    expect(screen.getAllByText("Sin factura").length).toBeGreaterThan(0);
    expect(screen.queryByText(/activar|activada|en espera/i)).toBeNull();
  });

  it("facturado por fuera: «Facturado» con su aviso, sin folio ni descargas", () => {
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-external",
            cfdi: {
              statusView: "invoiced_externally",
              series: null,
              folio: null,
              hasPdf: false,
              hasXml: false,
              repCount: 0,
              creditNote: false,
              documents: [],
            },
          },
        ]}
      />,
    );
    expect(screen.getByText("Facturado")).toBeInTheDocument();
    expect(screen.getByText("Tu factura se emitió por separado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /PDF|XML|Ver detalle/ })).toBeNull();
    expect(screen.queryByText(billingCopy.saasInvoiceHistory.downloadAvailableSoon)).toBeNull();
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

  it("F2: credit_open note D5 sin eco Serie·Folio; UUID en el detalle", async () => {
    const user = userEvent.setup();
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
    expect(screen.getByText("Falta complemento de pago")).toBeInTheDocument();
    expect(screen.getByText("TLX 1")).toBeInTheDocument();
    expect(screen.getAllByText("TLX 1")).toHaveLength(1);
    expect(
      screen.queryByText("11111111-2222-3333-4444-555555555555"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("SAAS-2609-0003")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de julio 2026" }),
    );
    expect(
      screen.getByText("11111111-2222-3333-4444-555555555555"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.complementPending),
    ).toBeInTheDocument();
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

  it("F4: renglón solo PDF/XML de la factura; I+P+E en el detalle", async () => {
    const user = userEvent.setup();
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

    expect(screen.queryByText(/Folio de cobro/)).not.toBeInTheDocument();
    expect(screen.getByText("SAAS-2610-0007")).toBeInTheDocument();
    expect(screen.queryByText("Ingreso")).not.toBeInTheDocument();
    expect(screen.queryByText("Complemento de pago")).not.toBeInTheDocument();
    expect(screen.queryByText("Nota de crédito")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Complemento de pago`,
      }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de julio 2026" }),
    );
    const detail = screen.getByRole("list", {
      name: "Comprobantes de Julio 2026",
    });
    expect(detail).toHaveTextContent("Factura");
    expect(detail).toHaveTextContent("Complemento de pago");
    expect(detail).toHaveTextContent("Nota de crédito");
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
    expect(
      screen.getAllByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toHaveLength(2);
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

  it("C6: Factura 191 px, acciones 113 px y la nota De contado", () => {
    const { container } = render(
      <BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />,
    );
    const cols = container.querySelectorAll("colgroup col");
    expect(cols[1]?.className).toMatch(/w-\[90px\]/);
    expect(cols[2]?.className).toMatch(/w-\[100px\]/);
    expect(cols[3]?.className).toMatch(/w-\[191px\]/);
    expect(cols[4]?.className).toMatch(/w-\[113px\]/);
    expect(screen.getByText("De contado")).toBeInTheDocument();
  });

  it("C6: a 390 el historial apilado usa 13 px", () => {
    mockPlanWidth(350);
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />);
    const stacked = screen.getByTestId("billing-history-stacked");
    expect(stacked.className).toMatch(/text-\[13px\]/);
    expect(stacked.className).toMatch(/leading-5/);
  });

  it.each([
    { width: 700, forma: "tabla", trae: true },
    { width: 350, forma: "apilado", trae: false },
  ])("CF4: en $forma el detalle trae PDF/XML de la factura: $trae", async ({ width, trae }) => {
    mockPlanWidth(width);
    const user = userEvent.setup();
    render(<BillingSaasInvoiceHistoryCard invoices={[PAID_WITH_DOCS]} />);
    await user.click(
      screen.getByRole("button", { name: "Ver detalle de julio 2026" }),
    );
    const detail = within(
      screen.getByRole("list", { name: "Comprobantes de Julio 2026" }),
    );
    for (const label of ["PDF · Ingreso", "XML · Ingreso"]) {
      expect(detail.queryAllByRole("button", { name: label })).toHaveLength(
        trae ? 1 : 0,
      );
      expect(screen.getAllByRole("button", { name: label })).toHaveLength(
        trae ? 2 : 1,
      );
    }
  });
});

const CREDIT_OPEN_DOCS: BillingSaasInvoice = {
  ...PAID,
  id: "inv-oct",
  periodKey: "2026-10",
  folio: "SAAS-2610-0006",
  cfdi: {
    statusView: "credit_open",
    series: "TLX",
    folio: 2,
    hasPdf: true,
    hasXml: true,
    repCount: 0,
    creditNote: false,
    id: "cfdi-oct",
    uuid: "1EA514B0-A789-5071-8AE6-8260F0312E0E",
    documents: [
      {
        id: "cfdi-oct",
        kind: "I",
        series: "TLX",
        folio: 2,
        uuid: "1EA514B0-A789-5071-8AE6-8260F0312E0E",
        stampedAt: "2026-11-01T12:00:00.000Z",
        hasPdf: true,
        hasXml: true,
      },
    ],
  },
};

const CASH_SEPT: BillingSaasInvoice = {
  ...PAID,
  id: "inv-sept",
  periodKey: "2026-09",
  folio: "SAAS-2609-0001",
  cfdi: {
    statusView: "invoiced_cash",
    series: "TLX",
    folio: 1,
    hasPdf: true,
    hasXml: true,
    repCount: 0,
    creditNote: false,
    id: "cfdi-sept",
    uuid: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  },
};

describe("BillingSaasInvoiceHistoryCard · detalle CF", () => {
  afterEach(() => {
    copyToClipboard.mockReset();
  });

  it("abre y cierra el detalle", async () => {
    const user = userEvent.setup();
    render(<BillingSaasInvoiceHistoryCard invoices={[CASH_SEPT]} />);

    expect(
      screen.queryByText("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de septiembre 2026" }),
    );
    expect(
      screen.getByRole("button", { name: "Ocultar detalle de septiembre 2026" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Ocultar detalle de septiembre 2026" }),
    );
    expect(
      screen.queryByText("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
    ).not.toBeInTheDocument();
  });

  it("deja dos meses abiertos a la vez", async () => {
    const user = userEvent.setup();
    render(
      <BillingSaasInvoiceHistoryCard invoices={[CREDIT_OPEN_DOCS, CASH_SEPT]} />,
    );

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de octubre 2026" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Ver detalle de septiembre 2026" }),
    );

    expect(
      screen.getByText("1EA514B0-A789-5071-8AE6-8260F0312E0E"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
    ).toBeInTheDocument();
  });

  it("lista tres comprobantes en el detalle", async () => {
    const user = userEvent.setup();
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...PAID,
            id: "inv-june",
            periodKey: "2026-06",
            cfdi: {
              statusView: "with_credit_note",
              series: "TLX",
              folio: 6,
              hasPdf: true,
              hasXml: true,
              repCount: 1,
              creditNote: true,
              id: "cfdi-i",
              documents: [
                {
                  id: "cfdi-i",
                  kind: "I",
                  series: "TLX",
                  folio: 6,
                  uuid: "73BC6148-8927-54A7-BBB5-D2EED4EB811F",
                  stampedAt: "2026-07-01T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-p",
                  kind: "P",
                  series: "TLXP",
                  folio: 4,
                  uuid: "5C0D92E7-41BA-4F36-9A12-7E60B3D8C945",
                  stampedAt: "2026-07-01T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-e",
                  kind: "E",
                  series: "TLXNC",
                  folio: 1,
                  uuid: "A83F17D2-6E5B-4C90-B7D4-02C9F1A6E358",
                  stampedAt: "2026-07-09T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
              ],
            },
          },
        ]}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de junio 2026" }),
    );
    const list = screen.getByRole("list", {
      name: "Comprobantes de Junio 2026",
    });
    expect(list).toHaveTextContent("Factura");
    expect(list).toHaveTextContent("Complemento de pago");
    expect(list).toHaveTextContent("Nota de crédito");
    expect(list).toHaveTextContent("73BC6148-8927-54A7-BBB5-D2EED4EB811F");
    expect(list).toHaveTextContent("5C0D92E7-41BA-4F36-9A12-7E60B3D8C945");
    expect(list).toHaveTextContent("A83F17D2-6E5B-4C90-B7D4-02C9F1A6E358");
  });

  it("muestra el complemento pendiente cuando credit_open no trae P", async () => {
    const user = userEvent.setup();
    render(<BillingSaasInvoiceHistoryCard invoices={[CREDIT_OPEN_DOCS]} />);

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de octubre 2026" }),
    );
    expect(screen.getByText("Complemento de pago")).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.complementPending),
    ).toBeInTheDocument();
  });

  it("copia el UUID y avisa si falla", async () => {
    const user = userEvent.setup();
    copyToClipboard.mockResolvedValueOnce(true);
    render(<BillingSaasInvoiceHistoryCard invoices={[CASH_SEPT]} />);

    await user.click(
      screen.getByRole("button", { name: "Ver detalle de septiembre 2026" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Copiar UUID de TLX 1" }),
    );
    expect(copyToClipboard).toHaveBeenCalledWith(
      "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    );
    expect(
      screen.getByRole("button", { name: billingCopy.saasInvoiceHistory.copied }),
    ).toBeInTheDocument();

    copyToClipboard.mockResolvedValueOnce(false);
    await user.click(
      screen.getByRole("button", { name: billingCopy.saasInvoiceHistory.copied }),
    );
    expect(
      screen.getAllByText(billingCopy.saasInvoiceHistory.copyFailed).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("sin comprobante no hay flecha", () => {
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

    expect(
      screen.queryByRole("button", { name: /Ver detalle de/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Aún no se emite; la revisamos")).toBeInTheDocument();
  });

  it("deja la devolución a la vista con el detalle cerrado", () => {
    const amount = formatBillingPriceCents(259028);
    const dateLabel = formatDate("2026-12-03T18:00:00.000Z");
    render(
      <BillingSaasInvoiceHistoryCard
        invoices={[
          {
            ...CASH_SEPT,
            reversals: [
              {
                kind: "refund",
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

    expect(
      screen.getByRole("button", { name: "Ver detalle de septiembre 2026" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("billing-history-reversal")).toHaveTextContent(
      billingCopy.saasInvoiceHistory.refundOpen(amount, dateLabel),
    );
  });
});
