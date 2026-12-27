/**
 * Auth funnel shell — letrero en las rutas migradas, panel de marca en las
 * demás, un solo árbol para el contenido y tema claro inicial (LA5).
 */
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    "/login/find-company",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/accept-invitation",
  ])("%s usa el marco del letrero, sin lema ni viaje de ejemplo", (path) => {
    const { container } = renderShell(path);
    expect(container.firstElementChild).toHaveAttribute("data-frame", "sign");
    expect(
      screen.queryByText(authFunnelCopy.claimTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(authFunnelCopy.sampleTrip.code),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: authFunnelCopy.backHome }),
    ).toHaveAttribute("href", "/welcome");
  });

  it.each(["/verify-email", "/verify-email-change", "/activate-tenant"])(
    "keeps the brand panel on %s until it gets its sign",
    (path) => {
      renderShell(path);
      expect(screen.getByText(authFunnelCopy.claimTitle)).toBeInTheDocument();
      expect(
        screen.getByText(authFunnelCopy.sampleTrip.code),
      ).toBeInTheDocument();
    },
  );

  it("open registration keeps its stepper frame, without the sign", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/register"]}>
        <AuthFunnelShell>
          <RegisterSlotProbe />
        </AuthFunnelShell>
      </MemoryRouter>,
    );
    expect(container.firstElementChild).toHaveAttribute("data-frame", "wizard");
    expect(screen.getByTestId("register-stepper-slot")).toBeInTheDocument();
    expect(
      screen.queryByText(authFunnelCopy.claimTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(authFunnelCopy.sampleTrip.code),
    ).not.toBeInTheDocument();
  });

  it("publicar y borrar el stepper no vuelve a montar el contenido", async () => {
    const onMount = vi.fn();
    function Form() {
      const [wizard, setWizard] = useState(true);
      useEffect(() => onMount(), []);
      return (
        <>
          {wizard ? <RegisterSlotProbe /> : null}
          <input aria-label="Nombre" />
          <button type="button" onClick={() => setWizard((on) => !on)}>
            Alternar
          </button>
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={["/register"]}>
        <AuthFunnelShell>
          <Form />
        </AuthFunnelShell>
      </MemoryRouter>,
    );
    const toggle = screen.getByRole("button", { name: "Alternar" });
    await userEvent.type(screen.getByLabelText("Nombre"), "Rosa");
    await userEvent.click(toggle);
    expect(screen.queryByTestId("register-stepper-slot")).toBeNull();
    await userEvent.click(toggle);
    expect(screen.getByTestId("register-stepper-slot")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Rosa");
    expect(onMount).toHaveBeenCalledOnce();
  });

  it("keeps the way home in the mobile header (visibility lives in CSS)", () => {
    const { container } = renderShell("/verify-email");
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
