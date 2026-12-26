import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { salesContactApi } from "../infrastructure/salesContactApi";
import { SalesContactForm } from "./SalesContactForm";
import { salesContactCopy as copy } from "./salesContactCopy";

vi.mock("@shared/ui/turnstile/TurnstileWidget", () => ({
  TurnstileWidget: () => null,
  isTurnstileConfigured: () => false,
}));

vi.mock("../infrastructure/salesContactApi", () => ({
  salesContactApi: { send: vi.fn() },
}));

const send = vi.mocked(salesContactApi.send);

function renderForm(fleetUnits = 10) {
  const tree = (units: number) => (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SalesContactForm fleetUnits={units} source="landing" />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree(fleetUnits));
  return { setFleetUnits: (units: number) => view.rerender(tree(units)) };
}

async function fillForm() {
  await userEvent.type(screen.getByLabelText("Tu nombre"), "Rosa Alcántara");
  await userEvent.type(screen.getByLabelText("Empresa"), "Fletes Alcántara");
  await userEvent.type(screen.getByLabelText("Teléfono"), "+52 55 1234-5678");
}

const submit = (name: string = copy.submit) =>
  userEvent.click(screen.getByRole("button", { name }));

describe("SalesContactForm", () => {
  beforeEach(() => {
    send.mockReset();
  });

  it("señala cada dato que falta y no envía", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText("Teléfono"), "55 123");
    await submit();
    expect(await screen.findByText(copy.errors.name)).toBeInTheDocument();
    expect(screen.getByText(copy.errors.company)).toBeInTheDocument();
    expect(screen.getByLabelText("Teléfono")).toHaveAccessibleDescription(
      copy.errors.phone,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("envía los datos normalizados y confirma con el teléfono", async () => {
    send.mockResolvedValue({ message: "ok" });
    renderForm();
    await fillForm();
    await submit();
    const title = await screen.findByRole("heading", {
      name: copy.success.title,
    });
    expect(title).toHaveFocus();
    expect(
      screen.getByText(copy.success.body("55 1234 5678")),
    ).toBeInTheDocument();
    expect(send).toHaveBeenCalledExactlyOnceWith(
      {
        name: "Rosa Alcántara",
        company: "Fletes Alcántara",
        phone: "5512345678",
        fleetUnits: 10,
        source: "landing",
      },
      null,
    );
  });

  it("si falla conserva los datos, avisa y deja reintentar", async () => {
    send.mockRejectedValueOnce(new Error("red"));
    send.mockResolvedValueOnce({ message: "ok" });
    renderForm();
    await fillForm();
    await submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.failure.generic);
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Empresa")).toHaveValue("Fletes Alcántara");
    await submit(copy.retry);
    expect(await screen.findByText(copy.success.title)).toBeInTheDocument();
  });

  it("explica el límite de intentos", async () => {
    send.mockRejectedValueOnce(new ApiError("x", 429, "RATE_LIMIT_EXCEEDED"));
    renderForm();
    await fillForm();
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      copy.failure.rateLimit,
    );
  });

  it("sigue el contador de Precios hasta que se edita el campo", async () => {
    const { setFleetUnits } = renderForm(10);
    const fleetUnits = screen.getByLabelText("Motrices");
    setFleetUnits(12);
    await waitFor(() => expect(fleetUnits).toHaveValue("12"));
    await userEvent.clear(fleetUnits);
    await userEvent.type(fleetUnits, "8");
    setFleetUnits(40);
    expect(fleetUnits).toHaveValue("8");
  });
});
