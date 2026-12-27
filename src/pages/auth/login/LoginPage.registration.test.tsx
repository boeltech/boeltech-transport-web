/**
 * Pie de `/login` según `registration-status`: abierto, cerrado, con falla o sin
 * respuesta. Usa el hook real; solo se simula la petición.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@shared/api";
import { authFunnelCopy } from "../authFunnelCopy";
import LoginPage from "./LoginPage";
import { loginCopy } from "./loginCopy";

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: {
      ...actual.default,
      turnstile: { siteKey: "" },
      auth: { ...actual.default.auth, publicSelfServeRegister: true },
    },
  };
});

const get = vi.spyOn(apiClient, "get");

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const note = () => screen.getByText(loginCopy.registerPrompt, { exact: false });
const callLink = () => screen.queryByText(loginCopy.contactSales);
const registerLink = () => screen.queryByText(loginCopy.registerLink);

function expectClosed() {
  expect(note()).not.toHaveClass("invisible");
  expect(callLink()).toHaveAttribute("href", authFunnelCopy.salesHref);
  expect(registerLink()).not.toBeInTheDocument();
}

describe("LoginPage: pie de registro", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sin respuesta guarda su lugar y a los 2 s se muestra como cerrado", async () => {
    get.mockReturnValue(new Promise(() => {}));
    renderPage();
    await wait(1_900);
    expect(note()).toHaveClass("invisible");
    await wait(200);
    expectClosed();
  });

  it("si la consulta falla se muestra como cerrado, sin ofrecer crear cuenta", async () => {
    get.mockRejectedValue(new Error("Network Error"));
    renderPage();
    // Falla el primer intento y el reintento de 1 s, antes de los 2 s.
    await wait(1_500);
    expect(get).toHaveBeenCalledTimes(2);
    expectClosed();
    await wait(5_000);
    expectClosed();
  });

  it("si la respuesta llega tarde y está abierto, ofrece crear cuenta", async () => {
    let answer: (body: unknown) => void = () => {};
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPage();
    await wait(2_100);
    expectClosed();
    answer({ data: { self_serve_register_open: true } });
    await wait(10);
    expect(registerLink()).toHaveAttribute("href", "/register");
    expect(callLink()).not.toBeInTheDocument();
  });

  it("con respuesta a tiempo se muestra de inmediato", async () => {
    get.mockResolvedValue({ data: { self_serve_register_open: false } });
    renderPage();
    await wait(10);
    expectClosed();
  });
});
