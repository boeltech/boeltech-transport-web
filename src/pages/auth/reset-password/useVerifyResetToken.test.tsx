import { expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@shared/api", () => ({
  apiClient: { get: (...args: unknown[]) => get(...args) },
}));

import { useVerifyResetToken } from "./useVerifyResetToken";

it("al reintentar conserva la pantalla de falla y distingue la segunda", async () => {
  get.mockRejectedValue(new Error("red"));
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 1 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useVerifyResetToken("abc"), { wrapper });
  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.retryFailed).toBe(false);

  let fail = (_: Error) => {};
  get.mockReturnValue(new Promise((_, reject) => (fail = reject)));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.isRetrying).toBe(true));
  expect(result.current).toMatchObject({ isError: true, isLoading: false });
  fail(new Error("red"));
  await waitFor(() => expect(result.current.retryFailed).toBe(true));

  get.mockResolvedValue({ data: { valid: true } });
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.result).toEqual({ valid: true }));
  expect(result.current.isError).toBe(false);
});
