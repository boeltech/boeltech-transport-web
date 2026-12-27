import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const { getSubdomain, post } = vi.hoisted(() => ({
  getSubdomain: vi.fn(() => "s-software"),
  post: vi.fn(),
}));

vi.mock("@features/auth/infrastructure", () => ({
  tokenStorage: {
    getSubdomain: () => getSubdomain(),
  },
}));

vi.mock("@shared/api", () => ({
  apiClient: {
    post: (...args: unknown[]) => post(...args),
  },
}));

import { RESEND_AGAIN_MS } from "../AuthFunnelResendLink";
import ForgotPasswordPage from "./ForgotPasswordPage";

function renderPage() {
  return render(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>,
  );
}

describe("ForgotPasswordPage", () => {
  beforeEach(() => {
    getSubdomain.mockReturnValue("s-software");
    post.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ofrece «No sé cuál es» solo cuando la empresa se escribe", async () => {
    renderPage();
    const link = () => screen.queryByRole("link", { name: "No sé cuál es" });
    expect(link()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Cambiar/ }));
    expect(link()).toHaveAttribute("href", "/login/find-company");
    expect(screen.getByLabelText("Empresa")).toHaveFocus();
    expect(screen.getByLabelText("Empresa")).toHaveValue("");
    // Con error se conserva: es cuando más hace falta.
    await userEvent.click(
      screen.getByRole("button", { name: /Enviar enlace/i }),
    );
    expect(screen.getByLabelText("Empresa")).toBeInvalid();
    expect(link()).toBeInTheDocument();
  });

  it("al minuto se puede pedir otro, sin perder el lugar con teclado", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    post.mockResolvedValue({});
    renderPage();
    await userEvent.type(screen.getByLabelText(/Correo/i), "a@b.com{Enter}");
    const resend = () => screen.queryByRole("button", { name: /de nuevo/ });
    await screen.findByText("Revisa tu correo");

    act(() => resend()!.focus());
    await userEvent.keyboard("{Enter}");
    const notice = await screen.findByText(/^Lo pedimos de nuevo/);
    expect(resend()).not.toBeInTheDocument();
    expect(notice).toHaveFocus();

    await act(() => vi.advanceTimersByTimeAsync(RESEND_AGAIN_MS));
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveFocus();
    await userEvent.tab();
    expect(resend()).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await screen.findByText(/^Lo pedimos de nuevo/);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("muestra la empresa guardada como dato y la envía", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({});
    renderPage();
    expect(screen.queryByLabelText("Empresa")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /Enviar enlace/i }));

    expect((await screen.findByText("a@b.com")).closest("p")).toHaveTextContent(
      /^Si a@b\.com tiene cuenta en s-software, te llegará el enlace\. Vence en 1 hora\.$/,
    );
    expect(post).toHaveBeenCalledWith("/auth/forgot-password", {
      email: "a@b.com",
      subdomain: "s-software",
    });
  });

  it("«Enviar de nuevo» repite la misma solicitud una vez", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({});
    renderPage();
    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /Enviar enlace/i }));
    await user.click(
      await screen.findByRole("button", { name: "Enviar de nuevo" }),
    );

    expect(
      await screen.findByText(/Usa el enlace más reciente/),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  });

  it("rechaza el nombre de la empresa: pide el identificador", async () => {
    getSubdomain.mockReturnValue("");
    renderPage();
    const company = screen.getByLabelText("Empresa");
    await userEvent.type(company, "Transportes Alcántara");
    await userEvent.type(
      screen.getByLabelText(/Correo electrónico/i),
      "a@b.com",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Enviar enlace/i }),
    );
    expect(company).toHaveAccessibleDescription(/^Usa solo letras sin acento/);
    expect(post).not.toHaveBeenCalled();

    post.mockResolvedValue({});
    await userEvent.clear(company);
    await userEvent.type(company, "Mi-Empresa ");
    await userEvent.click(
      screen.getByRole("button", { name: /Enviar enlace/i }),
    );
    expect((await screen.findByText("a@b.com")).closest("p")).toHaveTextContent(
      "Si a@b.com tiene cuenta en mi-empresa,",
    );
  });

  it("tiene un solo título, el del letrero", () => {
    renderPage();
    expect(screen.getByRole("heading")).toHaveAccessibleName(
      "Recuperar contraseña",
    );
  });

  it("usa un único h1 en el estado de éxito (F1)", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ data: {} });
    getSubdomain.mockReturnValue("");
    renderPage();

    await user.type(screen.getByLabelText("Empresa"), "acme");
    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /Enviar enlace/i }));

    await screen.findByText("Revisa tu correo");
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveAccessibleName("Revisa tu correo");
    expect(headings[0]).toHaveFocus();
  });

  it.each(["", "s-software"])(
    "«Corregir correo» vuelve con lo escrito, sin enviar (guardada: «%s»)",
    async (saved) => {
      getSubdomain.mockReturnValue(saved);
      post.mockResolvedValue({});
      renderPage();
      const company = () => screen.queryByLabelText("Empresa");
      if (!saved) await userEvent.type(company()!, "acme");
      await userEvent.type(screen.getByLabelText(/Correo/), "a@b.com{Enter}");
      await userEvent.click(
        await screen.findByRole("button", { name: "Corregir correo" }),
      );

      const email = screen.getByLabelText(/Correo/);
      expect(email).toHaveFocus();
      expect(email).toHaveValue("a@b.com");
      if (saved) expect(screen.getByText(saved)).toBeInTheDocument();
      else expect(company()).toHaveValue("acme");
      expect(post).toHaveBeenCalledOnce();

      await userEvent.type(email, ".mx{Enter}");
      expect(await screen.findByText("a@b.com.mx")).toBeInTheDocument();
      expect(post).toHaveBeenLastCalledWith("/auth/forgot-password", {
        email: "a@b.com.mx",
        subdomain: saved || "acme",
      });
    },
  );
});
