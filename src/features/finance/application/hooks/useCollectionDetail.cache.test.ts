import { describe, expect, it, vi, beforeEach } from "vitest";

import { ApiError } from "@shared/api/interceptors/error-handler";
import { tripQueryKeys } from "@features/trips/domain";
import { financeQueryKeys } from "@features/finance/domain";
import {
  useCheckRepInSat,
  useResendRepCancellation,
  useRetryPaymentRep,
  useVoidOperationalCashReceiptFromCollection,
} from "./useCollectionDetail";

const invalidateQueries = vi.fn().mockResolvedValue(undefined);
const queryDataStore = new Map<string, unknown>();
const useMutationMock = vi.fn((config: unknown) => config);

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: (config: unknown) => useMutationMock(config),
  useQueryClient: () => ({
    invalidateQueries,
    getQueryData: (queryKey: readonly unknown[]) =>
      queryDataStore.get(JSON.stringify(queryKey)),
  }),
}));

vi.mock("@features/finance/infrastructure/collectionDetailApi", () => ({
  collectionDetailApi: {
    voidReceipt: vi.fn(),
    retryRep: vi.fn(),
  },
}));

vi.mock("./useOperationalReceiptBatch", () => ({
  invalidateOperationalReceiptBatchSurface: vi.fn(),
}));

describe("useVoidOperationalCashReceiptFromCollection cache (Q07)", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    useMutationMock.mockClear();
  });

  it("invalida tripQueryKeys.all (fábrica, no literal)", () => {
    const mutationConfig = useVoidOperationalCashReceiptFromCollection() as unknown as {
      onSuccess: (
        data: unknown,
        variables: { tripId: string; receiptId: string; reason: string },
        context: unknown,
        mutation: unknown,
      ) => void;
    };

    mutationConfig.onSuccess(
      {},
      { tripId: "trip-1", receiptId: "r-1", reason: "dup" },
      {},
      {},
    );

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.all,
    });
    expect(tripQueryKeys.all).toEqual(["trips"]);
  });
});

describe("useRetryPaymentRep cache (C7)", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  it("invalidates linked invoice detail from cached collection allocations", () => {
    const paymentId = "pay-1";
    const invoiceId = "inv-linked-1";
    queryDataStore.set(
      JSON.stringify(financeQueryKeys.paymentCollectionDetail(paymentId)),
      {
        allocations: [{ ingressInvoiceId: invoiceId, amount: 100 }],
      },
    );

    const mutationConfig = useRetryPaymentRep() as unknown as {
      onSuccess: (
        data: unknown,
        variables: { paymentId: string },
        context: unknown,
        mutation: unknown,
      ) => void;
    };

    mutationConfig.onSuccess({}, { paymentId }, {}, {});

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["invoices", "detail", invoiceId],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["invoices", "list"],
    });
  });
});

describe("useRetryPaymentRep · el PAC no contestó", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  it.each([
    ["REP_STAMP_UNCONFIRMED", true],
    ["REP_PRIOR_PENDING", false],
  ])("%s: refresca = %s, y avisa igual", (code, refreshes) => {
    const onError = vi.fn();
    const config = useRetryPaymentRep({ onError }) as unknown as {
      onError: (...args: unknown[]) => void;
    };
    const error = new ApiError("Mensaje del api", 409, code);
    config.onError(error, { paymentId: "pay-1" }, undefined, {});
    expect(invalidateQueries.mock.calls.length > 0).toBe(refreshes);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("correcciones del complemento: refrescar", () => {
  beforeEach(() => {
    invalidateQueries.mockReset();
    useMutationMock.mockClear();
    queryDataStore.clear();
  });

  // También tras un error: el estado pudo cambiar en el SAT o por el sistema.
  it.each([
    ["reenvío", useResendRepCancellation],
    ["consulta", useCheckRepInSat],
  ])("%s refresca cobro, factura y listas al terminar", (_name, hook) => {
    queryDataStore.set(
      JSON.stringify(financeQueryKeys.paymentCollectionDetail("pay-1")),
      { allocations: [{ ingressInvoiceId: "inv-9", amount: 100 }] },
    );
    const config = hook() as unknown as {
      onSettled: (...args: unknown[]) => void;
    };
    config.onSettled(undefined, new Error("x"), { paymentId: "pay-1" }, undefined, {});
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: financeQueryKeys.all });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["invoices", "detail", "inv-9"],
    });
  });
});
