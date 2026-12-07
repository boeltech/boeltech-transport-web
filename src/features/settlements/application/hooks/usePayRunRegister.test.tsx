import type { ReactNode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePayRunRegister } from "./usePayRunRegister";

const mockListSettlements = vi.fn();
const mockBatchDisburse = vi.fn();

vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    listSettlements: (params: unknown) => mockListSettlements(params),
    batchDisburseSettlements: (input: unknown) => mockBatchDisburse(input),
  },
}));

// onSettled → invalidateSettlementQueries → approvals → notifications fetchQuery
vi.mock("@features/notifications/infrastructure", () => ({
  notificationsApi: {
    getUnreadCount: vi.fn().mockResolvedValue(0),
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe("usePayRunRegister (A1-T, TL-2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBatchDisburse.mockResolvedValue({ processed: [], omitted: [] });
  });

  it("toma las revisiones de los pagos fechados antes de cambiar el día de pago", async () => {
    // La corrida ahora es del 7; los pagos autorizados se crearon con fecha del 6.
    mockListSettlements.mockImplementation(async (params: { payRunDate: string }) => ({
      data:
        params.payRunDate === "2026-12-06"
          ? [{ id: "s-1", approvalRevision: "rev-1" }]
          : [],
      pagination: { totalPages: 1 },
    }));

    const { result } = renderHook(() => usePayRunRegister(), { wrapper });
    await result.current.mutateAsync({
      payDate: "2026-12-07",
      payRunDates: ["2026-12-06", "2026-12-06"],
      blocks: [
        {
          method: "cash",
          settlementIds: ["s-1"],
          reference: "CAJA-1",
          disbursedAt: "2026-12-07T12:00:00-06:00",
        },
      ],
    });

    const consulted = mockListSettlements.mock.calls.map(([p]) => (p as { payRunDate: string }).payRunDate);
    expect(consulted.sort()).toEqual(["2026-12-06", "2026-12-07"]);
    expect(mockBatchDisburse).toHaveBeenCalledWith(
      expect.objectContaining({ settlementIds: ["s-1"], expectedRevisions: { "s-1": "rev-1" } }),
    );
  });
});
