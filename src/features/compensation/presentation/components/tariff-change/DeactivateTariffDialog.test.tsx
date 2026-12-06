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
  ChangeTariffSheet: ({ operators }: { operators: { employeeId: string }[] }) => (
    <div data-testid="change-tariff-sheet-mock">{operators.map((o) => o.employeeId).join(",")}</div>
  ),
}));

const template = makeCompensationTemplate({ id: "tpl-1", name: "Foránea" });

function renderDialog(onConfirm = vi.fn()) {
  render(
    <DeactivateTariffDialog template={template} open onOpenChange={vi.fn()} onConfirm={onConfirm} pending={false} />,
  );
  return { onConfirm };
}

describe("DeactivateTariffDialog (ADR-0085 F8 · CA-11)", () => {
  beforeEach(() => {
    mockImpact.current = null;
  });

  it("con asignados dice cuántos se quedan sin tarifa y recomienda cambiarles la tarifa", async () => {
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
    expect(within(dialog).getByText("2 operadores se quedan sin tarifa desde hoy.")).toBeInTheDocument();
    expect(within(dialog).getByText("Además, 1 asignación programada no empezará.")).toBeInTheDocument();
    expect(within(screen.getByTestId("deactivate-impact-list")).getAllByRole("listitem")).toHaveLength(3);

    await user.click(within(dialog).getByRole("button", { name: "Cambiarles la tarifa primero" }));
    expect(screen.getByTestId("change-tariff-sheet-mock")).toHaveTextContent("e1,e2,e3");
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
    await user.click(screen.getByRole("button", { name: "Desactivar de todos modos" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("sin asignados es el diálogo simple", () => {
    mockImpact.current = { templateId: "tpl-1", on: "2026-12-06", active: [], scheduled: [] };
    renderDialog();
    expect(screen.getByText(/Nadie la usa hoy/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cambiarles la tarifa primero" })).not.toBeInTheDocument();
  });
});
