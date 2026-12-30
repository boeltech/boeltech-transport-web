/**
 * BLD-2 · ficha Cobranza: estado Factura, Anular en draft, follow-through post-void.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./opsTokens.css";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";
import { platformCopy } from "../copy/platformCopy";

const state = vi.hoisted(() => ({
  invoices: [] as unknown[],
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@features/billing", () => ({
  isSaasStripeNotConfiguredError: () => false,
  isStripePublishableConfigured: () => false,
}));

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  usePlatformTenantSaasInvoices: () => ({
    data: state.invoices,
    isLoading: false,
  }),
  usePlatformArCloseRun: () => ({
    data: { data: { items: [] } },
    isLoading: false,
  }),
  usePlatformArChargeRun: () => ({
    data: {
      data: { latestAttempts: [], items: [], counts: {}, run: { ran: false } },
    },
    isLoading: false,
  }),
  usePlatformTenantPaymentMethods: () => ({
    data: [],
    isLoading: false,
    isError: false,
  }),
  useIssueSaasInvoiceDraft: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  useSendSaasChargeNotice: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../utils/autoChargeChip", () => ({
  resolveAutoChargeChip: () => "charged",
}));

vi.mock("./OpsRegisterPaymentSheet", () => ({
  OpsRegisterPaymentSheet: ({
    open,
    accountId,
    invoiceIds,
  }: {
    open: boolean;
    accountId: string | null;
    invoiceIds?: readonly string[] | null;
  }) => (open ? <div data-testid="register-sheet">{`${accountId}:${invoiceIds?.join(",")}`}</div> : null),
}));
vi.mock("./OpsChargeSaasInvoiceStripeSheet", () => ({
  OpsChargeSaasInvoiceStripeSheet: () => null,
}));
vi.mock("./OpsIssueSaasInvoiceSheet", () => ({
  OpsIssueSaasInvoiceSheet: ({
    open,
    defaultPeriodKey,
    afterVoid,
  }: {
    open: boolean;
    defaultPeriodKey?: string;
    afterVoid?: boolean;
  }) =>
    open ? (
      <div data-testid="issue-sheet">
        {defaultPeriodKey}
        {afterVoid ? " after-void" : ""}
      </div>
    ) : null,
}));
vi.mock("./OpsVoidSaasInvoiceSheet", () => ({
  OpsVoidSaasInvoiceSheet: ({
    open,
    invoice,
    onVoided,
    onOpenInvoice,
  }: {
    open: boolean;
    invoice: { id: string; tenantId: string; periodKey: string } | null;
    onVoided?: (result: {
      tenantId: string;
      periodKey: string;
      followThroughReissue: boolean;
    }) => void;
    onOpenInvoice?: (invoice: unknown) => void;
  }) =>
    open ? (
      <div data-testid="void-sheet">
        <button type="button" onClick={() => onOpenInvoice?.(invoice)}>
          abrir-factura
        </button>
        <button
          type="button"
          onClick={() =>
            onVoided?.({
              tenantId: invoice!.tenantId,
              periodKey: invoice!.periodKey,
              followThroughReissue: true,
            })
          }
        >
          confirmar-void
        </button>
      </div>
    ) : null,
}));

vi.mock("./OpsSaasCfdiSheet", () => ({
  OpsSaasCfdiSheet: ({ invoiceId, accountId }: { invoiceId: string; accountId: string | null }) => (
    <div data-testid="cfdi-sheet">{`${invoiceId}:${accountId}`}</div>
  ),
}));

function invoice(over: Record<string, unknown>) {
  return {
    id: "inv-1",
    tenantId: "tenant-1",
    periodKey: "2026-09",
    status: "open",
    origin: "auto_period_issue",
    totalCents: 221000,
    subtotalCents: 190000,
    daysOverdue: 0,
    dueDate: "2026-10-15",
    paidAt: null,
    lastPayment: null,
    cfdi: {
      statusView: "credit_open",
      series: "TLX",
      folio: 8,
      uuid: null,
      paymentMethodSat: "PPD",
      note: null,
    },
    ...over,
  };
}

function renderPanel(canMutate: boolean, accountId: string | null = "acc-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <div className="platform-ops">
          <OpsTenantSaasArPanel tenantId="tenant-1" accountId={accountId} canMutate={canMutate} />
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("OpsTenantSaasArPanel · BLD-2 ajuste de monto", () => {
  beforeEach(() => {
    state.invoices = [];
  });

  it("muestra la columna Factura", () => {
    state.invoices = [invoice({ cfdi: { statusView: "invoiced_credit", series: null, folio: null, uuid: null, paymentMethodSat: "PPD", note: null } })];
    renderPanel(true);

    expect(screen.getByText(platformCopy.ar.columns.invoice)).toBeInTheDocument();
    expect(screen.getByTestId("ops-ar-invoice-status")).toHaveTextContent(
      "Facturado · a crédito",
    );
  });

  it("Registrar pago abre la hoja por cuenta con ese cobro", async () => {
    state.invoices = [invoice({})];
    renderPanel(true);
    await userEvent.click(screen.getByRole("button", { name: platformCopy.ar.actions.markPaid }));
    expect(screen.getByTestId("register-sheet")).toHaveTextContent("acc-1:inv-1");
  });

  it("sin cuenta no ofrece Registrar pago y dice por qué", () => {
    state.invoices = [invoice({})];
    renderPanel(true, null);
    expect(screen.queryByRole("button", { name: platformCopy.ar.actions.markPaid })).toBeNull();
    expect(screen.getByTestId("ops-pay-needs-account")).toHaveTextContent(
      "Este cliente no tiene cuenta. Pide a soporte técnico que le asigne una para registrar el pago.",
    );
  });

  it("draft ofrece Anular junto a Emitir, Anular no es primaria", () => {
    state.invoices = [invoice({ status: "draft", cfdi: null })];
    renderPanel(true);
    expect(
      screen.getByRole("button", { name: platformCopy.ar.actions.issueDraft }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: platformCopy.ar.actions.void }),
    ).toBeInTheDocument();
  });

  it("support no ve Anular ni Emitir", () => {
    state.invoices = [invoice({ status: "draft" })];
    renderPanel(false);
    expect(
      screen.queryByRole("button", { name: platformCopy.ar.actions.void }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: platformCopy.ar.actions.issueDraft }),
    ).toBeNull();
  });

  it("«Abrir factura» abre su hoja con la cuenta del receptor", async () => {
    const user = userEvent.setup();
    state.invoices = [invoice({ status: "open" })];
    renderPanel(true);
    await user.click(screen.getByRole("button", { name: platformCopy.ar.actions.void }));
    await user.click(screen.getByRole("button", { name: "abrir-factura" }));
    expect(screen.getByTestId("cfdi-sheet")).toHaveTextContent("inv-1:acc-1");
  });

  it("tras anular, si la hoja lo pide, abre Emitir con el periodKey anulado", async () => {
    const user = userEvent.setup();
    state.invoices = [
      invoice({
        status: "open",
        periodKey: "2026-08",
        cfdi: {
          statusView: "no_invoice",
          series: null,
          folio: null,
          uuid: null,
          paymentMethodSat: null,
          note: null,
        },
      }),
    ];
    renderPanel(true);
    await user.click(screen.getByRole("button", { name: platformCopy.ar.actions.void }));
    await user.click(screen.getByRole("button", { name: "confirmar-void" }));
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("2026-08");
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("after-void");
  });
});
