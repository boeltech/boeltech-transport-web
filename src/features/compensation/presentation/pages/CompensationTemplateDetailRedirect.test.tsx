import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CompensationTemplateDetailRedirect } from "./CompensationTemplateDetailRedirect";

vi.mock("./TariffDetailPage", () => ({
  TariffDetailPage: ({ templateId }: { templateId: string }) => (
    <div data-testid="tariff-detail">{templateId}</div>
  ),
}));

function renderRedirect(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/finance/operator-payments/tariffs/:id"
          element={<CompensationTemplateDetailRedirect />}
        />
        <Route
          path="/finance/operator-payments/tariffs/:id/build"
          element={<div data-testid="builder">Builder</div>}
        />
        <Route
          path="/finance/operator-payments/tariffs"
          element={<div data-testid="templates-list">Listado</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CompensationTemplateDetailRedirect (F8, D11)", () => {
  it("sin query legada abre la ficha de la tarifa", async () => {
    renderRedirect("/finance/operator-payments/tariffs/tpl-1");

    expect(await screen.findByTestId("tariff-detail")).toHaveTextContent("tpl-1");
  });

  it("redirige con assign legacy en query al lote de la lista", async () => {
    renderRedirect("/finance/operator-payments/tariffs/tpl-1?assignEmployee=emp-1");

    expect(await screen.findByTestId("templates-list")).toBeInTheDocument();
  });

  it("configure=true sigue yendo al builder", async () => {
    renderRedirect("/finance/operator-payments/tariffs/tpl-1?configure=true");

    expect(await screen.findByTestId("builder")).toBeInTheDocument();
  });
});
