import { describe, expect, it, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

import type { Trip, TripChangePolicy } from "@features/trips/domain";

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

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({}),
}));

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
): TripChangePolicy {
  return {
    invoice: {
      id: "inv-1",
      folio: "F-1",
      state: invoiceState,
      stampingState: null,
    },
    types: {
      schedule: {
        mode: "operational",
        outcome: "allowed",
        requiresReason,
        reasonCode: null,
        action: null,
      },
    },
  };
}

describe("useTripChange", () => {
  it("sin changePolicy ejecuta directo sin preview ni motivo", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useTripChange(baseTrip()));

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
  });

  it("con motor y Reserva sin factura guarda directo con expectedUpdatedAt", async () => {
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
    const execute = vi.fn().mockResolvedValue(undefined);
    const trip = baseTrip({ changePolicy: policy("none") });
    const { result } = renderHook(() => useTripChange(trip));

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
    const { result } = renderHook(() => useTripChange(trip));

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
    const { result } = renderHook(() => useTripChange(trip));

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
});
