import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import { opsCopy } from "./opsCopy";
import { OpsThemeProvider } from "./OpsThemeProvider";
import { PlatformOpsTopbar } from "./PlatformOpsTopbar";
import { OpsTopbarTrailProvider, useOpsTopbarTrail, type OpsTopbarCrumb } from "./OpsTopbarTrail";
import "./opsTokens.css";

const authState = vi.hoisted(() => ({
  platformRole: "platform_owner" as "platform_owner" | "platform_support",
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      email: "owner@test.com",
      firstName: "Owner",
      lastName: "Test",
      platformRole: authState.platformRole,
      scope: "platform" as const,
      mfaEnabled: true,
    },
  }),
}));

describe("PlatformOpsTopbar (L1 ThemeToggle)", () => {
  beforeEach(() => {
    authState.platformRole = "platform_owner";
  });

  it("mounts OpsThemeToggle in the banner", () => {
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="dark">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
    );

    expect(screen.getByTestId("platform-ops-topbar")).toBeInTheDocument();
    expect(screen.getByTestId("ops-theme-toggle")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: opsCopy.theme.trigger }),
    ).toBeInTheDocument();
  });

  it("exposes hairline search trigger (F1 chrome)", () => {
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
    );

    const search = screen.getByTestId("ops-topbar-search");
    expect(search).toHaveClass("ops-topbar-search");
    expect(search).toHaveAttribute("aria-label", opsCopy.cmdk.trigger);
  });

  it("shows platform_owner in mono and drops the Consola badge", () => {
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="dark">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
    );

    const mark = screen.getByTestId("ops-operator-mark");
    expect(mark.tagName).toBe("SPAN");
    expect(mark).toHaveTextContent("platform_owner");
    expect(mark).toHaveClass("ops-font-mono", "ops-text");
    expect(mark.closest("button")).toBeNull();
    expect(screen.queryByText(opsCopy.envLabel)).not.toBeInTheDocument();
  });

  it("shows platform_support in muted text that is not a control", () => {
    authState.platformRole = "platform_support";
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="dark">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
    );

    const mark = screen.getByTestId("ops-operator-mark");
    expect(mark).toHaveTextContent("platform_support");
    expect(mark).toHaveClass("ops-text-muted");
    expect(mark.closest("button")).toBeNull();
  });

  it("labels the search trigger like the signed artboards (F-7)", () => {
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
    );

    const search = screen.getByTestId("ops-topbar-search");
    expect(search).toHaveTextContent(opsCopy.cmdk.topbarLabel);
    expect(search).toHaveTextContent(opsCopy.cmdk.shortcutHint);
  });

  it("shows the section title on the left (F-7)", () => {
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <PlatformOpsTopbar onOpenCommand={vi.fn()} />
        </OpsThemeProvider>
      </div>,
      { route: ["/platform/tenants"] },
    );

    expect(screen.getByTestId("ops-topbar-title")).toHaveTextContent(opsCopy.nav.empresas);
  });

  it("shows the ficha breadcrumb instead of the section title (F-V5-1)", () => {
    const trail: OpsTopbarCrumb[] = [
      { label: "Cuentas", href: "/platform/tenants" },
      { label: "Fletes Rápidos del Norte", href: "/platform/accounts/a1" },
      { label: "Tlamx" },
    ];
    function Publisher() {
      useOpsTopbarTrail(trail);
      return null;
    }
    renderWithTheme(
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <OpsTopbarTrailProvider>
            <Publisher />
            <PlatformOpsTopbar onOpenCommand={vi.fn()} />
          </OpsTopbarTrailProvider>
        </OpsThemeProvider>
      </div>,
      { route: ["/platform/accounts/a1/subscriptions/t1"] },
    );

    const nav = screen.getByRole("navigation", { name: opsCopy.topbar.breadcrumbAria });
    expect(screen.getByRole("link", { name: "Cuentas" })).toHaveAttribute("href", "/platform/tenants");
    expect(screen.getByRole("link", { name: "Fletes Rápidos del Norte" })).toHaveAttribute(
      "href",
      "/platform/accounts/a1",
    );
    expect(nav).toHaveTextContent("Tlamx");
    expect(screen.getByText("Tlamx")).toHaveAttribute("aria-current", "page");
  });
});
