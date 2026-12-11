import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate } from "@shared/utils/dateUtils";
import type { TemplateAssignment } from "../../domain/entities";
import { TemplateAssignmentsTable } from "./TemplateAssignmentsTable";

vi.mock("./FixedAllowanceOverridePanel", () => ({
  FixedAllowanceOverridePanel: () => null,
}));

function makeAssignment(overrides: Partial<TemplateAssignment>): TemplateAssignment {
  return {
    id: "assign",
    employeeId: "emp",
    employeeFullName: "Operador",
    templateId: "tpl-1",
    templateName: "Esquema demo",
    effectiveFrom: "2026-08-01",
    effectiveTo: null,
    isActive: true,
    assignedBy: null,
    reason: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderTable(assignments: TemplateAssignment[], focusedAssignmentId?: string) {
  render(
    <TemplateAssignmentsTable
      assignments={assignments}
      fixedAllowances={[]}
      isLoading={false}
      focusedAssignmentId={focusedAssignmentId}
    />,
  );
}

function bodyRows() {
  const [, ...rows] = screen.getAllByRole("row");
  return rows;
}

describe("TemplateAssignmentsTable", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 2026-10-01 01:00 UTC = 2026-09-30 19:00 en CDMX: «hoy» es el 30 de septiembre.
    vi.setSystemTime(new Date("2026-10-01T01:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("criterio 10: con fin antes de hoy (CDMX) es «Terminada», nunca «En uso»", () => {
    renderTable([
      makeAssignment({
        id: "ended",
        employeeFullName: "Ana Ruiz",
        effectiveTo: "2026-09-29",
        isActive: true,
      }),
    ]);

    const [row] = bodyRows();
    expect(within(row).getByText("Terminada")).toBeInTheDocument();
    expect(within(row).queryByText("En uso")).not.toBeInTheDocument();
  });

  it("muestra operador, vigencia y estado sin columna de acciones (R-07)", () => {
    renderTable([
      makeAssignment({
        id: "a1",
        employeeFullName: "Ana Ruiz",
        effectiveFrom: "2026-09-01",
      }),
    ]);

    const [row] = bodyRows();
    expect(within(row).getByText("Ana Ruiz")).toBeInTheDocument();
    expect(within(row).getByText(formatDate("2026-09-01"))).toBeInTheDocument();
    expect(within(row).getByText("En uso")).toBeInTheDocument();
    expect(within(row).getAllByRole("cell")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Acciones/i })).not.toBeInTheDocument();
  });

  describe("tooltip Desactivada", () => {
    const inUseTooltip =
      "No se usa para calcular pagos. Formó parte de una liquidación (aunque esté cancelada), así que se conserva como historial y no se puede eliminar.";
    const deactivatedTooltip =
      "No se usa para calcular pagos. Los pagos ya registrados no cambian.";

    it.each([
      ["en uso", true, inUseTooltip],
      ["sin uso", false, deactivatedTooltip],
      ["sin el campo (API anterior)", undefined, deactivatedTooltip],
    ])("CA2: tooltip de «Desactivada» %s", async (_label, isUsedInSettlement, tooltip) => {
      renderTable([makeAssignment({ id: "d", isActive: false, isUsedInSettlement })]);
      const user = userEvent.setup();

      await user.tab();
      expect(screen.getByTestId("assignment-display-status-trigger")).toHaveFocus();
      expect(await screen.findByRole("tooltip", { name: tooltip })).toBeInTheDocument();
    });

    it("la fila desactivada tiene 3 celdas (sin acciones)", () => {
      renderTable([makeAssignment({ id: "d", isActive: false, isUsedInSettlement: true })]);

      const [row] = bodyRows();
      expect(within(row).getAllByRole("cell")).toHaveLength(3);
    });
  });

  describe("desactivadas colapsadas (PRD D6)", () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;

    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    });

    const mixed = [
      makeAssignment({ id: "d1", employeeFullName: "Desactivada uno", isActive: false }),
      makeAssignment({ id: "v1", employeeFullName: "Vigente uno", effectiveFrom: "2026-09-01" }),
      makeAssignment({
        id: "d2",
        employeeFullName: "Desactivada dos",
        isActive: false,
        effectiveFrom: "2026-07-01",
      }),
      makeAssignment({ id: "v2", employeeFullName: "Vigente dos", effectiveFrom: "2026-06-01" }),
      makeAssignment({
        id: "d3",
        employeeFullName: "Desactivada tres",
        isActive: false,
        effectiveFrom: "2026-06-01",
      }),
    ];

    function rowNames() {
      return bodyRows().map((row) => within(row).getAllByRole("cell")[0].textContent);
    }

    it("CA9: 2 vigentes + 3 desactivadas → 2 filas y «Mostrar desactivadas (3)»; al pulsar aparecen al final", async () => {
      const user = userEvent.setup();
      renderTable(mixed);

      expect(rowNames()).toEqual(["Vigente uno", "Vigente dos"]);
      const toggle = screen.getByRole("button", { name: "Mostrar desactivadas (3)" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");

      await user.click(toggle);

      expect(rowNames()).toEqual([
        "Vigente uno",
        "Vigente dos",
        "Desactivada uno",
        "Desactivada dos",
        "Desactivada tres",
      ]);
      const hide = screen.getByRole("button", { name: "Ocultar desactivadas" });
      expect(hide).toHaveAttribute("aria-expanded", "true");

      await user.click(hide);

      expect(rowNames()).toEqual(["Vigente uno", "Vigente dos"]);
      expect(screen.getByRole("button", { name: "Mostrar desactivadas (3)" })).toBeInTheDocument();
    });

    it("CA10: todas desactivadas → se ven todas, sin botón", () => {
      renderTable(mixed.filter((assignment) => assignment.isActive === false));

      expect(rowNames()).toEqual(["Desactivada uno", "Desactivada dos", "Desactivada tres"]);
      expect(screen.queryByRole("button", { name: /desactivadas/i })).not.toBeInTheDocument();
    });

    it("sin desactivadas no hay botón", () => {
      renderTable(mixed.filter((assignment) => assignment.isActive !== false));

      expect(rowNames()).toEqual(["Vigente uno", "Vigente dos"]);
      expect(screen.queryByRole("button", { name: /desactivadas/i })).not.toBeInTheDocument();
    });

    it("CA11: foco en una desactivada → sección abierta, fila resaltada y con foco", () => {
      renderTable(mixed, "d2");

      expect(rowNames()).toHaveLength(5);
      expect(screen.getByRole("button", { name: "Ocultar desactivadas" })).toBeInTheDocument();
      const focused = bodyRows().filter((row) => row.getAttribute("data-focused") === "true");
      expect(focused).toHaveLength(1);
      expect(focused[0]).toHaveTextContent("Desactivada dos");
      expect(focused[0]).toHaveClass("bg-accent");
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(focused[0]).toHaveFocus();
    });

    it("foco en una vigente → las desactivadas siguen ocultas", () => {
      renderTable(mixed, "v2");

      expect(rowNames()).toEqual(["Vigente uno", "Vigente dos"]);
      expect(screen.getByRole("button", { name: "Mostrar desactivadas (3)" })).toBeInTheDocument();
    });

    it("tras abrir por foco, el usuario puede volver a ocultarlas", async () => {
      const user = userEvent.setup();
      renderTable(mixed, "d1");

      await user.click(screen.getByRole("button", { name: "Ocultar desactivadas" }));

      expect(rowNames()).toEqual(["Vigente uno", "Vigente dos"]);
    });
  });

  describe("D20: asignación enfocada", () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;

    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    });

    const assignments = [
      makeAssignment({ id: "a", employeeFullName: "Ana Ruiz" }),
      makeAssignment({ id: "b", employeeFullName: "Beto Díaz", effectiveFrom: "2026-07-01" }),
    ];

    it("resalta la fila, la lleva a la vista y pone el foco en la fila", () => {
      renderTable(assignments, "b");

      const focused = bodyRows().filter((row) => row.getAttribute("data-focused") === "true");
      expect(focused).toHaveLength(1);
      expect(focused[0]).toHaveTextContent("Beto Díaz");
      expect(focused[0]).toHaveClass("bg-accent");
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(focused[0]);
      expect(focused[0]).toHaveFocus();
    });

    it("sin foco en la URL no resalta ni mueve el foco", () => {
      renderTable(assignments);

      expect(bodyRows().some((row) => row.hasAttribute("data-focused"))).toBe(false);
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    });
  });
});
