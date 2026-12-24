import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { createTestWrapper } from "@/test/renderWithProviders";
import { usePayRunOpenAdvances } from "./usePayRuns";

const mockListAdvances = vi.fn();

vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: { listAdvances: (params: unknown) => mockListAdvances(params) },
}));

interface ListParams {
  status: string;
  page: number;
  pageSize: number;
}

/** Lista paginada del API; `drop` simula filas perdidas por empates de orden. */
function pagedList(count: number, drop = 0) {
  return async ({ status, page, pageSize }: ListParams) => ({
    data: Array.from({ length: count - drop }, (_, i) => ({ id: `${status}-${i}` })).slice(
      (page - 1) * pageSize,
      page * pageSize,
    ),
    pagination: { page, limit: pageSize, total: count, totalPages: Math.ceil(count / pageSize) },
  });
}

describe("usePayRunOpenAdvances · T4", () => {
  beforeEach(() => vi.clearAllMocks());

  it("con 101 anticipos por estado los trae todos, sin repetir", async () => {
    mockListAdvances.mockImplementation(pagedList(101));
    const { Wrapper } = createTestWrapper();
    const { result } = renderHook(() => usePayRunOpenAdvances(true), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const ids = result.current.data!.map((advance) => advance.id);
    expect(ids).toHaveLength(202);
    expect(new Set(ids).size).toBe(202);
    expect(ids).toEqual(expect.arrayContaining(["disbursed-100", "partially_applied-100"]));
  });

  it("si faltan filas respecto del total falla, no entrega una lista incompleta", async () => {
    mockListAdvances.mockImplementation(pagedList(101, 1));
    const { Wrapper } = createTestWrapper();
    const { result } = renderHook(() => usePayRunOpenAdvances(true), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
