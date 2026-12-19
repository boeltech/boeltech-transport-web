import { beforeEach, describe, expect, it, vi } from "vitest";
import { tripQueryKeys } from "@features/trips/domain";
import type { ConsultPacResult, Invoice } from "@features/invoicing/domain";
import { invoiceQueryKeys } from "./useInvoices";
import { useConsultPac } from "./useInvoicePacSat";

const invalidateQueries = vi.fn().mockResolvedValue(undefined);
const setQueryData = vi.fn();
const getQueryData = vi.fn();
const onSuccessSpy = vi.fn();
const onErrorSpy = vi.fn();
const useMutationMock = vi.fn((config: unknown) => config);

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: (config: unknown) => useMutationMock(config),
  useQueryClient: () => ({
    invalidateQueries,
    setQueryData,
    removeQueries: vi.fn(),
    refetchQueries: vi.fn().mockResolvedValue(undefined),
    getQueryData,
    getQueriesData: () => [],
  }),
}));

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: {
    consultPac: vi.fn(),
    consultSatStatus: vi.fn(),
  },
}));

type ConsultConfig = {
  onSuccess: (
    data: ConsultPacResult,
    variables: string,
    context: unknown,
    mutation: unknown,
  ) => Promise<void>;
  onError: (
    error: Error,
    variables: string,
    context: unknown,
    mutation: unknown,
  ) => Promise<void>;
};

function result(trips: Array<{ tripId: string }>): ConsultPacResult {
  return {
    invoice: { id: "inv-1", trips } as unknown as Invoice,
    recovered: true,
    pacMessage: null,
    outcome: "stamped",
    canRetryStamp: false,
    retryAfterSeconds: null,
  };
}

function invalidatedKeys(): string[] {
  return invalidateQueries.mock.calls.map((call) =>
    JSON.stringify((call[0] as { queryKey: unknown }).queryKey),
  );
}

describe("useConsultPac — invalidación (M2-0)", () => {
  beforeEach(() => {
    invalidateQueries.mockClear();
    setQueryData.mockClear();
    getQueryData.mockReset();
    onSuccessSpy.mockClear();
    onErrorSpy.mockClear();
    useMutationMock.mockClear();
  });

  it("invalida detalle, listas, documentos de envío y los viajes ligados", async () => {
    const config = useConsultPac({
      onSuccess: onSuccessSpy,
    }) as unknown as ConsultConfig;
    const data = result([{ tripId: "trip-1" }, { tripId: "trip-2" }]);

    await config.onSuccess(data, "inv-1", {}, {});

    const keys = invalidatedKeys();
    expect(setQueryData).toHaveBeenCalledWith(
      invoiceQueryKeys.detail("inv-1"),
      data.invoice,
    );
    expect(keys).toContain(JSON.stringify(invoiceQueryKeys.lists()));
    expect(keys).toContain(JSON.stringify(invoiceQueryKeys.dispatchDocuments()));
    expect(keys).toContain(JSON.stringify(tripQueryKeys.lists()));
    expect(keys).toContain(JSON.stringify(tripQueryKeys.detail("trip-1")));
    expect(keys).toContain(JSON.stringify(tripQueryKeys.detail("trip-2")));
    expect(onSuccessSpy).toHaveBeenCalledTimes(1);
  });

  it("sin viajes ligados conocidos invalida todo trips", async () => {
    const config = useConsultPac() as unknown as ConsultConfig;

    await config.onSuccess(result([]), "inv-1", {}, {});

    expect(invalidatedKeys()).toContain(JSON.stringify(tripQueryKeys.all));
  });

  it("m25: si la consulta falla, invalida la sustituta, la original y el viaje", async () => {
    getQueryData.mockReturnValue({
      id: "inv-sub",
      parentInvoiceId: "inv-orig",
      trips: [{ tripId: "trip-1" }],
    });
    const config = useConsultPac({
      onError: onErrorSpy,
    }) as unknown as ConsultConfig;

    await config.onError(new Error("cancel failed"), "inv-sub", {}, {});

    const keys = invalidatedKeys();
    expect(keys).toContain(JSON.stringify(invoiceQueryKeys.detail("inv-sub")));
    expect(keys).toContain(JSON.stringify(invoiceQueryKeys.detail("inv-orig")));
    expect(keys).toContain(JSON.stringify(tripQueryKeys.detail("trip-1")));
    expect(onErrorSpy).toHaveBeenCalledTimes(1);
  });
});
