import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { useSettlementWorkbenchCounts } from "./useSettlementWorkbenchCounts";

const { api } = vi.hoisted(() => ({
  api: { getWorkbench: vi.fn(), listSettlements: vi.fn(), listAdvances: vi.fn() },
}));
vi.mock("../../infrastructure/settlementsApi", () => ({ settlementsApi: api }));
vi.mock("@shared/permissions", () => ({ usePermissions: () => ({ hasPermission: () => true }) }));

const page = (data: unknown[]) => ({
  data,
  pagination: { page: 1, limit: 100, total: data.length, totalPages: 1 },
});

describe("useSettlementWorkbenchCounts (H5)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listSettlements.mockResolvedValue(page([]));
    // Sin categoría, el listado cuenta también el pago de más.
    api.listAdvances.mockImplementation(
      async ({ status, category }: { status: string; category?: string }) => {
        if (status !== "disbursed") return page([]);
        return page(
          category === "overpayment"
            ? [
                { id: "a", balanceRemaining: 300, availableBalance: 250.05 },
                { id: "b", balanceRemaining: 90, availableBalance: 0 },
              ]
            : [{ id: "a" }, { id: "b" }],
        );
      },
    );
  });

  const render = () => {
    const client = createTestQueryClient();
    return renderHook(() => useSettlementWorkbenchCounts(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
  };

  it("el cero de anticipos del servidor se respeta; los pagos de más van aparte y con saldo libre", async () => {
    api.getWorkbench.mockResolvedValue({
      backlog: [],
      summary: { pending: 0, draft: 0, approval: 0, payable: 0, closed: 0, openAdvances: 0 },
    });
    const { result } = render();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() =>
      expect(result.current.summary.openOverpayments).toEqual({ count: 1, amount: 250.05 }),
    );
    expect(result.current.summary.openAdvances).toBe(0);
  });

  it("sin resumen del servidor, el conteo propio tampoco llama anticipo a un pago de más", async () => {
    api.getWorkbench.mockRejectedValue(new Error("sin resumen"));
    const { result } = render();
    await waitFor(() => expect(result.current.summary.openOverpayments?.count).toBe(1));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.summary.openAdvances).toBe(0);
  });
});
