import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import {
  armDispatchRefreshOnReturn,
  DISPATCH_REFRESH_ARM_WINDOW_MS,
  useRefreshDispatchOnReturn,
} from "./useRefreshDispatchOnReturn";

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

function setup() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const spy = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useRefreshDispatchOnReturn(), { wrapper });
  return { qc, spy, ...hook };
}

function dispatchCalls(spy: ReturnType<typeof vi.spyOn>) {
  return spy.mock.calls.filter(
    ([filters]: unknown[]) =>
      JSON.stringify((filters as { queryKey?: unknown }).queryKey) ===
      JSON.stringify(invoiceQueryKeys.dispatchDocuments()),
  );
}

describe("useRefreshDispatchOnReturn (P10 · criterio 16)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    setVisibility("visible");
  });

  it("sin armar, volver a la pestaña no invalida", () => {
    const { spy, unmount } = setup();
    setVisibility("hidden");
    setVisibility("visible");
    expect(spy).not.toHaveBeenCalled();
    unmount();
  });

  it("al armar marca viejo (refetchType none) y cada vuelta invalida activas", () => {
    const { spy, unmount } = setup();
    armDispatchRefreshOnReturn();
    expect(dispatchCalls(spy)).toEqual([
      [
        expect.objectContaining({
          queryKey: invoiceQueryKeys.dispatchDocuments(),
          refetchType: "none",
        }),
      ],
    ]);

    spy.mockClear();
    setVisibility("hidden");
    setVisibility("visible");
    expect(dispatchCalls(spy)).toEqual([
      [expect.objectContaining({ refetchType: "active" })],
    ]);

    // Volver antes de guardar no consume el armado: la segunda vuelta también.
    spy.mockClear();
    setVisibility("hidden");
    setVisibility("visible");
    expect(dispatchCalls(spy)).toHaveLength(1);
    unmount();
  });

  it("invalida destinatarios de factura y REP, no el detalle de la factura", () => {
    const { qc, spy, unmount } = setup();
    armDispatchRefreshOnReturn();
    const predicateCall = spy.mock.calls.find(
      ([filters]) => typeof (filters as { predicate?: unknown }).predicate === "function",
    );
    const predicate = (predicateCall![0] as {
      predicate: (q: { queryKey: readonly unknown[] }) => boolean;
    }).predicate;
    expect(predicate({ queryKey: invoiceQueryKeys.sendRecipients("i1") })).toBe(true);
    expect(
      predicate({ queryKey: invoiceQueryKeys.paymentSendRecipients("p1") }),
    ).toBe(true);
    expect(predicate({ queryKey: invoiceQueryKeys.detail("i1") })).toBe(false);
    expect(predicate({ queryKey: ["clients", "detail", "x"] })).toBe(false);
    expect(qc).toBeDefined();
    unmount();
  });

  it("vence a los 30 min", () => {
    const { spy, unmount } = setup();
    armDispatchRefreshOnReturn();
    spy.mockClear();
    vi.setSystemTime(Date.now() + DISPATCH_REFRESH_ARM_WINDOW_MS + 1);
    setVisibility("visible");
    expect(spy).not.toHaveBeenCalled();
    unmount();
  });

  it("al desmontar se desarma", () => {
    const first = setup();
    armDispatchRefreshOnReturn();
    first.unmount();

    const second = setup();
    setVisibility("visible");
    expect(second.spy).not.toHaveBeenCalled();
    second.unmount();
  });
});
