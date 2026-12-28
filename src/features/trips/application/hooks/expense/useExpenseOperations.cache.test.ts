import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";

import {
  FINANCE_ANALYSIS_REFRESH_DELAY_MS,
  cancelFinanceAnalysisRefresh,
} from "@features/finance/application/invalidateFinanceAnalysisQueries";
import { financeQueryKeys } from "@features/finance/domain";
import { tripQueryKeys } from "@features/trips/domain";
import {
  useAddExpense,
  useUpdateExpense,
  useDeleteExpense,
} from "./useExpenseOperations";

const invalidateQueries = vi.fn().mockResolvedValue(undefined);
const useMutationMock = vi.fn((config: unknown) => config);

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useMutation: (config: unknown) => useMutationMock(config),
  useQueryClient: () => ({
    invalidateQueries,
  }),
}));

vi.mock("@features/approvals/application", () => ({
  invalidateApprovalsRelatedQueries: vi.fn(),
}));

vi.mock("@features/trips/infrastructure", () => ({
  expenseRepository: {},
}));

vi.mock("../../useCases/expense/ExpenseUseCases", () => ({
  createGetExpensesUseCase: vi.fn(),
  createGetExpensesSummaryUseCase: vi.fn(),
  createAddExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createUpdateExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createDeleteExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createApproveExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createRejectExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
  createReturnExpenseUseCase: vi.fn(() => ({ execute: vi.fn() })),
}));

describe("expense mutation cache invalidation", () => {
  const tripId = "trip-expense-1";

  beforeEach(() => {
    invalidateQueries.mockReset();
    invalidateQueries.mockResolvedValue(undefined);
    useMutationMock.mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cancelFinanceAnalysisRefresh();
    vi.useRealTimers();
  });

  it("asks for Análisis once more 70 s after the last of several expense operations", async () => {
    const run = async (config: unknown) =>
      (config as { onSuccess: (...args: unknown[]) => Promise<void> }).onSuccess(
        {},
        {},
        {},
        {},
      );
    await run(useAddExpense(tripId));
    await run(useDeleteExpense(tripId));
    invalidateQueries.mockClear();

    vi.advanceTimersByTime(FINANCE_ANALYSIS_REFRESH_DELAY_MS - 1);
    expect(invalidateQueries).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(FINANCE_ANALYSIS_REFRESH_DELAY_MS * 2);

    expect(invalidateQueries.mock.calls.map(([filters]) => filters)).toEqual([
      { queryKey: [...financeQueryKeys.all, "profitability-trips"] },
      { queryKey: [...financeQueryKeys.all, "profitability-aggregate"] },
      { queryKey: [...financeQueryKeys.all, "monthly-performance"] },
    ]);
  });

  it.each([
    ["useAddExpense", () => useAddExpense(tripId)],
    ["useUpdateExpense", () => useUpdateExpense(tripId)],
    ["useDeleteExpense", () => useDeleteExpense(tripId)],
  ] as const)(
    "%s invalidates expenses, detail, lists and profitability (Q03)",
    async (_name, factory) => {
      const mutationConfig = factory() as unknown as {
        onSuccess: (
          data: unknown,
          variables: unknown,
          context: unknown,
          mutation: unknown,
        ) => Promise<void>;
      };

      await mutationConfig.onSuccess({}, {}, {}, {});

      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: tripQueryKeys.expenses(tripId),
      });
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: tripQueryKeys.detail(tripId),
      });
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: tripQueryKeys.lists(),
      });
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: [...financeQueryKeys.all, "profitability-trips"],
        refetchType: "active",
      });
      expect(invalidateQueries).toHaveBeenCalledWith({
        queryKey: [...financeQueryKeys.all, "profitability-aggregate"],
        refetchType: "active",
      });
      expect(invalidateQueries).not.toHaveBeenCalledWith(
        expect.objectContaining({
          queryKey: expect.arrayContaining(["settlements"]),
        }),
      );
    },
  );
});
