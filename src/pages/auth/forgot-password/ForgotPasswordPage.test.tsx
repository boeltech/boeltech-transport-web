import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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

  it("muestra la empresa guardada como dato y la envía", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({});
    renderPage();
    expect(screen.queryByLabelText("Empresa")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /Enviar enlace/i }));

    expect(
      await screen.findByText(/Si a@b\.com tiene cuenta en s-software/),
    ).toBeInTheDocument();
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
    expect(
      await screen.findByText(/tiene cuenta en mi-empresa/),
    ).toBeInTheDocument();
  });

  it("left-aligns the form heading (F1)", () => {
    renderPage();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.closest("header")).toHaveClass("text-left");
  });

  it("usa un único h1 en el estado de éxito (F1)", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ data: {} });
    getSubdomain.mockReturnValue("");
    renderPage();

    await user.type(screen.getByLabelText("Empresa"), "acme");
    await user.type(screen.getByLabelText(/Correo electrónico/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /Enviar enlace/i }));

    const headings = await screen.findAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
  });
});
