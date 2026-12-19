import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./opsTokens.css";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";

const state = vi.hoisted(() => ({
  invoices: [] as unknown[],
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
    data: [],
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
    mutateAsync: vi.fn(),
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

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <div className="platform-ops">
          <OpsTenantSaasArPanel tenantId="tenant-1" canMutate={false} />
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("OpsTenantSaasArPanel · W-11 reverso", () => {
  beforeEach(() => {
    state.invoices = [
      {
        id: "inv-1",
        tenantId: "tenant-1",
        periodKey: "2026-11",
        status: "paid",
        origin: "auto_period_issue",
        totalCents: 259028,
        daysOverdue: 0,
        dueDate: "2026-12-15",
        paidAt: "2026-12-03T18:00:00.000Z",
        lastPayment: { method: "stripe" },
        reversals: [
          {
            kind: "refund",
            amountCents: 259028,
            at: "2026-12-03T18:00:00.000Z",
            closedAt: null,
            status: "open",
            reason: null,
            evidenceDueAt: null,
          },
          {
            kind: "dispute",
            amountCents: 259028,
            at: "2026-12-04T18:00:00.000Z",
            closedAt: null,
            status: "open",
            reason: null,
            evidenceDueAt: null,
          },
        ],
      },
    ];
  });

  it("refund open termina en trámite; contracargo open sigue abierto", () => {
    renderPanel();
    expect(screen.getByText(/Devolución · .+ · en trámite/)).toBeInTheDocument();
    expect(screen.getByText(/Contracargo · .+ · abierto/)).toBeInTheDocument();
    expect(screen.queryByText(/Devolución · .+ · abierto/)).not.toBeInTheDocument();
  });
});
