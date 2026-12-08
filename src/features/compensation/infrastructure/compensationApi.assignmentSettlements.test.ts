import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));

vi.mock("@shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/api")>();
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      get: getMock,
    },
  };
});

import { compensationApi } from "./compensationApi";

describe("compensationApi.listAssignmentSettlements (CA-U4)", () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it("GET …/template-assignments/:id/settlements y mapea filas", async () => {
    getMock.mockResolvedValue({
      data: [
        {
          id: "stl-1",
          settlement_number: "LIQ-1",
          period_start: "2026-11-16",
          period_end: "2026-11-30",
          status: "disbursed",
          settlement_kind: "regular",
          net_amount: 1000,
          currency: "MXN",
          disbursed_at: null,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, total_pages: 1 },
    });

    const result = await compensationApi.listAssignmentSettlements("asg-1", {
      page: 1,
      pageSize: 20,
    });

    expect(getMock).toHaveBeenCalledWith(
      "/compensation/template-assignments/asg-1/settlements",
      { params: { page: 1, page_size: 20 } },
    );
    expect(result.data[0]).toMatchObject({
      id: "stl-1",
      settlementNumber: "LIQ-1",
      netAmount: 1000,
    });
    expect(result.pagination.total).toBe(1);
  });
});
