/**
 * Accept invitation F1 — StatusBlock + password a11y (paridad reset); sin auto-nav.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const useVerifyInvitation = vi.fn();

vi.mock("../../application/hooks/useVerifyInvitation", () => ({
  useVerifyInvitation: (...args: unknown[]) => useVerifyInvitation(...args),
}));

vi.mock("../../infrastructure/invitationsApi", () => ({
  invitationsApi: {
    accept: vi.fn(),
    verify: vi.fn(),
  },
}));

import { apiClient } from "@shared/api";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { AcceptInvitationPage } from "./AcceptInvitationPage";
import { acceptInvitationCopy as copy } from "../copy/acceptInvitationCopy";
import { invitationsApi } from "../../infrastructure/invitationsApi";
import { authFunnelCopy } from "@pages/auth/authFunnelCopy";

const mockedAccept = vi.mocked(invitationsApi.accept);

function renderPage(search = "?token=abc") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/accept-invitation${search}`]}>
        <Routes>
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AcceptInvitationPage F1", () => {
  beforeEach(() => {
    useVerifyInvitation.mockReset();
    mockedAccept.mockReset();
  });

  it("shows StatusBlock loading while verifying", () => {
    useVerifyInvitation.mockReturnValue({
      isLoading: true,
      isMissingToken: false,
      isValid: false,
      data: undefined,
      errorMessage: null,
    });
    renderPage();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText(copy.loading)).toBeInTheDocument();
  });

  it("shows StatusBlock error with outline login when invalid", () => {
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: true,
      isValid: false,
      data: undefined,
      errorMessage: "No se proporcionó un enlace válido",
    });
    renderPage("?");
    expect(
      screen.getByRole("heading", { name: copy.invalid.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.invalid.goLogin }),
    ).toHaveAttribute("href", "/login");
  });

  it("shows form with password visibility toggles and requirements", () => {
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isValid: true,
      data: {
        valid: true,
        email: "ops@empresa.mx",
        role: "dispatcher",
        tenantName: "Acme Transport",
        firstName: "Ana",
        lastName: "Pérez",
      },
      errorMessage: null,
    });
    renderPage();
    expect(
      screen.getByRole("heading", { name: copy.title("Acme Transport") }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: authFunnelCopy.showPassword }),
    ).toHaveLength(2);
    expect(
      screen.getByText("Entrarás con este correo, como Despachador"),
    ).toBeInTheDocument();
    // El gestor guarda la contraseña con el correo invitado.
    expect(document.querySelector('[autocomplete="username"]')).toHaveValue(
      "ops@empresa.mx",
    );
  });

  it("success: CTA to login with subdomain; does not auto-navigate", async () => {
    const user = userEvent.setup();
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isValid: true,
      data: {
        valid: true,
        email: "ops@empresa.mx",
        role: "dispatcher",
        tenantName: "Acme Transport",
        firstName: "Ana",
        lastName: "Pérez",
      },
      errorMessage: null,
    });
    mockedAccept.mockResolvedValue({
      message: "OK",
      data: { userId: "u1", tenantSubdomain: "acme" },
    });

    renderPage("#token=good");

    await user.clear(screen.getByLabelText(copy.fields.password));
    await user.type(
      screen.getByLabelText(copy.fields.password),
      "SecurePass1!",
    );
    await user.type(
      screen.getByLabelText(copy.fields.confirmPassword),
      "SecurePass1!",
    );
    await user.click(screen.getByRole("button", { name: copy.submit }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: copy.success.title }),
      ).toBeInTheDocument();
    });

    expect(mockedAccept).toHaveBeenCalledWith(
      expect.objectContaining({ token: "good" }),
    );

    const loginLink = screen.getByRole("link", { name: copy.success.goLogin });
    expect(loginLink).toHaveAttribute("href", "/login?subdomain=acme");
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(screen.getByText("acme")).toBeInTheDocument();
    expect(screen.getByText(/En este dispositivo lo recordamos/)).toBeVisible();
    expect(localStorage.getItem("erp_subdomain")).toBe("acme");
  });

  it("shows the dead-invitation state when it expires before submitting", async () => {
    const user = userEvent.setup();
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isValid: true,
      data: {
        valid: true,
        email: "ops@empresa.mx",
        role: "dispatcher",
        tenantName: "Acme Transport",
        firstName: "Ana",
        lastName: "Pérez",
      },
      errorMessage: null,
    });
    mockedAccept.mockRejectedValue(
      new ApiError("Esta invitación ha expirado", 400, "INVITATION_EXPIRED"),
    );
    renderPage();
    await user.type(screen.getByLabelText(copy.fields.password), "SecurePass1");
    await user.type(
      screen.getByLabelText(copy.fields.confirmPassword),
      "SecurePass1",
    );
    await user.click(screen.getByRole("button", { name: copy.submit }));
    expect(
      await screen.findByRole("heading", { name: copy.invalid.title }),
    ).toBeInTheDocument();
  });

  it("offers a retry when the check itself fails", () => {
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isError: true,
      isValid: false,
      data: undefined,
      errorMessage: null,
      retry: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole("button", { name: copy.unavailable.retry }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.unavailable.loginLink }),
    ).toHaveAttribute("href", "/login");
  });

  it("pide nombre y apellido con sus mensajes, y dice el plazo del límite", async () => {
    useVerifyInvitation.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isValid: true,
      data: { valid: true, email: "ops@empresa.mx", tenantName: "Acme" },
      errorMessage: null,
    });
    mockedAccept.mockRejectedValue(
      new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"),
    );
    renderPage();
    const firstName = screen.getByLabelText(copy.fields.firstName);
    const lastName = screen.getByLabelText(copy.fields.lastName);
    await userEvent.type(firstName, "  ");
    await userEvent.click(screen.getByRole("button", { name: copy.submit }));
    expect(firstName).toHaveAccessibleDescription("Escribe tu nombre.");
    expect(lastName).toHaveAccessibleDescription("Escribe tu apellido.");
    expect(
      screen.getByText(authFunnelCopy.validationSummaryTitle),
    ).toBeInTheDocument();

    await userEvent.type(firstName, "Ana ");
    await userEvent.type(lastName, "Pérez");
    for (const label of [copy.fields.password, copy.fields.confirmPassword]) {
      await userEvent.type(screen.getByLabelText(label), "SecurePass1");
    }
    await userEvent.click(screen.getByRole("button", { name: copy.submit }));
    expect(
      await screen.findByText(authFunnelCopy.rateLimit),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      `${copy.submitErrorTitle} ${authFunnelCopy.rateLimit}`,
    );
    expect(mockedAccept).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: "Ana", lastName: "Pérez" }),
    );
    expect(lastName).toHaveValue("Pérez");
  });

  it("verifica con el token en el cuerpo, no en la ruta", async () => {
    const { invitationsApi: real } = await vi.importActual<
      typeof import("../../infrastructure/invitationsApi")
    >("../../infrastructure/invitationsApi");
    const post = vi
      .spyOn(apiClient, "post")
      .mockResolvedValue({ message: "OK", data: { valid: true } });
    await real.verify("abc");
    expect(post).toHaveBeenCalledExactlyOnceWith("/invitations/verify", {
      token: "abc",
    });
    post.mockRestore();
  });
});
