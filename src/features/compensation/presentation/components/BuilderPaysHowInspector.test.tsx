import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { BuilderPaysHowInspector } from "./BuilderPaysHowInspector";
import { buildComparisonTrips } from "../utils/weekComparison";
import { deduction, MERIDA_CANCUN, VERSION_2, VERSION_3 } from "../utils/tariffVersionFixtures";

vi.mock("./BuilderHistoryPanel", () => ({ BuilderHistoryPanel: () => null }));

type Props = ComponentProps<typeof BuilderPaysHowInspector>;

function renderInspector(props: Partial<Props> = {}) {
  return render(
    <BuilderPaysHowInspector
      template={VERSION_3}
      draft={VERSION_3}
      weekTrips={buildComparisonTrips([MERIDA_CANCUN], [])}
      activeVersionTemplate={VERSION_2}
      canTryOperator
      {...props}
    />,
  );
}

describe("BuilderPaysHowInspector", () => {
  it("sin versión en uso muestra una columna por grupos, sin tachados", () => {
    const { container } = renderInspector({
      weekTrips: buildComparisonTrips([MERIDA_CANCUN], null),
      activeVersionTemplate: null,
    });
    expect(screen.queryByTestId("builder-week-compare")).not.toBeInTheDocument();
    expect(screen.getByText("Viajes")).toBeInTheDocument();
    expect(screen.getByText("Ruta con tarifa fija")).toBeInTheDocument();
    expect(screen.getByTestId("week-example-total")).toHaveTextContent("$6,660.00");
    expect(container.querySelector(".line-through")).toBeNull();
  });

  it("«Mostrar menos viajes» recorta las dos columnas y siguen sumando su total", async () => {
    renderInspector();
    await userEvent.click(screen.getByRole("button", { name: "Mostrar menos viajes" }));

    const rows = screen.getAllByTestId("week-compare-row").map((row) => row.textContent);
    expect(rows).toEqual([
      "Mérida → Cancún$2,760.00$1,800.00",
      "Foráneo · 920 km$2,760.00$2,944.00",
      "Hospedaje$400.00$400.00",
      "Alimentos$500.00—",
      "INFONAVIT−$250.00—",
    ]);
    expect(screen.getByTestId("week-example-active-total")).toHaveTextContent("$6,170.00");
    expect(screen.getByTestId("week-example-total")).toHaveTextContent("$5,144.00");
  });

  it("avisa solo de la versión cuyos descuentos no caben", () => {
    renderInspector({
      draft: { ...VERSION_3, deductions: [deduction("union_dues", "Cuota", 90_000)] },
    });
    expect(screen.getByTestId("week-example-total")).toHaveTextContent("$0.00");
    expect(screen.getAllByText(/no caben completos/)).toHaveLength(1);
    expect(
      screen.getByText("Los descuentos de la v3 no caben completos: el pago queda en $0.00."),
    ).toBeInTheDocument();
  });

  it("montado dos veces, cada botón se liga a su propia razón", () => {
    const props: Partial<Props> = { canTryOperator: false, tryOperatorHint: "Guarda primero." };
    for (const { container } of [renderInspector(props), renderInspector(props)]) {
      expect(
        within(container).getByRole("button", { name: "Probar con un operador real" }),
      ).toHaveAccessibleDescription("Guarda primero.");
    }
    const ids = screen.getAllByText("Guarda primero.").map((node) => node.id);
    expect(new Set(ids).size).toBe(2);
  });
});
