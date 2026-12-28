import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PlatformFiscalReceiverInput } from "../../domain/saasCfdi";
import { usePlatformAccount } from "./usePlatformAccounts";
import { usePutPlatformFiscalReceiver } from "./usePlatformSaasCfdi";

const { getAccount, putFiscalReceiver } = vi.hoisted(() => ({
  getAccount: vi.fn(),
  putFiscalReceiver: vi.fn(),
}));

vi.mock("../../infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: { getAccount },
}));
vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: { putFiscalReceiver },
}));

const receiver = (missing: string[]) => ({
  fiscalReceiver: { complete: missing.length === 0, missing },
});

function renderAccount(product?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderHook(
    () => ({
      account: usePlatformAccount("acc-1", product),
      save: usePutPlatformFiscalReceiver(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}

describe("usePutPlatformFiscalReceiver", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["con un producto elegido", "tlamx", []],
    ["con todos los productos", undefined, []],
    ["si aún falta un dato", "tlamx", ["correo"]],
  ])("refresca la ficha abierta %s (HS-37)", async (_case, product, missingAfter) => {
    getAccount.mockResolvedValueOnce(receiver(["régimen", "correo"]));
    getAccount.mockResolvedValue(receiver(missingAfter));
    putFiscalReceiver.mockResolvedValue({});

    const { result } = renderAccount(product);
    await waitFor(() =>
      expect(result.current.account.data?.fiscalReceiver?.missing).toEqual(["régimen", "correo"]),
    );

    await act(async () => {
      await result.current.save.mutateAsync({
        accountId: "acc-1",
        input: {} as PlatformFiscalReceiverInput,
      });
    });

    await waitFor(() =>
      expect(result.current.account.data?.fiscalReceiver).toEqual({
        complete: missingAfter.length === 0,
        missing: missingAfter,
      }),
    );
    expect(getAccount).toHaveBeenLastCalledWith("acc-1", product);
  });
});
