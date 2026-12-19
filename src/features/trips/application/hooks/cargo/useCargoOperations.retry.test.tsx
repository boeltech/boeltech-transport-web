import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import type { ReactNode } from "react";

import { CargoError, useAddCargo, useUpdateCargo } from "./useCargoOperations";

const addExecute = vi.hoisted(() => vi.fn());
const updateExecute = vi.hoisted(() => vi.fn());

vi.mock("@features/trips/infrastructure", () => ({
  cargoRepository: {},
}));

vi.mock("../../useCases/cargo/CargoUseCases", () => ({
  createGetCargosUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createAddCargoUseCase: vi.fn(() => ({ execute: addExecute })),
  createUpdateCargoUseCase: vi.fn(() => ({ execute: updateExecute })),
  createDeleteCargoUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createAddCargoMovementUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createCompleteCargoMovementUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createReassignCargoMovementStopUseCase: vi.fn(() => ({ execute: vi.fn() })),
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

const addInput = { clientId: "client-1", description: "Cajas" };
const updateInput = {
  cargoId: "cargo-1",
  data: { description: "Cajas 2" },
};

async function mutateAndCatch<TVariables>(
  mutateAsync: (variables: TVariables) => Promise<unknown>,
  variables: TVariables,
): Promise<CargoError> {
  let caught: unknown;
  await act(async () => {
    try {
      await mutateAsync(variables);
    } catch (error) {
      caught = error;
    }
  });
  expect(caught).toBeInstanceOf(CargoError);
  return caught as CargoError;
}

describe("cargo mutations retry with QueryProvider mutation rule", () => {
  const tripId = "trip-cargo-retry";
  let queryClient: QueryClient;

  beforeEach(() => {
    addExecute.mockReset();
    updateExecute.mockReset();
    queryClient = createRetryQueryClient();
  });

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  it("does not retry useAddCargo rejected with statusCode 400 and copies status 400", async () => {
    addExecute.mockResolvedValue({
      success: false,
      error: {
        code: "ADD_CARGO_ERROR",
        message: "Solicitud inválida",
        originalMessage: "Peso inválido",
        statusCode: 400,
      },
    });

    const { result } = renderHook(() => useAddCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, addInput);

    expect(addExecute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(400);
    expect(error.code).toBe("ADD_CARGO_ERROR");
    expect(error.message).toBe("Solicitud inválida");
  });

  it("does not retry useAddCargo rejected with statusCode 409 and copies status 409", async () => {
    addExecute.mockResolvedValue({
      success: false,
      error: {
        code: "TRIP_CHANGED_CONCURRENTLY",
        message: "El viaje cambió",
        statusCode: 409,
      },
    });

    const { result } = renderHook(() => useAddCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, addInput);

    expect(addExecute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(409);
    expect(error.code).toBe("TRIP_CHANGED_CONCURRENTLY");
  });

  it("does not retry useUpdateCargo rejected with statusCode 400 and copies status 400", async () => {
    updateExecute.mockResolvedValue({
      success: false,
      error: {
        code: "UPDATE_CARGO_ERROR",
        message: "Solicitud inválida",
        statusCode: 400,
      },
    });

    const { result } = renderHook(() => useUpdateCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, updateInput);

    expect(updateExecute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(400);
    expect(error.code).toBe("UPDATE_CARGO_ERROR");
  });

  it("does not retry useUpdateCargo rejected with statusCode 409 and copies status 409", async () => {
    updateExecute.mockResolvedValue({
      success: false,
      error: {
        code: "TRIP_CHANGED_CONCURRENTLY",
        message: "El viaje cambió",
        statusCode: 409,
      },
    });

    const { result } = renderHook(() => useUpdateCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, updateInput);

    expect(updateExecute).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(409);
    expect(error.code).toBe("TRIP_CHANGED_CONCURRENTLY");
  });

  it("leaves status unset when useAddCargo fails without statusCode", async () => {
    addExecute.mockResolvedValue({
      success: false,
      error: {
        code: "CLIENT_REQUIRED",
        message: "El cliente es requerido para la carga",
      },
    });

    const { result } = renderHook(() => useAddCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, addInput);

    expect(error).not.toHaveProperty("status");
    expect(error.code).toBe("CLIENT_REQUIRED");
    expect(addExecute).toHaveBeenCalledTimes(2);
  });

  it("does not copy statusCode 0 so a network failure can still retry", async () => {
    updateExecute.mockResolvedValue({
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Sin conexión",
        statusCode: 0,
      },
    });

    const { result } = renderHook(() => useUpdateCargo(tripId), { wrapper });
    const error = await mutateAndCatch(result.current.mutateAsync, updateInput);

    expect(error).not.toHaveProperty("status");
    expect(error.code).toBe("NETWORK_ERROR");
    expect(updateExecute).toHaveBeenCalledTimes(2);
  });
});
