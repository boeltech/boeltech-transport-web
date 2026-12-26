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

  it("exportPayRun PDF/CSV con pay_date y format", async () => {
    await settlementsApi.exportPayRun("weekly", "2026-11-30", "pdf");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/weekly/export",
      "corte-weekly-2026-11-30.pdf",
      { params: { pay_date: "2026-11-30", format: "pdf" } },
    );

    await settlementsApi.exportPayRun("biweekly", "2026-11-30", "csv");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/biweekly/export",
      "corte-biweekly-2026-11-30.csv",
      { params: { pay_date: "2026-11-30", format: "csv" } },
    );
  });

  it("exportPayRunReceipts con pay_date", async () => {
    await settlementsApi.exportPayRunReceipts("weekly", "2026-11-30");
    expect(downloadFileMock).toHaveBeenCalledWith(
      "/settlements/pay-runs/weekly/receipts",
      "recibos-weekly-2026-11-30.pdf",
      { params: { pay_date: "2026-11-30" } },
    );
  });
});
