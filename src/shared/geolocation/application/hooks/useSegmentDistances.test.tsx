import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  MatrixSegmentInput,
  SegmentDistanceResult,
} from "@shared/geolocation/contracts/geoPorts";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("../segmentDistanceLookup", async (original) => ({
  ...(await original<typeof import("../segmentDistanceLookup")>()),
  lookupSegmentDistances: lookup,
}));

import { segmentPairKey } from "../segmentDistanceLookup";
import { useSegmentDistances } from "./useSegmentDistances";

const segment = (latitude: number): MatrixSegmentInput => ({
  origin: { latitude: 20.58, longitude: -100.38 },
  destination: { latitude, longitude: -101.68 },
});
const A = segment(21.12);
const B = segment(21.5);
const km = (distanceKm: number) => ({ distanceKm }) as SegmentDistanceResult;

/** Respuestas que se sueltan a mano, en el orden que pida la prueba. */
const waiting = new Map<string, (value: number) => void>();

beforeEach(() => {
  waiting.clear();
  lookup.mockReset().mockImplementation(
    ([only]: MatrixSegmentInput[]) =>
      new Promise((resolve) => {
        const key = segmentPairKey(only!);
        waiting.set(key, (value) => resolve(new Map([[key, km(value)]])));
      }),
  );
});

describe("useSegmentDistances", () => {
  it("una respuesta del lugar anterior no se usa para el nuevo", async () => {
    const { result, rerender } = renderHook(
      ({ current }) => useSegmentDistances([current]),
      { initialProps: { current: A } },
    );
    await waitFor(() => expect(waiting.has(segmentPairKey(A))).toBe(true));
    rerender({ current: B });
    await waitFor(() => expect(waiting.has(segmentPairKey(B))).toBe(true));

    await act(async () => waiting.get(segmentPairKey(A))!(100));
    expect(result.current.isCalculating).toBe(true);
    expect(result.current.results.get(segmentPairKey(B))).toBeUndefined();

    await act(async () => waiting.get(segmentPairKey(B))!(200));
    expect(result.current.isCalculating).toBe(false);
    expect(result.current.results.get(segmentPairKey(B))?.distanceKm).toBe(200);
  });

  it("guardar después de ver el resultado no consulta de nuevo", async () => {
    const { result } = renderHook(() => useSegmentDistances([A]));
    await waitFor(() => expect(waiting.size).toBe(1));
    await act(async () => waiting.get(segmentPairKey(A))!(100));

    const resolved = await act(() => result.current.resolve([A]));
    expect(resolved.get(segmentPairKey(A))?.distanceKm).toBe(100);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("sin tramos nuevos no consulta", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSegmentDistances([]));
    vi.advanceTimersByTime(1_000);
    vi.useRealTimers();
    expect(result.current.isCalculating).toBe(false);
    expect(lookup).not.toHaveBeenCalled();
  });
});
