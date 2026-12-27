/** Un descuento por pago de más no se autoriza en la bandeja sin su aviso legal a la vista. */
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApprovalInboxPage } from "./ApprovalInboxPage";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  approve: vi.fn(),
  detail: vi.fn(),
  context: vi.fn(),
}));

vi.mock("@features/approvals/infrastructure/approvalsApi", () => ({
  approvalsApi: {
    list: mocks.list,
    approve: mocks.approve,
    reject: vi.fn(),
    bulk: vi.fn(),
    getSelfApprovalPolicy: vi.fn().mockResolvedValue(undefined),
    getPendingCount: vi.fn().mockResolvedValue(0),
    getAllPendingCounts: vi.fn().mockResolvedValue({
      trip_expense: 0,
      driver_advance_request: 0,
      internal_staff_compensation: 1,
      total: 1,
    }),
  },
}));
vi.mock("@features/settlements/infrastructure/settlementsApi", () => ({
  settlementsApi: { getSettlementById: mocks.detail, getAdjustmentContext: mocks.context },
}));
vi.mock("@features/notifications/infrastructure", () => ({
  notificationsApi: { getUnreadCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    isLoading: false,
    isAuthenticated: true,
    role: "manager",
  }),
}));
vi.mock("@features/auth", () => ({
  useAuth: () => ({
    user: { id: "user-approver-1", fullName: "Gerente Demo", role: "manager" },
    isAuthenticated: true,
  }),
}));

beforeEach(() => {
  mocks.list.mockResolvedValue({
    data: [
      {
        approvableType: "internal_staff_compensation",
        id: "adj-1",
        amount: 1200,
        currency: "MXN",
        category: "settlement",
        status: "pending",
        submittedAt: "2026-12-20T10:00:00.000Z",
        submittedBy: "user-other",
        approvedAt: null,
        approvedBy: null,
        rejectedAt: null,
        rejectionReason: null,
        selfApproved: false,
        context: {
          approvableType: "internal_staff_compensation",
          settlementNumber: "LIQ-202612-0020",
          employeeId: "emp-1",
          employeeFullName: "Rosa Méndez",
          periodStart: "2026-11-23",
          periodEnd: "2026-11-29",
          settlementKind: "adjustment",
          adjustmentDelta: -1200,
          adjustmentResolution: "deduct",
          adjustmentReason: "Se capturó mal el sueldo",
        },
      },
    ],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });
  mocks.detail.mockResolvedValue({
    id: "adj-1",
    settlementNumber: "LIQ-202612-0020",
    employeeFullName: "Rosa Méndez",
    settlementKind: "adjustment",
    status: "pending_approval",
    items: [],
    adjusts: { id: "set-1", settlementNumber: "LIQ-202611-0004" },
    adjustment: {
      delta: -1200,
      resolution: "deduct",
      reason: "Se capturó mal el sueldo",
      periodCap: null,
      agreedOn: null,
    },
  });
  mocks.approve.mockResolvedValue({});
});

it("sin aviso no deja autorizar; con él, manda cuál se vio", async () => {
  mocks.context.mockRejectedValueOnce(new Error("sin red"));
  const user = userEvent.setup();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter
        initialEntries={["/finance/approvals?type=internal_staff_compensation&status=pending"]}
      >
        <ApprovalInboxPage embedded />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect((await screen.findAllByText("−$1,200.00")).length).toBeGreaterThan(0);
  await user.click(screen.getAllByRole("button", { name: /^(Aprobar|Autorizar)/ })[0]!);
  const retry = await screen.findByRole("button", { name: "Reintentar" });
  const confirm = screen.getByRole("button", { name: "Sí, autorizar ajuste" });
  expect(confirm).toBeDisabled();

  mocks.context.mockResolvedValue({
    deductionNotice: { code: "employee_110_I", version: "2026-12-26" },
  });
  await user.click(retry);
  expect(await screen.findByTestId("deduction-notice")).toHaveTextContent(
    "art. 110, fracción I",
  );
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
  await waitFor(() => expect(mocks.approve).toHaveBeenCalledTimes(1));
  expect(JSON.stringify(mocks.approve.mock.calls[0])).toContain(
    '"deductionNoticeSeen":{"code":"employee_110_I","version":"2026-12-26"}',
  );
});
