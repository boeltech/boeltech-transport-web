import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import type { ReactNode } from "react";

import { useUpdateTrip } from "./useUpdateTrip";

const execute = vi.hoisted(() => vi.fn());

vi.mock("@features/trips/application", () => ({
  createUpdateTripUseCase: () => ({ execute }),
}));

vi.mock("@features/trips/infrastructure", () => ({
  tripRepository: {},
}));

vi.mock("./invalidateAfterTripChange", () => ({
  invalidateAfterTripChange: vi.fn(),
  tripChangeSnapshotFromTrip: vi.fn(),
}));

/** Misma regla que QueryProvider.tsx:59-64. Estado definido → no reintenta. */
function queryProviderMutationRetry(
  failureCount: number,
  error: unknown,
): boolean {
  const mutationError = error as {
    response?: { status?: number };
    status?: number;
  };
  const status = mutationError.response?.status ?? mutationError.status;
  if (status !== undefined) return false;
  return failureCount < 1;
}

function createRetryQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: {
        retry: queryProviderMutationRetry,
        retryDelay: 0,
      },
    },
  });
}

async function mutateAndCatch(
  mutateAsync: (variables: {
    id: string;
    data: { notes: string };
  }) => Promise<unknown>,
): Promise<Error & { code?: string; status?: number; details?: unknown; originalMessage?: string }> {
  let caught: unknown;
  await act(async () => {
    try {
      await mutateAsync({ id: "trip-1", data: { notes: "x" } });
    } catch (error) {
      caught = error;
    }
  });
  expect(caught).toBeInstanceOf(Error);
  return caught as Error & {
    code?: string;
    status?: number;
    details?: unknown;
    originalMessage?: string;
  };
}

describe("useUpdateTrip retry with QueryProvider mutation rule", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    execute.mockReset();
    queryClient = createRetryQueryClient();
  });

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  it("does not retry a PUT rejected with statusCode 400 and copies status 400", async () => {
    execute.mockResolvedValue({
      success: false,
      error: {
        code: "UPDATE_TRIP_ERROR",
        message: "Solicitud inválida",
        originalMessage: "RFC inválido",
        details: { field: "rfc" },
        statusCode: 400,
      },
    });

    const { result } = renderHook(() => useUpdateTrip(), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(400);
    expect(error.code).toBe("UPDATE_TRIP_ERROR");
    expect(error.message).toBe("Solicitud inválida");
    expect(error.originalMessage).toBe("RFC inválido");
    expect(error.details).toEqual({ field: "rfc" });
  });

  it("does not retry a PUT rejected with statusCode 409 and copies status 409", async () => {
    execute.mockResolvedValue({
      success: false,
      error: {
        code: "TRIP_CHANGED_CONCURRENTLY",
        message: "El viaje cambió",
        statusCode: 409,
      },
    });

    const { result } = renderHook(() => useUpdateTrip(), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(409);
    expect(error.code).toBe("TRIP_CHANGED_CONCURRENTLY");
  });

  it("leaves status unset when the use case failure has no statusCode", async () => {
    execute.mockResolvedValue({
      success: false,
      error: {
        code: "CANNOT_EDIT_TRIP",
        message: "Solo se pueden editar viajes en Reserva o Programados",
      },
    });

    const { result } = renderHook(() => useUpdateTrip(), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync);

    expect(error).not.toHaveProperty("status");
    expect(error.code).toBe("CANNOT_EDIT_TRIP");
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("does not copy statusCode 0 so a network failure can still retry", async () => {
    execute.mockResolvedValue({
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Sin conexión",
        statusCode: 0,
      },
    });

    const { result } = renderHook(() => useUpdateTrip(), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync);

    expect(error).not.toHaveProperty("status");
    expect(error.code).toBe("NETWORK_ERROR");
    expect(execute).toHaveBeenCalledTimes(2);
  });
});
