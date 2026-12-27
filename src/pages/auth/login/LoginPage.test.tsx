/**
 * Login MFA challenge UX — clear burned/expired challenge (ADR-0070 H3).
 */
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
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
import { loginCopy } from "./loginCopy";
import { accountLockedMessage } from "./loginErrorMessage";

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

  it("tiene un solo h1, y es el título del letrero", async () => {
    await reachMfaStep(userEvent.setup());
    expect(screen.getByRole("heading")).toHaveAccessibleName(
      loginCopy.mfa.title.join(" "),
    );
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "Entra a tu empresa",
    );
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
    expect(screen.getByRole("alert")).toHaveTextContent(loginCopy.mfa.expired);
    expect(screen.getByLabelText(/Correo electrónico/i)).toHaveValue("a@b.com");
  });

  it("si la cuenta se bloquea en dos pasos regresa y borra solo la contraseña", async () => {
    verifyMfaLogin.mockRejectedValue(new ApiError("x", 429, "ACCOUNT_LOCKED"));
    const user = userEvent.setup();
    await reachMfaStep(user);
    await user.type(screen.getByLabelText(/^Código$/i), "123456");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));
    const password = await screen.findByLabelText("Contraseña");
    expect(screen.getByRole("alert")).toHaveTextContent(
      loginCopy.locked.unknown,
    );
    expect(password).toHaveValue("");
    expect(password).toBeValid();
    expect(password).not.toHaveFocus();
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("a@b.com");
    expect(screen.getByLabelText("Empresa")).toHaveValue("acme");
  });

  it("pasa a dos pasos y regresa sin avisos de React", async () => {
    const consoleError = vi.spyOn(console, "error");
    await reachMfaStep(userEvent.setup());
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByLabelText(/Correo electrónico/i)).toHaveValue("a@b.com");
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("acepta un código de recuperación, con letras", async () => {
    const user = userEvent.setup();
    verifyMfaLogin.mockRejectedValue(new ApiError("x", 401, "MFA_INVALID"));
    await reachMfaStep(user);
    const code = screen.getByLabelText(/^Código$/i);
    expect(code).toHaveAttribute("inputmode", "text");
    await user.type(code, "A1B2");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));
    expect(code).toHaveAccessibleDescription(loginCopy.mfa.codeRequired);
    expect(verifyMfaLogin).not.toHaveBeenCalled();
    await user.type(code, "C3D4E5");
    await user.click(screen.getByRole("button", { name: /^Verificar$/i }));
    expect(verifyMfaLogin).toHaveBeenCalledWith({
      mfaChallengeToken: "chal-1",
      code: "A1B2C3D4E5",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      loginCopy.mfa.invalid,
    );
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

  it.each([
    ["código incorrecto", new ApiError("x", 401, "MFA_INVALID"), ""],
    ["sin conexión", new Error("red"), "000000"],
  ])(
    "si «Verificar» falla (%s) el foco vuelve al código",
    async (_, err, left) => {
      verifyMfaLogin.mockRejectedValue(err);
      const user = userEvent.setup();
      await reachMfaStep(user);
      const code = screen.getByLabelText("Código");
      await user.type(code, "000000");
      await user.click(screen.getByRole("button", { name: "Verificar" }));
      await screen.findByRole("alert");
      expect(code).toHaveFocus();
      expect(code).toHaveValue(left);
    },
  );

  it("«Tu sesión terminó» no vuelve después del primer error", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: "/login", state: { sessionExpired: true } },
        ]}
      >
        <LoginPage />
      </MemoryRouter>,
    );
    const notice = () => screen.queryByText(loginCopy.sessionExpired);
    expect(notice()).toBeInTheDocument();
    login.mockRejectedValueOnce(new ApiError("x", 401, "INVALID_CREDENTIALS"));
    await userEvent.type(screen.getByLabelText("Empresa"), "acme");
    await userEvent.type(
      screen.getByLabelText("Correo electrónico"),
      "a@b.com",
    );
    await userEvent.type(screen.getByLabelText("Contraseña"), "password1");
    const submit = () =>
      userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await submit();
    await screen.findByRole("alert");
    expect(notice()).not.toBeInTheDocument();

    let fail!: (error: unknown) => void;
    login.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    await submit();
    expect(await screen.findByText(loginCopy.submitting)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(notice()).not.toBeInTheDocument();

    fail(new ApiError("x", 401, "INVALID_CREDENTIALS"));
    await screen.findByRole("alert");
    expect(notice()).not.toBeInTheDocument();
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

  it("pone el aviso primero en el formulario y conserva lo escrito", async () => {
    login.mockRejectedValue(new ApiError("x", 401, "INVALID_CREDENTIALS"));
    await fillAndSubmit("acme");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(loginCopy.invalidCredentials);
    expect(screen.getByTestId("login-form").firstElementChild).toBe(alert);
    expect(screen.getByLabelText("Empresa")).toHaveValue("acme");
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("a@b.com");
    expect(screen.getByLabelText("Contraseña")).toHaveValue("password1");
  });

  it("deja que el gestor de contraseñas llene correo, contraseña y empresa", () => {
    renderPage();
    const autocomplete = (label: string) =>
      screen.getByLabelText(label).getAttribute("autocomplete");
    expect(autocomplete("Correo electrónico")).toBe("username");
    expect(autocomplete("Contraseña")).toBe("current-password");
    expect(autocomplete("Empresa")).toBe("organization");
  });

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

  it("con la cuenta bloqueada dice a qué hora volver", async () => {
    const until = new Date(Date.now() + 10 * 60_000).toISOString();
    login.mockRejectedValue(
      new ApiError("x", 429, "ACCOUNT_LOCKED", { retry_after: until }),
    );
    await fillAndSubmit("acme");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      accountLockedMessage(until),
    );
    expect(accountLockedMessage(until)).not.toBe(loginCopy.locked.unknown);
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  it("con la cuenta bloqueada borra solo la contraseña", async () => {
    login.mockRejectedValue(new ApiError("x", 429, "ACCOUNT_LOCKED"));
    await fillAndSubmit("acme");
    await screen.findByRole("alert");
    const password = screen.getByLabelText("Contraseña");
    expect(password).toHaveValue("");
    expect(password).toBeValid();
    expect(password).not.toHaveFocus();
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("a@b.com");
    expect(screen.getByLabelText("Empresa")).toHaveValue("acme");
  });

  it("si la api no pudo consultar a Cloudflare no culpa al bloqueador", async () => {
    login.mockRejectedValue(new ApiError("x", 502, "CAPTCHA_VERIFY_FAILED"));
    await fillAndSubmit("acme");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      authFunnelCopy.captchaUnavailable,
    );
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

describe("hora de la cuenta bloqueada", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const iso = (day: number, h: number, m: number, s = 0) =>
    new Date(2026, 11, day, h, m, s).toISOString();
  const { today, tomorrow, unknown } = loginCopy.locked;

  it.each([
    ["redondea al minuto siguiente", iso(27, 14, 34, 1), today("14:35")],
    ["minuto exacto", iso(27, 14, 35), today("14:35")],
    ["pasa de día", iso(28, 0, 5), tomorrow("00:05")],
    ["pasa de día al redondear", iso(27, 23, 59, 30), tomorrow("00:00")],
    ["ya pasó", iso(27, 14, 0), unknown],
    ["después de mañana", iso(29, 9, 0), unknown],
    ["no es una fecha", "pronto", unknown],
    ["no vino", undefined, unknown],
  ])("%s", (_, retryAfter, expected) => {
    vi.useFakeTimers({ now: new Date(2026, 11, 27, 14, 20) });
    expect(accountLockedMessage(retryAfter)).toBe(expected);
  });
});
