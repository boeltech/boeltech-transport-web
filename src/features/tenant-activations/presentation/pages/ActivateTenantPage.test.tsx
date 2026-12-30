import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { apiClient } from "@shared/api";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { authFunnelCopy } from "@pages/auth/authFunnelCopy";
import { linkCopy } from "@pages/auth/linkCopy";
import { ActivateTenantPage } from "./ActivateTenantPage";
import { tenantActivationCopy } from "../copy/tenantActivationCopy";
import { tenantActivationsApi } from "../../infrastructure/tenantActivationsApi";

const setToken = vi.fn();
const setRefreshToken = vi.fn();
const setUser = vi.fn();

vi.mock("@features/platform/infrastructure/platformTokenStorage", () => ({
  platformTokenStorage: {
    setToken,
    setRefreshToken,
    setUser,
    getToken: vi.fn(),
    clear: vi.fn(),
  },
}));

vi.mock("../../infrastructure/tenantActivationsApi", () => ({
  tenantActivationsApi: {
    verify: vi.fn(),
    accept: vi.fn(),
  },
}));

const mockedApi = vi.mocked(tenantActivationsApi);

function renderPage(search = "#token=x") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/activate-tenant${search}`]}>
        <Routes>
          <Route path="/activate-tenant" element={<ActivateTenantPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const PENDING = {
  emailMasked: "a***@empresa.mx",
  companyName: "Transportes Ejemplo",
  subdomain: "ejemplo",
  expiresAt: "2026-08-14T18:00:00.000Z",
};

const screenName = () =>
  document.querySelector("[data-screen]")?.getAttribute("data-screen");
const findActivate = () =>
  screen.findByRole("button", { name: tenantActivationCopy.activate });
const link = (name: string) => screen.getByRole("link", { name });

describe("ActivateTenantPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockedApi.verify.mockResolvedValue(PENDING);
  });

  it("sin token: incompleto, y no revisa nada", () => {
    renderPage("");
    expect(
      screen.getByRole("heading", { name: linkCopy.incomplete.title }),
    ).toBeInTheDocument();
    expect(screenName()).toBe("dead");
    expect(link(linkCopy.backToLogin)).toHaveAttribute("href", "/login");
    expect(mockedApi.verify).not.toHaveBeenCalled();
  });

  it("mientras revisa, el tablero espera en blanco", () => {
    mockedApi.verify.mockReturnValue(new Promise(() => undefined));
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent(linkCopy.loading);
    expect(screenName()).toBe("loading");
    expect(document.querySelector('[data-tone="white"]')).not.toBeNull();
  });

  it("pendiente: empresa en el título, correo legible y ni identificador ni vencimiento", async () => {
    renderPage();
    await findActivate();
    expect(
      screen.getByRole("heading", {
        name: "Activa tu acceso a Transportes Ejemplo",
      }),
    ).toHaveFocus();
    expect(screenName()).toBe("activate");
    expect(screen.getByText("a•••@empresa.mx")).toHaveAttribute("aria-hidden");
    expect(screen.queryByText("ejemplo")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(mockedApi.accept).not.toHaveBeenCalled();
  });

  it("activa una vez con dos clics y no toca la sesión de plataforma", async () => {
    mockedApi.accept.mockResolvedValue({
      message: "OK",
      data: { subdomain: "ejemplo", emailMasked: "a***@empresa.mx" },
    });
    renderPage("?token=good-token");
    const button = await findActivate();
    // Sin esperar a que React lo deshabilite.
    button.click();
    button.click();
    const done = await screen.findByRole("heading", {
      name: tenantActivationCopy.success.title,
    });
    await waitFor(() => expect(done).toHaveFocus());
    expect(screenName()).toBe("done-company");
    expect(mockedApi.verify).toHaveBeenCalledExactlyOnceWith("good-token");
    expect(mockedApi.accept).toHaveBeenCalledExactlyOnceWith({
      token: "good-token",
    });
    expect(link(linkCopy.login)).toHaveAttribute(
      "href",
      "/login?subdomain=ejemplo",
    );
    expect(link(tenantActivationCopy.createPassword)).toHaveAttribute(
      "href",
      "/forgot-password?subdomain=ejemplo",
    );
    expect(setToken).not.toHaveBeenCalled();
    expect(setRefreshToken).not.toHaveBeenCalled();
    expect(setUser).not.toHaveBeenCalled();
  });

  it.each([
    ["al revisar", "verify", 404],
    ["al confirmar", "accept", 400],
  ] as const)("ya usado %s", async (_when, call, status) => {
    mockedApi[call].mockRejectedValue(
      new ApiError("x", status, "ACTIVATION_USED"),
    );
    renderPage();
    if (call === "accept") await userEvent.click(await findActivate());
    expect(
      await screen.findByRole("heading", { name: "Tu acceso ya está activo" }),
    ).toHaveFocus();
    expect(screenName()).toBe("activate-used");
    expect(link(linkCopy.login)).toHaveAttribute("href", "/login");
    expect(link(tenantActivationCopy.createPassword)).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it.each([
    ["verify", 404, "ACTIVATION_EXPIRED"],
    ["verify", 404, "ACTIVATION_INVALID"],
    ["verify", 404, "TENANT_NOT_FOUND"],
    ["accept", 400, "ACTIVATION_EXPIRED"],
    ["accept", 400, "ACTIVATION_REVOKED"],
  ] as const)("ya no sirve: %s %s %s", async (call, status, code) => {
    mockedApi[call].mockRejectedValue(new ApiError("x", status, code));
    renderPage();
    if (call === "accept") await userEvent.click(await findActivate());
    await screen.findByRole("heading", { name: linkCopy.deadTitle });
    expect(screenName()).toBe("dead");
    expect(link(linkCopy.contactSupport)).toHaveAttribute(
      "href",
      authFunnelCopy.helpHref,
    );
    expect(link(linkCopy.login)).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it.each([
    [0, linkCopy.unavailable.body],
    [500, linkCopy.unavailable.body],
    [429, authFunnelCopy.rateLimit],
  ])("si no se pudo revisar (%s), se reintenta", async (status, text) => {
    mockedApi.verify.mockRejectedValueOnce(new ApiError("x", status));
    renderPage();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screenName()).toBe("unavailable");
    await userEvent.click(
      screen.getByRole("button", { name: linkCopy.unavailable.retry }),
    );
    await findActivate();
  });

  it.each([
    [0, "No hay conexión. Revisa tu internet e intenta de nuevo."],
    [429, authFunnelCopy.rateLimit],
  ])(
    "si falla al confirmar (%s), avisa y deja el botón",
    async (status, text) => {
      mockedApi.accept.mockRejectedValue(new ApiError("x", status));
      renderPage();
      const button = await findActivate();
      await userEvent.click(button);
      expect(await screen.findByRole("alert")).toHaveTextContent(text);
      expect(screenName()).toBe("activate");
      await waitFor(() => expect(button).toHaveFocus());
      await userEvent.click(button);
      expect(mockedApi.accept).toHaveBeenCalledTimes(2);
    },
  );

  it("verifica con el token en el cuerpo, no en la ruta", async () => {
    const { tenantActivationsApi: real } = await vi.importActual<
      typeof import("../../infrastructure/tenantActivationsApi")
    >("../../infrastructure/tenantActivationsApi");
    const post = vi
      .spyOn(apiClient, "post")
      .mockResolvedValue({ message: "OK", data: { subdomain: "ejemplo" } });
    await real.verify("abc");
    expect(post).toHaveBeenCalledExactlyOnceWith("/tenant-activations/verify", {
      token: "abc",
    });
    post.mockRestore();
  });
});
