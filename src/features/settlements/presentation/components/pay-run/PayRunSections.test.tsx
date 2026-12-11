import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "../../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../../domain/payRun";
import type { SettlementCutWarningCode } from "../../../domain/settlementCut";
import { PayRunCutSummary, PayRunCutTable } from "./PayRunSections";

function line(periodStart: string, periodEnd: string, estimatedNet: number): PayRunLine {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    periodStart,
    periodEnd,
    isArrears: true,
    settlementId: null,
    settlementNumber: null,
    status: null,
    payRunDate: null,
    estimatedNet,
    estimatedGross: estimatedNet,
    suggestedAdvanceDeduction: null,
    tripIds: [],
    warnings: [],
    effect: "created",
    primaryReason: null,
  };
}

const felix: PayRunOperator = {
  ...EMPTY_PAY_RUN_TEMPLATE,
  employeeId: "e1",
  employeeFullName: "Félix Andrade",
  employmentType: "employee",
  salaryType: "weekly",
  paymentMethod: "cash",
  group: "ready",
  lines: [
    line("2026-11-16", "2026-11-22", 2800),
    line("2026-11-23", "2026-11-29", 2800),
    line("2026-11-30", "2026-12-06", 2800),
  ],
  arrearsPeriods: 3,
  estimatedNet: 8400,
  suggestedAdvanceDeduction: 0,
  warnings: [],
  primaryReason: null,
};

function attentionOperator(
  employeeId: string,
  primaryReason: SettlementCutWarningCode,
  suggestedAdvanceDeduction = 0,
): PayRunOperator {
  return {
    ...felix,
    employeeId,
    employeeFullName: `Operador ${employeeId}`,
    group: "attention",
    lines: [
      {
        ...line("2026-11-30", "2026-12-06", 1200),
        effect: primaryReason === "open_advance" ? "includable" : "blocking",
        primaryReason,
        suggestedAdvanceDeduction,
        warnings: [{ code: primaryReason, message: warningMessage(primaryReason) }],
      },
    ],
    arrearsPeriods: 0,
    estimatedNet: primaryReason === "no_payable_template" ? 0 : 1200,
    suggestedAdvanceDeduction,
    warnings: [{ code: primaryReason, message: warningMessage(primaryReason) }],
    primaryReason,
  };
}

function warningMessage(reason: SettlementCutWarningCode): string {
  if (reason === "missing_ack_zero_km") return "Se aplica un mínimo de $1,500.00";
  if (reason === "template_change_in_period") return "Usa tarifa Tractocamión v2";
  if (reason === "open_advance") return "Tiene anticipo abierto";
  if (reason === "deductions_exceed_capacity") return "Supera el pago";
  if (reason === "no_payable_template") return "Sin tarifa";
  return "Revisar";
}

function renderTable(
  overrides: Partial<ComponentProps<typeof PayRunCutTable>> = {},
) {
  const props: ComponentProps<typeof PayRunCutTable> = {
    attention: [],
    ready: [],
    excluded: [],
    salaryPeriod: "weekly",
    filter: "all",
    outOfCycleHref: "/finance/operator-payments/new",
    onOpen: vi.fn(),
    onAcknowledge: vi.fn(),
    onChangeAmount: vi.fn(),
    onAssignTariff: vi.fn(),
    ...overrides,
  };
  render(<PayRunCutTable {...props} />);
  return props;
}

describe("PayRunCutTable · F3 Armar corte", () => {
  it("muestra el operador y despliega una subfila por periodo", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    renderTable({ ready: [felix], onOpen });
    const rows = screen.getAllByTestId("pay-run-ready-row");
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(within(row).getByText(/Atrasado 3 semanas/)).toBeInTheDocument();
    expect(within(row).getByText("$8,400.00")).toBeInTheDocument();
    expect(screen.queryByText("$2,800.00")).not.toBeInTheDocument();

    await user.click(
      within(row).getByRole("button", {
        name: "Mostrar periodos de Félix Andrade",
      }),
    );
    expect(screen.getAllByTestId("pay-run-period-row")).toHaveLength(3);
    expect(screen.getAllByText("$2,800.00")).toHaveLength(3);

    await user.click(
      within(row).getByRole("button", {
        name: "Félix Andrade 3 semanas · 0 viajes",
      }),
    );
    expect(onOpen).toHaveBeenCalledWith(felix);
  });

  it("explica cada aviso de Revisa y muestra una acción concreta", () => {
    renderTable({
      attention: [
        attentionOperator("km", "missing_ack_zero_km"),
        attentionOperator("tarifas", "template_change_in_period"),
        attentionOperator("anticipo", "open_advance", 2000),
        attentionOperator("descuentos", "deductions_exceed_capacity"),
        attentionOperator("sin-tarifa", "no_payable_template"),
      ],
    });

    expect(screen.getByText("Viaje sin km")).toBeInTheDocument();
    expect(
      screen.getByText("se paga el mínimo de $1,500.00 si no lo confirmas"),
    ).toBeInTheDocument();
    expect(screen.getByText("Dos tarifas en la semana")).toBeInTheDocument();
    expect(
      screen.getByText("toda la semana va con Tractocamión v2"),
    ).toBeInTheDocument();
    expect(screen.getByText("Anticipo abierto")).toBeInTheDocument();
    expect(screen.getByText("se descuentan $2,000.00")).toBeInTheDocument();
    expect(screen.getByText("Descuentos mayores al pago")).toBeInTheDocument();
    expect(screen.getByText("quedaría en $0.00")).toBeInTheDocument();
    expect(screen.getAllByText("Sin tarifa").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText("al asignarle tarifa entra a este corte"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Confirmar km" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Cambiar monto" }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Asignar tarifa" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisar" })).toBeInTheDocument();
  });

  it("abre Asignar tarifa sin pasar por Revisar", async () => {
    const user = userEvent.setup();
    const noTariff = attentionOperator(
      "sin-tarifa",
      "no_payable_template",
    );
    const onOpen = vi.fn();
    const onAssignTariff = vi.fn();
    renderTable({
      attention: [noTariff],
      onOpen,
      onAssignTariff,
    });

    await user.click(
      screen.getByRole("button", { name: "Asignar tarifa" }),
    );

    expect(onAssignTariff).toHaveBeenCalledWith(noTariff);
    expect(onOpen).not.toHaveBeenCalled();
  });
});

function cutRun(overrides: Partial<PayRunDetail> = {}): PayRunDetail {
  return {
    salaryPeriod: "weekly",
    payDate: "2026-12-07",
    payDateSource: "configured",
    currentPeriod: { periodStart: "2026-11-30", periodEnd: "2026-12-06" },
    daysToPay: 0,
    operatorsCount: 1,
    attentionCount: 0,
    estimatedTotal: 1000,
    state: "to_review",
    nextPayDate: "2026-12-14",
    groups: { attention: [], ready: [], excluded: [] },
    totals: {
      bank_transfer: { operatorsCount: 1, estimatedTotal: 1000 },
      cash: { operatorsCount: 0, estimatedTotal: 0 },
    },
    actions: {
      singleStep: { allowed: true, reason: null },
      submit: { allowed: true, reason: null },
      approve: { allowed: false, reason: null },
      disburse: { allowed: false, reason: null },
    },
    ...overrides,
  };
}

describe("PayRunCutSummary · TB3R2-P3-4", () => {
  it("muestra anticipos sugeridos y no inventa descuento si total > bruto", () => {
    const ready: PayRunOperator = {
      ...felix,
      lines: [
        {
          ...line("2026-11-30", "2026-12-06", 1000),
          estimatedGross: 980,
          isArrears: false,
        },
      ],
      arrearsPeriods: 0,
      estimatedNet: 1000,
      suggestedAdvanceDeduction: 0,
    };
    render(
      <PayRunCutSummary
        run={cutRun({ estimatedTotal: 1000 })}
        attention={[]}
        ready={[ready]}
      />,
    );
    expect(screen.getByTestId("pay-run-cut-deductions")).toHaveTextContent("—");
  });

  it("usa la suma de anticipos sugeridos cuando hay descuento real", () => {
    const base = attentionOperator("anticipo", "open_advance", 2000);
    const withAdvance: PayRunOperator = {
      ...base,
      lines: [
        {
          ...base.lines[0]!,
          estimatedGross: 3200,
          estimatedNet: 1200,
        },
      ],
    };
    render(
      <PayRunCutSummary
        run={cutRun({ estimatedTotal: 1200, operatorsCount: 1, attentionCount: 1 })}
        attention={[withAdvance]}
        ready={[]}
      />,
    );
    expect(screen.getByTestId("pay-run-cut-deductions")).toHaveTextContent(
      "-$2,000.00",
    );
  });
});
