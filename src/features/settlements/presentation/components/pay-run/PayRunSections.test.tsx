import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { PayRunDetail, PayRunLine } from "../../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../../domain/payRun";
import type { PayRunAdvanceDeduction } from "../../../domain/payRunAdvances";
import type { PayRunOperatorView } from "../../../domain/payRunGroups";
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

const felix: PayRunOperatorView = {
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
  advance: { kind: "none", reason: "no_advance" },
  pendingReasons: [],
};

function deduction(overrides: Partial<PayRunAdvanceDeduction> = {}): PayRunAdvanceDeduction {
  return {
    kind: "fits",
    advance: {
      id: "adv-1",
      tenantId: "t",
      folio: "ADV-014",
      employeeId: "e1",
      tripId: null,
      amount: 800,
      balanceRemaining: 800,
      currency: "MXN",
      category: "loan",
      status: "disbursed",
      disbursedAt: null,
      paymentMethod: "cash",
      bankReference: null,
      notes: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    },
    target: { periodStart: "2026-11-30", periodEnd: "2026-12-06" },
    capacity: 2800,
    amount: 800,
    freeBalance: 800,
    cappedByPlan: false,
    leavesZero: false,
    others: { count: 0, total: 0 },
    ...overrides,
  };
}

function attentionOperator(
  employeeId: string,
  primaryReason: SettlementCutWarningCode,
  suggestedAdvanceDeduction = 0,
): PayRunOperatorView {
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
    pendingReasons: [primaryReason],
  };
}

/** Sin viajes pendientes y con un anticipo que no cabe. */
function exceedsOperator(employeeId: string): PayRunOperatorView {
  return {
    ...attentionOperator(employeeId, "deductions_exceed_capacity", 300),
    pendingReasons: [],
    advance: deduction({ kind: "exceeds", capacity: 300 }),
    estimatedNet: 0,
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
    onRetryAdvances: vi.fn(),
    canSplitAdvance: true,
    onAssignTariff: vi.fn(),
    ...overrides,
  };
  render(
    <MemoryRouter>
      <PayRunCutTable {...props} />
    </MemoryRouter>,
  );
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
    expect(within(row).getByText(/3 semanas atrasadas/)).toBeInTheDocument();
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
        name: "Félix Andrade 3 semanas",
      }),
    );
    expect(onOpen).toHaveBeenCalledWith(felix);
  });

  it("ST-10: el periodo dice sus viajes antes y después de crear el pago; sin el dato, no", async () => {
    const user = userEvent.setup();
    const [first, second, third] = felix.lines;
    renderTable({
      ready: [
        {
          ...felix,
          lines: [
            { ...first!, tripIds: ["t1", "t2"], tripsCount: 2 },
            { ...second!, settlementId: "s2", tripsCount: 2 },
            { ...third!, settlementId: "s3" },
          ],
        },
      ],
    });
    await user.click(screen.getByRole("button", { name: "Mostrar periodos de Félix Andrade" }));

    const [toCreate, created, unknown] = screen.getAllByTestId("pay-run-period-row");
    expect(toCreate).toHaveTextContent("2 viajes · atrasado");
    expect(created).toHaveTextContent("2 viajes · atrasado");
    expect(unknown).not.toHaveTextContent("viaje");
  });

  it("explica cada aviso de Revisa y muestra una acción concreta", () => {
    renderTable({
      attention: [
        attentionOperator("km", "missing_ack_zero_km"),
        attentionOperator("tarifas", "template_change_in_period"),
        {
          ...attentionOperator("anticipo", "open_advance", 2300),
          advance: deduction({ amount: 2000 }),
        },
        exceedsOperator("descuentos"),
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
      screen.getByRole("button", { name: "Cambiar monto" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repartir" })).toBeInTheDocument();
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

  it("con varios pagos dice cuál quedaría en $0.00; sin permiso no ofrece «Repartir»", () => {
    renderTable({
      attention: [{ ...exceedsOperator("x"), lines: felix.lines }],
      canSplitAdvance: false,
    });
    expect(
      screen.getByText("su pago 30 nov – 6 dic quedaría en $0.00"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Repartir" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisar" })).toBeInTheDocument();
  });

  it("Entran: anuncia el descuento decidido, también con atrasos y si queda en $0.00", () => {
    renderTable({
      ready: [
        { ...felix, employeeId: "a", advance: deduction() },
        {
          ...felix,
          employeeId: "b",
          lines: felix.lines.slice(2),
          arrearsPeriods: 0,
          suggestedAdvanceDeduction: 1300,
          estimatedNet: 0,
          advance: deduction({ leavesZero: true }),
        },
      ],
    });
    expect(
      screen.getByText("3 pagos, uno por semana · anticipo $800.00"),
    ).toBeInTheDocument();
    expect(screen.getByText("Anticipo $800.00")).toBeInTheDocument();
    expect(
      screen.getByText("su pago 30 nov – 6 dic queda en $0.00"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/1,300/)).not.toBeInTheDocument();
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
    const ready: PayRunOperatorView = {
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

  it("QA-12: suma los descuentos decididos, no la sugerencia, y dice cuántos faltan", () => {
    const withAdvance: PayRunOperatorView = {
      ...felix,
      lines: [{ ...line("2026-11-30", "2026-12-06", 1200), estimatedGross: 2000 }],
      estimatedNet: 1200,
      suggestedAdvanceDeduction: 1300,
      advance: deduction(),
    };
    render(
      <PayRunCutSummary
        run={cutRun({ estimatedTotal: 2300, operatorsCount: 2, attentionCount: 1 })}
        attention={[
          {
            ...exceedsOperator("x"),
            lines: [{ ...line("2026-11-30", "2026-12-06", 0), estimatedGross: 300 }],
          },
        ]}
        ready={[withAdvance]}
      />,
    );
    expect(screen.getByTestId("pay-run-cut-deductions")).toHaveTextContent(
      "-$800.00",
    );
    expect(screen.getByText("1 por repartir")).toBeInTheDocument();
    expect(screen.getByText("$1,200.00")).toBeInTheDocument();
    expect(screen.getByText("SPEI $0.00 · efectivo $1,200.00")).toBeInTheDocument();
  });

  it("H6: suma los descuentos de tarifa al anticipo y las tarjetas cuadran", () => {
    const operator: PayRunOperatorView = {
      ...felix,
      lines: [
        { ...line("2026-11-23", "2026-11-29", 900), estimatedGross: 1000 },
        { ...line("2026-11-30", "2026-12-06", 1150), estimatedGross: 2000 },
      ],
      estimatedNet: 2050,
      suggestedAdvanceDeduction: 800,
      // Antes del anticipo el segundo pago quedaba en 1950: 50 son de la tarifa.
      advance: deduction({ capacity: 1950, amount: 800 }),
    };
    render(<PayRunCutSummary run={cutRun()} attention={[]} ready={[operator]} />);
    expect(screen.getByText("$3,000.00")).toBeInTheDocument();
    expect(screen.getByTestId("pay-run-cut-deductions")).toHaveTextContent("-$950.00");
    expect(screen.getByText("$2,050.00")).toBeInTheDocument();
  });

  it("ST-2: muestra lo que falta crear y, aparte, lo pagado, lo que va en camino y lo de «Revisa»", () => {
    const operator: PayRunOperatorView = {
      ...felix,
      lines: [
        {
          ...line("2026-11-16", "2026-11-22", 900),
          estimatedGross: null,
          settlementId: "s1",
          status: "disbursed",
        },
        {
          ...line("2026-11-23", "2026-11-29", 700),
          estimatedGross: null,
          settlementId: "s2",
          status: "approved",
        },
        { ...line("2026-11-30", "2026-12-06", 1000), estimatedGross: 1100 },
      ],
      estimatedNet: 2600,
    };
    render(
      <PayRunCutSummary
        run={cutRun()}
        attention={[attentionOperator("x", "missing_ack_zero_km")]}
        ready={[operator]}
      />,
    );
    const summary = screen.getByTestId("pay-run-cut-summary");
    for (const text of [
      "1 pago",
      "$1,100.00",
      "-$100.00",
      "$1,000.00",
      "SPEI $0.00 · efectivo $1,000.00",
      "Ya pagado: $900.00",
      "En camino: $700.00",
      "Por revisar: $1,200.00",
    ]) {
      expect(within(summary).getByText(text)).toBeInTheDocument();
    }
    expect(summary).not.toHaveTextContent("2,600");
  });

  it("ST-2: sin pagos creados no agrega renglones; con todo pagado queda en $0.00", () => {
    const { rerender } = render(<PayRunCutSummary run={cutRun()} attention={[]} ready={[felix]} />);
    expect(screen.queryByText(/Ya pagado|En camino|Por revisar/)).not.toBeInTheDocument();

    const paid: PayRunOperatorView = {
      ...felix,
      lines: felix.lines.map((item, index) => ({
        ...item,
        settlementId: `s${index}`,
        status: "disbursed",
      })),
    };
    rerender(<PayRunCutSummary run={cutRun()} attention={[]} ready={[paid]} />);
    expect(screen.getByText("$0.00")).toBeInTheDocument();
    expect(screen.getByText("Ya pagado: $8,400.00")).toBeInTheDocument();
  });

  it("ST-2: la fila dice lo que falta crear y debajo lo pagado; con todo pagado, solo eso", () => {
    const pay = (item: PayRunLine): PayRunLine => ({ ...item, settlementId: "s", status: "disbursed" });
    const [first, ...rest] = felix.lines;
    renderTable({
      ready: [
        { ...felix, lines: [pay(first!), ...rest] },
        { ...felix, employeeId: "e2", lines: felix.lines.map(pay) },
      ],
    });
    const [partial, all] = screen.getAllByTestId("pay-run-ready-row");
    expect(within(partial!).getByText("$5,600.00")).toBeInTheDocument();
    expect(within(partial!).getByText("ya pagado $2,800.00")).toBeInTheDocument();
    expect(within(all!).getByText("ya pagado $8,400.00")).toHaveClass("first-letter:uppercase");
    expect(all).not.toHaveTextContent("$0.00");
  });
});

describe("PayRunCutTable · QA-38: periodos más antiguos que no caben", () => {
  const OLDER = /hay periodos más antiguos que no caben en este corte/i;
  const warnings = [{ code: "too_many_pending_periods", message: "3 periodos" }] as const;

  it("lo dice en la fila de «Entran», con y sin atrasos", () => {
    const current: PayRunOperatorView = { ...felix, employeeId: "e2", arrearsPeriods: 0, warnings };
    renderTable({ ready: [{ ...felix, warnings }, current] });
    const [late, onTime] = screen.getAllByTestId("pay-run-ready-row");
    expect(within(late!).getByText(OLDER)).toHaveTextContent(
      "3 pagos, uno por semana · hay periodos más antiguos que no caben en este corte",
    );
    expect(within(onTime!).getByText(OLDER)).toBeInTheDocument();
  });

  it("sin ese aviso no aparece", () => {
    renderTable({ ready: [felix] });
    expect(screen.queryByText(OLDER)).not.toBeInTheDocument();
  });
});

describe("PayRunCutTable · ST-1: fecha de ingreso", () => {
  const single = (warnings: PayRunLine["warnings"]): PayRunOperatorView => ({
    ...felix,
    paymentMethod: "bank_transfer",
    lines: [{ ...line("2026-11-16", "2026-11-30", 3200), isArrears: false, warnings }],
    arrearsPeriods: 0,
    estimatedNet: 3200,
  });
  const prorated = {
    code: "period_prorated_hire" as const,
    message: "Ingresó el 23 nov 2026: se pagan 8 de 15 días.",
  };

  it("«Quedan fuera»: el motivo del ingreso y el enlace a su ficha", () => {
    const beforeHire = {
      code: "period_before_hire" as const,
      message:
        "Ingresó el 16 nov 2026, después de este periodo: no lleva sueldo, pagos fijos ni descuentos de la tarifa.",
    };
    const operator = single([
      { code: "nothing_to_pay", message: "Sin nada que pagar" },
      beforeHire,
    ]);
    renderTable({
      excluded: [
        {
          ...operator,
          group: "excluded",
          primaryReason: "nothing_to_pay",
          lines: [
            { ...operator.lines[0]!, effect: "excluded", primaryReason: "nothing_to_pay" },
          ],
        },
      ],
    });

    const row = screen.getByTestId("pay-run-excluded-row");
    expect(within(row).getByText(beforeHire.message)).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Abrir en Empleados" })).toHaveAttribute(
      "href",
      "/employees/e1",
    );
    expect(within(row).queryByText("Pago fuera de ciclo")).not.toBeInTheDocument();
  });

  it("«Entran»: los días pagados en lugar de «Sin avisos»", () => {
    renderTable({ ready: [single([prorated])] });

    const row = screen.getByTestId("pay-run-ready-row");
    expect(within(row).getByText(prorated.message)).toBeInTheDocument();
    expect(within(row).queryByText("Sin avisos")).not.toBeInTheDocument();
  });

  it("con varios periodos, el motivo va en el suyo", async () => {
    const [first, ...rest] = felix.lines;
    renderTable({ ready: [{ ...felix, lines: [{ ...first!, warnings: [prorated] }, ...rest] }] });
    expect(screen.queryByText(prorated.message)).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole("button", { name: /^Mostrar periodos/ }));

    const rows = screen.getAllByTestId("pay-run-period-row");
    expect(rows[0]).toHaveTextContent(prorated.message);
    expect(rows[1]).not.toHaveTextContent("Ingresó");
  });
});
