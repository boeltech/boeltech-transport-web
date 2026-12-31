import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Routes } from "react-router-dom";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformAccountDetail } from "../../domain/accounts";
import { platformAccountsApi } from "../../infrastructure/platformAccountsApi";
import { PlatformAccountPage } from "./PlatformAccountPage";
import { opsFichasCopy } from "./opsFichasCopy";
import "./opsTokens.css";

const authState = vi.hoisted(() => ({
  role: "platform_support" as "platform_support" | "platform_owner",
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      email: "ops@test.com",
      firstName: "S",
      lastName: "P",
      platformRole: authState.role,
      scope: "platform" as const,
      mfaEnabled: true,
    },
  }),
}));
vi.mock("../../application/hooks/usePlatformBilling", () => ({
  usePlatformModules: () => ({ data: [{ code: "gps_tracking", name: "GPS tracking" }] }),
}));
vi.mock("../../infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: { getAccount: vi.fn(), getContacts: vi.fn() },
}));
vi.mock("./OpsTenantSaasArPanel", () => ({
  OpsTenantSaasArPanel: ({ tenantId }: { tenantId: string }) => <div data-testid={`ar-${tenantId}`} />,
}));
vi.mock("./OpsTenantActivityPanel", () => ({
  OpsTenantActivityPanel: ({ tenantId }: { tenantId: string }) => <div data-testid={`audit-${tenantId}`} />,
}));
vi.mock("./OpsAccountSaasInvoicesPanel", () => ({
  OpsAccountSaasInvoicesPanel: ({ accountId }: { accountId: string }) => (
    <div data-testid="ops-account-saas-invoices" id="facturas-saas">
      panel-{accountId}
    </div>
  ),
}));

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000 - 3_600_000).toISOString();

const SUB = {
  productCode: "tlamx",
  stage: "active" as const,
  accessStatus: "active" as const,
  subscriptionStatus: "active",
  planCode: "FLOTA-M",
  planName: "FLOTA-M",
  addonCodes: ["gps_tracking"],
  addons: [{ code: "gps_tracking", units: 38 }],
  healthScore: 62,
  trialEndsAt: null,
  currentPeriodEnd: inDays(6),
  adminActivationStatus: "activated" as const,
  adminActivationExpiresAt: null,
  quota: { metric: "stamps" as const, used: 1840, included: 2000 },
};

const DETAIL: PlatformAccountDetail = {
  id: "3f9a21c0-0000-0000-0000-000000000000",
  displayName: "Fletes Rápidos del Norte",
  legalName: null,
  rfc: "FRN090101XY2",
  stage: "trialing",
  stageNote: null,
  secondaryIndicator: null,
  requiresAttention: false,
  attentionReasons: [],
  subscriptions: [
    { ...SUB, id: "t-1", tenantName: "Fletes", subdomain: "fletesrn" },
    {
      ...SUB,
      id: "t-2",
      tenantName: "Fletes 2",
      subdomain: "fletes2",
      stage: "trialing",
      subscriptionStatus: "trialing",
      trialEndsAt: inDays(5),
      addons: [],
      addonCodes: [],
      adminActivationStatus: "pending",
      quota: null,
    },
  ],
  balance: {
    currency: "MXN",
    openCents: 348000,
    overdueCents: 0,
    maxDaysOverdue: 0,
    nextDueAt: inDays(5),
    lastAutoChargeStatus: null,
  },
  lastActivity: null,
  suggestedAction: { code: "open_account", subscriptionId: null },
  createdAt: "2025-03-14T12:00:00Z",
  kpis: {
    health: { score: 62, subscriptionId: "t-1", productCode: "tlamx" },
    balanceBySubscription: [{ subscriptionId: "t-1", productCode: "tlamx", openCents: 348000, overdueCents: 0 }],
    subscriptions: { total: 2, byStage: { active: 1, trialing: 1 } },
    nextEvent: { kind: "trial_ends", at: inDays(5), subscriptionId: "t-2", productCode: "tlamx" },
  },
  requiresAction: [
    { code: "invoice_due_soon", tone: "warn", subscriptionId: "t-1", productCode: "tlamx", amountCents: 348000, at: inDays(5), used: null, included: null },
    { code: "quota_near_limit", tone: "warn", subscriptionId: "t-1", productCode: "tlamx", amountCents: null, at: null, used: 1840, included: 2000 },
  ],
  recentActivity: [
    {
      at: "2026-11-25T16:42:00Z",
      action: "tenant_admin_activation_resent",
      actor: { type: "platform_user", email: "laura.r@boeltech.mx" },
      subscriptionId: "t-2",
      productCode: "tlamx",
      targetType: "tenant",
      metadata: {},
    },
  ],
  fiscalReceiver: null,
  cfdiSummary: null,
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTheme(
    <QueryClientProvider client={client}>
      <div className="platform-ops" data-ops-theme="light">
        <Routes>
          <Route path="/platform/accounts/:accountId" element={<PlatformAccountPage />} />
        </Routes>
      </div>
    </QueryClientProvider>,
    { route: [`/platform/accounts/${DETAIL.id}`] },
  );
}

describe("PlatformAccountPage (PLT-0001 F3 · X10, X11)", () => {
  beforeEach(() => {
    authState.role = "platform_support";
    vi.mocked(platformAccountsApi.getAccount).mockReset().mockResolvedValue(DETAIL);
    vi.mocked(platformAccountsApi.getContacts).mockReset().mockResolvedValue({
      contacts: [{ id: "c1", kind: "billing", name: null, email: "cobro@fletes.mx", phone: null, isPrimary: true }],
      access: [
        { subscriptionId: "t-1", productCode: "tlamx", subdomain: "fletesrn", adminActivationStatus: "activated", adminActivationExpiresAt: null, activeUsers: 14 },
      ],
    });
  });

  it("cabecera, aviso de cobro por vencer, KPIs y una tarjeta por suscripción", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "Fletes Rápidos del Norte" })).toBeInTheDocument();
    expect(screen.getByTestId("platform-account-meta")).toHaveTextContent(
      "FRN090101XY2 · cuenta 3f9a21c0 · cliente desde",
    );
    expect(screen.getByTestId("platform-account-meta")).toHaveTextContent("2 suscripciones");
    expect(screen.getByText("Cobro por vencer · $3,480.00")).toBeInTheDocument();

    const cards = screen.getAllByTestId("ops-subscription-card");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole("link", { name: opsFichasCopy.account.card.open })).toHaveAttribute(
      "href",
      `/platform/accounts/${DETAIL.id}/subscriptions/t-1`,
    );
    expect(within(cards[0]!).getByText("GPS tracking · 38 unidades")).toBeInTheDocument();
    expect(within(cards[1]!).getByText(opsFichasCopy.account.card.activation.pending, { exact: false })).toBeInTheDocument();

    const actions = screen.getByTestId("ops-account-required-actions");
    expect(within(actions).getByText(/Cobro por vencer el/)).toBeInTheDocument();
    expect(within(actions).getByText("Timbres al 92 %")).toBeInTheDocument();
    expect(within(screen.getByTestId("ops-account-recent-activity")).getByText("laura.r")).toBeInTheDocument();
  });

  it("solo lectura para support: sin «Registrar pago» ni acciones rápidas", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Fletes Rápidos del Norte" });
    expect(screen.queryByRole("button", { name: opsFichasCopy.account.registerPayment })).toBeNull();
    expect(screen.queryByTestId("ops-subscription-card-actions")).toBeNull();
  });

  it("owner: acciones rápidas por caso en la tarjeta (F-V5-2)", async () => {
    authState.role = "platform_owner";
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Fletes Rápidos del Norte" });
    const [active, trial] = screen.getAllByTestId("ops-subscription-card-actions");
    const q = opsFichasCopy.account.card.quick;
    expect(within(active!).getByRole("link", { name: q.changePlan })).toHaveAttribute(
      "href",
      `/platform/accounts/${DETAIL.id}/subscriptions/t-1?open=change-plan`,
    );
    expect(within(active!).queryByRole("button", { name: q.resend })).toBeNull();
    expect(within(trial!).getByRole("button", { name: q.resend })).toBeInTheDocument();
    expect(within(trial!).getByRole("link", { name: q.extendTrial })).toHaveAttribute(
      "href",
      `/platform/accounts/${DETAIL.id}/subscriptions/t-2?open=manage`,
    );
    expect(within(trial!).getByRole("link", { name: q.moreAria("Tlamx") })).toHaveAttribute(
      "href",
      `/platform/accounts/${DETAIL.id}/subscriptions/t-2`,
    );
  });

  it("resumen muestra sección Facturas SaaS", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Fletes Rápidos del Norte" });
    expect(screen.getByTestId("ops-account-saas-invoices")).toHaveTextContent(`panel-${DETAIL.id}`);
  });

  it("tabs: cobranza y auditoría por suscripción; contactos de solo lectura", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { level: 1, name: "Fletes Rápidos del Norte" });

    await user.click(screen.getByRole("tab", { name: opsFichasCopy.account.tabs.cobranza }));
    expect(screen.getByTestId("ar-t-1")).toBeInTheDocument();
    expect(screen.getByTestId("ar-t-2")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: opsFichasCopy.account.tabs.contactos }));
    const contacts = await screen.findByTestId("ops-account-contacts");
    expect(within(contacts).getByText(opsFichasCopy.account.contacts.readOnly)).toBeInTheDocument();
    expect(within(contacts).getByText("cobro@fletes.mx")).toBeInTheDocument();
    expect(within(contacts).getByText(/14 usuarios activos/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: opsFichasCopy.account.tabs.auditoria }));
    expect(screen.getByTestId("audit-t-2")).toBeInTheDocument();
  });

  it("cuenta inexistente → estado vacío", async () => {
    vi.mocked(platformAccountsApi.getAccount).mockRejectedValue(new Error("404"));
    renderPage();
    expect(await screen.findByText(opsFichasCopy.account.loadError)).toBeInTheDocument();
  });

  it("solo in_review: banner PAC sin «Faltan datos fiscales» + filas con enlace Cobranza", async () => {
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      fiscalReceiver: {
        legalName: "ESCUELA KEMPER URGATE",
        rfc: "EKU9003173C9",
        postalCode: "20928",
        taxRegime: "624",
        cfdiUse: "G03",
        billingEmail: "facturas@mecapa.mx",
        complete: true,
        missing: [],
        errors: [],
        updatedAt: "2026-12-01T12:00:00Z",
        updatedBy: { kind: "platform", id: "u1" },
      },
      cfdiSummary: {
        stampedYear: 4,
        waitingReceiver: 0,
        inReview: 2,
        repPending: 0,
        creditNoteRetry: 0,
        chargePending: 0,
        originalCheck: 0,
        cancelWaiting: 0,
        items: [
          {
            cfdiId: "cfdi-1",
            kind: "I",
            chargeFolio: "SAAS-2611-0005",
            tenantId: "t-1",
            saasInvoiceId: "inv-1",
            reason: "in_review",
            lastErrorKind: "config",
            lastErrorCode: "702",
          },
          {
            cfdiId: "cfdi-2",
            kind: "E",
            chargeFolio: "SAAS-2610-0006",
            tenantId: "t-1",
            saasInvoiceId: "inv-2",
            reason: "in_review",
            lastErrorKind: "config",
            lastErrorCode: "702",
          },
        ],
      },
    });
    renderPage();
    expect(await screen.findByTestId("ops-cfdi-banner-in-review")).toBeInTheDocument();
    expect(screen.queryByText(/Faltan datos fiscales/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Completar datos fiscales" })).toBeNull();
    expect(screen.getByText("2 comprobantes en revisión")).toBeInTheDocument();
    expect(screen.getByText(/4 timbradas este año · 2 en revisión/)).toBeInTheDocument();
    const actions = screen.getByTestId("ops-account-required-actions");
    expect(within(actions).getByText(/SAAS-2611-0005 está en revisión · no se pudo timbrar/)).toBeInTheDocument();
    expect(within(actions).getByText(/La nota de crédito de SAAS-2610-0006/)).toBeInTheDocument();
    expect(within(actions).getAllByRole("link", { name: "Ver en Cobranza" })[0]).toHaveAttribute(
      "href",
      "/platform/billing/ar?view=cfdi_attention&tenant_id=t-1",
    );
  });

  it("waiting_receiver: banner «Faltan datos» + CTA Completar datos", async () => {
    authState.role = "platform_owner";
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      fiscalReceiver: {
        legalName: null,
        rfc: null,
        postalCode: null,
        taxRegime: null,
        cfdiUse: "G03",
        billingEmail: null,
        complete: false,
        missing: ["legal_name", "rfc"],
        errors: [],
        updatedAt: null,
        updatedBy: { kind: null, id: null },
      },
      cfdiSummary: {
        stampedYear: 1,
        waitingReceiver: 1,
        inReview: 0,
        repPending: 0,
        creditNoteRetry: 0,
        chargePending: 0,
        originalCheck: 0,
        cancelWaiting: 0,
        items: [
          {
            cfdiId: "cfdi-w",
            kind: "I",
            chargeFolio: "SAAS-2612-0001",
            tenantId: "t-1",
            saasInvoiceId: "inv-w",
            reason: "waiting_receiver",
            lastErrorKind: null,
            lastErrorCode: null,
          },
        ],
      },
    });
    renderPage();
    expect(await screen.findByTestId("ops-cfdi-banner-waiting-receiver")).toBeInTheDocument();
    expect(screen.getByText("Faltan datos fiscales: 1 comprobante esperando")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Completar datos fiscales" })).toBeInTheDocument();
    expect(screen.getByText(/1 esperando datos/)).toBeInTheDocument();
  });

  it("cancel_waiting: dice que sigue vigente, no que está por emitirse", async () => {
    authState.role = "platform_owner";
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      cfdiSummary: {
        stampedYear: 3,
        waitingReceiver: 0,
        inReview: 0,
        repPending: 0,
        creditNoteRetry: 0,
        chargePending: 0,
        originalCheck: 0,
        cancelWaiting: 1,
        items: [
          {
            cfdiId: "cfdi-c",
            kind: "I",
            chargeFolio: "SAAS-2612-0002",
            tenantId: "t-1",
            saasInvoiceId: "inv-c",
            reason: "cancel_waiting",
            lastErrorKind: "unknown",
            lastErrorCode: "CANCEL_PENDING_NOTICE",
          },
        ],
      },
      fiscalReceiver: {
        legalName: "X",
        rfc: "EKU9003173C9",
        postalCode: "20928",
        taxRegime: "601",
        cfdiUse: "G03",
        billingEmail: null,
        complete: true,
        missing: [],
        errors: [],
        updatedAt: null,
        updatedBy: { kind: null, id: null },
      },
    });
    renderPage();
    const actions = await screen.findByTestId("ops-account-required-actions");
    expect(
      within(actions).getByText(
        "La factura de SAAS-2612-0002 sigue vigente · la cancelación sigue sin respuesta final del SAT",
      ),
    ).toBeInTheDocument();
    expect(within(actions).getByRole("link", { name: "Ver en Cobranza" })).toHaveAttribute(
      "href",
      "/platform/billing/ar?view=cfdi_attention&tenant_id=t-1",
    );
    expect(screen.getByText(/3 timbradas este año · 1 cancelación en proceso/)).toBeInTheDocument();
  });

  it("charge_pending: dice que espera a Stripe, no que está por emitirse", async () => {
    authState.role = "platform_owner";
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      cfdiSummary: {
        stampedYear: 3,
        waitingReceiver: 0,
        inReview: 0,
        repPending: 0,
        creditNoteRetry: 0,
        chargePending: 1,
        originalCheck: 0,
        cancelWaiting: 0,
        items: [
          {
            cfdiId: "cfdi-c",
            kind: "I",
            chargeFolio: "SAAS-2612-0002",
            tenantId: "t-1",
            saasInvoiceId: "inv-c",
            reason: "charge_pending",
            lastErrorKind: "unknown",
            lastErrorCode: "CHARGE_RESULT_PENDING",
          },
        ],
      },
      fiscalReceiver: {
        legalName: "X",
        rfc: "EKU9003173C9",
        postalCode: "20928",
        taxRegime: "601",
        cfdiUse: "G03",
        billingEmail: null,
        complete: true,
        missing: [],
        errors: [],
        updatedAt: null,
        updatedBy: { kind: null, id: null },
      },
    });
    renderPage();
    const actions = await screen.findByTestId("ops-account-required-actions");
    expect(
      within(actions).getByText(
        "La factura de SAAS-2612-0002 espera a que termine un cobro con tarjeta",
      ),
    ).toBeInTheDocument();
    expect(within(actions).queryByText(/está por emitirse/)).toBeNull();
    expect(within(actions).getByRole("link", { name: "Ver en Cobranza" })).toHaveAttribute(
      "href",
      "/platform/billing/ar?view=cfdi_attention&tenant_id=t-1",
    );
    expect(screen.getByText(/3 timbradas este año · 1 en espera de un cobro/)).toBeInTheDocument();
  });

  it("original_check: dice qué falta confirmar y se cuenta como por timbrar", async () => {
    authState.role = "platform_owner";
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      cfdiSummary: {
        stampedYear: 3,
        waitingReceiver: 0,
        inReview: 0,
        repPending: 0,
        creditNoteRetry: 0,
        chargePending: 0,
        originalCheck: 1,
        cancelWaiting: 0,
        items: [
          {
            cfdiId: "cfdi-c",
            kind: "I",
            chargeFolio: "SAAS-2612-0002",
            tenantId: "t-1",
            saasInvoiceId: "inv-c",
            reason: "original_check",
            lastErrorKind: "transport",
            lastErrorCode: "ORIGINAL_SAT_UNCONFIRMED",
          },
        ],
      },
      fiscalReceiver: {
        legalName: "X",
        rfc: "EKU9003173C9",
        postalCode: "20928",
        taxRegime: "601",
        cfdiUse: "G03",
        billingEmail: null,
        complete: true,
        missing: [],
        errors: [],
        updatedAt: null,
        updatedBy: { kind: null, id: null },
      },
    });
    renderPage();
    const actions = await screen.findByTestId("ops-account-required-actions");
    expect(
      within(actions).getByText(
        "La factura de SAAS-2612-0002 sigue en espera · falta confirmar en el SAT el estado de la factura anterior",
      ),
    ).toBeInTheDocument();
    expect(within(actions).queryByText(/está por emitirse/)).toBeNull();
    expect(within(actions).getByRole("link", { name: "Ver en Cobranza" })).toHaveAttribute(
      "href",
      "/platform/billing/ar?view=cfdi_attention&tenant_id=t-1",
    );
    expect(screen.getByText(/3 timbradas este año · 1 por timbrar/)).toBeInTheDocument();
  });

  it("retenidos: la línea lo dice y el aviso no promete que se timbran solos", async () => {
    authState.role = "platform_owner";
    const base = {
      tenantId: "t-1",
      saasInvoiceId: "inv-h",
      holdReason: "account_not_enabled" as const,
      lastErrorKind: null,
      lastErrorCode: null,
    };
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      cfdiSummary: {
        stampedYear: 3,
        waitingReceiver: 1,
        inReview: 0,
        repPending: 1,
        creditNoteRetry: 0,
        chargePending: 0,
        originalCheck: 0,
        cancelWaiting: 0,
        items: [
          { ...base, cfdiId: "p", kind: "P", chargeFolio: "TLXC-1", reason: "rep_pending" },
          { ...base, cfdiId: "i", kind: "I", chargeFolio: "TLXC-2", reason: "waiting_receiver" },
        ],
      },
    });
    renderPage();
    const actions = await screen.findByTestId("ops-account-required-actions");
    expect(
      within(actions).getByText(
        "El complemento de pago de TLXC-1 está en espera · la facturación de la cuenta no está activada",
      ),
    ).toBeInTheDocument();
    expect(
      within(actions).getByText("La factura de TLXC-2 espera datos fiscales"),
    ).toBeInTheDocument();
    const banner = screen.getByTestId("ops-cfdi-banner-waiting-receiver");
    expect(banner).toHaveTextContent("El administrador también puede completarlos en Tlamx › Tu plan.");
    expect(banner).not.toHaveTextContent("Se timbran solos");
  });

  it("complementos a mano y tarjeta en pausa salen en «Requiere acción»", async () => {
    vi.mocked(platformAccountsApi.getAccount).mockResolvedValue({
      ...DETAIL,
      requiresAction: [],
      externalComplements: { open: 2, overdue: 1, items: [{ id: "ec-1", status: "overdue" }, { id: "ec-2", status: "pending" }] },
      cardPauses: { count: 2, lastRejectedOn: "2026-12-09" },
    });
    renderPage();
    const actions = await screen.findByTestId("ops-account-required-actions");
    expect(actions).toHaveTextContent("Fuera de plazo");
    expect(actions).toHaveTextContent("2 complementos por hacer a mano");
    expect(within(actions).getByRole("button", { name: "Ver complemento" })).toBeInTheDocument();
    expect(actions).toHaveTextContent("2 cobros con la tarjeta en pausa");
  });
});
