import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { TripQuickActionsState } from "../../helpers/buildTripQuickActionsPanel";
import type { TripQuickAction } from "../../helpers/resolveTripQuickActions";
import { TripQuickActionsSheet } from "./TripQuickActionsSheet";

const invoice: TripQuickAction = {
  id: "invoice_trip",
  title: "Facturar el viaje",
  helpArticleId: "facturar-viaje",
  group: "missing",
  requirements: [
    { done: true, text: "Ruta con datos de Carta Porte" },
    { done: false, text: "al menos una carga" },
  ],
  cta: { label: "Ir a Cargas", target: { kind: "tab", tab: "cargo" } },
};

function setup(
  actions: TripQuickAction[],
  guides: string[] = [],
  state: TripQuickActionsState = "ready",
) {
  const onRetry = vi.fn();
  const onSelect = vi.fn();
  const onOpenGuide = vi.fn();
  render(
    <TripQuickActionsSheet
      open
      onOpenChange={vi.fn()}
      context="En ruta · TLX-2440"
      state={state}
      onRetry={onRetry}
      actions={actions}
      onSelect={onSelect}
      publishedGuideIds={new Set(guides)}
      onOpenGuide={onOpenGuide}
    />,
  );
  return { onRetry, onSelect, onOpenGuide, user: userEvent.setup() };
}

describe("TripQuickActionsSheet", () => {
  it("dibuja requisitos y entrega el destino al presionar el botón", async () => {
    const { onSelect, user } = setup([invoice]);

    expect(
      screen.getByRole("dialog", { name: "¿Qué quieres hacer?" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Falta: al menos una carga/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Ir a Cargas: Facturar el viaje" }),
    );
    expect(onSelect).toHaveBeenCalledWith({ kind: "tab", tab: "cargo" });
  });

  it("«Ver la guía» solo aparece si la guía está publicada", async () => {
    const name = "Ver la guía: Facturar el viaje";
    const { onOpenGuide, user } = setup([invoice], ["facturar-viaje"]);
    await user.click(screen.getByRole("button", { name }));
    expect(onOpenGuide).toHaveBeenCalledWith("facturar-viaje");
  });

  it("sin guía publicada no ofrece el enlace", () => {
    setup([invoice]);
    expect(screen.queryByText("Ver la guía")).not.toBeInTheDocument();
  });

  it("cargando: avisa y no dibuja acciones", () => {
    setup([invoice], [], "loading");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cargando las opciones de este viaje.",
    );
    expect(screen.queryByText("Facturar el viaje")).not.toBeInTheDocument();
  });

  it("error: no dibuja acciones y permite reintentar", async () => {
    const { onRetry, user } = setup([invoice], [], "error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No se pudieron cargar las opciones de este viaje",
    );
    expect(screen.queryByText("Facturar el viaje")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("una acción nueva se dibuja sin cambiar el componente", () => {
    setup([
      {
        id: "ficticia",
        title: "Acción de prueba",
        group: "available",
        cta: { label: "Abrir", target: { kind: "operate" } },
      },
    ]);
    const section = screen.getByRole("region", {
      name: "Puedes hacerlo ahora",
    });
    expect(within(section).getByText("Acción de prueba")).toBeInTheDocument();
    expect(screen.queryByText("Falta algo")).not.toBeInTheDocument();
  });
});
