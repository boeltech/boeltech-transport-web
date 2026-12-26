import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { ModuleRoute } from "@/app/router/guards/ModuleRoute";
import { FinanceSettlementsLegacyRedirect } from "./FinanceSettlementsLegacyRedirect";

const hasPermission = vi.fn();

vi.mock("@/shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission,
    isLoading: false,
    isAuthenticated: true,
  }),
}));

const OLD_CUT_URL =
  "/finance/operator-payments/cuts/new?periodStart=2026-11-03&periodEnd=2026-11-09&salaryPeriod=weekly";

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{`${pathname}${search}`}</div>;
}

function renderRedirect(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<ModuleRoute module="settlements" />}>
          <Route
            path="/finance/operator-payments/cuts/new"
            element={<FinanceSettlementsLegacyRedirect />}
          />
          <Route path="/finance/operator-payments" element={<div>pagos</div>} />
        </Route>
        <Route path="/forbidden" element={<div>forbidden</div>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("FinanceSettlementsLegacyRedirect — asistente de corte retirado (QA-42)", () => {
  beforeEach(() => {
    hasPermission.mockReset();
  });

  it("con lectura y sin create lleva la URL vieja a Pagos sin query", () => {
    hasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "settlements" && action === "read",
    );
    renderRedirect(OLD_CUT_URL);
    expect(screen.getByText("pagos")).toBeInTheDocument();
    expect(screen.getByTestId("location").textContent).toBe(
      "/finance/operator-payments",
    );
  });

  it("sin lectura va a /forbidden", () => {
    hasPermission.mockReturnValue(false);
    renderRedirect(OLD_CUT_URL);
    expect(screen.getByText("forbidden")).toBeInTheDocument();
    expect(screen.queryByText("pagos")).not.toBeInTheDocument();
  });
});
