import { describe, expect, it, vi } from "vitest";
import { Route, Routes } from "react-router-dom";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import {
  checkPermission,
  getPermissionsForRole,
} from "@shared/permissions/domain";
import type { Action, Module } from "@shared/permissions/domain/entities";
import type { UserRole } from "@shared/constants/roles";
import { ModuleRoute } from "./ModuleRoute";

const session = vi.hoisted(() => ({ role: "admin" }));

vi.mock("@/shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: Module, action: Action) =>
      checkPermission(
        session.role as UserRole,
        getPermissionsForRole(session.role as UserRole),
        module,
        action,
      ).allowed,
    isLoading: false,
    isAuthenticated: true,
  }),
}));

function renderVisits(role: UserRole) {
  session.role = role;
  renderWithTheme(
    <Routes>
      <Route element={<ModuleRoute module="gps_tracking" />}>
        <Route path="/monitoring/geofences/visits" element={<div>visitas</div>} />
      </Route>
      <Route path="/forbidden" element={<div>forbidden-page</div>} />
    </Routes>,
    { route: ["/monitoring/geofences/visits"], resolvedTheme: "light" },
  );
}

describe("ModuleRoute — entradas y salidas de geocercas", () => {
  it.each(["admin", "manager", "dispatcher"] as const)("%s entra", (role) => {
    renderVisits(role);
    expect(screen.getByText("visitas")).toBeInTheDocument();
  });

  it.each(["accountant", "operator", "driver", "client"] as const)(
    "%s no entra",
    (role) => {
      renderVisits(role);
      expect(screen.getByText("forbidden-page")).toBeInTheDocument();
      expect(screen.queryByText("visitas")).toBeNull();
    },
  );
});
