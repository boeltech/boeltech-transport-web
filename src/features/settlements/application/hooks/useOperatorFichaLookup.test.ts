import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchOperatorByIdForFicha } from "./useOperatorFichaLookup";

const mockListOperators = vi.fn();

vi.mock("../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    listOperators: (...args: unknown[]) => mockListOperators(...args),
  },
}));

describe("fetchOperatorByIdForFicha (TB3-P3-4)", () => {
  beforeEach(() => {
    mockListOperators.mockReset();
  });

  it("pagina hasta encontrar el operador más allá de los primeros 100", async () => {
    mockListOperators
      .mockResolvedValueOnce({
        data: [{ employeeId: "other" }],
        pagination: { page: 1, limit: 100, total: 150, totalPages: 2 },
        summary: { all: 150, noTemplate: 0, scheduled: 0, needsAttention: 0 },
      })
      .mockResolvedValueOnce({
        data: [{ employeeId: "target", fullName: "Juan" }],
        pagination: { page: 2, limit: 100, total: 150, totalPages: 2 },
        summary: { all: 150, noTemplate: 0, scheduled: 0, needsAttention: 0 },
      });

    const found = await fetchOperatorByIdForFicha("target");
    expect(found).toMatchObject({ employeeId: "target" });
    expect(mockListOperators).toHaveBeenCalledTimes(2);
    expect(mockListOperators).toHaveBeenNthCalledWith(1, {
      attention: "all",
      page: 1,
      pageSize: 100,
    });
    expect(mockListOperators).toHaveBeenNthCalledWith(2, {
      attention: "all",
      page: 2,
      pageSize: 100,
    });
  });

  it("devuelve null si no aparece en ninguna página", async () => {
    mockListOperators.mockResolvedValue({
      data: [{ employeeId: "other" }],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      summary: { all: 1, noTemplate: 0, scheduled: 0, needsAttention: 0 },
    });

    await expect(fetchOperatorByIdForFicha("missing")).resolves.toBeNull();
    expect(mockListOperators).toHaveBeenCalledTimes(1);
  });
});
