/**
 * Login MFA challenge UX — clear burned/expired challenge (ADR-0070 H3).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  failTurnstileScript,
  loadTurnstileScript,
  removeFakeTurnstile,
} from "@/test/fakeTurnstile";
import { authFunnelCopy } from "../authFunnelCopy";

const login = vi.fn();
const verifyMfaLogin = vi.fn();

vi.mock("@features/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/auth")>();
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      login: (...args: unknown[]) => login(...args),
      verifyMfaLogin: (...args: unknown[]) => verifyMfaLogin(...args),
    },
  };
});

const turnstileConfig = vi.hoisted(() => ({ siteKey: "" }));

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: { ...actual.default, turnstile: turnstileConfig },
  };
});

vi.mock("@shared/commercial/usePublicSelfServeRegister", () => ({
  usePublicSelfServeRegister: () => ({ open: false }),
}));

import LoginPage from "./LoginPage";

function renderPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
}

describe("LoginPage MFA challenge clear", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    login.mockResolvedValue({
      needsMfa: true,
      mfaChallengeToken: "chal-1",
      mfaChallengeExpiresAt: new Date().toISOString(),
    });
  });

  it("keeps password visibility toggle in the tab order (F1)", () => {
    renderPage();
    const toggle = screen.getByRole("button", { name: /Mostrar contraseña/i });
    expect(toggle).not.toHaveAttribute("tabindex", "-1");
  });

  it("left-aligns the form heading (F1)", () => {
    renderPage();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.closest("header")).toHaveClass("text-left");
  });

  async function reachMfaStep(user: ReturnType<typeof userEvent.setup>) {
    renderPage();
    await user.type(screen.getByLabelText(/Empresa/i), "acme");
    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "password1");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));
    // Heading (no getByText: aria-live también menciona «verificación en dos pasos»).
    await screen.findByRole("heading", {
      level: 1,
      name: /Verificación en dos pasos/i,
    });
  }

  it("clears MFA step on MFA_CHALLENGE_EXPIRED", async () => {
    const user = userEvent.setup();
    verifyMfaLogin.mockRejectedValue(
      new ApiError(
        "El desafío MFA expiró o ya fue usado",
        401,
        "MFA_CHALLENGE_EXPIRED",
      ),
    );

    await reachMfaStep(user);
    await user.type(screen.getByLabelText(/^Código$/i), "123456");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", {
          level: 1,
          name: /Verificación en dos pasos/i,
        }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /^Entrar$/i }),
    ).toBeInTheDocument();
  });

  it("dice el plazo de demasiados intentos y conserva el código", async () => {
    const user = userEvent.setup();
    verifyMfaLogin.mockRejectedValue(
      new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"),
    );
    await reachMfaStep(user);
    await user.type(screen.getByLabelText(/^Código$/i), "123456");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      authFunnelCopy.rateLimit,
    );
    expect(screen.getByLabelText(/^Código$/i)).toHaveValue("123456");
  });

  it("keeps MFA step on MFA_INVALID", async () => {
    const user = userEvent.setup();
    verifyMfaLogin.mockRejectedValue(
      new ApiError("Código MFA inválido", 401, "MFA_INVALID"),
    );

    await reachMfaStep(user);
    await user.type(screen.getByLabelText(/^Código$/i), "000000");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));

    await waitFor(() => {
      expect(verifyMfaLogin).toHaveBeenCalled();
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Verificación en dos pasos/i,
      }),
    ).toBeInTheDocument();
  });

  it("announces MFA step 2 (aria-live) and focuses the code field (F3)", async () => {
    const user = userEvent.setup();
    await reachMfaStep(user);

    const live = screen.getByText(
      /Paso 2 de 2: verificación en dos pasos\. Ingresa el código/i,
    );
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(
      screen.getByText(/Paso 2 de 2\. Ingresa el código de 6 dígitos/i),
    ).toBeInTheDocument();

    const code = screen.getByLabelText(/^Código$/i);
    expect(code).toHaveAttribute("id", "mfa-code");
    await waitFor(() => {
      expect(code).toHaveFocus();
    });
  });
});

describe("LoginPage: datos, límite y Cloudflare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    turnstileConfig.siteKey = "";
    removeFakeTurnstile();
  });

  async function fillAndSubmit(company: string, email = "a@b.com") {
    renderPage();
    await userEvent.type(screen.getByLabelText("Empresa"), company);
    await userEvent.type(screen.getByLabelText("Correo electrónico"), email);
    await userEvent.type(screen.getByLabelText("Contraseña"), "password1");
    await submit();
  }

  const submit = () =>
    userEvent.click(screen.getByRole("button", { name: "Entrar" }));

  it("acepta la empresa con espacios y mayúsculas", async () => {
    login.mockRejectedValue(new ApiError("x", 401, "INVALID_CREDENTIALS"));
    await fillAndSubmit(" Mi-Empresa ");
    await waitFor(() =>
      expect(login).toHaveBeenCalledWith(
        expect.objectContaining({ subdomain: "mi-empresa" }),
      ),
    );
  });

  it("señala un correo mal escrito con nuestro mensaje", async () => {
    await fillAndSubmit("acme", "rosa");
    expect(
      screen.getByLabelText("Correo electrónico"),
    ).toHaveAccessibleDescription(
      "Escribe un correo válido, como tu@empresa.com.",
    );
    expect(screen.getByTestId("login-form")).toHaveAttribute("novalidate");
    expect(login).not.toHaveBeenCalled();
  });

  it("dice el plazo de demasiados intentos y conserva lo escrito", async () => {
    login.mockRejectedValue(new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"));
    await fillAndSubmit("acme");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      authFunnelCopy.rateLimit,
    );
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("a@b.com");
    expect(screen.getByLabelText("Contraseña")).toHaveValue("password1");
  });

  it("si Cloudflare no cargó lo dice y al reintentar entra", async () => {
    turnstileConfig.siteKey = "site-key";
    login.mockRejectedValue(new ApiError("x", 401, "INVALID_CREDENTIALS"));
    await fillAndSubmit("acme");
    await screen.findByRole("button", { name: "Entrando…" });
    failTurnstileScript();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      authFunnelCopy.captchaNotLoaded,
    );
    expect(login).not.toHaveBeenCalled();

    await submit();
    await screen.findByRole("button", { name: "Entrando…" });
    loadTurnstileScript().giveToken("t-1");
    await waitFor(() =>
      expect(login).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ captchaToken: "t-1" }),
      ),
    );
  });
});
