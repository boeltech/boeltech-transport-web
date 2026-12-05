/**
 * QA E6 · pedido 2026-10-27-consola-saas-platform-v1 — PRD v1 D-F3 / CA#3: sin razón (10–500) no se
 * aplica el cambio de plan. Complementa `OpsChangePlanSheet.test.tsx` (camino feliz con razón).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import { OpsChangePlanSheet } from "./OpsChangePlanSheet";
import { opsCopy } from "./opsCopy";
import type { PlatformTenantListItem } from "../../domain/entities";

const previewTenantPlan = vi.fn();
const assignTenantPlan = vi.fn();

vi.mock("../../infrastructure/platformApi", () => ({
  platformApi: {
    previewTenantPlan: (...args: unknown[]) => previewTenantPlan(...args),
    assignTenantPlan: (...args: unknown[]) => assignTenantPlan(...args),
  },
}));

vi.mock("../../application/hooks/usePlatformTenants", () => ({
  usePlatformPlans: () => ({
    data: [
      {
        code: "operacion_crecimiento",
        name: "Operación Crecimiento",
        isActive: true,
        maxUsers: 20,
        maxBranches: 5,
        historyMonths: 12,
        monthlyPriceCents: 0,
        annualPriceCents: null,
        includedStamps: 0,
        overagePriceCents: 0,
        quotaPolicy: "soft_cap",
        features: {},
        pricePerMotrizCents: null,
        stampsPerMotriz: 30,
        bandQMin: 11,
        bandQMax: 30,
      },
    ],
    isLoading: false,
  }),
  useAssignPlatformTenantPlan: () => ({
    mutateAsync: assignTenantPlan,
    isPending: false,
  }),
}));

const tenant = {
  id: "t1",
  name: "Demo SA",
  subdomain: "demo",
  status: "active",
  subscriptionStatus: "active",
  planCode: "operacion_esencial",
  planName: "Operación Esencial",
  declaredFleetBand: null,
  declaredFleetUnits: null,
  userCount: 1,
  branchCount: 1,
  tripCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  suspendedAt: null,
  healthScore: null,
  lifecycleStage: "active",
  healthAsOf: null,
  activeModuleCount: 0,
  activeModuleCodes: [],
} as PlatformTenantListItem;

describe("OpsChangePlanSheet · QA E6 razón obligatoria", () => {
  beforeEach(() => {
    previewTenantPlan.mockReset();
    assignTenantPlan.mockReset();
    previewTenantPlan.mockResolvedValue({
      current: { planCode: "operacion_esencial", name: "Operación Esencial", maxUsers: 10, maxBranches: 2, historyMonths: 6 },
      target: { planCode: "operacion_crecimiento", name: "Operación Crecimiento", maxUsers: 20, maxBranches: 5, historyMonths: 12 },
      modulesGained: [],
      modulesLost: [],
      capacityDelta: {
        maxUsers: { from: 10, to: 20, delta: 10 },
        maxBranches: { from: 2, to: 5, delta: 3 },
        historyMonths: { from: 6, to: 12, delta: 6 },
        includedStamps: { from: 0, to: 0, delta: 0 },
        stampsPerMotriz: { from: 30, to: 30, delta: 0 },
      },
      priceEstimate: { currency: "MXN", estimatedMonthlyCents: null, estimateAvailable: false },
      effectiveAt: "2026-12-04T12:00:00.000Z",
      warnings: [],
    });
  });

  it.each([
    ["sin razón", ""],
    ["razón de menos de 10 caracteres", "corto"],
    ["razón solo con espacios", "              "],
  ])("no aplica el cambio de plan %s", async (_label, reason) => {
    const user = userEvent.setup();
    renderWithTheme(
      <OpsChangePlanSheet tenant={tenant} open onOpenChange={vi.fn()} initialPlanCode="operacion_crecimiento" />,
    );

    await screen.findByText(opsCopy.preview.pricePending);
    if (reason) {
      await user.type(screen.getByLabelText(opsCopy.preview.reasonLabel), reason);
    }
    await user.click(screen.getByRole("button", { name: opsCopy.preview.apply }));

    await waitFor(() => {
      expect(screen.getByLabelText(opsCopy.preview.reasonLabel)).toHaveAttribute("aria-invalid", "true");
    });
    expect(assignTenantPlan).not.toHaveBeenCalled();
  });
});
