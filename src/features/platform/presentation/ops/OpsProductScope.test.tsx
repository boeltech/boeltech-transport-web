import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithTheme } from "@/test/renderWithTheme";
import { platformProductsApi } from "../../infrastructure/platformProductsApi";
import { OpsThemeProvider } from "./OpsThemeProvider";
import { OpsProductScopeProvider } from "./OpsProductScopeProvider";
import {
  OpsProductScopeNotice,
  OpsProductScopeSelect,
} from "./OpsProductScopeSelect";
import { PlatformOpsNav } from "./PlatformOpsNav";
import { OPS_NAV_ITEMS } from "./opsNavigation";
import { opsProductCopy } from "./opsProductCopy";
import "./opsTokens.css";

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      email: "support@test.com",
      firstName: "Sup",
      lastName: "Port",
      platformRole: "platform_support" as const,
      scope: "platform" as const,
      mfaEnabled: true,
    },
    logout: vi.fn(),
  }),
}));

vi.mock("../../infrastructure/platformProductsApi", () => ({
  platformProductsApi: {
    listProducts: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
}));

const TLAMX = { code: "tlamx", name: "Tlamx", monogram: "tx", usageUnits: ["stamps"] };

function renderScope(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithTheme(
    <QueryClientProvider client={client}>
      <div className="platform-ops" data-ops-theme="light">
        <OpsThemeProvider>
          <OpsProductScopeProvider>{ui}</OpsProductScopeProvider>
        </OpsThemeProvider>
      </div>
    </QueryClientProvider>,
  );
}

describe("Alcance por producto (PLT-0001 F1 · X8)", () => {
  beforeEach(() => {
    vi.mocked(platformProductsApi.listProducts).mockReset().mockResolvedValue([TLAMX]);
    vi.mocked(platformProductsApi.getPreferences)
      .mockReset()
      .mockResolvedValue({ productScope: null });
    vi.mocked(platformProductsApi.updatePreferences).mockReset();
  });

  it("sin alcance: «Todos los productos» y sin aviso", async () => {
    renderScope(
      <>
        <OpsProductScopeSelect />
        <OpsProductScopeNotice />
      </>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("ops-product-scope-trigger")).toHaveTextContent(
        opsProductCopy.scope.all,
      ),
    );
    expect(screen.queryByTestId("ops-product-scope-notice")).not.toBeInTheDocument();
  });

  it("con alcance guardado muestra «Mostrando solo Tlamx» y vuelve a todos", async () => {
    vi.mocked(platformProductsApi.getPreferences).mockResolvedValue({
      productScope: "tlamx",
    });
    vi.mocked(platformProductsApi.updatePreferences).mockResolvedValue({
      productScope: null,
    });
    renderScope(<OpsProductScopeNotice />);

    const notice = await screen.findByTestId("ops-product-scope-notice");
    expect(notice).toHaveTextContent("Mostrando solo Tlamx");

    await userEvent.setup().click(
      within(notice).getByRole("button", { name: opsProductCopy.scope.showAll }),
    );
    expect(platformProductsApi.updatePreferences).toHaveBeenCalledWith({
      productScope: null,
    });
    await waitFor(() =>
      expect(screen.queryByTestId("ops-product-scope-notice")).not.toBeInTheDocument(),
    );
  });

  it("alcance con código desconocido se trata como todos", async () => {
    vi.mocked(platformProductsApi.getPreferences).mockResolvedValue({
      productScope: "retirado",
    });
    renderScope(<OpsProductScopeNotice />);
    await waitFor(() => expect(platformProductsApi.getPreferences).toHaveBeenCalled());
    expect(screen.queryByTestId("ops-product-scope-notice")).not.toBeInTheDocument();
  });

  it("si guardar falla revierte y avisa", async () => {
    vi.mocked(platformProductsApi.getPreferences).mockResolvedValue({
      productScope: "tlamx",
    });
    vi.mocked(platformProductsApi.updatePreferences).mockRejectedValue(new Error("500"));
    renderScope(<OpsProductScopeNotice />);

    const notice = await screen.findByTestId("ops-product-scope-notice");
    await userEvent.setup().click(
      within(notice).getByRole("button", { name: opsProductCopy.scope.showAll }),
    );
    expect(await screen.findByTestId("ops-product-scope-error")).toHaveTextContent(
      opsProductCopy.scope.saveError,
    );
    expect(screen.getByTestId("ops-product-scope-notice")).toHaveTextContent(
      "Mostrando solo Tlamx",
    );
  });

  it("sin API de productos usa el manifiesto local", async () => {
    vi.mocked(platformProductsApi.listProducts).mockRejectedValue(new Error("offline"));
    renderScope(<PlatformOpsNav pathname="/platform" />);
    await waitFor(() => expect(platformProductsApi.listProducts).toHaveBeenCalled());
    expect(screen.getByTestId("ops-product-section")).toHaveAttribute(
      "data-product",
      "tlamx",
    );
  });
});

describe("Nav en dos niveles (PLT-0001 F1 · X9)", () => {
  beforeEach(() => {
    vi.mocked(platformProductsApi.listProducts).mockReset().mockResolvedValue([TLAMX]);
    vi.mocked(platformProductsApi.getPreferences)
      .mockReset()
      .mockResolvedValue({ productScope: null });
  });

  it("transversal sin enlaces de Tlamx; sección Tlamx con Planes y addons · Catálogos SAT", async () => {
    renderScope(<PlatformOpsNav pathname="/platform/catalogs" />);

    const transversal = screen.getByTestId("ops-nav-transversal");
    const transversalLinks = within(transversal).getAllByRole("link");
    expect(transversalLinks.map((a) => a.getAttribute("href"))).toEqual(
      OPS_NAV_ITEMS.map((i) => i.href),
    );
    expect(within(transversal).queryByText(opsProductCopy.nav.satCatalogs)).toBeNull();

    const section = screen.getByTestId("ops-product-section");
    expect(section).toHaveAccessibleName(
      expect.stringContaining(opsProductCopy.nav.productSectionAria("Tlamx")),
    );
    expect(
      within(section).getByRole("link", { name: opsProductCopy.nav.plansAndAddons }),
    ).toHaveAttribute("href", "/platform/plans");
    const sat = within(section).getByRole("link", {
      name: opsProductCopy.nav.satCatalogs,
    });
    expect(sat).toHaveAttribute("href", "/platform/catalogs");
    expect(sat).toHaveAttribute("aria-current", "page");
    expect(within(section).getByTestId("ops-product-chip")).toHaveTextContent("tx");
  });

  it("platform_support no ve Design System", () => {
    renderScope(<PlatformOpsNav pathname="/platform" />);
    expect(screen.queryByTestId("ops-nav-design-system")).not.toBeInTheDocument();
  });
});
