import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentReadinessPanel } from "./OperatorPaymentReadinessPanel";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList;

vi.mock("../hooks/useOperatorChangeFromHint", () => ({
  useOperatorChangeFromHint: () => ({
    suggestedFrom: "2026-12-01",
    isLoading: false,
    hasActiveTariffs: true,
  }),
}));

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({ data: { data: [] }, isLoading: false, isError: false }),
  useAssignmentSettlements: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
  useCompensationTemplates: () => ({
    data: { data: [] },
    isLoading: false,
    isError: false,
  }),
  useBatchAssignmentPreview: () => ({ data: undefined, isFetching: false, isSuccess: false }),
}));

function renderPanel(
  operator: OperatorPaymentReadiness | null,
  onAssign = vi.fn(),
) {
  return renderWithTheme(
    <OperatorPaymentReadinessPanel
      operator={operator}
      canAssign
      onAssignTariff={onAssign}
    />,
  );
}

const noTariff: OperatorPaymentReadiness = {
  employeeId: "emp-m",
  fullName: "Martín Salas",
  employmentType: "permanent",
  status: "no_template",
  template: null,
  salary: { amount: 2500, period: "weekly" },
  hasClabe: true,
  openAdvancesCount: 0,
  openAdvancesBalance: 0,
  attentionReasons: ["no_template"],
};

describe("OperatorPaymentReadinessPanel", () => {
  it("muestra 3 pasos y CTA Asignar tarifa sin editar sueldo/CLABE", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    renderPanel(noTariff, onAssign);

    expect(screen.getByText("Martín Salas")).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepTariff)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepSalary)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepAccount)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepAccountOk)).toBeInTheDocument();
    const salaryLink = screen.getByTestId("operators-panel-salary-link");
    expect(salaryLink).toHaveAttribute("href", "/employees/emp-m");
    expect(salaryLink).toHaveClass("underline");

    await user.click(screen.getByTestId("operators-panel-assign"));
    expect(onAssign).toHaveBeenCalledWith("emp-m");
  });

  it("Sin CLABE: glifo warn (no destructive) y enlace a Empleados (HB-T5)", () => {
    renderPanel({
      ...noTariff,
      status: "no_clabe",
      template: {
        id: "tpl-1",
        name: "Local estándar",
        version: 3,
        effectiveFrom: "2026-08-15",
        payability: "active",
      },
      hasClabe: false,
      attentionReasons: ["no_clabe"],
    });

    expect(screen.getByText(copy.panel.stepAccountMissing)).toBeInTheDocument();
    const warnGlyph = screen.getByTestId("operators-step-glyph-warn-3");
    expect(warnGlyph).toHaveClass("bg-warning");
    expect(warnGlyph).not.toHaveClass("bg-destructive");
    const clabeLink = screen.getByTestId("operators-panel-clabe-link");
    expect(clabeLink).toHaveAttribute("href", "/employees/emp-m");
    expect(clabeLink).toHaveClass("underline");
    expect(screen.queryByText(/5521|CLABE\s*\d/i)).not.toBeInTheDocument();
  });

  it("muestra anticipos en panel cuando hay saldo (no en listado)", () => {
    renderPanel({
      ...noTariff,
      status: "ready",
      template: {
        id: "tpl-1",
        name: "Local estándar",
        version: 3,
        effectiveFrom: "2026-08-15",
        payability: "active",
      },
      openAdvancesCount: 1,
      openAdvancesBalance: 3000,
      attentionReasons: [],
    });

    const advances = screen.getByTestId("operators-panel-advances");
    expect(advances).toHaveTextContent(copy.columns.advances);
    expect(advances).toHaveTextContent(/3,000/);
  });

  it("empty del panel: mismo contenedor sin card anidada", () => {
    renderPanel(null);
    const empty = screen.getByTestId("operators-readiness-panel-empty");
    expect(empty).toBeInTheDocument();
    expect(empty.className).not.toMatch(/rounded-xl/);
    expect(empty.className).not.toMatch(/bg-card/);
  });

  it("template_not_payable draft: muestra tarifa, hint y CTA Tarifas (sin Asignar)", () => {
    renderPanel({
      ...noTariff,
      status: "template_not_payable",
      template: {
        id: "tpl-draft",
        name: "Tarifa-01",
        version: 1,
        effectiveFrom: "2026-10-01",
        payability: "draft",
      },
      attentionReasons: ["template_not_payable"],
    });

    expect(screen.getByTestId("operators-panel-current-tariff-name")).toHaveTextContent(
      /Tarifa-01 v1/,
    );
    expect(screen.getByTestId("operators-panel-draft-hint")).toHaveTextContent(
      copy.panel.stepTariffDraftHint,
    );
    const tariffs = screen.getByTestId("operators-panel-go-tariffs");
    expect(tariffs).toHaveAttribute(
      "href",
      "/finance/operator-payments/tariffs/tpl-draft/build",
    );
    expect(screen.queryByTestId("operators-panel-assign")).not.toBeInTheDocument();
  });

  it("template_scheduled: vigente desde fecha y CTA Cambiar (CA-U1/U6)", () => {
    renderPanel({
      ...noTariff,
      status: "template_scheduled",
      template: {
        id: "tpl-future",
        name: "Foránea",
        version: 2,
        effectiveFrom: "2026-12-01",
        payability: "active",
      },
      attentionReasons: ["template_scheduled"],
    });

    expect(screen.getByTestId("operators-panel-current-tariff-name")).toHaveTextContent(
      /Foránea v2/,
    );
    expect(screen.getAllByText(/Vigente desde/).length).toBeGreaterThan(0);
    expect(screen.getByTestId("operators-panel-assign")).toHaveTextContent(
      copy.changeTariff,
    );
    expect(screen.getByTestId("operators-panel-change-from")).toHaveTextContent(
      /Se puede cambiar desde/,
    );
    expect(screen.queryByTestId("operators-panel-go-tariffs")).not.toBeInTheDocument();
  });

  it("CA-U1/U3: above-the-fold muestra vigente, ritmo y fecha mínima", () => {
    renderPanel({
      ...noTariff,
      status: "ready",
      template: {
        id: "tpl-1",
        name: "Local estándar",
        version: 3,
        effectiveFrom: "2026-08-15",
        payability: "active",
      },
      attentionReasons: [],
    });

    expect(screen.getByTestId("operators-panel-current-tariff-name")).toHaveTextContent(
      /Local estándar v3/,
    );
    expect(screen.getByTestId("operators-panel-rhythm")).toHaveTextContent(/semanal/);
    expect(screen.getByTestId("operators-panel-change-from")).toHaveTextContent(
      /Se puede cambiar desde Mar 1 dic/,
    );
    expect(screen.getByTestId("operators-panel-assign")).toHaveTextContent(copy.changeTariff);
  });
});

