import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./opsTokens.css";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";
import { platformCopy } from "../copy/platformCopy";
import { formatBillingPeriodKey } from "../utils/platformBillingFormatters";
import { formatDate } from "@shared/utils/dateUtils";
import { formatCollectionsNoticeAt, opsCollectionsCopy } from "./opsCollectionsCopy";

const state = vi.hoisted(() => ({
  invoices: [] as unknown[],
  sendNotice: vi.fn(),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@features/billing", () => ({
  isSaasStripeNotConfiguredError: () => false,
  isStripePublishableConfigured: () => true,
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
    data: [{ id: "pm-1", isDefault: true, last4: "4242" }],
    isLoading: false,
    isError: false,
  }),
  useIssueSaasInvoiceDraft: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  useSendSaasChargeNotice: () => ({
    mutateAsync: state.sendNotice,
    isPending: false,
  }),
}));

vi.mock("../utils/autoChargeChip", () => ({
  resolveAutoChargeChip: () => "charged",
}));
vi.mock("./OpsIssueSaasInvoiceSheet", () => ({
  OpsIssueSaasInvoiceSheet: () => null,
}));
vi.mock("./OpsMarkSaasInvoicePaidSheet", () => ({
  OpsMarkSaasInvoicePaidSheet: () => null,
}));
vi.mock("./OpsChargeSaasInvoiceStripeSheet", () => ({
  OpsChargeSaasInvoiceStripeSheet: () => null,
}));
vi.mock("./OpsVoidSaasInvoiceSheet", () => ({
  OpsVoidSaasInvoiceSheet: () => null,
}));

function invoice(over: Record<string, unknown> = {}) {
  return {
    id: "inv-1",
    tenantId: "tenant-1",
    periodKey: "2026-11",
    status: "open",
    origin: "auto_period_issue",
    totalCents: 259028,
    daysOverdue: 0,
    dueDate: "2026-12-15",
    paidAt: null,
    lastPayment: null,
    collection: {
      mode: "auto_stripe",
      hasPaymentMethod: true,
      manualMethod: null,
      lastAttempt: null,
      state: "new_card",
      cardRailEnabled: true,
      noticeAction: "request_new_card",
    },
    ...over,
  };
}

function renderPanel(canMutate: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <div className="platform-ops">
          <OpsTenantSaasArPanel tenantId="tenant-1" canMutate={canMutate} />
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("OpsTenantSaasArPanel · C2.8 new_card", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    state.invoices = [invoice()];
    state.sendNotice.mockReset();
  });

  it("en new_card oculta Cobrar con Stripe y ofrece Pedir nueva tarjeta", () => {
    renderPanel(true);
    expect(
      screen.queryByRole("button", {
        name: platformCopy.ar.actions.chargeStripe,
      }),
    ).toBeNull();
    expect(
      screen.getByRole("button", {
        name: opsCollectionsCopy.notice.request_new_card,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: platformCopy.ar.actions.markPaid }),
    ).toBeInTheDocument();
  });

  it("support no ve el envío", () => {
    renderPanel(false);
    expect(
      screen.queryByRole("button", {
        name: opsCollectionsCopy.notice.request_new_card,
      }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: platformCopy.ar.actions.chargeStripe,
      }),
    ).toBeNull();
  });

  it("con otra tarjeta el estado deja new_card y vuelve Cobrar con Stripe", () => {
    state.invoices = [
      invoice({
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: null,
          state: "retry",
          cardRailEnabled: true,
        },
      }),
    ];
    renderPanel(true);
    expect(
      screen.getByRole("button", {
        name: platformCopy.ar.actions.chargeStripe,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: opsCollectionsCopy.notice.request_new_card,
      }),
    ).toBeNull();
  });

  it("C6: con aviso enviado mes, vencimiento y hora no se parten; la espera es texto", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T16:50:00.000Z"));
    const next = "2026-12-03T16:50:00.000Z";
    state.invoices = [
      invoice({
        lastNoticeAt: "2026-12-02T16:50:00.000Z",
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: null,
          state: "new_card",
          cardRailEnabled: true,
          noticeAction: "request_new_card",
          lastNoticeAt: "2026-12-02T16:50:00.000Z",
          manualNoticeNextAllowedAt: next,
        },
      }),
    ];
    renderPanel(true);
    const period = screen.getByText(formatBillingPeriodKey("2026-11"));
    expect(period.className).toMatch(/whitespace-nowrap/);
    const due = screen.getByText(formatDate("2026-12-15"));
    expect(due.className).toMatch(/whitespace-nowrap/);
    expect(
      screen.queryByRole("button", {
        name: opsCollectionsCopy.notice.request_new_card,
      }),
    ).toBeNull();
    const wait = screen.getByTestId("ops-notice-wait");
    expect(wait.className).toMatch(/ops-type-caption/);
    expect(wait).toHaveTextContent("siguiente aviso:");
    expect(wait).toHaveTextContent(formatCollectionsNoticeAt(next));
    expect(
      screen.getByRole("button", { name: platformCopy.ar.actions.void }),
    ).toBeInTheDocument();
  });
});
