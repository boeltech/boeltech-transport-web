import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { OperatorPaymentReadiness } from "../../domain/entities";
import { OperatorPaymentReadinessPanel } from "./OperatorPaymentReadinessPanel";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList;

type SettlementsHookResult = {
  data: { data: unknown[]; pagination: { total: number } };
  isLoading: boolean;
  isError: boolean;
};

const emptySettlements = (): SettlementsHookResult => ({
  data: { data: [], pagination: { total: 0 } },
  isLoading: false,
  isError: false,
});

const mockUseSettlements = vi.fn<(params?: { fromDate?: string }) => SettlementsHookResult>(
  () => emptySettlements(),
);

const mockAssignments = {
  data: { data: [] as Array<Record<string, unknown>>, pagination: { total: 0 } },
  isLoading: false,
  isError: false,
};

vi.mock("../../application/hooks", () => ({
  useSettlements: (params?: { fromDate?: string }) => mockUseSettlements(params),
}));

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => mockAssignments,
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
  extra: Partial<ComponentProps<typeof OperatorPaymentReadinessPanel>> = {},
) {
  return renderWithTheme(
    <OperatorPaymentReadinessPanel
      operator={operator}
      canAssign
      onAssignTariff={onAssign}
      onManageScheduled={onManageScheduled}
      {...extra}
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
  beforeEach(() => {
    mockAssignments.data = { data: [], pagination: { total: 0 } };
    mockUseSettlements.mockImplementation(() => emptySettlements());
  });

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

  const noClabe: OperatorPaymentReadiness = {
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
  };

  it("Sin CLABE con rol que no la edita: dice quién la captura, sin enlace (CA15)", () => {
    renderPanel(noClabe);
    expect(screen.getByText(copy.panel.stepAccountMissingReadOnly)).toBeInTheDocument();
    expect(screen.queryByTestId("operators-panel-clabe-link")).not.toBeInTheDocument();
  });

  it("Sin CLABE y con cambio: la insignia muestra el pendiente (CA10)", () => {
    renderPanel({
      ...noClabe,
      nextChange: {
        assignmentId: "asg-1",
        templateName: "Foráneo estándar",
        templateVersion: 2,
        effectiveFrom: "2026-12-16",
      },
    });
    const panel = screen.getByTestId("operators-readiness-panel");
    expect(within(panel).getByText("Sin CLABE")).toBeInTheDocument();
    expect(within(panel).queryByText("Cambio programado")).not.toBeInTheDocument();
    expect(screen.getByTestId("operators-panel-next-change")).toHaveTextContent(
      /Foráneo estándar v2/,
    );
  });

  it.each([
    [{ text: "Lun 14 dic", muted: false }, "Lun 14 dic"],
    [{ text: "—", muted: true }, "—"],
    [null, "—"],
  ])("«Próximo pago» sale del corte; sin dato, «—» (A2 · %o)", (nextPay, shown) => {
    renderPanel(noTariff, vi.fn(), vi.fn(), { nextPay });
    expect(screen.getByTestId("operators-panel-next-pay")).toHaveTextContent(shown);
  });

  it("Sin CLABE: glifo warn y enlace a editar en Empleados (HB-T5)", () => {
    renderPanel(noClabe, vi.fn(), vi.fn(), { canEditBankData: true });

    expect(screen.getByTestId("operators-panel-clabe-link")).toHaveAttribute(
      "href",
      "/employees/emp-m/edit",
    );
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

  it("solo tarifa futura: «En uso» muestra «—» sin enlace; el paso y «Próximo cambio» la conservan", () => {
    renderPanel({
      ...noTariff,
      status: "template_scheduled",
      template: {
        id: "tpl-l3",
        name: "Local estándar",
        version: 3,
        effectiveFrom: "2027-01-04",
        payability: "active",
      },
      nextChange: {
        assignmentId: "a-1",
        templateName: "Local estándar",
        templateVersion: 3,
        effectiveFrom: "2027-01-04",
      },
    });
    const inUse = screen.getByTestId("operators-panel-current-tariff");
    expect(screen.getByTestId("operators-panel-current-tariff-name")).toHaveTextContent(
      /^—$/,
    );
    expect(inUse).not.toHaveTextContent(/Local estándar|desde/);
    expect(screen.queryByTestId("operators-panel-open-tariff")).not.toBeInTheDocument();
    expect(screen.getByTestId("operators-panel-next-change")).toHaveTextContent(
      "Local estándar v3",
    );
    expect(screen.getByText(/^Local estándar v3 · desde/)).toBeInTheDocument();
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

  it("Resumen: «asignó» usa assignedByName; nunca UUID", () => {
    mockAssignments.data = {
      data: [
        {
          id: "asg-cur",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2026-08-15",
          effectiveTo: null,
          isActive: true,
          assignedBy: "66d10682-f191-4a6d-91a4-268de3fa0558",
          assignedByName: "Sofia Ruiz",
        },
      ],
      pagination: { total: 1 },
    };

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

    const tariffCard = screen.getByTestId("operators-panel-current-tariff");
    expect(tariffCard).toHaveTextContent(/asignó Sofia Ruiz/);
    expect(tariffCard).not.toHaveTextContent(/66d10682/);
  });

  it("Resumen: sin assignedByName no interpola UUID de assignedBy", () => {
    mockAssignments.data = {
      data: [
        {
          id: "asg-cur",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2026-08-15",
          effectiveTo: null,
          isActive: true,
          assignedBy: "66d10682-f191-4a6d-91a4-268de3fa0558",
          assignedByName: null,
        },
      ],
      pagination: { total: 1 },
    };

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

    const tariffCard = screen.getByTestId("operators-panel-current-tariff");
    expect(tariffCard).not.toHaveTextContent(/asignó/);
    expect(tariffCard).not.toHaveTextContent(/66d10682/);
  });

  it("R2F3-3: Asignación desde usa effective_from real, no el periodo del pago", async () => {
    const user = userEvent.setup();
    mockAssignments.data = {
      data: [
        {
          id: "asg-real",
          templateName: "Operador Foráneo Estándar",
          templateVersion: 2,
          effectiveFrom: "2026-08-16",
          effectiveTo: null,
          isActive: true,
        },
      ],
      pagination: { total: 1 },
    };
    mockUseSettlements.mockImplementation((params?: { fromDate?: string }) => {
      if (params?.fromDate) {
        return {
          data: {
            data: [
              {
                id: "stl-1",
                settlementNumber: "LIQ-202611-0001",
                periodStart: "2026-11-01",
                periodEnd: "2026-11-07",
                netAmount: 5920,
                totalBaseSalary: 4500,
                totalTripsCommission: 1420,
                totalAdvancesDeducted: 0,
                status: "disbursed",
                disbursedAt: "2026-11-17T12:00:00.000Z",
                disbursedByName: "Marco Aurelio",
                approvedAt: "2026-11-10T12:00:00.000Z",
                submittedAt: "2026-11-09T12:00:00.000Z",
                tripsCount: 6,
                templateSnapshot: {
                  templateId: "tpl-1",
                  templateName: "Operador Foráneo Estándar",
                  version: 2,
                  assignmentId: "asg-real",
                },
              },
            ],
            pagination: { total: 1 },
          },
          isLoading: false,
          isError: false,
        };
      }
      return {
        data: { data: [], pagination: { total: 1 } },
        isLoading: false,
        isError: false,
      };
    });

    renderPanel({
      ...noTariff,
      status: "ready",
      template: {
        id: "tpl-1",
        name: "Operador Foráneo Estándar",
        version: 2,
        effectiveFrom: "2026-08-16",
        payability: "active",
      },
      attentionReasons: [],
    });

    await user.click(screen.getByRole("tab", { name: /Pagos/i }));

    const paymentRow = screen.getByTestId("operators-payment-row-stl-1");
    const framedCard = paymentRow.closest(".rounded-xl.border.bg-card");
    expect(framedCard).not.toBeNull();

    await user.click(paymentRow);

    const how = screen.getByTestId("operators-payment-how-stl-1");
    expect(how).toHaveTextContent(/desde 16 ago/i);
    expect(how).not.toHaveTextContent(/desde 1 nov/i);
    expect(screen.getByTestId("operators-payment-expand-stl-1")).toBeInTheDocument();

    await user.click(screen.getByTestId("operators-payment-assignment-view-stl-1"));
    expect(screen.getByTestId("operators-panel-tab-tarifas")).toBeInTheDocument();
  });

  it("R2F3-6: tarjeta En {año} usa el total del año, no el all-time", () => {
    mockUseSettlements.mockImplementation((params?: { fromDate?: string }) => {
      if (params?.fromDate) {
        return {
          data: { data: [], pagination: { total: 3 } },
          isLoading: false,
          isError: false,
        };
      }
      return {
        data: { data: [], pagination: { total: 23 } },
        isLoading: false,
        isError: false,
      };
    });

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

    const yearCard = screen.getByTestId("operators-panel-year-payments");
    expect(yearCard).toHaveTextContent("3");
    expect(yearCard).not.toHaveTextContent("23");
  });

  it("TB3-P3-2: tarjeta En YYYY no muestra saldo de anticipos bajo el conteo de pagos", () => {
    mockUseSettlements.mockReturnValue({
      data: { data: [], pagination: { total: 0 } },
      isLoading: false,
      isError: false,
    });

    renderPanel({
      ...noTariff,
      status: "ready",
      template: {
        id: "tpl-1",
        name: "Local estándar",
        version: 1,
        effectiveFrom: "2026-01-01",
        payability: "active",
      },
      attentionReasons: [],
      openAdvancesCount: 1,
      openAdvancesBalance: 2_000,
    });

    const yearCard = screen.getByTestId("operators-panel-year-payments");
    expect(yearCard).toHaveTextContent(/0\s+pagos/i);
    expect(yearCard).not.toHaveTextContent(/2[,.]000/);
    expect(yearCard).not.toHaveTextContent(/anticipo/i);
  });
});
