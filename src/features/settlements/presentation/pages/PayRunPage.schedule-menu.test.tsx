import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import { PAY_RUN_ROUTE_PATTERN } from "../../application/settlementsRoutes";
import type { PayRunDetail } from "../../domain/payRun";
import { payRunCopy } from "../copy/payRunCopy";
import PayRunPage from "./PayRunPage";

const copy = payRunCopy;

const {
  mockPermissions,
  mockPayRun,
  mockSettings,
} = vi.hoisted(() => ({
  mockPermissions: { granted: new Set<string>(["settlements.update", "settlements.create"]) },
  mockPayRun: vi.fn(),
  mockSettings: vi.fn(),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) =>
      mockPermissions.granted.has(`${module}.${action}`),
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("../../application/hooks/usePayRuns", () => ({
  usePayRun: (...args: unknown[]) => mockPayRun(...args),
  usePayRunWrite: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("../../application/hooks/useSettlementBatch", () => ({
  useBatchApproveSettlements: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("../../application/hooks/useSettlementSettings", () => ({
  useSettlementSettings: () => mockSettings(),
}));

vi.mock("../../application/hooks/usePayRunRegister", () => ({
  usePayRunRegister: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdatePaySchedule: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const emptyRun: PayRunDetail = {
  salaryPeriod: "weekly",
  payDate: "2026-12-11",
  payDateSource: "configured",
  currentPeriod: { periodStart: "2026-12-01", periodEnd: "2026-12-07" },
  daysToPay: 4,
  operatorsCount: 0,
  attentionCount: 0,
  estimatedTotal: 0,
  state: "empty",
  nextPayDate: "2026-12-18",
  groups: { attention: [], ready: [], excluded: [] },
  totals: {
    bank_transfer: { operatorsCount: 0, estimatedTotal: 0 },
    cash: { operatorsCount: 0, estimatedTotal: 0 },
  },
  actions: {
    singleStep: { allowed: false, reason: null },
    submit: { allowed: false, reason: null },
    approve: { allowed: false, reason: null },
    disburse: { allowed: false, reason: null },
  },
};

describe("PayRunPage · Configurar días de pago (sheet-from-menu-focus)", () => {
  it("abre el sheet desde Más y lo deja abierto tras cerrar el menú", async () => {
    const user = userEvent.setup();
    mockPayRun.mockReturnValue({
      data: emptyRun,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockSettings.mockReturnValue({
      data: {
        paySchedule: {
          payWeekdayWeekly: null,
          payOffsetDaysBiweekly: null,
          payOffsetDaysMonthly: null,
          perTripPayRun: "weekly",
          payRunsStartDate: null,
        },
      },
      isLoading: false,
      isError: false,
    });

    renderWithProviders(<PayRunPage />, {
      route: "/finance/operator-payments/runs/weekly?pay_date=2026-12-11",
      path: PAY_RUN_ROUTE_PATTERN,
    });

    await user.click(await screen.findByRole("button", { name: copy.header.moreSr }));
    await user.click(await screen.findByRole("menuitem", { name: copy.header.schedule }));

    await waitFor(() => {
      expect(screen.getByTestId("pay-run-schedule-sheet")).toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: copy.schedule.title })).toBeInTheDocument();
  });
});
