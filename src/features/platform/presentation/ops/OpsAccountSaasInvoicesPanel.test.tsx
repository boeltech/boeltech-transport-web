import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformCollectionRow } from "../../domain/collections";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { OpsAccountSaasInvoicesPanel } from "./OpsAccountSaasInvoicesPanel";
import { opsFichasCopy } from "./opsFichasCopy";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  usePlatformCollectionsList: (...a: unknown[]) => mocks.list(...a),
}));

vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: {
    getInvoiceCfdis: vi.fn(),
    downloadPdf: vi.fn(),
    downloadXml: vi.fn(),
  },
}));

function row(over: Partial<PlatformCollectionRow> = {}): PlatformCollectionRow {
  return {
    id: "inv-1",
    tenantId: "t-1",
    subscriptionId: null,
    periodKey: "2026-09",
    periodStart: "2026-09-01T06:00:00.000Z",
    periodEnd: "2026-10-01T06:00:00.000Z",
    status: "paid",
    currency: "MXN",
    planCode: "FLOTA-S",
    stampsIncluded: 0,
    stampsUsed: 0,
    stampsOverage: 0,
    subtotalCents: 10000,
    taxCents: 1600,
    totalCents: 11600,
    amountDueCents: 0,
    amountPaidCents: 11600,
    issuedAt: "2026-10-01T12:00:00.000Z",
    dueDate: "2026-10-22T18:00:00.000Z",
    paidAt: "2026-10-05T12:00:00.000Z",
    voidedAt: null,
    voidReason: null,
    notes: null,
    daysOverdue: 0,
    origin: "auto_period_issue",
    lastPayment: null,
    createdAt: "2026-10-01T12:00:00.000Z",
    updatedAt: "2026-10-01T12:00:00.000Z",
    tenantName: "altiplano",
    subdomain: "altiplano",
    subscriptionStatus: "active",
    folio: "SAAS-2609-0001",
    account: { id: "acc-1", name: "Logística Altiplano" },
    productCode: "tlamx",
    concept: { periodKey: "2026-09", planCode: "FLOTA-S", motrices: 12, addons: [] },
    collection: { mode: "manual", hasPaymentMethod: false, manualMethod: null, lastAttempt: null },
    nextAction: null,
    cfdi: {
      statusView: "invoiced_cash",
      series: "TLX",
      folio: 1,
      uuid: "uuid-1",
      paymentMethodSat: "PUE",
      note: null,
      documents: [
        {
          id: "cfdi-i-1",
          kind: "I",
          series: "TLX",
          folio: 1,
          uuid: "uuid-1",
          stampedAt: "2026-10-05T12:00:00.000Z",
          hasPdf: true,
          hasXml: true,
        },
      ],
    },
    ...over,
  };
}

describe("OpsAccountSaasInvoicesPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lista facturas de la cuenta y enlaza Cobranza", () => {
    mocks.list.mockReturnValue({
      data: { data: [row()], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderWithTheme(<OpsAccountSaasInvoicesPanel accountId="acc-1" />);
    expect(mocks.list).toHaveBeenCalledWith(
      expect.objectContaining({ view: "all", accountId: "acc-1", pageSize: 10 }),
    );
    expect(screen.getByTestId("ops-account-saas-invoices")).toBeInTheDocument();
    expect(screen.getByText("SAAS-2609-0001")).toBeInTheDocument();
    expect(screen.getAllByText("TLX 1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: opsFichasCopy.account.saasInvoices.viewAll })).toHaveAttribute(
      "href",
      expect.stringContaining("account_id=acc-1"),
    );
    expect(screen.queryByRole("button", { name: /Reintentar|Reenviar/i })).not.toBeInTheDocument();
  });

  it("empty y error", () => {
    mocks.list.mockReturnValue({
      data: { data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    const { unmount } = renderWithTheme(<OpsAccountSaasInvoicesPanel accountId="acc-1" />);
    expect(screen.getByText(opsFichasCopy.account.saasInvoices.empty)).toBeInTheDocument();
    unmount();

    mocks.list.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    renderWithTheme(<OpsAccountSaasInvoicesPanel accountId="acc-1" />);
    expect(screen.getByText(opsFichasCopy.account.saasInvoices.error)).toBeInTheDocument();
  });

  it("F4: PDF/XML desde documents[] I+P+E sin fetch por fila", () => {
    mocks.list.mockReturnValue({
      data: {
        data: [
          row({
            cfdi: {
              statusView: "with_credit_note",
              series: "TLX",
              folio: 1,
              uuid: "uuid-1",
              paymentMethodSat: "PPD",
              note: null,
              documents: [
                {
                  id: "cfdi-i-1",
                  kind: "I",
                  series: "TLX",
                  folio: 1,
                  uuid: "uuid-1",
                  stampedAt: "2026-10-05T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-p-1",
                  kind: "P",
                  series: "TLX",
                  folio: 2,
                  uuid: "uuid-p",
                  stampedAt: "2026-10-08T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
                {
                  id: "cfdi-e-1",
                  kind: "E",
                  series: "TLX",
                  folio: 3,
                  uuid: "uuid-e",
                  stampedAt: "2026-10-09T12:00:00.000Z",
                  hasPdf: true,
                  hasXml: true,
                },
              ],
            },
          }),
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    renderWithTheme(<OpsAccountSaasInvoicesPanel accountId="acc-1" />);

    expect(platformSaasCfdiApi.getInvoiceCfdis).not.toHaveBeenCalled();
    expect(screen.getByText("Ingreso")).toBeInTheDocument();
    expect(screen.getByText("Complemento de pago")).toBeInTheDocument();
    expect(screen.getByText("Nota de crédito")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${opsFichasCopy.account.saasInvoices.downloadPdf} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${opsFichasCopy.account.saasInvoices.downloadXml} · Complemento de pago`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${opsFichasCopy.account.saasInvoices.downloadPdf} · Nota de crédito`,
      }),
    ).toBeEnabled();
  });
});
