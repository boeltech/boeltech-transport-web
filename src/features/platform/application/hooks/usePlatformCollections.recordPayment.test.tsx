import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRecordAccountPayment } from "./usePlatformCollections";

const api = vi.hoisted(() => ({ record: vi.fn() }));

vi.mock("../../infrastructure/platformCollectionsApi", () => ({
  platformCollectionsApi: { recordAccountPayment: (...a: unknown[]) => api.record(...a) },
}));

describe("useRecordAccountPayment (F3)", () => {
  it("llama a POST /accounts/:id/payments y refresca Cobranza, Hoy, Cuentas y fichas", async () => {
    api.record.mockResolvedValue({ paymentGroupId: "g", invoiceIds: ["i1"], reactivatedTenantIds: [], replayed: false });
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const spy = vi.spyOn(client, "invalidateQueries");
    const onSuccess = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useRecordAccountPayment({ onSuccess }), { wrapper });

    const payload = {
      invoiceIds: ["i1"],
      amountCents: 100,
      paidAt: "2026-11-25T18:00:00.000Z",
      method: "manual" as const,
      reference: null,
      notes: null,
      reactivateAccess: false,
      idempotencyKey: "k",
    };
    act(() => result.current.mutate({ accountId: "acc-1", payload }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());

    expect(api.record).toHaveBeenCalledWith("acc-1", payload);
    const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        JSON.stringify(["platform", "ar"]),
        JSON.stringify(["platform", "today"]),
        JSON.stringify(["platform", "accounts"]),
        JSON.stringify(["platform", "tenants"]),
      ]),
    );
  });
});
