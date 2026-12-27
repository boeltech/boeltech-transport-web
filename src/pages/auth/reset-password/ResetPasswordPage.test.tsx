/**
 * Reset password F1 — StatusBlock states + ghost back-to-login (paridad forgot).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
} from "react-router-dom";

const useVerifyResetToken = vi.fn();

vi.mock("./useVerifyResetToken", () => ({
  useVerifyResetToken: (...args: unknown[]) => useVerifyResetToken(...args),
}));

vi.mock("@shared/api", () => ({
  apiClient: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

import { apiClient } from "@shared/api";
import ResetPasswordPage from "./ResetPasswordPage";
import { resetPasswordCopy as copy } from "./resetPasswordCopy";

function renderPage(search = "?token=abc") {
  return render(
    <MemoryRouter initialEntries={[`/reset-password${search}`]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ResetPasswordPage F1", () => {
  beforeEach(() => {
    useVerifyResetToken.mockReset();
  });

  it("shows StatusBlock loading while verifying the token", () => {
    useVerifyResetToken.mockReturnValue({
      isLoading: true,
      isMissingToken: false,
      result: undefined,
      errorMessage: null,
    });
    renderPage();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText(copy.loading)).toBeInTheDocument();
  });

  it("shows form and ghost link to login when token is valid", () => {
    useVerifyResetToken.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      result: { valid: true },
      errorMessage: null,
    });
    renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: copy.title.join(" ") }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.submit }),
    ).toBeInTheDocument();
    const back = screen.getByRole("link", { name: copy.backToLogin });
    expect(back).toHaveAttribute("href", "/login");
  });

  it("shows StatusBlock error with teal primary + outline login on invalid", () => {
    useVerifyResetToken.mockReturnValue({
      isLoading: false,
      isMissingToken: true,
      result: undefined,
      errorMessage: null,
    });
    renderPage("?");
    expect(
      screen.getByRole("heading", { name: copy.invalid.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.invalid.requestNew }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: copy.invalid.backToLogin }),
    ).toHaveAttribute("href", "/login");
  });

  it("does not call the link dead when the check itself fails", async () => {
    const retry = vi.fn();
    useVerifyResetToken.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isError: true,
      result: undefined,
      errorMessage: null,
      retry,
    });
    renderPage();
    expect(
      screen.getByRole("heading", { name: copy.unavailable.title }),
    ).toBeInTheDocument();
    screen.getByRole("button", { name: copy.unavailable.retry }).click();
    expect(retry).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("link", { name: copy.unavailable.backToLogin }),
    ).toHaveAttribute("href", "/login");
  });

  it("al fallar otra vez lo anuncia y sigue ofreciendo la salida", () => {
    useVerifyResetToken.mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      isError: true,
      result: undefined,
      errorMessage: null,
      retry: vi.fn(),
      retryFailed: true,
    });
    renderPage();
    expect(screen.getByText(copy.unavailable.stillFailing)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });
});

describe("ResetPasswordPage con #token=", () => {
  const post = vi.mocked(apiClient.post);

  function open(subdomain?: string) {
    post.mockReset().mockResolvedValue({});
    useVerifyResetToken.mockReset().mockReturnValue({
      isLoading: false,
      isMissingToken: false,
      result: { valid: true, subdomain },
      errorMessage: null,
    });
    const router = createMemoryRouter(
      [{ path: "/reset-password", element: <ResetPasswordPage /> }],
      { initialEntries: ["/reset-password#token=uno"] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  const password = () => screen.getByLabelText(copy.fields.password);

  async function save() {
    await userEvent.type(password(), "SecurePass1");
    await userEvent.type(
      screen.getByLabelText(copy.fields.confirmPassword),
      "SecurePass1",
    );
    await userEvent.click(screen.getByRole("button", { name: copy.submit }));
    return screen.findByRole("link", { name: copy.success.goLogin });
  }

  it("tras «Saltar al formulario» guarda, y la empresa llega al acceso", async () => {
    const router = open("acme");
    await act(() => router.navigate("#auth-form"));
    expect(await save()).toHaveAttribute("href", "/login?subdomain=acme");
    expect(post).toHaveBeenCalledExactlyOnceWith(
      "/auth/reset-password",
      expect.objectContaining({ token: "uno" }),
    );
  });

  it("dice para qué empresa es; sin el dato, la descripción", () => {
    open("transportes-alcantara");
    expect(
      screen.getByText("transportes-alcantara").closest("p"),
    ).toHaveTextContent("Es para entrar a transportes-alcantara.");
    expect(screen.queryByText(copy.description)).not.toBeInTheDocument();
    cleanup();
    open();
    expect(screen.getByText(copy.description)).toBeInTheDocument();
    expect(screen.queryByText(/Es para entrar a/)).not.toBeInTheDocument();
  });

  it("sin empresa en la respuesta abre el acceso como antes", async () => {
    open();
    expect(await save()).toHaveAttribute("href", "/login");
  });

  it("otro enlace en la misma pestaña empieza de cero", async () => {
    const router = open();
    await userEvent.type(password(), "SecurePass1");
    await act(() => router.navigate("#token=dos"));
    expect(useVerifyResetToken).toHaveBeenLastCalledWith("dos");
    expect(password()).toHaveValue("");
  });
});
