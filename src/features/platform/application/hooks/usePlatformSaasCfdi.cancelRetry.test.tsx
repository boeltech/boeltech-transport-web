import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";
import { useRetryPlatformSaasCfdiCancellation } from "./usePlatformSaasCfdi";

const { retryCancellation } = vi.hoisted(() => ({ retryCancellation: vi.fn() }));

vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: { retryCancellation },
}));

async function failWith(status: number, code: string) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const onError = vi.fn();
  const error = new ApiError("Mensaje del api", status, code);
  retryCancellation.mockRejectedValue(error);
  const { result } = renderHook(() => useRetryPlatformSaasCfdiCancellation({ onError }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  result.current.mutate("c-1");
  await waitFor(() => expect(onError).toHaveBeenCalled());
  expect(onError.mock.calls[0]?.[0]).toBe(error);
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey);
}

describe("useRetryPlatformSaasCfdiCancellation · errores", () => {
  beforeEach(() => vi.clearAllMocks());

  it("422 NOT_APPLICABLE refresca la hoja y las listas, y conserva el error", async () => {
    expect(await failWith(422, "SAAS_CFDI_CANCEL_RETRY_NOT_APPLICABLE")).toEqual([
      platformSaasCfdiQueryKeys.all(),
      ["platform", "ar"],
      ["platform", "today"],
    ]);
  });

  it("503 no refresca: la factura no cambió", async () => {
    expect(await failWith(503, "SAAS_CFDI_SAT_STATUS_UNAVAILABLE")).toEqual([]);
  });
});
