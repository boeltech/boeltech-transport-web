import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformAccountListItem } from "../../domain/accounts";
import { platformAccountsApi } from "../../infrastructure/platformAccountsApi";
import { platformProductsApi } from "../../infrastructure/platformProductsApi";
import { OpsAccountsListPage, accountActionHref } from "./OpsAccountsListPage";
import { OpsProductScopeProvider } from "./OpsProductScopeProvider";
import { OpsThemeProvider } from "./OpsThemeProvider";
import { opsAccountsCopy } from "./opsAccountsCopy";
import { getLifecycleStageLabel } from "../config/platformLifecycleConfig";
import "./opsTokens.css";

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      email: "owner@test.com",
      firstName: "O",
      lastName: "W",
      platformRole: "platform_owner" as const,
      scope: "platform" as const,
      mfaEnabled: true,
    },
  }),
}));

vi.mock("../../application/hooks/usePlatformBilling", () => ({
  usePlatformModules: () => ({ data: [{ code: "gps_tracking", name: "Seguimiento GPS" }] }),
}));

vi.mock("../../infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: { listAccounts: vi.fn(), getCounts: vi.fn() },
}));

vi.mock("../../infrastructure/platformProductsApi", () => ({
  platformProductsApi: {
    listProducts: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
}));

const SUB_EXTRA = {
  healthScore: 80,
  trialEndsAt: null,
  currentPeriodEnd: null,
  adminActivationStatus: "activated" as const,
  adminActivationExpiresAt: null,
  quota: null,
};

const FLETES: PlatformAccountListItem = {
  id: "acc-fletes",
  displayName: "Fletes Rápidos",
  legalName: null,
  rfc: "FRA010101AB1",
  stage: "trialing",
  stageNote: {
    subscriptionId: "t-2",
    productCode: "tlamx",
    stage: "trialing",
    reasonCode: "trial",
    trialEndsAt: null,
  },
  secondaryIndicator: {
    axis: "usage",
    tone: "warn",
    code: "quota_near_limit",
    subscriptionId: "t-1",
    productCode: "tlamx",
    metric: "stamps",
    used: 920,
    included: 1000,
    score: null,
  },
  requiresAttention: false,
  attentionReasons: [],
  subscriptions: [
    {
      id: "t-1",
      productCode: "tlamx",
      tenantName: "Fletes",
      subdomain: "fletes",
      stage: "active",
      accessStatus: "active",
      subscriptionStatus: "active",
      planCode: "flota",
      planName: "Flota",
      addonCodes: ["gps_tracking"],
      addons: [{ code: "gps_tracking", units: 38 }],
      ...SUB_EXTRA,
    },
    {
      id: "t-2",
      productCode: "tlamx",
      tenantName: "Fletes 2",
      subdomain: "fletes2",
      stage: "trialing",
      accessStatus: "active",
      subscriptionStatus: "trialing",
      planCode: "arranque",
      planName: "Arranque",
      addonCodes: [],
      addons: [],
      ...SUB_EXTRA,
    },
  ],
  balance: {
    currency: "MXN",
    openCents: 348000,
    overdueCents: 0,
    maxDaysOverdue: 0,
    nextDueAt: new Date(Date.now() + 5 * 86_400_000 - 3_600_000).toISOString(),
    lastAutoChargeStatus: null,
  },
  lastActivity: null,
  suggestedAction: { code: "open_account", subscriptionId: null },
  createdAt: "2025-03-14T12:00:00Z",
};

const MORA: PlatformAccountListItem = {
  ...FLETES,
  id: "acc-mora",
  displayName: "Mora SA",
  rfc: null,
  stage: "at_risk",
  stageNote: { ...FLETES.stageNote!, subscriptionId: "t-9", stage: "at_risk", reasonCode: "past_due" },
  secondaryIndicator: null,
  requiresAttention: true,
  attentionReasons: [{ code: "cxc_overdue", subscriptionId: "t-9", productCode: "tlamx" }],
  subscriptions: [{ ...FLETES.subscriptions[0]!, id: "t-9", subdomain: "mora", stage: "at_risk" }],
  balance: {
    currency: "MXN",
    openCents: 116000,
    overdueCents: 116000,
    maxDaysOverdue: 12,
    nextDueAt: null,
    lastAutoChargeStatus: "failed",
  },
  lastActivity: {
    at: "2026-11-27T18:04:11Z",
    action: "saas_invoice_issued",
    actor: { type: "system", email: null },
    subscriptionId: "t-9",
    productCode: "tlamx",
  },
  suggestedAction: { code: "view_collections", subscriptionId: "t-9" },
};

function renderPage(route = "/platform/tenants") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithTheme(
    <QueryClientProvider client={client}>
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <OpsProductScopeProvider>
            <OpsAccountsListPage />
          </OpsProductScopeProvider>
        </OpsThemeProvider>
      </div>
    </QueryClientProvider>,
    { route: [route] },
  );
}

describe("OpsAccountsListPage (PLT-0001 F2)", () => {
  beforeEach(() => {
    vi.mocked(platformAccountsApi.listAccounts).mockReset().mockResolvedValue({
      data: [MORA, FLETES],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
    vi.mocked(platformAccountsApi.getCounts).mockReset().mockResolvedValue({
      all: 2,
      requires_attention: 1,
      trialing: 1,
      overdue_balance: 1,
      suspended: 0,
      allProducts: 3,
    });
    vi.mocked(platformProductsApi.listProducts)
      .mockReset()
      .mockResolvedValue([{ code: "tlamx", name: "Tlamx", monogram: "tx", usageUnits: [] }]);
    vi.mocked(platformProductsApi.getPreferences)
      .mockReset()
      .mockResolvedValue({ productScope: null });
  });

  it("una fila por cuenta con ProductChip, etapa + nota, indicador, saldo y acción", async () => {
    renderPage();
    const rows = await screen.findAllByTestId("ops-account-row");
    expect(rows).toHaveLength(2);

    const fletes = rows[1]!;
    expect(within(fletes).getByRole("link", { name: "Fletes Rápidos" })).toHaveAttribute(
      "href",
      "/platform/accounts/acc-fletes",
    );
    // V4 F-3 / F-4: «cliente desde» y «vence en N días».
    expect(within(fletes).getByText(/cliente desde/)).toBeInTheDocument();
    expect(within(fletes).getByTestId("ops-account-balance-note")).toHaveTextContent("vence en 5 días");
    expect(within(fletes).getAllByTestId("ops-product-chip")).toHaveLength(2);
    expect(within(fletes).getByTestId("ops-account-stage-note")).toHaveTextContent(
      "Tlamx · en prueba",
    );
    expect(within(fletes).getByTestId("ops-account-indicator")).toHaveTextContent("Timbres 92 %");
    // X4: el uso al 92 % es indicador, no etapa.
    expect(within(fletes).getByText(getLifecycleStageLabel("trialing"))).toBeInTheDocument();
    expect(within(fletes).queryByText(getLifecycleStageLabel("at_risk"))).toBeNull();

    const mora = rows[0]!;
    expect(mora).toHaveAttribute("data-attention", "true");
    expect(within(mora).getByTestId("ops-account-balance")).toHaveAttribute("data-overdue", "true");
    expect(within(mora).getByText(opsAccountsCopy.balanceOverdue(12))).toBeInTheDocument();
    expect(within(mora).getByRole("link", { name: opsAccountsCopy.actions.view_collections }))
      .toHaveAttribute("href", "/platform/billing/ar?status=open&tenant_id=t-9");
    expect(within(mora).getByRole("link", { name: opsAccountsCopy.saasInvoices })).toHaveAttribute(
      "href",
      "/platform/accounts/acc-mora?tab=resumen#facturas-saas",
    );
    // Fila sin pendientes: sin acción sugerida (artboard); sí hay Facturas SaaS.
    expect(within(fletes).queryByRole("link", { name: opsAccountsCopy.actions.open_account })).toBeNull();
    expect(within(fletes).getByRole("link", { name: opsAccountsCopy.saasInvoices })).toHaveAttribute(
      "href",
      "/platform/accounts/acc-fletes?tab=resumen#facturas-saas",
    );
    expect(screen.getByTestId("ops-accounts-footer")).toHaveTextContent(
      opsAccountsCopy.footer(1, 2, 2),
    );
  });

  it("vistas rápidas con conteo; cambiar vista pide la lista con view", async () => {
    renderPage();
    const views = await screen.findByTestId("ops-accounts-views");
    await waitFor(() =>
      expect(
        within(views).getByRole("tab", { name: /Requieren atención/ }),
      ).toHaveTextContent("1"),
    );
    expect(within(views).getByRole("tab", { name: /Todas/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await userEvent
      .setup()
      .click(within(views).getByRole("tab", { name: /Saldo vencido/ }));
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({ view: "overdue_balance", sort: "attention" }),
      ),
    );
    expect(platformAccountsApi.getCounts).not.toHaveBeenCalledWith(
      expect.objectContaining({ view: expect.anything() }),
    );
  });

  it("con alcance Tlamx: columna Plan y addons, sin chips, y product en la consulta", async () => {
    vi.mocked(platformProductsApi.getPreferences).mockResolvedValue({ productScope: "tlamx" });
    renderPage();
    expect(await screen.findByRole("columnheader", { name: "Plan y addons" })).toBeInTheDocument();
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({ product: "tlamx" }),
      ),
    );
    const rows = await screen.findAllByTestId("ops-account-row");
    expect(within(rows[1]!).queryByTestId("ops-product-chip")).toBeNull();
    // V4 F-6: unidades del addon.
    expect(within(rows[1]!).getAllByTestId("ops-account-addons")[0]).toHaveTextContent(
      "Seguimiento GPS · 38",
    );
    expect(screen.getByText("Addon de Tlamx")).toBeInTheDocument();
    // V4 F-5: «N de M cuentas» bajo el título.
    expect(await screen.findByTestId("ops-product-scope-notice")).toHaveTextContent(
      "Mostrando solo Tlamx: 2 de 3 cuentas.",
    );
  });

  it("accountActionHref: cobros → cartera; resto → ficha de suscripción; sin suscripción → cuenta", () => {
    expect(accountActionHref(MORA)).toBe("/platform/billing/ar?status=open&tenant_id=t-9");
    expect(accountActionHref(FLETES)).toBe("/platform/accounts/acc-fletes");
    expect(
      accountActionHref({ ...MORA, suggestedAction: { code: "review_activation", subscriptionId: "t-9" } }),
    ).toBe("/platform/accounts/acc-mora/subscriptions/t-9?tab=activacion");
  });

  it("deep-link ?module= filtra addon y muestra chip", async () => {
    renderPage("/platform/tenants?module=gps_tracking");
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({ addon: "gps_tracking" }),
      ),
    );
    expect(screen.getByTestId("ops-tenants-module-filter")).toBeInTheDocument();
    expect(screen.getByText(opsAccountsCopy.filters.addonChip("Seguimiento GPS"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: opsAccountsCopy.filters.clearAll })).toBeInTheDocument();
  });

  it("search/stage/access/page en URL se pasan al API; chips visibles", async () => {
    renderPage("/platform/tenants?search=Fletes&stage=trialing&access=active&page=2&view=all");
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: "Fletes",
          stage: "trialing",
          accessStatus: "active",
          page: 2,
          limit: 20,
        }),
      ),
    );
    expect(screen.getByText(opsAccountsCopy.filters.searchChip("Fletes"))).toBeInTheDocument();
    expect(
      screen.getByText(opsAccountsCopy.filters.stageChip(getLifecycleStageLabel("trialing"))),
    ).toBeInTheDocument();
  });

  it("chip clear de search con page=2 resetea page y conserva module", async () => {
    const user = userEvent.setup();
    renderPage("/platform/tenants?search=Fletes&module=gps_tracking&page=2");
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "Fletes", addon: "gps_tracking", page: 2 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: opsAccountsCopy.filters.clearSearch }));
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: undefined,
          addon: "gps_tracking",
          page: 1,
        }),
      ),
    );
  });

  it("Limpiar filtros quita toolbar y conserva view", async () => {
    const user = userEvent.setup();
    vi.mocked(platformAccountsApi.listAccounts).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    renderPage("/platform/tenants?view=trialing&search=x&module=gps_tracking");
    const empty = await screen.findByTestId("ops-empty-state");
    expect(within(empty).getByText(opsAccountsCopy.emptyFiltered)).toBeInTheDocument();
    await user.click(within(empty).getByRole("button", { name: opsAccountsCopy.emptyFilteredClear }));
    await waitFor(() =>
      expect(platformAccountsApi.listAccounts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          view: "trialing",
          search: undefined,
          addon: undefined,
          page: 1,
        }),
      ),
    );
    expect(within(screen.getByTestId("ops-accounts-views")).getByRole("tab", { name: /En prueba/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
