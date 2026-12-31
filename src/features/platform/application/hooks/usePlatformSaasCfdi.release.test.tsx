import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  platformSaasCfdiQueryKeys,
  type PlatformSaasCfdiReleaseInput,
} from "../../domain/saasCfdi";
import { useReleasePlatformSaasCfdi } from "./usePlatformSaasCfdi";

const { release } = vi.hoisted(() => ({ release: vi.fn() }));

vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({ platformSaasCfdiApi: { release } }));

const INPUT: PlatformSaasCfdiReleaseInput = {
  cancelReason: "02",
  cancelAckRef: "acuse.pdf",
  searchResult: "none",
  searchRef: "captura.png",
  searchDate: "2027-01-12",
  confirmations: { noOtherInProgress: true, serviceGiven: true, dataCorrect: true },
};
const ALL = [
  platformSaasCfdiQueryKeys.all(),
  ["platform", "ar"],
  ["platform", "today"],
  ["platform", "accounts"],
];

async function run() {
  // Con los reintentos por defecto: la liberación no debe usarlos.
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const { result } = renderHook(() => useReleasePlatformSaasCfdi(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await result.current.mutateAsync({ cfdiId: "c-1", input: INPUT }).catch(() => undefined);
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey);
}

describe("useReleasePlatformSaasCfdi", () => {
  beforeEach(() => vi.clearAllMocks());

  it("al liberar refresca factura, Cobranza, «Hoy» y cuenta", async () => {
    release.mockResolvedValue(undefined);
    expect(await run()).toEqual(ALL);
    expect(release).toHaveBeenCalledExactlyOnceWith("c-1", INPUT);
  });

  it.each([
    ["SAAS_CFDI_ALREADY_RELEASED", 409, ALL],
    ["SAAS_CFDI_RELEASE_DAY_CHANGED", 409, ALL],
    ["SAAS_CFDI_ACCOUNT_NOT_ENABLED", 422, []],
    ["INTERNAL_ERROR", 500, []],
  ])("%s (%i): refresca solo con un 409 y no reintenta", async (code, status, keys) => {
    release.mockRejectedValue(new ApiError("Mensaje del api", status, code));
    expect(await run()).toEqual(keys);
    expect(release).toHaveBeenCalledTimes(1);
  });
});
