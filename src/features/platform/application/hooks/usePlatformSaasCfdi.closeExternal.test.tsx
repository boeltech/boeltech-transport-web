import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { platformQueryKeys } from "../../domain/entities";
import { externalComplementQueryKeys } from "../../domain/externalComplements";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";
import { useClosePlatformSaasCfdiExternally } from "./usePlatformSaasCfdi";

const { closeExternal } = vi.hoisted(() => ({ closeExternal: vi.fn() }));

vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: { closeExternal },
}));

const INPUT = {
  externalUuid: "3F2504E0",
  reason: "RFC equivocado",
  issuedOn: "2026-11-12",
  confirmedIssuerRfc: "EEM000000XX2",
  filesRef: "Facturas 2026",
  paymentMethod: "PUE",
  paymentForm: "03",
} as const;
const ALL = [
  platformQueryKeys.ar(),
  ["platform", "today"],
  ["platform", "accounts"],
  platformQueryKeys.tenants(),
  platformSaasCfdiQueryKeys.all(),
  externalComplementQueryKeys.all(),
];

async function run() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const { result } = renderHook(() => useClosePlatformSaasCfdiExternally(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await result.current.mutateAsync({ cfdiId: "c-1", input: INPUT }).catch(() => undefined);
  return invalidate.mock.calls.map(([filters]) => filters?.queryKey);
}

describe("useClosePlatformSaasCfdiExternally", () => {
  beforeEach(() => vi.clearAllMocks());

  it("al cerrar refresca factura, Cobranza, «Hoy», cuenta y complementos", async () => {
    closeExternal.mockResolvedValue({ creditNotesDiscarded: 0 });
    expect(await run()).toEqual(ALL);
    expect(closeExternal).toHaveBeenCalledWith("c-1", INPUT);
  });

  it.each([
    ["SAAS_CFDI_ALREADY_CLOSED", 409, ALL],
    ["SAAS_CFDI_NOT_HELD_SUBSTITUTE", 409, ALL],
    ["SAAS_CFDI_EXTERNAL_UUID_IN_USE", 409, []],
    ["INTERNAL_ERROR", 500, []],
  ])("%s: refresca solo si la factura cambió", async (code, status, keys) => {
    closeExternal.mockRejectedValue(new ApiError("Mensaje del api", status, code));
    expect(await run()).toEqual(keys);
  });
});
