import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { linkCopy } from "../linkCopy";
import VerifyEmailPage from "./VerifyEmailPage";
import { verifyEmailCopy as copy } from "./verifyEmailCopy";

const { verifyEmail, hasSession, setUser } = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  hasSession: vi.fn(),
  setUser: vi.fn(),
}));

vi.mock("@features/auth/infrastructure", () => ({
  authApi: { verifyEmail },
  tokenStorage: { hasSession, setUser, getUser: () => ({ id: "otro" }) },
}));

function renderPage(link = "#token=abc") {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/verify-email${link}`]}>
        <VerifyEmailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return () =>
    container.querySelector("[data-screen]")?.getAttribute("data-screen");
}

const title = (name: string) => screen.findByRole("heading", { name });

describe("VerifyEmailPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    hasSession.mockReturnValue(false);
  });

  it("mientras revisa, el tablero espera en blanco", () => {
    verifyEmail.mockReturnValue(new Promise(() => undefined));
    const screenName = renderPage();
    expect(screen.getByRole("status")).toHaveTextContent(linkCopy.loading);
    expect(screenName()).toBe("loading");
    expect(document.querySelector("[data-tone]")).toHaveAttribute(
      "data-tone",
      "white",
    );
  });

  it.each([
    ["?token=abc", false, linkCopy.login, "/login"],
    ["#token=abc", true, copy.success.goDashboard, "/dashboard"],
  ])(
    "listo con %s y sesión %s: un solo botón",
    async (link, session, name, href) => {
      hasSession.mockReturnValue(session);
      verifyEmail.mockResolvedValue({ emailVerifiedAt: "2026-01-01" });
      const screenName = renderPage(link);
      expect(await title("Correo verificado")).toHaveFocus();
      expect(screenName()).toBe("verified");
      expect(screen.getAllByRole("link")).toHaveLength(1);
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
      expect(verifyEmail).toHaveBeenCalledExactlyOnceWith("abc");
      // El enlace puede ser de otra persona.
      expect(setUser).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])("ya no sirve, con sesión %s", async (session) => {
    hasSession.mockReturnValue(session);
    verifyEmail.mockRejectedValue(new ApiError("x", 400));
    const screenName = renderPage();
    await title(linkCopy.deadTitle);
    expect(screenName()).toBe("dead");
    expect(
      screen.getByRole("link", { name: linkCopy.goAccount }),
    ).toHaveAttribute("href", "/account");
    expect(
      screen.queryAllByRole("link", { name: linkCopy.backToLogin }),
    ).toHaveLength(session ? 0 : 1);
  });

  it("sin token no revisa nada", async () => {
    const screenName = renderPage("");
    await title(linkCopy.incomplete.title);
    expect(screenName()).toBe("dead");
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  it("sin conexión muestra el reintento, y al reintentar no quita la pantalla", async () => {
    onlineManager.setOnline(false);
    try {
      verifyEmail.mockRejectedValueOnce(new ApiError("x", 0));
      const screenName = renderPage();
      await title(linkCopy.unavailable.title);

      let fail = (_: unknown) => {};
      verifyEmail.mockReturnValueOnce(
        new Promise((_, reject) => (fail = reject)),
      );
      const retry = screen.getByRole("button", {
        name: linkCopy.unavailable.retry,
      });
      await userEvent.click(retry);
      expect(screenName()).toBe("unavailable");
      expect(retry).toBeDisabled();

      fail(new ApiError("x", 429));
      expect(
        await screen.findByText(linkCopy.unavailable.stillFailing),
      ).toBeInTheDocument();
      expect(screen.getByText(linkCopy.rateLimit)).toBeInTheDocument();
      await waitFor(() => expect(retry).toHaveFocus());

      verifyEmail.mockResolvedValueOnce({ emailVerifiedAt: "2026-01-01" });
      await userEvent.click(retry);
      await title("Correo verificado");
      expect(verifyEmail).toHaveBeenCalledTimes(3);
    } finally {
      onlineManager.setOnline(true);
    }
  });
});
