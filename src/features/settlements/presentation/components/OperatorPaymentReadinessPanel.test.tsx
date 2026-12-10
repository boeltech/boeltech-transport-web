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

vi.mock("../../application/hooks", () => ({
  useSettlements: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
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
  onManageScheduled = vi.fn(),
) {
  return renderWithTheme(
    <OperatorPaymentReadinessPanel
      operator={operator}
      canAssign
      onAssignTariff={onAssign}
      onManageScheduled={onManageScheduled}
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
  nextChange: null,
};

describe("OperatorPaymentReadinessPanel", () => {
  it("muestra pestañas y checklist; CTA Asignar tarifa", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    renderPanel(noTariff, onAssign);

    expect(screen.getByText("Martín Salas")).toBeInTheDocument();
    expect(screen.getByTestId("operators-panel-tabs")).toBeInTheDocument();
    expect(screen.getByText(copy.panel.tabResumen)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.readyChecklistTitle)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepTariff)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepSalary)).toBeInTheDocument();
    expect(screen.getByText(copy.panel.stepAccount)).toBeInTheDocument();

    await user.click(screen.getByTestId("operators-panel-assign"));
    expect(onAssign).toHaveBeenCalledWith("emp-m");
  });

  it("Sin CLABE: glifo warn y enlace a Empleados (HB-T5)", () => {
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
    expect(screen.queryByText(/5521|CLABE\s*\d/i)).not.toBeInTheDocument();
  });

  it("empty del panel: mismo contenedor sin card anidada", () => {
    renderPanel(null);
    const empty = screen.getByTestId("operators-readiness-panel-empty");
    expect(empty).toBeInTheDocument();
    expect(empty.className).not.toMatch(/rounded-xl/);
  });

  it("template_not_payable draft: hint y CTA Tarifas", () => {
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
    expect(screen.getByTestId("operators-panel-draft-hint")).toBeInTheDocument();
    expect(screen.queryByTestId("operators-panel-assign")).not.toBeInTheDocument();
  });

  it("próximo cambio: enlace Cambiar fecha o cancelar (D7 En uso)", () => {
    const onManage = vi.fn();
    renderPanel(
      {
        ...noTariff,
        status: "ready",
        template: {
          id: "tpl-1",
          name: "Local estándar",
          version: 3,
          effectiveFrom: "2026-08-16",
          payability: "active",
        },
        attentionReasons: [],
        nextChange: {
          assignmentId: "asg-1",
          templateName: "Foráneo estándar",
          templateVersion: 2,
          effectiveFrom: "2026-12-16",
        },
      },
      vi.fn(),
      onManage,
    );

    expect(screen.getByTestId("operators-panel-current-tariff")).toHaveTextContent(
      copy.panel.currentTariff,
    );
    expect(screen.getByTestId("operators-panel-next-change")).toHaveTextContent(
      /Foráneo estándar v2/,
    );
    expect(screen.getByTestId("operators-panel-manage-scheduled")).toHaveTextContent(
      copy.panel.nextChangeManage,
    );
  });

  it("CA-U1: above-the-fold muestra tarifa en uso y ritmo", () => {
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
    expect(screen.getByTestId("operators-panel-assign")).toHaveTextContent(copy.changeTariff);
  });
});
