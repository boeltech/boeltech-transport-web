import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { shiftTariffDay } from "../../utils/tariffDates";
import { getTodayString } from "@shared/utils/dateUtils";
import { TariffOperatorsTimeline } from "./TariffOperatorsTimeline";

const today = getTodayString();

vi.mock("../../../application/hooks", () => ({
  useTemplateAssignments: ({ employeeId }: { employeeId: string }) => ({
    isLoading: false,
    isError: false,
    data: {
      data: [
        {
          id: `${employeeId}-old`,
          templateId: "tpl-old",
          templateName: "Viajes Locales",
          effectiveFrom: shiftTariffDay(today, -40),
          effectiveTo: shiftTariffDay(today, -2),
          isActive: true,
        },
        {
          id: `${employeeId}-new`,
          templateId: "tpl-1",
          templateName: "Foráneo",
          effectiveFrom: shiftTariffDay(today, -1),
          effectiveTo: null,
          isActive: true,
        },
      ],
    },
  }),
}));

describe("TariffOperatorsTimeline (VP-8 · CV-8, V5)", () => {
  it("dibuja la línea de tiempo de cada operador con todas sus tarifas", () => {
    render(
      <TariffOperatorsTimeline
        templateId="tpl-1"
        operators={[
          { employeeId: "e1", fullName: "Adriana Juárez" },
          { employeeId: "e2", fullName: "Fernando Castillo" },
        ]}
      />,
    );
    const block = screen.getByTestId("tariff-operators-timeline");
    expect(within(block).getByText("Adriana Juárez")).toBeInTheDocument();
    expect(within(block).getByText("Fernando Castillo")).toBeInTheDocument();
    expect(within(block).getAllByTestId("tariff-timeline")).toHaveLength(2);
    expect(within(block).getAllByText(/^Viajes Locales · hasta /)).toHaveLength(2);
    expect(within(block).getAllByText(/^Foráneo · desde /)).toHaveLength(2);
  });

  it("muestra hasta 5 operadores y dice cuántos más hay", () => {
    const operators = Array.from({ length: 7 }, (_, i) => ({ employeeId: `e${i}`, fullName: `Op ${i}` }));
    render(<TariffOperatorsTimeline templateId="tpl-1" operators={operators} />);
    expect(screen.getAllByTestId("tariff-timeline")).toHaveLength(5);
    expect(screen.getByText("Y 2 operadores más en la tabla de abajo.")).toBeInTheDocument();
  });

  it("sin operadores no dibuja nada", () => {
    const { container } = render(<TariffOperatorsTimeline templateId="tpl-1" operators={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
