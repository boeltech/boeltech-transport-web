import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  failTurnstileScript,
  loadTurnstileScript,
  removeFakeTurnstile,
} from "@/test/fakeTurnstile";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));

const turnstileConfig = vi.hoisted(() => ({ siteKey: "" }));

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: { ...actual.default, turnstile: turnstileConfig },
  };
});

vi.mock("@shared/api", () => ({
  apiClient: { post: (...args: unknown[]) => post(...args) },
}));

import FindCompanyPage from "./FindCompanyPage";
import { authFunnelCopy } from "../authFunnelCopy";
import { findCompanyCopy as copy } from "./findCompanyCopy";

async function submitEmail(email: string) {
  render(
    <MemoryRouter>
      <FindCompanyPage />
    </MemoryRouter>,
  );
  await userEvent.type(screen.getByLabelText(copy.fields.email), email);
  await userEvent.click(screen.getByRole("button", { name: copy.submit }));
}

describe("FindCompanyPage", () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({});
    turnstileConfig.siteKey = "";
  });

  it("pide el correo y no confirma si la cuenta existe", async () => {
    await submitEmail("rosa@ejemplo.com");
    expect(
      (await screen.findByText("rosa@ejemplo.com")).closest("p"),
    ).toHaveTextContent(
      /^Si rosa@ejemplo\.com tiene cuenta, te llegará el identificador de tu empresa\.$/,
    );
    expect(post).toHaveBeenCalledExactlyOnceWith("/auth/company-reminder", {
      email: "rosa@ejemplo.com",
    });
  });

  it("«Enviar de nuevo» repite la misma solicitud una vez", async () => {
    await submitEmail("rosa@ejemplo.com");
    await userEvent.click(
      await screen.findByRole("button", { name: copy.success.resend }),
    );
    expect(await screen.findByText(copy.success.resent)).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  });

  it("señala un correo inválido sin enviar", async () => {
    await submitEmail("rosa");
    expect(
      screen.getByLabelText(copy.fields.email),
    ).toHaveAccessibleDescription(
      "Escribe un correo válido, como tu@empresa.com.",
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("si falla avisa y conserva el correo", async () => {
    post.mockRejectedValueOnce(new Error("red"));
    await submitEmail("rosa@ejemplo.com");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText(copy.fields.email)).toHaveValue(
      "rosa@ejemplo.com",
    );
  });

  it("dice el plazo de demasiados intentos y conserva el correo", async () => {
    post.mockRejectedValueOnce(new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"));
    await submitEmail("rosa@ejemplo.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(copy.rateLimit);
    expect(screen.getByLabelText(copy.fields.email)).toHaveValue(
      "rosa@ejemplo.com",
    );
    expect(screen.getByRole("button", { name: copy.submit })).toBeEnabled();
  });
});

describe("«Enviar de nuevo» con Cloudflare", () => {
  const resend = () =>
    userEvent.click(screen.getByRole("button", { name: copy.success.resend }));

  /** Llega a «Revisa tu correo» y quita el script, como si se bloqueara. */
  async function reachSentScreen() {
    await submitEmail("rosa@ejemplo.com");
    loadTurnstileScript().giveToken("t-1");
    await screen.findByText(copy.success.title);
    removeFakeTurnstile();
  }

  beforeEach(() => {
    post.mockReset().mockResolvedValue({});
    turnstileConfig.siteKey = "site-key";
    removeFakeTurnstile();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("si no carga vuelve a estar activo y al reintentar sí envía", async () => {
    await reachSentScreen();
    await resend();
    expect(
      screen.getByRole("button", { name: authFunnelCopy.captchaVerifying }),
    ).toHaveAttribute("aria-disabled", "true");
    failTurnstileScript();
    const first = await screen.findByRole("alert");
    expect(first).toHaveTextContent(authFunnelCopy.captchaNotLoaded);

    await resend();
    failTurnstileScript();
    // Es otro aviso: el lector de pantalla lo anuncia de nuevo.
    expect(await screen.findByRole("alert")).not.toBe(first);

    await resend();
    loadTurnstileScript().giveToken("t-2");
    expect(await screen.findByText(copy.success.resent)).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenLastCalledWith("/auth/company-reminder", {
      email: "rosa@ejemplo.com",
      captchaToken: "t-2",
    });
  });

  it("«Corregir correo» pide una verificación nueva y no envía nada", async () => {
    await submitEmail("rosa@ejemplo.com");
    const first = loadTurnstileScript();
    first.giveToken("t-1");
    await screen.findByText(copy.success.title);
    // El reenvío a medias se abandona con la pantalla.
    await resend();
    await userEvent.click(
      screen.getByRole("button", { name: authFunnelCopy.correctEmail }),
    );
    const email = screen.getByLabelText(copy.fields.email);
    expect(email).toHaveFocus();
    expect(email).toHaveValue("rosa@ejemplo.com");
    expect(post).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: copy.submit }));
    // Sin token nuevo no sale: el primero ya se usó.
    expect(post).toHaveBeenCalledOnce();
    first.giveToken("t-2");
    await screen.findByText(copy.success.title);
    expect(post).toHaveBeenLastCalledWith("/auth/company-reminder", {
      email: "rosa@ejemplo.com",
      captchaToken: "t-2",
    });
  });

  it("corta a los 8 segundos, pero no mientras la persona contesta", async () => {
    await reachSentScreen();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await resend();
    await act(() => vi.advanceTimersByTimeAsync(8000));
    expect(screen.getByRole("alert")).toHaveTextContent(
      authFunnelCopy.captchaNotLoaded,
    );

    await resend();
    const cloudflare = loadTurnstileScript();
    cloudflare.askPerson();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    cloudflare.giveToken("t-3");
    expect(await screen.findByText(copy.success.resent)).toBeInTheDocument();
  });
});
