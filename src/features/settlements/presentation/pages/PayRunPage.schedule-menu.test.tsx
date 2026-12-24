import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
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
  mockWrite,
  mockOpenAdvances,
} = vi.hoisted(() => ({
  mockPermissions: { granted: new Set<string>(["settlements.update", "settlements.create"]) },
  mockPayRun: vi.fn(),
  mockSettings: vi.fn(),
  mockWrite: vi.fn(),
  mockOpenAdvances: {
    data: [] as Array<Record<string, unknown>>,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  },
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
  usePayRunOpenAdvances: () => mockOpenAdvances,
  usePayRunWrite: () => ({ mutateAsync: mockWrite, isPending: false }),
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

vi.mock(
  "@features/compensation/presentation/components/tariff-change/ChangeTariffSheet",
  () => ({
    ChangeTariffSheet: ({
      open,
      contextBlock,
      confirmLabel,
    }: {
      open: boolean;
      contextBlock?: ReactNode;
      confirmLabel?: string;
    }) =>
      open ? (
        <div data-testid="change-tariff-sheet-open">
          {contextBlock}
          <button type="button">{confirmLabel}</button>
        </div>
      ) : null,
  }),
);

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

const readyRun: PayRunDetail = {
  ...emptyRun,
  operatorsCount: 1,
  estimatedTotal: 4_000,
  state: "to_review",
  groups: {
    attention: [],
    excluded: [],
    ready: [
      {
        employeeId: "emp-1",
        employeeFullName: "Rogelio Núñez",
        employmentType: "employee",
        salaryType: "weekly",
        paymentMethod: "bank_transfer",
        group: "ready",
        templateName: "Foráneo estándar",
        templateVersion: 1,
        previousTemplateName: null,
        previousTemplateVersion: null,
        lines: [
          {
            periodStart: "2026-12-01",
            periodEnd: "2026-12-07",
            isArrears: false,
            settlementId: null,
            settlementNumber: null,
            status: null,
            payRunDate: null,
            estimatedNet: 4_000,
            estimatedGross: 5_000,
            suggestedAdvanceDeduction: 1_000,
            tripIds: ["trip-1"],
            warnings: [],
            effect: "created",
            primaryReason: null,
            templateName: "Foráneo estándar",
            templateVersion: 1,
            previousTemplateName: null,
            previousTemplateVersion: null,
          },
        ],
        arrearsPeriods: 0,
        estimatedNet: 4_000,
        suggestedAdvanceDeduction: 1_000,
        warnings: [],
        primaryReason: null,
      },
    ],
  },
  totals: {
    bank_transfer: { operatorsCount: 1, estimatedTotal: 4_000 },
    cash: { operatorsCount: 0, estimatedTotal: 0 },
  },
  actions: {
    singleStep: { allowed: false, reason: null },
    submit: { allowed: true, reason: null },
    approve: { allowed: false, reason: null },
    disburse: { allowed: false, reason: null },
  },
};

const noTariffRun: PayRunDetail = {
  ...readyRun,
  attentionCount: 1,
  estimatedTotal: 0,
  groups: {
    attention: [
      {
        employeeId: "emp-no-tariff",
        employeeFullName: "Martín Salas",
        employmentType: "employee",
        salaryType: "weekly",
        paymentMethod: "bank_transfer",
        group: "attention",
        templateName: null,
        templateVersion: null,
        previousTemplateName: null,
        previousTemplateVersion: null,
        lines: [
          {
            periodStart: "2026-12-01",
            periodEnd: "2026-12-07",
            isArrears: false,
            settlementId: null,
            settlementNumber: null,
            status: null,
            payRunDate: null,
            estimatedNet: null,
            estimatedGross: null,
            suggestedAdvanceDeduction: null,
            tripIds: ["trip-1", "trip-2"],
            warnings: [
              {
                code: "no_payable_template",
                message: "Sin tarifa asignada",
              },
            ],
            effect: "excluded",
            primaryReason: "no_payable_template",
            templateName: null,
            templateVersion: null,
            previousTemplateName: null,
            previousTemplateVersion: null,
          },
        ],
        arrearsPeriods: 0,
        estimatedNet: 0,
        suggestedAdvanceDeduction: 0,
        warnings: [
          {
            code: "no_payable_template",
            message: "Sin tarifa asignada",
          },
        ],
        primaryReason: "no_payable_template",
      },
    ],
    excluded: [],
    ready: [],
  },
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

beforeEach(() => {
  vi.clearAllMocks();
  mockOpenAdvances.data = [];
  mockOpenAdvances.isLoading = false;
  mockOpenAdvances.isError = false;
  mockWrite.mockResolvedValue({
    created: [],
    existing: [],
    omitted: [],
    readyToRegister: [],
    idempotentReplay: false,
  });
});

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

describe("PayRunPage · F3 Armar corte", () => {
  it("enmarca el corte, quita Historial y envía C5 al crear", async () => {
    const user = userEvent.setup();
    mockPayRun.mockReturnValue({
      data: readyRun,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockSettings.mockReturnValue({
      data: { paySchedule: null },
      isLoading: false,
      isError: false,
    });
    mockOpenAdvances.data = [
      {
        id: "adv-1",
        tenantId: "tenant-1",
        folio: "ANT-1",
        employeeId: "emp-1",
        tripId: null,
        amount: 2_000,
        balanceRemaining: 2_000,
        availableBalance: 2_000,
        currency: "MXN",
        category: "other",
        status: "disbursed",
        disbursedAt: "2026-12-01T10:00:00.000Z",
        paymentMethod: "cash",
        bankReference: null,
        notes: null,
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
    ];

    renderWithProviders(<PayRunPage />, {
      route: "/finance/operator-payments/runs/weekly?pay_date=2026-12-11",
      path: PAY_RUN_ROUTE_PATTERN,
    });

    expect(
      screen.getByRole("heading", {
        name: "Corte semanal · 1 – 7 dic",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Historial/i })).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(copy.summary.steps),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.primary.saveDrafts }),
    ).toBeInTheDocument();
    const submit = screen.getByRole("button", {
      name: "Enviar 1 pago a autorización",
    });
    await user.click(submit);

    await waitFor(() => {
      expect(mockWrite).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: "create",
          salaryPeriod: "weekly",
          payload: expect.objectContaining({
            advancesToApply: [
              {
                employeeId: "emp-1",
                advanceId: "adv-1",
                amountToDeduct: 2_000,
              },
            ],
          }),
        }),
      );
    });
  });

  it("QA-10: envía el anticipo libre, no el reservado por otro pago", async () => {
    const user = userEvent.setup();
    mockPayRun.mockReturnValue({
      data: readyRun,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockSettings.mockReturnValue({
      data: { paySchedule: null },
      isLoading: false,
      isError: false,
    });
    mockOpenAdvances.data = [
      {
        id: "adv-reserved",
        employeeId: "emp-1",
        balanceRemaining: 3_000,
        reservedAmount: 500,
        availableBalance: 2_500,
        status: "disbursed",
      },
      {
        id: "adv-free",
        employeeId: "emp-1",
        balanceRemaining: 1_000,
        reservedAmount: 0,
        availableBalance: 1_000,
        status: "disbursed",
      },
    ];

    renderWithProviders(<PayRunPage />, {
      route: "/finance/operator-payments/runs/weekly?pay_date=2026-12-11",
      path: PAY_RUN_ROUTE_PATTERN,
    });

    await user.click(
      screen.getByRole("button", { name: "Enviar 1 pago a autorización" }),
    );

    await waitFor(() => {
      expect(mockWrite).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            advancesToApply: [
              {
                employeeId: "emp-1",
                advanceId: "adv-free",
                amountToDeduct: 1_000,
              },
            ],
          }),
        }),
      );
    });
  });

  it("pide confirmación antes de llamar review-and-pay", async () => {
    const user = userEvent.setup();
    mockOpenAdvances.data = [
      {
        id: "adv-1",
        employeeId: "emp-1",
        balanceRemaining: 1_000,
        reservedAmount: 0,
        availableBalance: 1_000,
        status: "disbursed",
      },
    ];
    mockPayRun.mockReturnValue({
      data: {
        ...readyRun,
        actions: {
          ...readyRun.actions,
          singleStep: { allowed: true, reason: null },
        },
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockSettings.mockReturnValue({
      data: { paySchedule: null },
      isLoading: false,
      isError: false,
    });

    renderWithProviders(<PayRunPage />, {
      route: "/finance/operator-payments/runs/weekly?pay_date=2026-12-11",
      path: PAY_RUN_ROUTE_PATTERN,
    });

    expect(
      screen.getByRole("button", { name: "Armar y pagar 1 pago" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Enviar 1 pago a autorización",
      }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Armar y pagar 1 pago" }),
    );

    expect(mockWrite).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: copy.reviewAndPayDialog.title }),
    ).toBeInTheDocument();
    expect(copy.reviewAndPayDialog.confirm).toBe("Armar y pasar a registrar");
    expect(
      screen.getByRole("button", { name: "Armar y pasar a registrar" }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.reviewAndPayDialog.note)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: copy.reviewAndPayDialog.confirm,
      }),
    );

    await waitFor(() => {
      expect(mockWrite).toHaveBeenCalledWith(
        expect.objectContaining({ mode: "review_and_pay" }),
      );
    });
  });

  it("abre Asignar tarifa directo desde Revisa con el contexto del corte", async () => {
    const user = userEvent.setup();
    mockPayRun.mockReturnValue({
      data: noTariffRun,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockSettings.mockReturnValue({
      data: { paySchedule: null },
      isLoading: false,
      isError: false,
    });

    renderWithProviders(<PayRunPage />, {
      route: "/finance/operator-payments/runs/weekly?pay_date=2026-12-11",
      path: PAY_RUN_ROUTE_PATTERN,
    });

    await user.click(
      screen.getByRole("button", { name: copy.table.assignTariff }),
    );

    expect(screen.queryByTestId("pay-run-operator-sheet")).not.toBeInTheDocument();
    expect(screen.getByTestId("change-tariff-sheet-open")).toBeInTheDocument();
    expect(screen.getByTestId("pay-run-tariff-context")).toHaveTextContent(
      copy.directTariff.contextTitle,
    );
    expect(
      screen.getByRole("button", { name: copy.directTariff.submit }),
    ).toBeInTheDocument();
  });
});
