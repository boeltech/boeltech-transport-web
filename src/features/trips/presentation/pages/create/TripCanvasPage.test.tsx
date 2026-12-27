import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@features/trips/application", () => ({
  useCreateTrip: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useClientCorridors: () => ({ data: [], isLoading: false }),
  useRouteEstimate: () => ({ data: null }),
  useTrips: () => ({ data: { data: [] } }),
  TripCreationError: class TripCreationError extends Error {},
}));

vi.mock("@features/vehicles/application", () => ({
  useAssignableVehicles: () => ({ data: [], isLoading: false }),
}));

vi.mock("@features/drivers/application", () => ({
  useDrivers: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@features/clients/application", () => ({
  useActiveClients: () => ({ data: [], isLoading: false }),
}));

vi.mock("./components/ReservePedidoStep", () => ({
  ReservePedidoStep: ({ afterClient }: { afterClient?: unknown }) => (
    <div>
      <div>pedido-step</div>
      {afterClient}
    </div>
  ),
}));

vi.mock("./components/ReserveAsignarStep", () => ({
  ReserveAsignarStep: () => <div>flota-step</div>,
}));

import { TooltipProvider } from "@shared/ui/tooltip";
import { TripCanvasPage } from "./TripCanvasPage";
import { canvasCopy } from "../../copy/canvasCopy";

describe("TripCanvasPage", () => {
  it("renders a one-screen canvas without wizard steps", () => {
    render(
      <MemoryRouter>
        <TripCanvasPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: canvasCopy.page.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(canvasCopy.columns.pedido)).toBeInTheDocument();
    expect(screen.getByText(canvasCopy.columns.flota)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: canvasCopy.submit.label })).toBeInTheDocument();
    expect(screen.getByText(canvasCopy.confirmLater.title)).toBeInTheDocument();
    expect(screen.queryByText(/Siguiente/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Pasos para crear/i)).not.toBeInTheDocument();
    // D4: sin selector en el canvas (eco vive en ReservePedidoStep).
    expect(screen.queryByText("Liquidación")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Factura del viaje" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: canvasCopy.submit.label }),
    ).toHaveLength(1);
  });

  it("QA-100: «Opcional ahora» no se pliega con una tarifa sin leer", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TooltipProvider>
          <TripCanvasPage />
        </TooltipProvider>
      </MemoryRouter>,
    );
    const fold = screen.getByRole("button", {
      name: new RegExp(canvasCopy.confirmLater.title),
    });
    const rate = () => screen.queryByLabelText(canvasCopy.fields.label.baseRate);

    await user.click(fold);
    await user.type(rate()!, "1.500,25");
    await user.click(fold);

    expect(rate()).toHaveValue("1.500,25");
    expect(rate()).toHaveFocus();
    expect(screen.getByText(/No entendemos esta cantidad/)).toBeInTheDocument();

    await user.clear(rate()!);
    await user.type(rate()!, "1500.25");
    await user.click(fold);
    expect(rate()).not.toBeInTheDocument();

    await user.click(fold);
    expect(rate()).toHaveValue("1,500.25");
  });

  it("uses staff crumbs to trips list (no ArrowLeft)", () => {
    render(
      <MemoryRouter>
        <TripCanvasPage />
      </MemoryRouter>,
    );

    const crumbs = screen.getByRole("navigation", { name: "Migas" });
    expect(within(crumbs).getByRole("list")).toBeInTheDocument();
    expect(
      within(crumbs).getByRole("link", { name: "Viajes" }),
    ).toHaveAttribute("href", "/trips");
    expect(
      within(crumbs)
        .getByText(canvasCopy.page.title)
        .closest("[aria-current='page']"),
    ).not.toBeNull();
    expect(
      screen.queryByRole("button", { name: /Volver/i }),
    ).not.toBeInTheDocument();
  });
});
