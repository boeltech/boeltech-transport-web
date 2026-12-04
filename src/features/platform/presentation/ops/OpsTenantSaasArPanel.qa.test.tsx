/**
 * QA E6 · pedido 2026-09-22-saas-auto-issue-period-closed — gating de «Nuevo cobro» en la ficha
 * (PRD D5/D7/D9 · DP5) sobre la consola Ops, que reemplazó a `TenantSaasArCard` (f0d05691).
 *
 * - Política (trial/paused/canceled) → banner de política, sin «Nuevo cobro».
 * - Void-hold con monto congelado → «Nuevo cobro» (override 1:1) solo para owner.
 * - Skip sin monto congelado (snapshot NULL) → sin «Nuevo cobro» (DP5).
 * - Cargo no-void del periodo (lista del tenant o `non_void_invoice_id` del close-run) → sin «Nuevo cobro».
 * - Support (`canMutate=false`) nunca ve «Nuevo cobro» (D9).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./opsTokens.css";
import { OpsTenantSaasArPanel } from "./OpsTenantSaasArPanel";
import { platformCopy } from "../copy/platformCopy";
import { getLastClosedMexicoCityPeriodKey } from "../utils/billingPeriod";

const state = vi.hoisted(() => ({
  invoices: [] as unknown[],
  closeRunItems: [] as unknown[],
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@features/billing", () => ({
  isSaasStripeNotConfiguredError: () => false,
  isStripePublishableConfigured: () => false,
}));

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  usePlatformTenantSaasInvoices: () => ({ data: state.invoices, isLoading: false }),
  usePlatformArCloseRun: () => ({
    data: { data: { items: state.closeRunItems } },
    isLoading: false,
  }),
  usePlatformArChargeRun: () => ({
    data: { data: { latestAttempts: [], items: [], counts: {}, run: { ran: false } } },
    isLoading: false,
  }),
  usePlatformTenantPaymentMethods: () => ({ data: [], isLoading: false, isError: false }),
  useIssueSaasInvoiceDraft: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("../utils/autoChargeChip", () => ({
  resolveAutoChargeChip: () => "charged",
}));
vi.mock("./OpsIssueSaasInvoiceSheet", () => ({ OpsIssueSaasInvoiceSheet: () => null }));
vi.mock("./OpsMarkSaasInvoicePaidSheet", () => ({ OpsMarkSaasInvoicePaidSheet: () => null }));
vi.mock("./OpsChargeSaasInvoiceStripeSheet", () => ({ OpsChargeSaasInvoiceStripeSheet: () => null }));
vi.mock("./OpsVoidSaasInvoiceSheet", () => ({ OpsVoidSaasInvoiceSheet: () => null }));

const PERIOD = getLastClosedMexicoCityPeriodKey();
const ISSUE = platformCopy.ar.actions.issue;

function item(over: Record<string, unknown>) {
  return {
    tenantId: "tenant-1",
    tenantName: "QA",
    subdomain: "qa",
    skipReason: "VOID_HOLD",
    skipGroup: "actionable",
    subscriptionStatus: "active",
    cutStatus: "draft",
    estimatedTotalCents: 174000,
    hasFrozenAmount: true,
    canIssueOverride: true,
    existingVoidInvoiceId: "inv-void",
    nonVoidInvoiceId: null,
    ...over,
  };
}

function invoice(status: string) {
  return {
    id: `inv-${status}`,
    tenantId: "tenant-1",
    periodKey: PERIOD,
    status,
    origin: "auto_period_issue",
    totalCents: 174000,
    daysOverdue: 0,
    dueDate: "2026-12-15",
    paidAt: null,
    lastPayment: null,
  };
}

function renderPanel(canMutate: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

describe("QA E6 · OpsTenantSaasArPanel gating de «Nuevo cobro» (D5/D7/D9/DP5)", () => {
  beforeEach(() => {
    state.invoices = [];
    state.closeRunItems = [];
  });

  it("política (trial): banner de política y sin «Nuevo cobro» aunque sea owner", () => {
    state.closeRunItems = [
      item({
        skipReason: "SUB_NOT_ELIGIBLE",
        skipGroup: "policy",
        subscriptionStatus: "trialing",
        canIssueOverride: false,
        hasFrozenAmount: false,
        existingVoidInvoiceId: null,
      }),
    ];
    renderPanel(true);
    expect(screen.getByTestId("ops-ar-skip-banner")).toHaveTextContent(platformCopy.ar.card.skipBannerPolicy);
    expect(screen.queryByRole("button", { name: ISSUE })).toBeNull();
  });

  it("void-hold con monto congelado: owner ve «Nuevo cobro»; support no (D9)", () => {
    state.invoices = [invoice("void")];
    state.closeRunItems = [item({})];
    const { unmount } = renderPanel(true);
    expect(screen.getByTestId("ops-ar-skip-banner")).toHaveTextContent(platformCopy.ar.card.skipBannerTitle);
    expect(screen.getByRole("button", { name: ISSUE })).toBeInTheDocument();
    unmount();

    renderPanel(false);
    expect(screen.queryByRole("button", { name: ISSUE })).toBeNull();
  });

  it("snapshot NULL (override sin monto congelado): sin «Nuevo cobro» (DP5)", () => {
    state.closeRunItems = [
      item({ skipReason: "MODULES_SNAPSHOT_NULL", hasFrozenAmount: false, existingVoidInvoiceId: null }),
    ];
    renderPanel(true);
    expect(screen.queryByRole("button", { name: ISSUE })).toBeNull();
  });

  it("cargo no-void del periodo: sin «Nuevo cobro» (por la lista del tenant o por non_void_invoice_id)", () => {
    state.invoices = [invoice("open")];
    const { unmount } = renderPanel(true);
    expect(screen.queryByRole("button", { name: ISSUE })).toBeNull();
    unmount();

    state.invoices = [];
    state.closeRunItems = [item({ nonVoidInvoiceId: "inv-open" })];
    renderPanel(true);
    expect(screen.queryByRole("button", { name: ISSUE })).toBeNull();
  });
});
