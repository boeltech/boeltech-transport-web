import { describe, expect, it, vi } from "vitest";
import type { QueryClient } from "@tanstack/react-query";

import { clientQueryKeys } from "@features/clients/domain";
import { financeQueryKeys } from "@features/finance/domain";
import {
  invalidateOperationalReceiptBatchSurface,
  useCreateOperationalReceiptBatch,
} from "./useOperationalReceiptBatch";

const hookInvalidateQueries = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useMutation: (config: unknown) => config,
  useQueryClient: () => ({ invalidateQueries: hookInvalidateQueries }),
}));

describe("invalidateOperationalReceiptBatchSurface (ola5 C4)", () => {
  it("invalidates client detail when clientId is known", async () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    const queryClient = { invalidateQueries } as unknown as QueryClient;

    await invalidateOperationalReceiptBatchSurface(queryClient, {
      clientId: "client-orb-1",
      tripIds: [],
    });

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: clientQueryKeys.detail("client-orb-1"),
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: financeQueryKeys.operationalReceiptBatchesRoot(),
    });
  });

  it("invalidates client details prefix when clientId is missing", async () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    const queryClient = { invalidateQueries } as unknown as QueryClient;

    await invalidateOperationalReceiptBatchSurface(queryClient, {
      tripIds: [],
    });

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: clientQueryKeys.details(),
    });
  });
});

describe("useCreateOperationalReceiptBatch", () => {
  it("avisa del cobro sin esperar la recarga: en esa espera puede entrar otra cuenta", async () => {
    hookInvalidateQueries.mockReturnValue(new Promise(() => {}));
    const onSuccess = vi.fn();
    const mutation = useCreateOperationalReceiptBatch("client-orb-1", {
      onSuccess,
    }) as unknown as {
      onSuccess: (
        batch: unknown,
        variables: unknown,
        onMutateResult: unknown,
        context: unknown,
      ) => Promise<void>;
    };

    void mutation.onSuccess({ receipts: [{ tripId: "trip-1" }] }, {}, {}, {});
    await Promise.resolve();

    expect(hookInvalidateQueries).toHaveBeenCalledWith({
      queryKey: financeQueryKeys.operationalReceiptBatchesRoot(),
    });
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
