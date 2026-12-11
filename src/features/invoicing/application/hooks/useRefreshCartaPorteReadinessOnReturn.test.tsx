import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  armCartaPorteReadinessRefreshOnReturn,
  isCartaPorteReadinessRefreshArmed,
  useRefreshCartaPorteReadinessOnReturn,
} from "./useRefreshCartaPorteReadinessOnReturn";

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

describe("useRefreshCartaPorteReadinessOnReturn (A1-F1)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("arma ventana de refresco y remount invalida queries activas", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidate = vi.spyOn(client, "invalidateQueries");

    armCartaPorteReadinessRefreshOnReturn();
    expect(isCartaPorteReadinessRefreshArmed()).toBe(true);

    renderHook(() => useRefreshCartaPorteReadinessOnReturn(), {
      wrapper: wrapperFor(client),
    });

    expect(invalidate).toHaveBeenCalled();
  });
});
