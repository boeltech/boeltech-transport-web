import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CartaPorteReadiness } from "@features/invoicing/domain";

import { useDraftCartaPorteCheck } from "./useDraftCartaPorteCheck";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: { getCartaPorteReadiness: mocks.get },
}));

const incomplete = { applies: true, ready: false, issues: [] } as unknown as CartaPorteReadiness;
const ready = { ...incomplete, ready: true };
const hang = () => new Promise<CartaPorteReadiness>(() => {});

let client: QueryClient;

const visit = () =>
  renderHook(() => useDraftCartaPorteCheck({ invoiceId: "inv-1", enabled: true }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Primera visita con respuesta; el usuario sale a corregir el dato. */
async function visitAndLeave(response: CartaPorteReadiness) {
  mocks.get.mockResolvedValueOnce(response);
  const first = visit();
  await wait(10);
  expect(first.result.current).toEqual({ readiness: response, check: null });
  first.unmount();
  await wait(1000);
}

describe("useDraftCartaPorteCheck (QC-1)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.get.mockReset();
    // Los mismos reintentos que la aplicación.
    client = new QueryClient({ defaultOptions: { queries: { retry: 3 } } });
  });

  afterEach(() => {
    client.clear();
    vi.useRealTimers();
  });

  it("falla al regresar: el resultado anterior ya no manda", async () => {
    await visitAndLeave(incomplete);
    mocks.get.mockRejectedValue(new Error("500"));
    const { result } = visit();
    expect(result.current).toEqual({ readiness: null, check: "checking" });
    await wait(9000);
    expect(result.current).toEqual({ readiness: null, check: "failed" });
  });

  it("consulta colgada: se libera a los 10 segundos, también al regresar", async () => {
    mocks.get.mockImplementation(hang);
    const first = visit();
    await wait(9900);
    expect(first.result.current.check).toBe("checking");
    await wait(200);
    expect(first.result.current).toEqual({ readiness: null, check: "failed" });
    first.unmount();

    client.clear();
    mocks.get.mockReset();
    await visitAndLeave(incomplete);
    mocks.get.mockImplementation(hang);
    const second = visit();
    expect(second.result.current.check).toBe("checking");
    await wait(10_100);
    expect(second.result.current).toEqual({ readiness: null, check: "failed" });
  });

  it("intentos lentos que fallan: el límite cuenta los reintentos", async () => {
    mocks.get.mockImplementation(
      () => new Promise((_resolve, reject) => setTimeout(() => reject(new Error("timeout")), 6000)),
    );
    const { result } = visit();
    await wait(10_100);
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(result.current.check).toBe("failed");
  });

  it.each([
    ["incompleta", incomplete],
    ["lista", ready],
  ])("respuesta tardía %s: manda la respuesta", async (_name, response) => {
    mocks.get.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(response), 15_000)),
    );
    const { result } = visit();
    await wait(11_000);
    expect(result.current.check).toBe("failed");
    await wait(5000);
    expect(result.current).toEqual({ readiness: response, check: null });
  });

  it("incompleta válida al regresar: sigue bloqueando", async () => {
    await visitAndLeave(incomplete);
    mocks.get.mockResolvedValue(incomplete);
    const { result } = visit();
    await wait(10);
    expect(result.current).toEqual({ readiness: incomplete, check: null });
    await wait(20_000);
    expect(result.current).toEqual({ readiness: incomplete, check: null });
  });

  it("lista: al revisar otra vez no se bloquea ni un momento", async () => {
    await visitAndLeave(ready);
    mocks.get.mockImplementation(hang);
    const { result } = visit();
    expect(result.current).toEqual({ readiness: ready, check: null });
  });

  it("después de una falla, un nuevo intento no vuelve a bloquear", async () => {
    mocks.get.mockRejectedValue(new Error("500"));
    const { result, unmount } = visit();
    await wait(9000);
    expect(result.current.check).toBe("failed");
    unmount();
    mocks.get.mockImplementation(hang);
    expect(visit().result.current.check).toBe("failed");
  });
});
