import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  RouterProvider,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { linkCopy } from "../linkCopy";
import VerifyEmailChangePage from "./VerifyEmailChangePage";
import { verifyEmailChangeCopy as copy } from "./verifyEmailChangeCopy";

const { confirmEmailChange, clear } = vi.hoisted(() => ({
  confirmEmailChange: vi.fn(),
  clear: vi.fn(),
}));

vi.mock("@features/auth/infrastructure", () => ({
  authApi: { confirmEmailChange },
  tokenStorage: { clear },
}));

const LoginProbe = () => (
  <p>
    Entrar con {(useLocation().state as { inviteEmail: string }).inviteEmail}
  </p>
);

function renderPage(link = "#token=abc") {
  const router = createMemoryRouter(
    [
      { path: "/verify-email-change", element: <VerifyEmailChangePage /> },
      { path: "/login", element: <LoginProbe /> },
    ],
    { initialEntries: [`/verify-email-change${link}`] },
  );
  render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  return router;
}

const screenName = () =>
  document.querySelector("[data-screen]")?.getAttribute("data-screen");
const confirmButton = () =>
  screen.getByRole("button", { name: copy.pending.confirm });

describe("VerifyEmailChangePage", () => {
  beforeEach(() => vi.resetAllMocks());

  it("sin token: incompleto, sin botón de confirmar", () => {
    renderPage("");
    expect(
      screen.getByRole("heading", { name: linkCopy.incomplete.title }),
    ).toBeInTheDocument();
    expect(screenName()).toBe("dead");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("abrir no envía nada; la advertencia va antes del botón", async () => {
    renderPage();
    expect(
      screen.getByRole("heading", { name: "Confirma tu nuevo correo" }),
    ).toBeInTheDocument();
    expect(screenName()).toBe("change-email");
    expect(
      screen
        .getByText(copy.pending.warning)
        .compareDocumentPosition(confirmButton()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(confirmEmailChange).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it.each(["?token=abc", "#token=abc"])(
    "listo (%s): dos clics envían una vez, y entrar recibe el correo sin ponerlo en la URL",
    async (link) => {
      confirmEmailChange.mockResolvedValue({ email: "nuevo@tbajio.mx" });
      const router = renderPage(link);
      const button = confirmButton();
      // Sin esperar a que React lo deshabilite.
      button.click();
      button.click();
      const done = await screen.findByRole("heading", {
        name: copy.success.title,
      });
      await waitFor(() => expect(done).toHaveFocus());
      expect(screenName()).toBe("email-changed");
      expect(confirmEmailChange).toHaveBeenCalledExactlyOnceWith("abc");
      expect(clear).toHaveBeenCalledOnce();

      await userEvent.click(screen.getByRole("link", { name: linkCopy.login }));
      expect(
        await screen.findByText("Entrar con nuevo@tbajio.mx"),
      ).toBeInTheDocument();
      expect(router.state.location.search + router.state.location.hash).toBe(
        "",
      );
    },
  );

  it.each([
    ["sin red", 0, "No hay conexión. Revisa tu internet e intenta de nuevo."],
    ["en límite", 429, linkCopy.rateLimit],
    [
      "con falla del servidor",
      503,
      "No pudimos terminar. Es una falla nuestra: intenta de nuevo en un momento.",
    ],
  ])(
    "%s: avisa, conserva la sesión y se reintenta",
    async (_case, status, text) => {
      confirmEmailChange.mockRejectedValue(new ApiError("x", status));
      renderPage();
      await userEvent.click(confirmButton());
      expect(await screen.findByRole("alert")).toHaveTextContent(text);
      expect(screenName()).toBe("change-email");
      await waitFor(() => expect(confirmButton()).toHaveFocus());
      expect(clear).not.toHaveBeenCalled();

      confirmEmailChange.mockResolvedValue({ email: "nuevo@tbajio.mx" });
      await userEvent.click(confirmButton());
      await screen.findByRole("heading", { name: copy.success.title });
      expect(confirmEmailChange).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    [400, "INVALID_TOKEN", "dead", linkCopy.login, "/login"],
    [409, "EMAIL_EXISTS", "email-taken", linkCopy.goAccount, "/account"],
  ])(
    "%s %s: letrero %s, sin botón de confirmar",
    async (status, code, name, action, href) => {
      confirmEmailChange.mockRejectedValue(new ApiError("x", status, code));
      renderPage();
      await userEvent.click(confirmButton());
      await waitFor(() => expect(screenName()).toBe(name));
      expect(screen.getByRole("link", { name: action })).toHaveAttribute(
        "href",
        href,
      );
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(clear).not.toHaveBeenCalled();
    },
  );
});
