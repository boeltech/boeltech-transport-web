import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TemplateDeactivationImpact } from "../../../domain/entities";
import { makeCompensationTemplate } from "../../utils/makeCompensationTemplate";
import { DeactivateTariffDialog } from "./DeactivateTariffDialog";

const mockImpact = vi.hoisted(() => ({ current: null as TemplateDeactivationImpact | null }));

vi.mock("../../../application/hooks", () => ({
  useTemplateDeactivationImpact: () => ({
    data: mockImpact.current,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("./ChangeTariffSheet", () => ({
  ChangeTariffSheet: ({
    operators,
  }: {
    operators: { employeeId: string; currentTemplate?: { id: string } | null }[];
  }) => (
    <div data-testid="change-tariff-sheet-mock">
      {operators.map((o) => `${o.employeeId}:${o.currentTemplate?.id ?? "-"}`).join(",")}
    </div>
  ),
}));

const template = makeCompensationTemplate({ id: "tpl-1", name: "Foránea" });

function renderDialog(onConfirm = vi.fn()) {
  render(
    <DeactivateTariffDialog template={template} open onOpenChange={vi.fn()} onConfirm={onConfirm} pending={false} />,
  );
  return { onConfirm };
}

describe("DeactivateTariffDialog (TEC-B F5 · Tar-Desactivar)", () => {
  beforeEach(() => {
    mockImpact.current = null;
  });

  it("con asignados muestra impacto y recomienda cambiarles la tarifa primero", async () => {
    const user = userEvent.setup();
    mockImpact.current = {
      templateId: "tpl-1",
      on: "2026-12-06",
      active: [
        { assignmentId: "a1", employeeId: "e1", employeeFullName: "Ana Ruiz", effectiveFrom: "2026-10-01", effectiveTo: null },
        { assignmentId: "a2", employeeId: "e2", employeeFullName: "Luis Paz", effectiveFrom: "2026-11-02", effectiveTo: null },
      ],
      scheduled: [
        { assignmentId: "a3", employeeId: "e3", employeeFullName: "Eva Gil", effectiveFrom: "2026-12-20", effectiveTo: null },
      ],
    };
    const { onConfirm } = renderDialog();

    const dialog = screen.getByTestId("deactivate-tariff-dialog");
    expect(within(dialog).getByText(/2 operadores y 1 programado se quedan sin tarifa/)).toBeInTheDocument();
    expect(within(screen.getByTestId("deactivate-impact-list")).getAllByRole("listitem")).toHaveLength(3);

    await user.click(within(dialog).getByRole("button", { name: /Elegir tarifa nueva/i }));
    expect(screen.getByTestId("change-tariff-sheet-mock")).toHaveTextContent(
      "e1:tpl-1,e2:tpl-1,e3:-",
    );
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("«Desactivar de todos modos» confirma", async () => {
    const user = userEvent.setup();
    mockImpact.current = {
      templateId: "tpl-1",
      on: "2026-12-06",
      active: [{ assignmentId: "a1", employeeId: "e1", employeeFullName: "Ana Ruiz", effectiveFrom: "2026-10-01", effectiveTo: null }],
      scheduled: [],
    };
    const { onConfirm } = renderDialog();
    await user.click(screen.getByRole("radio", { name: /Desactivar de todos modos/i }));
    await user.click(screen.getByRole("button", { name: "Desactivar de todos modos" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("sin asignados es el diálogo simple", () => {
    mockImpact.current = { templateId: "tpl-1", on: "2026-12-06", active: [], scheduled: [] };
    renderDialog();
    expect(screen.getByText(/Nadie la usa hoy/)).toBeInTheDocument();
  });
});
