import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithTheme } from "@/test/renderWithTheme";
import { opsCopy } from "../opsCopy";
import { OpsPortalHost } from "../ui";
import "../opsTokens.css";
import { PlatformOpsDesignSystemPage } from "./PlatformOpsDesignSystemPage";
import { PlatformOpsRail } from "../PlatformOpsRail";

const authState = vi.hoisted(() => ({
  platformRole: "platform_owner" as "platform_owner" | "platform_support",
}));

vi.mock("../../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      email: "owner@test.com",
      firstName: "Owner",
      lastName: "Test",
      platformRole: authState.platformRole,
    },
    token: "at",
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

function OpsWrap({ children }: { children: ReactNode }) {
  return (
    <div className="platform-ops" data-ops-shell="true" data-ops-theme="dark">
      <OpsPortalHost>{children}</OpsPortalHost>
    </div>
  );
}

describe("PlatformOpsDesignSystemPage", () => {
  it("renders Marca by default, preview light/dark, no ThemeCycle ERP", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    expect(
      screen.getByTestId("platform-ops-design-system"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: opsCopy.designSystem.brand }),
    ).toBeInTheDocument();
    expect(screen.getByText(opsCopy.designSystem.badge)).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-brand")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-preview-switch")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-preview-root")).toHaveAttribute(
      "data-ops-theme",
      "light",
    );
    expect(screen.queryByText(/ThemeCycle/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /ciclo de tema|theme cycle/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByTestId("ops-ds-preview-dark"));
    expect(screen.getByTestId("ops-ds-preview-root")).toHaveAttribute(
      "data-ops-theme",
      "dark",
    );

    await user.click(screen.getByTestId("ops-ds-nav-typography"));
    expect(screen.getByTestId("ops-ds-typography")).toBeInTheDocument();
    expect(screen.queryByTestId("ops-ds-brand")).not.toBeInTheDocument();
  });

  it("shows brand wordmark and motif yes/no rows", async () => {
    authState.platformRole = "platform_owner";
    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    const brand = screen.getByTestId("ops-ds-brand");
    const marks = within(brand).getAllByTestId("ops-brand-mark");
    expect(marks.length).toBeGreaterThanOrEqual(2);
    expect(marks[0]).toHaveTextContent(opsCopy.wordmark);
    expect(within(brand).getAllByText(opsCopy.monogram).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId("ops-ds-motif-m1")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-motif-m5")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-motif-m6")).toBeInTheDocument();
  });

  it("contrast section shows dual themes with measured ratios (not Pass hardcoded)", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-contrast"));
    expect(screen.getByTestId("ops-ds-contrast")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-contrast-light")).toBeInTheDocument();
    expect(screen.getByTestId("ops-ds-contrast-dark")).toBeInTheDocument();
    expect(screen.queryByTestId("ops-ds-preview-root")).not.toBeInTheDocument();

    const pair = screen.getByTestId(
      "ops-ds-contrast-pair-light-ops-fg-ops-bg",
    );
    expect(pair).toHaveAttribute("data-ops-contrast-pass", "true");
    const ratio = Number(pair.getAttribute("data-ops-contrast-ratio"));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(within(pair).queryByText(/^Pass$/i)).not.toBeInTheDocument();
    expect(within(pair).getByText(/AA \d+\.\d+:1/)).toBeInTheDocument();
  });

  it("shows ledger, quota, roles and example codes inside the preview", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-patterns"));

    const preview = screen.getByTestId("ops-ds-preview-root");
    expect(preview).toHaveAttribute("data-ops-theme", "light");

    const ledgers = within(preview).getAllByTestId("ops-health-ledger");
    expect(ledgers).toHaveLength(2);
    const scores = within(preview).getAllByTestId("ops-health-score");
    expect(scores.map((node) => node.textContent)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^40/), "—"]),
    );
    expect(preview.querySelectorAll(".ops-health-signal")).toHaveLength(5);
    expect(preview.querySelector(".ops-health-signal .ops-quota-track")).toBeNull();

    const quotas = within(preview).getAllByTestId("ops-quota-line");
    const fills = quotas
      .map((node) => node.querySelector("[data-ops-quota-fill]")?.getAttribute("data-ops-quota-fill"))
      .filter(Boolean);
    expect(fills).toEqual(["ink", "ink", "warn", "danger"]);
    const branches = quotas.filter(
      (node) => node.getAttribute("data-ops-quota-kind") === "branches",
    );
    expect(branches).toHaveLength(2);
    expect(
      branches.filter((node) => node.getAttribute("data-ops-tick") === "danger"),
    ).toHaveLength(1);
    expect(
      quotas.some((node) => node.getAttribute("data-ops-quota-kind") === "history"),
    ).toBe(true);
    expect(within(preview).getByTestId("ops-ds-quota")).not.toHaveTextContent(
      /precio|\$|MXN/i,
    );

    const marks = within(preview).getAllByTestId("ops-operator-mark");
    expect(marks.map((node) => node.getAttribute("data-ops-role"))).toEqual([
      "platform_owner",
      "platform_support",
    ]);
    expect(within(preview).getByText(opsCopy.secrets.example)).toBeInTheDocument();
    expect(within(preview).getByText("DEMO-0001")).toBeInTheDocument();
    expect(within(preview).getByText("DEMO-0002")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "CTA demo" }),
    ).not.toBeInTheDocument();
    expect(
      within(preview).getByRole("button", {
        name: opsCopy.hub.primary.registerPayment,
      }),
    ).toBeInTheDocument();
    const support = within(preview).getByTestId("ops-ds-hub-support");
    expect(within(support).queryByRole("button")).not.toBeInTheDocument();
    expect(within(support).getByRole("status")).toHaveTextContent(
      opsCopy.tenants.readOnly,
    );

    await user.click(screen.getByTestId("ops-ds-preview-dark"));
    const darkPreview = screen.getByTestId("ops-ds-preview-root");
    expect(darkPreview).toHaveAttribute("data-ops-theme", "dark");
    expect(within(darkPreview).getAllByTestId("ops-health-ledger")).toHaveLength(2);
    expect(within(darkPreview).getAllByTestId("ops-quota-line").length).toBeGreaterThan(0);
    expect(within(darkPreview).getAllByTestId("ops-operator-mark")).toHaveLength(2);
    expect(
      within(darkPreview).getByText(opsCopy.secrets.example),
    ).toBeInTheDocument();
  });

  it("shows the static table skeleton and a disabled primary", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-components"));
    const preview = screen.getByTestId("ops-ds-preview-root");
    const skeleton = within(preview).getByTestId("ops-table-skeleton");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton.querySelectorAll(".ops-table-skeleton-bar").length).toBeGreaterThan(0);
    expect(skeleton.className).not.toMatch(/animate|pulse|shimmer/);

    const disabledPrimary = within(preview).getByRole("button", {
      name: "Primary disabled",
    });
    expect(disabledPrimary).toBeDisabled();
    expect(disabledPrimary).toHaveAttribute("data-ops-button", "primary");

    await user.click(screen.getByTestId("ops-ds-nav-color"));
    const color = screen.getByTestId("ops-ds-preview-root");
    expect(within(color).getByText("--ops-skeleton")).toBeInTheDocument();
    expect(
      within(color).getByText("Marca de carga. No es texto y no anima."),
    ).toBeInTheDocument();
  });

  it("vitrina 0.2: bordes, -soft/-line, roles control/label, iconos, hint y no-texto", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-color"));
    const color = screen.getByTestId("ops-ds-preview-root");
    for (const token of [
      "--ops-border-subtle",
      "--ops-border-control",
      "--ops-warn-soft",
      "--ops-notice-line",
    ]) {
      expect(within(color).getByText(token)).toBeInTheDocument();
    }
    expect(color).not.toHaveTextContent(/Hairline 1px \(oficio GH\), inputs/);

    await user.click(screen.getByTestId("ops-ds-nav-typography"));
    const type = screen.getByTestId("ops-ds-preview-root");
    expect(within(type).getByText(".ops-type-control")).toBeInTheDocument();
    expect(within(type).getByText(".ops-type-label")).toBeInTheDocument();

    await user.click(screen.getByTestId("ops-ds-nav-components"));
    const comps = screen.getByTestId("ops-ds-preview-root");
    expect(
      within(comps).getByTestId("ops-ds-status-icons").querySelectorAll(
        "[data-ops-status-icon]",
      ),
    ).toHaveLength(6);
    expect(
      within(comps)
        .getByTestId("ops-ds-badge-status")
        .querySelector('[data-ops-status-icon="trial"]'),
    ).not.toBeNull();
    expect(
      within(comps).getAllByRole("button", {
        name: opsCopy.glossary.hintAria("Saldo vencido"),
      }),
    ).toHaveLength(1);

    await user.click(screen.getByTestId("ops-ds-nav-contrast"));
    const control = screen.getByTestId(
      "ops-ds-contrast-nontext-light-ops-border-control-ops-surface",
    );
    expect(control).toHaveAttribute("data-ops-contrast-pass", "true");
    expect(
      screen.getByTestId("ops-ds-contrast-nontext-dark-ops-warn-line-ops-warn-soft"),
    ).toHaveAttribute("data-ops-contrast-pass", "true");
    const skeletonPair = screen.getByTestId(
      "ops-ds-contrast-decorative-light-ops-skeleton",
    );
    expect(skeletonPair).not.toHaveAttribute("data-ops-contrast-pass");
    expect(skeletonPair).not.toHaveTextContent(/Pasa|Falla|min /);
    expect(screen.getByTestId("ops-ds-contrast-light").style.background).toBe(
      "var(--ops-surface)",
    );
  });

  it("mounts preview overlays inside the preview theme root", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-preview-dark"));
    await user.click(screen.getByTestId("ops-ds-nav-components"));
    const preview = screen.getByTestId("ops-ds-preview-root");
    await user.click(
      within(preview).getByRole("button", {
        name: opsCopy.glossary.hintAria("Saldo vencido"),
      }),
    );
    expect(preview).toContainElement(screen.getByTestId("ops-hint-content"));
  });

  it("F3 Components matrix covers forced hover/focus, outline, command empty", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-components"));
    const preview = screen.getByTestId("ops-ds-preview-root");

    expect(within(preview).getByTestId("ops-ds-matrix-buttons")).toBeInTheDocument();
    expect(within(preview).getByTestId("ops-ds-matrix-forms")).toBeInTheDocument();
    expect(within(preview).getByTestId("ops-ds-matrix-controls")).toBeInTheDocument();
    expect(within(preview).getByTestId("ops-ds-matrix-command")).toBeInTheDocument();

    const forcedHover = preview.querySelectorAll('[data-ops-force="hover"]');
    expect(forcedHover.length).toBeGreaterThanOrEqual(4);
    const forcedFocus = preview.querySelectorAll('[data-ops-force="focus"]');
    expect(forcedFocus.length).toBeGreaterThanOrEqual(3);

    const outlineButtons = within(preview)
      .getAllByRole("button")
      .filter((btn) => btn.getAttribute("data-ops-button") === "outline");
    expect(outlineButtons.length).toBeGreaterThanOrEqual(4);
    expect(
      within(preview).getByTestId("ops-ds-input-force-focus"),
    ).toHaveAttribute("data-ops-force", "focus");
    expect(within(preview).getByTestId("ops-ds-command-empty")).toBeInTheDocument();
    expect(
      within(preview).getByText("Revisa los siguientes campos"),
    ).toBeInTheDocument();
  });

  it("F3 Patterns inventory includes empty loading and table skeleton", async () => {
    authState.platformRole = "platform_owner";
    const user = userEvent.setup();

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsDesignSystemPage />
      </OpsWrap>,
      { route: ["/platform/design-system"] },
    );

    await user.click(screen.getByTestId("ops-ds-nav-patterns"));
    const preview = screen.getByTestId("ops-ds-preview-root");

    expect(
      within(preview).getByTestId("ops-ds-patterns-inventory"),
    ).toBeInTheDocument();
    expect(
      within(preview).getByTestId("ops-ds-patterns-empty"),
    ).toBeInTheDocument();

    const empties = within(preview).getAllByTestId("ops-empty-state");
    const loading = empties.find(
      (node) => node.getAttribute("data-ops-empty") === "loading",
    );
    expect(loading).toBeTruthy();
    expect(loading).toHaveAttribute("aria-busy", "true");

    const skeletonWrap = within(preview).getByTestId("ops-ds-patterns-skeleton");
    expect(
      within(skeletonWrap).getByTestId("ops-table-skeleton"),
    ).toBeInTheDocument();
  });


  it("redirects platform_support away from the page", () => {
    authState.platformRole = "platform_support";
    renderWithTheme(
      <Routes>
        <Route
          path="/platform/design-system"
          element={
            <OpsWrap>
              <PlatformOpsDesignSystemPage />
            </OpsWrap>
          }
        />
        <Route path="/platform" element={<div data-testid="hoy">hoy</div>} />
      </Routes>,
      { route: ["/platform/design-system"] },
    );

    expect(screen.getByTestId("hoy")).toBeInTheDocument();
  });
});

describe("PlatformOpsRail design-system link", () => {
  it("shows Design System link for owner and hides for support", () => {
    authState.platformRole = "platform_owner";
    const { unmount } = renderWithTheme(
      <OpsWrap>
        <PlatformOpsRail pathname="/platform" />
      </OpsWrap>,
      { route: ["/platform"] },
    );

    expect(screen.getByTestId("ops-nav-design-system")).toHaveAttribute(
      "href",
      "/platform/design-system",
    );
    expect(
      screen.getByRole("link", {
        name: opsCopy.nav.designSystem,
        hidden: true,
      }),
    ).toBeInTheDocument();

    unmount();
    authState.platformRole = "platform_support";

    renderWithTheme(
      <OpsWrap>
        <PlatformOpsRail pathname="/platform" />
      </OpsWrap>,
      { route: ["/platform"] },
    );

    expect(
      screen.queryByTestId("ops-nav-design-system"),
    ).not.toBeInTheDocument();
  });
});
