/**
 * Auth funnel shell — panel de marca único, encabezado de celular y tema claro
 * inicial (láminas Web-Acceso-*, LA5).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { ThemeProvider } from "@/app/providers/ThemeProvider";
import { THEME_STORAGE_KEY } from "@shared/ui/theme/themeRuntime";
import { AuthFunnelShell } from "./AuthFunnelShell";
import { useAuthFunnelBrandSlot } from "./AuthFunnelShellContext";
import { authFunnelCopy } from "./authFunnelCopy";

function renderShell(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthFunnelShell>
        <p>Contenido del formulario</p>
      </AuthFunnelShell>
    </MemoryRouter>,
  );
}

function RegisterSlotProbe() {
  useAuthFunnelBrandSlot(
    () => <div data-testid="register-stepper-slot">stepper</div>,
    [],
  );
  return null;
}

describe("AuthFunnelShell", () => {
  it("exposes skip-link to #auth-form", () => {
    renderShell("/login");
    expect(
      screen.getByRole("link", { name: authFunnelCopy.skipLink }),
    ).toHaveAttribute("href", "#auth-form");
    expect(document.getElementById("auth-form")).toBeTruthy();
  });

  it.each([
    "/login",
    "/register",
    "/login/find-company",
    "/forgot-password",
    "/reset-password",
    "/accept-invitation",
    "/verify-email",
    "/activate-tenant",
  ])("shows the same brand panel on %s", (path) => {
    renderShell(path);
    expect(screen.getByText(authFunnelCopy.claimTitle)).toBeInTheDocument();
    expect(
      screen.getByText(authFunnelCopy.sampleTrip.code),
    ).toBeInTheDocument();
  });

  it("open registration replaces the claim with its stepper", () => {
    render(
      <MemoryRouter initialEntries={["/register"]}>
        <AuthFunnelShell>
          <RegisterSlotProbe />
        </AuthFunnelShell>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("register-stepper-slot")).toBeInTheDocument();
    expect(
      screen.queryByText(authFunnelCopy.claimTitle),
    ).not.toBeInTheDocument();
  });

  it("keeps the way home in the mobile header (visibility lives in CSS)", () => {
    const { container } = renderShell("/login");
    const header = container.querySelector<HTMLElement>(
      ".auth-funnel-mobile-header",
    );
    expect(header).toBeTruthy();
    expect(header?.className).not.toMatch(/\blg:hidden\b/);
    expect(
      within(header!).getByRole("link", { name: authFunnelCopy.backHome }),
    ).toHaveAttribute("href", "/welcome");
  });
});

describe("AuthFunnelShell opens in light", () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("dark"),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
  });

  function tree(showShell: boolean) {
    return (
      <MemoryRouter initialEntries={["/login"]}>
        <ThemeProvider defaultMode="system">
          {showShell ? <AuthFunnelShell>form</AuthFunnelShell> : <p>ERP</p>}
        </ThemeProvider>
      </MemoryRouter>
    );
  }
  const isDark = () => document.documentElement.classList.contains("dark");

  it("uses light until the person chooses, and gives the ERP its default back", () => {
    const { rerender } = render(tree(true));
    expect(isDark()).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

    rerender(tree(false));
    expect(isDark()).toBe(true);
  });

  it.each(["dark", "system"])("respects a saved choice (%s)", (mode) => {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    render(tree(true));
    expect(isDark()).toBe(true);
  });
});
