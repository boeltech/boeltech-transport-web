import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsVoidSaasInvoiceSheet } from "./OpsVoidSaasInvoiceSheet";
import "./opsTokens.css";

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useVoidSaasInvoice: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const invoice = {
  id: "inv-1",
  tenantId: "t-1",
  subscriptionId: null,
  periodKey: "2026-10",
  periodStart: "2026-10-01T06:00:00.000Z",
  periodEnd: "2026-11-01T06:00:00.000Z",
  status: "open",
  currency: "MXN",
  planCode: "FLOTA-S",
  stampsIncluded: 0,
  stampsUsed: 0,
  stampsOverage: 0,
  subtotalCents: 190000,
  taxCents: 30400,
  totalCents: 221000,
  amountDueCents: 221000,
  amountPaidCents: 0,
  issuedAt: null,
  dueDate: null,
  paidAt: null,
  voidedAt: null,
  voidReason: null,
  notes: null,
  daysOverdue: 0,
  origin: "auto_period_issue",
  lastPayment: null,
  createdAt: "2026-10-01T12:00:00.000Z",
  updatedAt: "2026-10-01T12:00:00.000Z",
} as PlatformSaasInvoice;

describe("OpsVoidSaasInvoiceSheet F11", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders OpsRiskSheetShell with F11 structure", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <div className="platform-ops">
          <OpsVoidSaasInvoiceSheet
            invoice={invoice}
            folio="TLX-2611-0027"
            accountLabel="Autotransportes Ruta 57"
            cfdiStatusView="invoiced_credit"
            open
            onOpenChange={vi.fn()}
          />
        </div>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("ops-void-invoice-sheet")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Anular el cobro TLX-2611-0027" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Qué cambia")).toBeInTheDocument();
    expect(screen.getByText("Qué no cambia")).toBeInTheDocument();
    expect(screen.getByText("No se puede deshacer")).toBeInTheDocument();
    expect(screen.getByTestId("ops-void-reason-code")).toBeInTheDocument();
    expect(screen.getByTestId("ops-void-confirm")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Anular TLX-2611-0027" }),
    ).toBeInTheDocument();
    // Replacement aparece tras elegir motivo de error (cubierto en voidSaasInvoiceUi.test).
    expect(screen.queryByTestId("ops-void-replacement")).not.toBeInTheDocument();
  });
});
