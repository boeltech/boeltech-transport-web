import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { EMPTY_PAY_RUN_TEMPLATE, type PayRunLine } from "../../../domain/payRun";
import { PayRunOperatorSheet } from "./PayRunOperatorSheet";

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({ data: { data: [] } }),
}));

const DAYS = "Ingresó el 23 nov 2026: se pagan 8 de 15 días.";

function renderSheet(warnings: PayRunLine["warnings"], line: Partial<PayRunLine> = {}) {
  render(
    <MemoryRouter>
      <PayRunOperatorSheet
        operator={{
          ...EMPTY_PAY_RUN_TEMPLATE,
          employeeId: "e1",
          employeeFullName: "Félix Andrade",
          employmentType: "employee",
          salaryType: "biweekly",
          paymentMethod: "bank_transfer",
          group: "ready",
          lines: [
            {
              ...EMPTY_PAY_RUN_TEMPLATE,
              periodStart: "2026-11-16",
              periodEnd: "2026-11-30",
              isArrears: false,
              settlementId: null,
              settlementNumber: null,
              status: null,
              payRunDate: null,
              estimatedNet: 3200,
              estimatedGross: 3200,
              suggestedAdvanceDeduction: null,
              tripIds: [],
              warnings,
              effect: "created",
              primaryReason: null,
              ...line,
            },
          ],
          arrearsPeriods: 0,
          estimatedNet: 3200,
          suggestedAdvanceDeduction: 0,
          warnings: [],
          primaryReason: null,
          advance: { kind: "none", reason: "no_advance" },
          pendingReasons: [],
        }}
        salaryPeriod="biweekly"
        acknowledged={false}
        onOpenChange={vi.fn()}
        onAcknowledge={vi.fn()}
        onResolved={vi.fn()}
        canSplitAdvance
        onRepartirAdvance={vi.fn()}
        onRetryAdvances={vi.fn()}
      />
    </MemoryRouter>,
  );
}

describe("PayRunOperatorSheet · ST-1: fecha de ingreso", () => {
  it("dice los días bajo su periodo y cómo corregir la fecha", () => {
    renderSheet([{ code: "period_prorated_hire", message: DAYS }]);

    expect(screen.getByText(DAYS).closest("li")).toHaveTextContent("16 – 30 nov");
    expect(
      screen.getByText(/Si la fecha no es correcta, corrígela en Empleados\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir en Empleados" })).toHaveAttribute(
      "href",
      "/employees/e1",
    );
    expect(screen.queryByText("Qué falta")).not.toBeInTheDocument();
  });

  it("sin aviso de ingreso no agrega nada", () => {
    renderSheet([]);

    expect(screen.queryByText(/Si la fecha no es correcta/)).not.toBeInTheDocument();
  });
});

describe("PayRunOperatorSheet · ST-10: viajes del periodo", () => {
  it.each([
    ["por crear", { tripIds: ["t1", "t2"], tripsCount: 2 }, "16 – 30 nov · 2 viajes"],
    ["con pago creado", { settlementId: "s1", tripsCount: 2 }, "16 – 30 nov · 2 viajes"],
  ])("%s", (_case, line, text) => {
    renderSheet([], line);
    expect(screen.getByText(/16 – 30 nov/).closest("li")).toHaveTextContent(text);
  });

  it.each([
    ["solo sueldo", { tripsCount: 0 }],
    ["con pago y sin el dato", { settlementId: "s1" }],
    ["no se pudo leer", { tripsCount: null }],
  ])("%s: no escribe conteo", (_case, line) => {
    renderSheet([], line);
    expect(screen.getByText(/16 – 30 nov/).closest("li")).not.toHaveTextContent("viaje");
  });
});
