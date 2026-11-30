import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PlatformTenantStatusType } from "../../domain/entities";
import { PlatformTenantHubPage } from "./PlatformTenantHubPage";
import { healthScoreTone } from "./opsStatusTones";

let accessStatus: PlatformTenantStatusType = "active";
let healthScore: number | null = null;
let subscription: {
  status: string;
  currentPeriodStart: string | null;
} | null = null;

vi.mock("../../application/hooks/usePlatformTenants", () => ({
  usePlatformTenant: () => ({
    data: {
      id: "tenant-0001",
      name: "Cuenta Demo",
      subdomain: "demo",
      status: accessStatus,
      subscriptionStatus: null,
      planCode: "CTRL",
      planName: "Control",
      lifecycleStage: "active",
      activeModuleCount: 0,
      health: {
        score: healthScore,
        asOf: null,
        signals: null,
        weights: {},
      },
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useResendPlatformTenantActivation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));
vi.mock("../../application/hooks/usePlatformBilling", () => ({
  usePlatformTenantSubscription: () => ({ data: subscription }),
}));
vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  usePlatformTenantSaasInvoices: () => ({ data: [] }),
}));
vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({ user: null }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("./OpsTenantSaasArPanel", () => ({
  OpsTenantSaasArPanel: () => null,
}));
vi.mock("./OpsTenantHealthPanel", () => ({
  OpsTenantHealthPanel: () => null,
}));
vi.mock("./OpsTenantFiscalPolicyPanel", () => ({
  OpsTenantFiscalPolicyPanel: () => null,
}));
vi.mock("./OpsTenantUsagePanel", () => ({
  OpsTenantUsagePanel: () => null,
}));
vi.mock("./OpsManageSubscriptionSheet", () => ({
  OpsManageSubscriptionSheet: () => null,
}));
vi.mock("./OpsRotateAdminCredentialsDialog", () => ({
  OpsRotateAdminCredentialsDialog: () => null,
}));
vi.mock("./OpsSuspendTenantDialog", () => ({
  OpsSuspendTenantDialog: () => null,
}));
vi.mock("./OpsRegisterPaymentSheet", () => ({
  OpsRegisterPaymentSheet: () => null,
}));
vi.mock("./OpsChangePlanSheet", () => ({
  OpsChangePlanSheet: () => null,
}));
vi.mock("./OpsAttachAddonSheet", () => ({
  OpsAttachAddonSheet: () => null,
}));

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function hub() {
  return (
    <MemoryRouter initialEntries={["/platform/tenants/tenant-0001"]}>
      <div className="platform-ops">
        <Routes>
          <Route
            path="/platform/tenants/:id"
            element={<PlatformTenantHubPage />}
          />
        </Routes>
        <LocationProbe />
      </div>
    </MemoryRouter>
  );
}

const notice = () => screen.queryByText(/cobro pendiente/i);

describe("PlatformTenantHubPage: aviso de cobro pendiente", () => {
  beforeEach(() => {
    accessStatus = "active";
    subscription = {
      status: "past_due",
      currentPeriodStart: "2026-11-01T18:00:00.000Z",
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says what the grace date means while it is still ahead", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2026-11-10T12:00:00Z") });
    render(hub());

    expect(notice()?.textContent).toMatch(
      /^Sigue operando · cobro pendiente · gracia hasta el .*15.*2026/,
    );
    expect(notice()?.closest("[data-ops-tick]")).toHaveAttribute(
      "data-ops-tick",
      "warn",
    );
  });

  it("marks the grace date as expired once it has passed", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2026-11-29T12:00:00Z") });
    render(hub());

    expect(notice()?.textContent).toMatch(
      /^Sigue operando · cobro pendiente · gracia vencida el .*15.*2026/,
    );
    expect(notice()?.closest("[data-ops-tick]")).toHaveAttribute(
      "data-ops-tick",
      "warn",
    );
  });

  it("omits the date separator when there is no grace date", () => {
    subscription = { status: "past_due", currentPeriodStart: null };
    render(hub());

    expect(notice()?.textContent).toBe("Sigue operando · cobro pendiente");
  });

  it.each([
    ["suspended", "Acceso suspendido · cobro pendiente", "danger"],
    ["cancelled", "Acceso cancelado · cobro pendiente", "warn"],
  ] as const)("shows %s access without date", (access, text, tone) => {
    accessStatus = access;
    render(hub());

    expect(notice()?.textContent).toBe(text);
    expect(notice()?.closest("[data-ops-tick]")).toHaveAttribute(
      "data-ops-tick",
      tone,
    );
    expect(screen.queryByText(/sigue operando/i)).not.toBeInTheDocument();
  });

  it.each(["active", "suspended", "cancelled"] as const)(
    "shows no notice without past_due (access %s)",
    (access) => {
      accessStatus = access;
      subscription = { status: "active", currentPeriodStart: null };
      const { unmount } = render(hub());
      expect(notice()).not.toBeInTheDocument();
      unmount();

      subscription = null;
      render(hub());
      expect(notice()).not.toBeInTheDocument();
    },
  );

  it("updates the notice when access changes and keeps Cobros", async () => {
    const view = render(hub());

    accessStatus = "suspended";
    view.rerender(hub());
    expect(notice()?.textContent).toBe("Acceso suspendido · cobro pendiente");

    await userEvent.click(screen.getByRole("button", { name: "Cobros" }));
    expect(screen.getByTestId("location")).toHaveTextContent("tab=cobranza");
  });
});

describe("PlatformTenantHubPage: KPI Salud", () => {
  beforeEach(() => {
    accessStatus = "active";
    subscription = null;
  });

  it.each([
    [30, "danger"],
    [55, "warn"],
    [85, "ok"],
  ] as const)(
    "score %i uses the same band as the health panel (%s)",
    (score, tone) => {
      healthScore = score;
      render(hub());
      const value = screen.getByTestId("ops-kpi-value-health");
      expect(healthScoreTone(score)).toBe(tone);
      expect(value).toHaveAttribute("data-tone", tone);
      expect(value).toHaveAttribute("data-ops-status-icon", tone);
      expect(value.querySelector("svg.ops-status-icon")).not.toBeNull();
    },
  );

  it("keeps ink and no icon when there is no score yet", () => {
    healthScore = null;
    render(hub());
    const value = screen.getByTestId("ops-kpi-value-health");
    expect(value).not.toHaveAttribute("data-tone");
    expect(value.querySelector("svg")).toBeNull();
  });
});
