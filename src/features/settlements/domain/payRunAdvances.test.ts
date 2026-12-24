import { describe, expect, it } from "vitest";
import type { DriverAdvance } from "./entities";
import type { PayRunLine, PayRunOperator } from "./payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "./payRun";
import { decidePayRunAdvance, pickAdvanceTargetLine } from "./payRunAdvances";

function line(overrides: Partial<PayRunLine> = {}): PayRunLine {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    periodStart: "2026-11-16",
    periodEnd: "2026-11-30",
    isArrears: false,
    settlementId: null,
    settlementNumber: null,
    status: null,
    payRunDate: null,
    estimatedNet: 5_000,
    estimatedGross: 5_000,
    suggestedAdvanceDeduction: null,
    tripIds: [],
    warnings: [{ code: "open_advance", message: "Hay anticipos abiertos" }],
    effect: "includable",
    primaryReason: null,
    ...overrides,
  };
}

function operator(
  suggestedAdvanceDeduction: number,
  lines: PayRunLine[] = [line()],
): PayRunOperator {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId: "emp-1",
    employeeFullName: "emp-1",
    employmentType: "employee",
    salaryType: "biweekly",
    paymentMethod: "bank_transfer",
    group: "ready",
    lines,
    arrearsPeriods: 0,
    estimatedNet: 5_000,
    suggestedAdvanceDeduction,
    warnings: [],
    primaryReason: null,
  };
}

function advance(
  id: string,
  balance: number,
  overrides: Partial<DriverAdvance> = {},
): DriverAdvance {
  return {
    id,
    tenantId: "tenant-1",
    folio: id,
    employeeId: "emp-1",
    tripId: null,
    amount: balance,
    balanceRemaining: balance,
    availableBalance: balance,
    currency: "MXN",
    category: "loan",
    status: "disbursed",
    disbursedAt: "2026-12-01T10:00:00.000Z",
    paymentMethod: "cash",
    bankReference: null,
    notes: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function decide(op: PayRunOperator, advances: DriverAdvance[]) {
  return decidePayRunAdvance(op, { status: "ready", advances });
}

describe("decidePayRunAdvance · qué anticipo se descuenta", () => {
  it("elige el de mayor saldo y descuenta su saldo, no la sugerencia del API", () => {
    expect(
      decide(operator(1_500), [
        advance("adv-small", 900),
        advance("adv-large", 4_000, { status: "partially_applied" }),
      ]),
    ).toMatchObject({
      kind: "fits",
      advance: { id: "adv-large" },
      amount: 4_000,
      others: { count: 1, total: 900 },
    });
  });

  it("ignora anticipos no entregados o de otro operador; sin sugerencia no hace falta", () => {
    const useless = [
      advance("adv-pending", 1_000, { status: "pending_disbursement" }),
      advance("adv-other", 1_000, { employeeId: "emp-2" }),
    ];
    expect(decide(operator(500), useless)).toEqual({ kind: "unavailable" });
    expect(decide(operator(0), useless)).toEqual({ kind: "none", reason: "no_advance" });
  });

  it("QA-10: elige el anticipo libre aunque el reservado en parte tenga más saldo", () => {
    expect(
      decide(operator(800), [
        advance("adv-reserved", 3_000, { reservedAmount: 500, availableBalance: 2_500 }),
        advance("adv-free", 800, { reservedAmount: 0 }),
      ]),
    ).toMatchObject({
      kind: "fits",
      advance: { id: "adv-free" },
      amount: 800,
      others: { count: 0, total: 0 },
    });
  });

  it("QA-10: con todos reservados no elige ninguno; con sugerencia, no se envía", () => {
    const reserved = [
      advance("adv-1", 3_000, { reservedAmount: 500, availableBalance: 2_500 }),
      advance("adv-2", 1_000, { reservedAmount: 100, availableBalance: 900 }),
    ];
    expect(decide(operator(800), reserved)).toEqual({ kind: "unavailable" });
  });

  it("empate de saldo: el entregado primero; sin fecha, al final", () => {
    const tied = [
      advance("sin-fecha", 800, { disbursedAt: null }),
      advance("nuevo", 800, { disbursedAt: "2026-12-05T10:00:00.000Z" }),
      advance("viejo", 800, { disbursedAt: "2026-11-05T10:00:00.000Z" }),
    ];
    for (const list of [tied, [...tied].reverse()]) {
      expect(decide(operator(800), list)).toMatchObject({ advance: { id: "viejo" } });
    }
  });

  it("T8: $300.00 contra $300.00 con decimales de punto flotante cabe y deja $0.00", () => {
    expect(
      decide(operator(300, [line({ estimatedNet: 299.99999999999994 })]), [
        advance("adv-1", 300.00000000000006),
      ]),
    ).toMatchObject({ kind: "fits", amount: 300, capacity: 300, leavesZero: true });
  });

  it("CA-13: mientras carga o si falla no hay monto", () => {
    expect(decidePayRunAdvance(operator(800), { status: "loading" })).toEqual({
      kind: "loading",
    });
    expect(decidePayRunAdvance(operator(800), { status: "error" })).toEqual({
      kind: "unavailable",
    });
  });

  it("CA-14: destino con folio, sin capacidad o sin tarifa → no se descuenta", () => {
    const advances = [advance("adv-1", 800)];
    const older = line({ periodStart: "2026-11-01", periodEnd: "2026-11-15" });
    expect(
      decide(operator(0, [older, line({ settlementId: "s-1", effect: "created", warnings: [] })]), advances),
    ).toEqual({ kind: "none", reason: "target_exists" });
    expect(decide(operator(0, [older, line({ estimatedNet: 0 })]), advances)).toEqual({
      kind: "none",
      reason: "no_capacity",
    });
    expect(
      decide(
        operator(800, [
          older,
          line({
            effect: "excluded",
            estimatedNet: null,
            primaryReason: "no_payable_template",
            warnings: [{ code: "no_payable_template", message: "Sin tarifa" }],
          }),
        ]),
        advances,
      ),
    ).toEqual({ kind: "none", reason: "no_tariff" });
  });
});

describe("pickAdvanceTargetLine · T1", () => {
  const old = line({ periodStart: "2026-11-01", periodEnd: "2026-11-15" });

  it("salta la última línea excluida; una bloqueada o con folio cuenta", () => {
    expect(pickAdvanceTargetLine([old, line({ effect: "excluded" })])).toBe(old);
    const blocked = line({ effect: "blocking" });
    expect(pickAdvanceTargetLine([blocked, old])).toBe(blocked);
    const created = line({ effect: "created", settlementId: "s-1" });
    expect(pickAdvanceTargetLine([old, created])).toBe(created);
    expect(pickAdvanceTargetLine([line({ effect: "excluded" })])).toBeNull();
  });
});
