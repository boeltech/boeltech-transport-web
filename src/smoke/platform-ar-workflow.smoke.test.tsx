/**
 * Smoke ADR-0072 WS-B — Cobros: emitir → open → registrar pago → pagado.
 * F3: «Registrar pago» usa la hoja por cuenta (POST /platform/accounts/:id/payments, RP1–RP3).
 * Pedido consola-hoy-y-cobranza F2: la ruta `/platform/billing/ar` es la pantalla Cobranza
 * (cierre en 3 pasos, antigüedad, vistas con conteo, una acción por fila).
 * Mock de API; no requiere backend ni Playwright.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  PlatformSaasArRow,
  PlatformSaasInvoiceDetail,
  PlatformUserJSON,
} from "@features/platform/domain/entities";
import { PlatformArLedgerPage } from "@features/platform/presentation/pages/PlatformArLedgerPage";
import { PlatformAuthProvider } from "@features/platform/presentation/providers/PlatformAuthProvider";
import {
  markPlatformFreshLoginSession,
  platformTokenStorage,
} from "@features/platform/infrastructure/platformTokenStorage";
import { platformCopy } from "@features/platform/presentation/copy/platformCopy";
import {
  opsCollectionsCopy,
  opsRegisterPaymentCopy,
} from "@features/platform/presentation/ops/opsCollectionsCopy";
import type { PlatformCollectionRow } from "@features/platform/domain/collections";

const TENANT_ID = "tenant-ar-1";

const mockListAr = vi.fn();
const mockIssue = vi.fn();
const mockMarkPaid = vi.fn();
const mockGetReconciliation = vi.fn();

vi.mock("@features/platform/infrastructure/platformApi", () => ({
  platformApi: {
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    getProfile: vi.fn(async () => ({
      id: "user-platform-ar",
      email: "platform@boeltech.com",
      firstName: "Platform",
      lastName: "Owner",
      platformRole: "platform_owner",
      scope: "platform",
      mfaEnabled: true,
      mfaEnabledAt: "2026-01-01T00:00:00.000Z",
    })),
    listAr: (...args: unknown[]) => mockListAr(...args),
    getArCloseRun: vi.fn(async (params?: { tenantId?: string }) => {
      const items = params?.tenantId
        ? [
            {
              tenantId: TENANT_ID,
              tenantName: "AR Demo",
              subdomain: "ar-demo",
              skipReason: "VOID_HOLD" as const,
              skipGroup: "actionable" as const,
              subscriptionStatus: "past_due",
              cutStatus: "draft",
              estimatedTotalCents: 185600,
              hasFrozenAmount: true,
              canIssueOverride: true,
              existingVoidInvoiceId: null,
              nonVoidInvoiceId: null,
            },
          ]
        : [];
      return {
        data: {
          periodKey: "2026-07",
          run: {
            ran: true,
            ranAt: "2026-08-01T06:05:00.000Z",
            issuedCount: 0,
            consideredCount: 0,
            errorsCount: 0,
          },
          counts: { actionable: 0, policy: 0 },
          items,
        },
        pagination: {
          page: 1,
          limit: 25,
          total: items.length,
          totalPages: 1,
        },
      };
    }),
    getArChargeRun: vi.fn().mockResolvedValue({
      data: {
        run: {
          ran: true,
          id: "charge-run-1",
          ranAt: "2026-08-01T06:10:00.000Z",
          trigger: "job_tick",
          considered: 0,
          charged: 0,
          errors: 0,
        },
        counts: {
          charged: 0,
          noPaymentMethod: 0,
          failed: 0,
          requiresAction: 0,
          processing: 0,
          skippedOther: 0,
        },
        items: [],
        latestAttempts: [],
      },
      pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
    }),
    issueSaasInvoice: (...args: unknown[]) => mockIssue(...args),
    markSaasInvoicePaid: (...args: unknown[]) => mockMarkPaid(...args),
    getTenantReconciliationJson: (...args: unknown[]) =>
      mockGetReconciliation(...args),
    voidSaasInvoice: vi.fn(),
    listTenantSaasInvoices: vi.fn().mockResolvedValue([]),
    listTenants: vi.fn().mockResolvedValue({
      data: [
        {
          id: "tenant-ar-1",
          name: "AR Demo",
          subdomain: "ar-demo",
          status: "active",
          subscriptionStatus: "past_due",
          planCode: "operacion_crecimiento",
          planName: "Crecimiento",
          declaredFleetBand: null,
          declaredFleetUnits: null,
          userCount: 1,
          branchCount: 1,
          tripCount: 0,
          createdAt: "2026-01-01T00:00:00.000Z",
          suspendedAt: null,
        },
      ],
      pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
    }),
    getTenantById: vi.fn().mockResolvedValue({
      data: {
        id: "tenant-ar-1",
        name: "AR Demo",
        subdomain: "ar-demo",
        status: "active",
        subscriptionStatus: "past_due",
        planCode: "operacion_crecimiento",
        planName: "Crecimiento",
        declaredFleetBand: null,
        declaredFleetUnits: null,
        userCount: 1,
        branchCount: 1,
        tripCount: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
        suspendedAt: null,
        usage: { userCount: 1, branchCount: 1, tripCount: 0 },
      },
    }),
  },
}));

/** F2: Cobranza lee /billing/ar (con vista y aditivos) y los agregados close-summary · aging · counts. */
function asCollectionRow(row: PlatformSaasArRow): PlatformCollectionRow {
  return {
    ...row,
    folio: row.status === "draft" ? null : "SAAS-2607-0001",
    account: { id: "acc-ar-1", name: "AR Demo" },
    productCode: "tlamx",
    concept: { periodKey: row.periodKey, planCode: row.planCode, motrices: 12, addons: [] },
    collection: { mode: "manual", hasPaymentMethod: false, manualMethod: null, lastAttempt: null },
    nextAction: row.status === "open" ? "register_payment" : null,
    // F4 saas-cfdi-cobros: aditivo `cfdi` (sin CFDI en este flujo).
    cfdi: null,
  };
}

const mockCollectionsList = vi.fn();
const mockRecordAccountPayment = vi.fn();

vi.mock("@features/platform/infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: {
    getAccount: vi.fn(async () => ({
      id: "acc-ar-1",
      displayName: "AR Demo",
      rfc: "ARD010101AA1",
      subscriptions: [
        { id: TENANT_ID, productCode: "tlamx", accessStatus: "active", activeUsers: 3, suspendReasonCode: null },
      ],
    })),
  },
}));

vi.mock("@features/platform/infrastructure/platformCollectionsApi", () => ({
  platformCollectionsApi: {
    list: (...args: unknown[]) => mockCollectionsList(...args),
    recordAccountPayment: (...args: unknown[]) => mockRecordAccountPayment(...args),
    getCounts: vi.fn(async () => ({
      toCollect: 0,
      overdue: 0,
      exceptions: 0,
      exceptionsDetail: { autoCharge: 0, issuance: 0, issuancePeriodKey: "2026-07" },
      paid: 0,
      all: 0,
      cfdiAttention: 0,
    })),
    getAging: vi.fn(async () => ({
      totalOpenCents: 0,
      buckets: [
        { id: "current", cents: 0, invoices: 0, accounts: 0 },
        { id: "d1_30", cents: 0, invoices: 0, accounts: 0 },
        { id: "d31_60", cents: 0, invoices: 0, accounts: 0 },
        { id: "d60_plus", cents: 0, invoices: 0, accounts: 0 },
      ],
    })),
    getCloseSummary: vi.fn(async (periodKey: string) => ({
      periodKey,
      issuance: { ran: true, issued: 0, issuedAt: "2026-08-01T06:05:00.000Z", exceptions: [] },
      autoCharge: { charged: 0, chargedCents: 0, failed: 0, requiresAction: 0, processing: 0 },
      manual: { open: 0, openCents: 0, accounts: [] },
      carryOverOverdue: { invoices: 0, cents: 0, accounts: 0 },
      // F4 saas-cfdi-cobros: paso 4 «Facturación» (el mapper real siempre lo llena).
      invoicing: { cash: 0, credit: 0, attention: 0, repPending: 0, repDeadline: null },
    })),
  },
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

const PLATFORM_USER: PlatformUserJSON = {
  id: "user-platform-ar",
  email: "platform@boeltech.com",
  firstName: "Platform",
  lastName: "Owner",
  platformRole: "platform_owner",
  scope: "platform",
  mfaEnabled: true,
  mfaEnabledAt: "2026-01-01T00:00:00.000Z",
};

function baseInvoice(
  overrides: Partial<PlatformSaasArRow> = {},
): PlatformSaasArRow {
  return {
    id: "inv-ar-1",
    tenantId: TENANT_ID,
    subscriptionId: "sub-1",
    periodKey: "2026-07",
    periodStart: "2026-07-01T06:00:00.000Z",
    periodEnd: "2026-08-01T06:00:00.000Z",
    status: "open",
    currency: "MXN",
    planCode: "operacion_crecimiento",
    stampsIncluded: 380,
    stampsUsed: 390,
    stampsOverage: 10,
    subtotalCents: 160000,
    taxCents: 25600,
    totalCents: 185600,
    amountDueCents: 185600,
    amountPaidCents: 0,
    issuedAt: "2026-08-01T16:00:00.000Z",
    dueDate: "2026-08-15T16:00:00.000Z",
    paidAt: null,
    voidedAt: null,
    voidReason: null,
    notes: null,
    daysOverdue: 0,
    origin: "manual",
    lastPayment: null,
    createdAt: "2026-08-01T16:00:00.000Z",
    updatedAt: "2026-08-01T16:00:00.000Z",
    tenantName: "AR Demo",
    subdomain: "ar-demo",
    subscriptionStatus: "past_due",
    ...overrides,
  };
}

function seedPlatformSession() {
  localStorage.clear();
  sessionStorage.clear();
  platformTokenStorage.setToken("smoke-platform-ar-token");
  platformTokenStorage.setRefreshToken("smoke-platform-ar-refresh");
  platformTokenStorage.setUser(PLATFORM_USER);
  markPlatformFreshLoginSession();
}

function renderAr(initialEntry = `/platform/billing/ar?tenant_id=${TENANT_ID}`) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PlatformAuthProvider>
          <Routes>
            <Route path="/platform/billing/ar" element={<PlatformArLedgerPage />} />
          </Routes>
        </PlatformAuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("platform-ar-workflow smoke", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedPlatformSession();
    mockCollectionsList.mockImplementation(async (...args: unknown[]) => {
      const res = (await mockListAr(...args)) as {
        data: PlatformSaasArRow[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
      return { ...res, data: res.data.map(asCollectionRow) };
    });
    mockListAr.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
    });
    mockGetReconciliation.mockResolvedValue({
      tenantId: TENANT_ID,
      tenantName: "AR Demo",
      subdomain: "ar-demo",
      periodKey: "2026-07",
      planCode: "operacion_crecimiento",
      planName: "Crecimiento",
      monthlyPriceCents: 150000,
      billingCycle: "monthly",
      status: "past_due",
      includedStamps: 380,
      stampsUsed: 390,
      overageStamps: 10,
      overagePriceCents: 1000,
      overageTotalCents: 10000,
      activeModules: [],
      modulesTotalCents: 0,
      subtotalCents: 160000,
      ivaCents: 25600,
      totalCents: 185600,
    });
  });

  it("list empty → issue open → registrar pago (cuenta) → paid", async () => {
    const user = userEvent.setup();
    const issued = baseInvoice({ status: "open" });
    const paid: PlatformSaasInvoiceDetail = {
      ...issued,
      status: "paid",
      amountDueCents: 0,
      amountPaidCents: 185600,
      paidAt: "2026-08-03T18:00:00.000Z",
      items: [],
      payments: [],
    };

    mockIssue.mockImplementation(async () => {
      mockListAr.mockResolvedValue({
        data: [issued],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      });
      return { ...issued, items: [], payments: [] };
    });

    mockRecordAccountPayment.mockImplementation(async () => {
      mockListAr.mockResolvedValue({
        data: [
          baseInvoice({
            status: "paid",
            amountDueCents: 0,
            amountPaidCents: 185600,
            paidAt: paid.paidAt,
          }),
        ],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      });
      return { paymentGroupId: "g-1", invoiceIds: [paid.id], reactivatedTenantIds: [], replayed: false };
    });

    renderAr();

    // URL arranca con tenant_id → empty filtrado (S1+S2), no empty.to_collect.
    expect(
      await screen.findByText(opsCollectionsCopy.emptyFiltered.title),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: /^Cierre de / }),
    ).toBeInTheDocument();
    expect(mockCollectionsList).toHaveBeenCalledWith(
      expect.objectContaining({ view: "to_collect", tenantId: TENANT_ID }),
    );

    await user.click(
      screen.getByRole("button", { name: opsCollectionsCopy.issueManual }),
    );

    const issueDialog = await screen.findByRole("dialog");
    const periodInput = within(issueDialog).getByLabelText(
      platformCopy.ar.issue.periodKey,
    );
    await user.clear(periodInput);
    await user.type(periodInput, "2026-07");

    await waitFor(() => {
      expect(mockGetReconciliation).toHaveBeenCalledWith(TENANT_ID, "2026-07");
    });

    await user.click(
      within(issueDialog).getByRole("button", {
        name: platformCopy.ar.issue.submit,
      }),
    );

    await waitFor(() => {
      expect(mockIssue).toHaveBeenCalledWith(
        TENANT_ID,
        expect.objectContaining({
          periodKey: "2026-07",
          status: "open",
          dueDays: 14,
        }),
      );
    });

    expect((await screen.findAllByText("AR Demo")).length).toBeGreaterThan(0);
    expect(screen.getByText("SAAS-2607-0001")).toBeInTheDocument();
    expect(
      screen.getAllByText(opsCollectionsCopy.rowStatus.warn).length,
    ).toBeGreaterThan(0);

    await user.click(
      screen.getAllByRole("button", { name: opsCollectionsCopy.actions.register_payment })[0]!,
    );

    const payDialog = await screen.findByRole("dialog");
    expect(await within(payDialog).findByTestId("ops-pay-total")).toHaveTextContent("$1,856.00 MXN");
    await user.type(
      within(payDialog).getByLabelText(opsRegisterPaymentCopy.reference.spei.label),
      "2026080340014BMOV0000412345678",
    );
    await user.click(within(payDialog).getByTestId("ops-pay-submit"));

    await waitFor(() => {
      expect(mockRecordAccountPayment).toHaveBeenCalledWith(
        "acc-ar-1",
        expect.objectContaining({
          invoiceIds: ["inv-ar-1"],
          amountCents: 185600,
          method: "spei",
          reference: "2026080340014BMOV0000412345678",
          reactivateAccess: false,
        }),
      );
    });
    expect(mockMarkPaid).not.toHaveBeenCalled();

    expect(
      (await screen.findAllByText(opsCollectionsCopy.rowStatus.ok)).length,
    ).toBeGreaterThan(0);
  });
});
