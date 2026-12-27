import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { settlementsQueryKeys } from "../../domain";
import { useCancelSettlement, useRejectSettlement } from "./useSettlements";

vi.mock("@features/approvals/application", () => ({
  invalidateApprovalsRelatedQueries: vi.fn(),
}));
vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    cancelSettlement: vi.fn().mockResolvedValue({}),
    rejectSettlement: vi.fn().mockResolvedValue({}),
  },
}));

describe("cancelar o rechazar un pago", () => {
  it.each<
    [
      string,
      () => {
        mutateAsync: (input: { id: string; reason: string }) => Promise<unknown>;
      },
    ]
  >([
    ["cancelar", () => useCancelSettlement()],
    ["rechazar", () => useRejectSettlement()],
  ])("%s vuelve a pedir los cortes: de ellos sale el aviso", async (_, useAction) => {
    const client = new QueryClient();
    client.setQueryData(settlementsQueryKeys.payRuns(), []);
    const { result } = renderHook(() => useAction().mutateAsync, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    await act(async () => {
      await result.current({ id: "stl-1", reason: "Montos incorrectos" });
    });

    expect(client.getQueryState(settlementsQueryKeys.payRuns())?.isInvalidated).toBe(true);
  });
});
