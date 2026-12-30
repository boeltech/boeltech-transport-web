/** HS-49: timbrar, cobrar o pagar sin red falla al momento y no se manda al reconectar. */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  useCreateInvoice,
  useStampInvoice,
  useUpdateInvoice,
} from "@features/invoicing/application/hooks/useInvoices";
import { usePayRunWrite } from "@features/settlements/application/hooks/usePayRuns";
import { useDisburseSettlement } from "@features/settlements/application/hooks/useSettlements";
import { usePatchStopFiscal } from "@features/trips/application/hooks/usePatchStopFiscal";
import { useCreateOperationalCashReceipt } from "@features/trips/application/hooks/trip/useCreateOperationalCashReceipt";
import { useRegisterFinancePayment } from "@features/finance/application/hooks/useFinancePayments";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: { create: send, update: send, stamp: send },
}));
vi.mock("@features/finance/infrastructure/financePaymentsApi", () => ({
  OPEN_PPD_INVOICES_PAGE_SIZE: 25,
  financePaymentsApi: { registerPayment: send },
}));
vi.mock("@features/settlements/infrastructure/settlementsApi", () => ({
  settlementsApi: { reviewAndPayPayRun: send, disburseSettlement: send },
}));
vi.mock("@features/trips/infrastructure/api/tripsApi", () => ({
  tripsApi: { createOperationalCashReceipt: send },
}));
vi.mock("@features/trips/infrastructure/tripStopFiscalApi", () => ({
  tripStopFiscalApi: { patch: send },
}));

type AnyMutation = { mutate: (variables: never) => void; isError: boolean };

const HOOKS: [string, () => AnyMutation, object | string][] = [
  ["crear y timbrar", () => useCreateInvoice(), {}],
  // Al guardar, la página timbra: si el guardado se manda después, el timbrado también.
  ["guardar antes de timbrar", () => useUpdateInvoice(), { id: "inv-1", payload: {} }],
  ["timbrar", () => useStampInvoice(), "inv-1"],
  ["registrar un cobro", () => useRegisterFinancePayment(), { allocations: [] }],
  ["pagar el corte", () => usePayRunWrite(), { mode: "review_and_pay" }],
  ["pagar a un operador", () => useDisburseSettlement(), { id: "pay-1" }],
  ["registrar efectivo del viaje", () => useCreateOperationalCashReceipt("trip-1"), { amount: 100 }],
  // Al corregir la parada, la factura se timbra.
  ["corregir una parada", () => usePatchStopFiscal("trip-1", "stop-1"), { reason: "RFC" }],
];

describe("timbrar, cobrar y pagar se envían una sola vez", () => {
  let client: QueryClient;

  beforeEach(() => {
    send.mockReset();
    send.mockRejectedValue(new ApiError("Error de conexión.", 0, "NETWORK_ERROR"));
    client = new QueryClient();
    client.mount();
    onlineManager.setOnline(false);
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    client.unmount();
  });

  it.each(HOOKS)("%s", async (_name, useHook, variables) => {
    const { result, unmount } = renderHook(useHook, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    act(() => result.current.mutate(variables as never));
    await waitFor(() => expect(result.current.isError).toBe(true));

    unmount();
    onlineManager.setOnline(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(send).toHaveBeenCalledTimes(1);
  });
});
