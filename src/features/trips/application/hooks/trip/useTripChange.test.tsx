import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import type { ReactNode } from "react";

import {
  tripChangeBlockedCopy,
  tripQueryKeys,
  type Trip,
  type TripChangePolicy,
} from "@features/trips/domain";
import { mockToast } from "@/test/mocks/toast";

const previewTripChange = vi.fn();

vi.mock("@features/trips/infrastructure/api/tripsApi", () => ({
  tripsApi: {
    previewTripChange: (...args: unknown[]) => previewTripChange(...args),
  },
}));

vi.mock("./invalidateAfterTripChange", () => ({
  invalidateAfterTripChange: vi.fn(),
  tripChangeSnapshotFromTrip: vi.fn(),
}));

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock(),
);

import { useTripChange } from "./useTripChange";

function baseTrip(overrides?: Partial<Trip>): Trip {
  return {
    id: "trip-1",
    status: "scheduled",
    updatedAt: new Date("2026-03-01T12:00:00.000Z"),
    costs: { baseRate: 1000 },
    invoicing: { invoiceStatus: null },
    ...overrides,
  } as Trip;
}

function policy(
  invoiceState: string,
  requiresReason = false,
  scheduleOutcome: "allowed" | "blocked" = "allowed",
  stampingState: "in_progress" | "unresponsive" | null = null,
): TripChangePolicy {
  return {
    invoice: {
      id: "inv-1",
      folio: "F-1",
      state: invoiceState,
      stampingState,
    },
    types: {
      schedule: {
        mode: "operational",
        outcome: scheduleOutcome,
        requiresReason,
        reasonCode: scheduleOutcome === "blocked" ? "INVOICE_STAMPING" : null,
        action: null,
        stampingState,
      },
      route_type: {
        mode: "operational",
        outcome: "allowed",
        requiresReason: true,
        reasonCode: null,
        action: null,
      },
    },
  };
}

describe("useTripChange", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue(undefined);
  });

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  it("sin changePolicy ejecuta directo sin preview ni motivo", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTripChange(baseTrip()), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
      expect(ok).toBe(true);
    });

    expect(previewTripChange).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledWith({});
    expect(result.current.dialog.open).toBe(false);
    expect(mockToast.toast).not.toHaveBeenCalled();
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled();
  });

  it("con motor y Reserva sin factura guarda directo con expectedUpdatedAt", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
    const execute = vi.fn().mockResolvedValue(undefined);
    const trip = baseTrip({ changePolicy: policy("none") });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
      expect(ok).toBe(true);
    });

    expect(execute).toHaveBeenCalledWith({
      expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
    });
    expect(result.current.dialog.open).toBe(false);
  });

  it("abre diálogo cuando hay factura timbrada y efecto no es none", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "fiscal_attention" }],
    });
    const execute = vi.fn();
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped", true),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "route",
        changeType: "route_replan",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [{ label: "Ruta", before: "A", after: "B" }],
        execute,
      });
      expect(ok).toBe(false);
    });

    expect(result.current.dialog.open).toBe(true);
    expect(result.current.dialog.requiresReason).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it("forceDialog abre confirmación aunque Reserva sin factura no lo pediría", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
    const execute = vi.fn();
    const trip = baseTrip({ changePolicy: policy("none") });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "cargo",
        changeType: "cargo",
        op: "delete",
        cargoId: "cargo-1",
        forceDialog: true,
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [{ label: "Carga", before: "Caja", after: "—" }],
        execute,
      });
      expect(ok).toBe(false);
    });

    expect(result.current.dialog.open).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it("F-2: preview blocked INVOICE_STAMPING no ejecuta, avisa y recarga el detalle", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "blocked",
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      effects: [],
      stampingState: "in_progress",
    });
    const execute = vi.fn();
    const onBlocked = vi.fn();
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped"),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
        onBlocked,
      });
      expect(ok).toBe(false);
    });

    expect(execute).not.toHaveBeenCalled();
    expect(result.current.dialog.open).toBe(false);
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.inProgress,
      }),
    );
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail("trip-1"),
    });
    expect(onBlocked).toHaveBeenCalled();
  });

  it("F-2: política local blocked no pide preview ni execute; sí aviso y recarga", async () => {
    const execute = vi.fn();
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamping", false, "blocked", "in_progress"),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
      expect(ok).toBe(false);
    });

    expect(previewTripChange).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.inProgress,
      }),
    );
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail("trip-1"),
    });
  });

  it("F-2: confirm 409 TRIP_CHANGE_BLOCKED cierra el diálogo, avisa y no relanza", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "fiscal_attention" }],
    });
    const execute = vi.fn().mockRejectedValue(
      Object.assign(
        new Error("Este cambio no se puede aplicar al viaje en su estado actual"),
        {
          code: "TRIP_CHANGE_BLOCKED",
          details: {
            reason_code: "INVOICE_STAMPING",
            stamping_state: "in_progress",
          },
        },
      ),
    );
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped", true),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [{ label: "Salida", before: "A", after: "B" }],
        execute,
      });
    });
    expect(result.current.dialog.open).toBe(true);

    act(() => {
      result.current.setReason("ajuste de horario");
    });

    await act(async () => {
      await expect(result.current.confirm()).resolves.toBe(false);
    });

    expect(result.current.dialog.open).toBe(false);
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.inProgress,
      }),
    );
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Este cambio no se puede aplicar al viaje en su estado actual",
      }),
    );
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: tripQueryKeys.detail("trip-1"),
    });
  });

  it("F-2: confirm 409 colgado usa el texto operativo de factura sin confirmar", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "fiscal_attention" }],
    });
    const execute = vi.fn().mockRejectedValue(
      Object.assign(new Error("blocked"), {
        code: "TRIP_CHANGE_BLOCKED",
        details: {
          reason_code: "INVOICE_STAMPING",
          stamping_state: "unresponsive",
        },
      }),
    );
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped", true),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
    });
    act(() => {
      result.current.setReason("ajuste de horario");
    });

    await act(async () => {
      await expect(result.current.confirm()).resolves.toBe(false);
    });

    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.unresponsiveOps,
      }),
    );
  });

  it("F-2: TRIP_CHANGED_CONCURRENTLY en confirm se relanza", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "fiscal_attention" }],
    });
    const concurrent = Object.assign(new Error("concurrent"), {
      code: "TRIP_CHANGED_CONCURRENTLY",
    });
    const execute = vi.fn().mockRejectedValue(concurrent);
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped", true),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      await result.current.run({
        kind: "schedule",
        changeType: "schedule",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
    });
    act(() => {
      result.current.setReason("ajuste de horario");
    });

    await act(async () => {
      await expect(result.current.confirm()).rejects.toBe(concurrent);
    });

    expect(result.current.dialog.open).toBe(true);
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        title: tripChangeBlockedCopy.inProgress,
      }),
    );
  });

  it("M-26: tras 409 concurrente el segundo confirm manda el updatedAt releído", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "fiscal_attention" }],
    });
    const concurrent = Object.assign(new Error("concurrent"), {
      code: "TRIP_CHANGED_CONCURRENTLY",
    });
    const execute = vi
      .fn()
      .mockRejectedValueOnce(concurrent)
      .mockResolvedValueOnce(undefined);
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamped", true),
    });
    queryClient.setQueryData(tripQueryKeys.detail("trip-1"), trip);
    vi.spyOn(queryClient, "refetchQueries").mockImplementation(async () => {
      queryClient.setQueryData(tripQueryKeys.detail("trip-1"), {
        ...trip,
        updatedAt: new Date("2026-03-01T12:05:00.000Z"),
      });
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      await result.current.run({
        kind: "cargo",
        changeType: "cargo",
        op: "append",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [],
        execute,
      });
    });
    act(() => {
      result.current.setReason("carga extra en ruta");
    });

    await act(async () => {
      await expect(result.current.confirm()).rejects.toBe(concurrent);
    });

    expect(result.current.dialog.open).toBe(true);

    await act(async () => {
      await expect(result.current.confirm()).resolves.toBe(true);
    });

    expect(execute).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
      }),
    );
    expect(execute).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        expectedUpdatedAt: "2026-03-01T12:05:00.000Z",
      }),
    );
  });

  it("F-2: route_type sigue allowed durante timbrado y no muestra el aviso", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    const execute = vi.fn();
    const trip = baseTrip({
      status: "in_progress",
      changePolicy: policy("stamping", false, "blocked", "in_progress"),
    });
    const { result } = renderHook(() => useTripChange(trip), { wrapper });

    await act(async () => {
      const ok = await result.current.run({
        kind: "route_type",
        changeType: "route_type",
        expectedUpdatedAt: "2026-03-01T12:00:00.000Z",
        diffs: [{ label: "Clase", before: "local", after: "foranea" }],
        execute,
      });
      expect(ok).toBe(false);
    });

    expect(previewTripChange).toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.dialog.open).toBe(true);
    expect(mockToast.toast).not.toHaveBeenCalled();
  });
});
