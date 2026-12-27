import { beforeEach, describe, expect, it, vi } from "vitest";

import { deepToSnake } from "@shared/api/utils/case-transformer";

const { getMock, postMock, downloadFileMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  downloadFileMock: vi.fn(),
}));

vi.mock("@shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/api")>();
  return {
    ...actual,
    apiClient: {
      get: getMock,
      post: postMock,
      downloadFile: downloadFileMock,
    },
  };
});

import type { PayRunLineAdjustment } from "../domain/payRunAdjustments";
import { settlementsApi } from "./settlementsApi";

describe("settlementsApi.listSettlements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 25, total: 0, total_pages: 0 },
    });
  });

  it("H2/H5: serializa search y branch_id en query", async () => {
    await settlementsApi.listSettlements({
      status: "disbursed",
      search: "adriana",
      branchId: "b1",
      page: 1,
      pageSize: 25,
    });

    expect(getMock).toHaveBeenCalledTimes(1);
    const [url, config] = getMock.mock.calls[0] as [
      string,
      { params: Record<string, string> },
    ];
    expect(url).toBe("/settlements");
    expect(config.params).toMatchObject({
      status: "disbursed",
      search: "adriana",
      branch_id: "b1",
      page: "1",
      page_size: "25",
    });
  });

  it("TB4-P3-3: serializa motive en query", async () => {
    await settlementsApi.listSettlements({
      motive: "finiquito",
      page: 1,
      pageSize: 25,
    });

    const [, config] = getMock.mock.calls[0] as [
      string,
      { params: Record<string, string> },
    ];
    expect(config.params).toMatchObject({ motive: "finiquito" });
  });
});

describe("settlementsApi.createSettlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    postMock.mockResolvedValue({
      data: {
        id: "st-1",
        tenant_id: "t1",
        settlement_number: "LIQ-1",
        employee_id: "emp-1",
        agreement_snapshot: {},
        period_start: "2026-08-01",
        period_end: "2026-08-07",
        status: "draft",
        total_trips_commission: 0,
        total_base_salary: 0,
        total_reimbursable_expenses: 0,
        total_bonuses: 0,
        total_advances_deducted: 0,
        total_other_deductions: 0,
        gross_amount: 0,
        net_amount: 0,
        currency: "MXN",
        disbursed_at: null,
        disbursed_by: null,
        disbursement_method: null,
        disbursement_reference: null,
        approved_at: null,
        approved_by: null,
        rejection_reason: null,
        notes: "Patio",
        motive: "adjustment",
        created_at: "2026-08-07T18:00:00Z",
        updated_at: "2026-08-07T18:00:00Z",
      },
    });
  });

  it("TB4-P3-3: envía motive y notes por separado", async () => {
    const result = await settlementsApi.createSettlement({
      employeeId: "emp-1",
      periodStart: "2026-08-01",
      periodEnd: "2026-08-07",
      tripIds: [],
      confirmedReimbursementExpenseIds: [],
      advancesToApply: [],
      customItems: [],
      notes: "Patio",
      motive: "adjustment",
      submitForApproval: false,
      acknowledgeZeroKmTrips: false,
      acknowledgeZeroFreightTrips: false,
      acknowledgeNoRuleTrips: false,
    });

    expect(postMock).toHaveBeenCalledTimes(1);
    const [url, body] = postMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe("/settlements");
    expect(body).toMatchObject({
      motive: "adjustment",
      notes: "Patio",
    });
    expect(result.motive).toBe("adjustment");
  });
});

describe("settlementsApi.disburseSettlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    postMock.mockResolvedValue({
      data: {
        id: "settlement-1",
        settlement_number: "LIQ-202608-0003",
        status: "disbursed",
        approval_revision: "rev-2",
      },
    });
  });

  it("D27: siempre envía expected_revision y sobrevive a la conversión a snake_case", async () => {
    const result = await settlementsApi.disburseSettlement(
      "settlement-1",
      {
        disbursementMethod: "bank_transfer",
        disbursementReference: "SPEI-998823",
        disbursedAt: "2026-08-31T18:00:00.000Z",
        notes: "  ",
      },
      "rev-1",
    );

    expect(postMock).toHaveBeenCalledTimes(1);
    const [url, body] = postMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe("/settlements/settlement-1/disburse");
    expect(body.expected_revision).toBe("rev-1");
    expect(body).not.toHaveProperty("expectedRevision");
    expect(body.notes).toBeUndefined();

    const wireBody = deepToSnake(body) as Record<string, unknown>;
    expect(wireBody).toEqual({
      disbursement_method: "bank_transfer",
      disbursement_reference: "SPEI-998823",
      disbursed_at: "2026-08-31T18:00:00.000Z",
      notes: undefined,
      expected_revision: "rev-1",
    });

    expect(result.id).toBe("settlement-1");
    expect(result.approvalRevision).toBe("rev-2");
  });
});

describe("settlementsApi pay-run C5", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    postMock.mockResolvedValue({
      data: {
        created: [],
        existing: [],
        omitted: [],
        ready_to_register: [],
        idempotent_replay: false,
      },
    });
  });

  it.each([
    ["create", settlementsApi.createFromPayRun],
    ["review-and-pay", settlementsApi.reviewAndPayPayRun],
  ] as const)("envía advances_to_apply en snake_case a %s", async (_mode, write) => {
    await write(
      "weekly",
      {
        payDate: "2026-12-11",
        employeeIds: ["emp-1"],
        advancesToApply: [
          {
            employeeId: "emp-1",
            advanceId: "adv-1",
            amountToDeduct: 1_250,
          },
        ],
      },
      "idem-1",
    );

    const [, body] = postMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(body.advances_to_apply).toEqual([
      {
        employee_id: "emp-1",
        advance_id: "adv-1",
        amount_to_deduct: 1_250,
      },
    ]);
  });
});

describe("settlementsApi pay-run QA-41", () => {
  it.each([
    ["create", settlementsApi.createFromPayRun],
    ["review-and-pay", settlementsApi.reviewAndPayPayRun],
  ] as const)("envía reviewed_payments en snake_case a %s", async (_mode, write) => {
    vi.clearAllMocks();
    postMock.mockResolvedValue({
      data: { created: [], existing: [], omitted: [], idempotent_replay: false },
    });
    await write(
      "biweekly",
      {
        payDate: "2026-12-02",
        employeeIds: ["emp-1"],
        reviewedPayments: [
          { employeeId: "emp-1", periodStart: "2026-11-16", periodEnd: "2026-11-30" },
        ],
      },
      "idem-1",
    );
    const [, body] = postMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(body.reviewed_payments).toEqual([
      { employee_id: "emp-1", period_start: "2026-11-16", period_end: "2026-11-30" },
    ]);
  });
});

describe("settlementsApi pay-run C8 export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    downloadFileMock.mockResolvedValue(undefined);
  });

  it("exportPayRun PDF/Excel con pay_date y format", async () => {
    await settlementsApi.exportPayRun("weekly", "2026-11-30", "pdf");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/weekly/export",
      "Corte semanal 2026-11-30.pdf",
      { params: { pay_date: "2026-11-30", format: "pdf" }, timeout: 120_000 },
    );

    await settlementsApi.exportPayRun("biweekly", "2026-11-30", "xlsx");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/biweekly/export",
      "Corte quincenal 2026-11-30.xlsx",
      { params: { pay_date: "2026-11-30", format: "xlsx" }, timeout: 120_000 },
    );
  });

  it("exportPayRunReceipts con pay_date", async () => {
    await settlementsApi.exportPayRunReceipts("weekly", "2026-11-30");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/weekly/receipts",
      "Recibos semanal 2026-11-30.pdf",
      { params: { pay_date: "2026-11-30" }, timeout: 120_000 },
    );
  });

  it("downloadReceipt pide el recibo del pago", async () => {
    await settlementsApi.downloadReceipt("set-1", "LIQ-202612-0013");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/set-1/receipt",
      "Recibo LIQ-202612-0013.pdf",
      { timeout: 120_000 },
    );
  });
});

describe("settlementsApi · QA-43 pagado fuera de Tlamx", () => {
  const PERIOD = { employeeId: "e1", periodStart: "2026-11-09", periodEnd: "2026-11-15" };
  const PREVIEW = {
    employee_id: "e1",
    agreement: {},
    summary: {},
    periodic_block: {
      status: "excluded_external",
      settlement: null,
      suggested_period_start: null,
      external_declaration: {
        id: null,
        period_start: "2026-11-09",
        period_end: "2026-11-15",
        created_at: null,
        created_by_name: null,
        reason: null,
        covers: ["base_salary"],
      },
      can_pay_trip_only: true,
      concepts: [{ concept: "base_salary", amount: 1000, included: false }],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getMock.mockResolvedValue({ data: PREVIEW });
    postMock.mockResolvedValue({ data: { id: "x1", needs_off_cycle_payment: true } });
  });

  it.each([
    [undefined, {}],
    [{ scope: "full" as const }, { external_period_payment: "full" }],
    [
      { scope: "partial" as const, covers: ["base_salary" as const, "template_deductions" as const] },
      {
        external_period_payment: "partial",
        external_period_covers: "base_salary,template_deductions",
      },
    ],
  ])("vista previa con %j", async (externalPeriodPayment, expected) => {
    const preview = await settlementsApi.previewSettlement({ ...PERIOD, externalPeriodPayment });
    const params = (getMock.mock.calls[0] as [string, { params: Record<string, string> }])[1].params;
    const { employee_id, period_start, period_end, ...rest } = params;
    expect([employee_id, period_start, period_end]).toEqual(["e1", "2026-11-09", "2026-11-15"]);
    expect(rest).toEqual(expected);
    expect(preview.periodicBlock).toMatchObject({
      canPayTripOnly: true,
      concepts: [{ concept: "base_salary", amount: 1000, included: false }],
      externalDeclaration: { id: null, covers: ["base_salary"] },
    });
  });

  it("marcar manda el cuerpo del contrato", async () => {
    await settlementsApi.markTripsPaidOutside({
      employeeId: "e1",
      tripIds: ["t1", "t2"],
      paidOn: "2026-11-16",
      reason: "Transferencia",
      expensesPaidExternally: true,
    });
    expect(postMock.mock.calls[0]?.[0]).toBe("/settlements/external-trip-payments");
    expect(deepToSnake(postMock.mock.calls[0]?.[1])).toEqual({
      employee_id: "e1",
      trip_ids: ["t1", "t2"],
      paid_on: "2026-11-16",
      reason: "Transferencia",
      expenses_paid_externally: true,
    });
  });

  it("los viajes por marcar se leen completos aunque vengan en varias páginas", async () => {
    getMock.mockImplementation(
      async (_url: string, { params }: { params: Record<string, string> }) => ({
        data: [
          {
            trip_id: `t${params.page}`,
            trip_code: `TLX-${params.page}`,
            departure_day: "2026-11-10",
            origin_city: null,
            destination_city: null,
            estimated_pay: null,
          },
        ],
        pagination: { total: 2, page: Number(params.page), pageSize: 1, totalPages: 2 },
      }),
    );
    const trips = await settlementsApi.listExternalTripCandidates("e1");
    expect(trips.map((trip) => trip.tripId)).toEqual(["t1", "t2"]);
  });

  it("deshacer el sueldo dice si hay que pagarlo fuera de ciclo", async () => {
    await expect(settlementsApi.voidExternalPeriodDeclaration("d1")).resolves.toEqual({
      id: "x1",
      needsOffCyclePayment: true,
    });
    expect(postMock).toHaveBeenCalledWith(
      "/settlements/external-period-declarations/d1/void",
      {},
    );
  });
});

describe("settlementsApi pay-run · ajustes por semana", () => {
  const period = { employeeId: "emp-1", periodStart: "2026-11-16", periodEnd: "2026-11-22" };
  const adjustments: PayRunLineAdjustment[] = [
    {
      ...period,
      customItems: [
        { itemType: "bonus", description: " Estadía ", amount: 450 },
        { itemType: "adjustment", description: "Daño", amount: 100.5, isDeduction: true },
      ],
    },
    { ...period, periodStart: "2026-11-23", periodEnd: "2026-11-29", exclude: true },
  ];
  const wire = [
    {
      employee_id: "emp-1",
      period_start: "2026-11-16",
      period_end: "2026-11-22",
      custom_items: [
        { item_type: "bonus", description: "Estadía", amount: 450 },
        { item_type: "adjustment", description: "Daño", amount: 100.5, is_deduction: true },
      ],
    },
    {
      employee_id: "emp-1",
      period_start: "2026-11-23",
      period_end: "2026-11-29",
      exclude: true,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    postMock.mockResolvedValue({
      data: { created: [], existing: [], omitted: [], idempotent_replay: false },
    });
  });

  it.each([
    ["create", settlementsApi.createFromPayRun],
    ["review-and-pay", settlementsApi.reviewAndPayPayRun],
  ] as const)("envía line_adjustments a %s, y lo omite si no hay", async (_mode, write) => {
    const payload = { payDate: "2026-12-07", employeeIds: ["emp-1"] };
    await write("weekly", { ...payload, lineAdjustments: adjustments }, "idem-1");
    await write("weekly", payload, "idem-2");
    expect(postMock.mock.calls[0]![1].line_adjustments).toEqual(wire);
    expect(postMock.mock.calls[1]![1]).not.toHaveProperty("line_adjustments");
  });

  it("pide la vista previa del operador con sus ajustes", async () => {
    postMock.mockResolvedValue({
      data: { employee_id: "emp-1", employee_full_name: "Rogelio", group: "ready", lines: [] },
    });
    const preview = await settlementsApi.previewPayRunOperator(
      "weekly",
      "emp-1",
      "2026-12-07",
      adjustments,
    );
    expect(postMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/weekly/operators/emp-1/preview",
      { pay_date: "2026-12-07", line_adjustments: wire },
    );
    expect(preview.employeeId).toBe("emp-1");
  });
});
