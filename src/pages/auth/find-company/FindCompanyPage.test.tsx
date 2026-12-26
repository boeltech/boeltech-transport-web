import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@shared/api", () => ({
  apiClient: { post: (...args: unknown[]) => post(...args) },
}));

import FindCompanyPage from "./FindCompanyPage";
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
  });

  it("pide el correo y no confirma si la cuenta existe", async () => {
    await submitEmail("rosa@ejemplo.com");
    expect(
      await screen.findByText(copy.success.body("rosa@ejemplo.com")),
    ).toBeInTheDocument();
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
    ).toHaveAccessibleDescription(/correo electrónico válido/);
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
});
