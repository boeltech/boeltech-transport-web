import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import { useLocation } from "react-router-dom";
import { SettlementsListPage } from "./SettlementsListPage";
import { settlementsCopy } from "../copy/settlementsCopy";

const workbenchCopy = settlementsCopy.workbench;

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location-probe">
      {`${location.pathname}${location.search}`}
    </output>
  );
}

const {
  workbench,
  workbenchCounts,
  settlementsList,
  readiness,
  branches,
  payRuns,
  useSettlementsCalls,
  externalAccess,
  payRunsRefetch,
} = vi.hoisted(() => ({
  payRunsRefetch: vi.fn(),
  externalAccess: { isSupported: false, canDeclare: false },
  useSettlementsCalls: [] as Array<Record<string, unknown> | undefined>,
  workbench: {
    data: undefined as
      | {
          backlog: unknown[];
          summary?: {
            pending: number;
            draft: number;
            approval: number;
            payable: number;
            closed: number;
            openAdvances: number;
            approvalAgingDaysMax?: number | null;
            advancesDeductibleEstimate?: number;
            kpis?: {
              toArm: { count: number; amount: number };
              inReview?: { count: number; amount: number };
              inApproval: { count: number; amount: number };
              authorizedUnpaid: { count: number; amount: number };
              paid?: { count: number; amount: number };
              advancesToDeduct: { count: number; amount: number };
            };
          };
        }
      | undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  },
  workbenchCounts: {
    summary: {
      pending: 0,
      draft: 0,
      approval: 0,
      payable: 0,
      closed: 0,
      openAdvances: 0,
    } as {
      pending: number;
      draft: number;
      approval: number;
      payable: number;
      closed: number;
      openAdvances: number;
      rejectedCovered?: number;
      approvalAgingDaysMax?: number | null;
      advancesDeductibleEstimate?: number;
      kpis?: {
        toArm: { count: number; amount: number };
        inReview?: { count: number; amount: number };
        inApproval: { count: number; amount: number };
        authorizedUnpaid: { count: number; amount: number };
        paid?: { count: number; amount: number };
        advancesToDeduct: { count: number; amount: number };
      };
    },
    isLoading: false,
    isFetching: false,
    isWorkbenchAvailable: true,
    refetch: vi.fn(),
  },
  settlementsList: {
    data: undefined as
      | {
          data: unknown[];
          pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
          };
        }
      | undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  },
  readiness: {
    items: [] as Array<{
      id: string;
      label: string;
      value: number;
      status: "ok" | "warn" | "empty" | "info";
      href?: string;
    }>,
    isReady: true,
    isLoading: false,
  },
  branches: {
    data: {
      data: [{ id: "b1", name: "Monterrey" }],
    },
  },
  payRuns: {
    data: [
      {
        salaryPeriod: "weekly",
        payDate: "2026-11-10",
        payDateSource: "configured",
        currentPeriod: {
          periodStart: "2026-11-02",
          periodEnd: "2026-11-08",
        },
        daysToPay: -2,
        operatorsCount: 2,
        attentionCount: 0,
        estimatedTotal: 10_000,
        state: "to_review",
        nextPayDate: "2026-11-17",
        toCreate: {
          operatorsCount: 2,
          paymentsCount: 2,
          arrearsPaymentsCount: 0,
          estimatedTotal: 10_000,
          unknownAmountCount: 0,
          needsStartDate: false,
        },
      },
    ],
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("@features/branches", () => ({
  useBranches: () => branches,
}));

vi.mock("@features/help-center/presentation", () => ({
  useHelpEmptySupport: () => null,
}));

vi.mock("@features/employees/application", () => ({
  useEmployeeBasic: (employeeId: string, enabled = true) => ({
    data:
      enabled && employeeId
        ? {
            id: employeeId,
            fullName: "Xaime Weir",
            firstName: "Xaime",
            lastName: "Weir",
            secondLastName: null,
            employeeNumber: "E-9",
          }
        : undefined,
  }),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => ({ user: { id: "user-1", fullName: "Tester" } }),
}));

vi.mock("@features/approvals/application", () => ({
  useSelfApprovalPolicy: () => ({ data: null }),
}));

vi.mock("../../application/hooks", () => ({
  useSettlementWorkbench: () => workbench,
  useSettlementWorkbenchCounts: () => workbenchCounts,
  usePayRuns: () => ({
    refetch: payRunsRefetch,
    data: payRuns.data,
    isLoading: false,
    isError: false,
  }),
  usePayRun: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
  }),
  useSettlements: (params?: Record<string, unknown>) => {
    useSettlementsCalls.push(params);
    return settlementsList;
  },
  useSettlementsReadiness: () => readiness,
  useOperatorPaymentReadiness: () => ({
    data: { data: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } },
  }),
  useExternalPaymentAccess: () => externalAccess,
  useExternalTripPayments: ({ enabled }: { enabled: boolean }) => ({
    data: enabled
      ? { data: [], pagination: { page: 1, limit: 1, total: 4, totalPages: 4 } }
      : undefined,
  }),
  useBatchApproveSettlements: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useBatchRejectSettlements: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useBatchDisburseSettlements: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  usePayRunHistory: () => ({
    data: [
      {
        salaryPeriod: "weekly",
        payDate: "2026-11-30",
        periodStart: "2026-11-23",
        periodEnd: "2026-11-29",
        operatorsCount: 2,
        settlementsCount: 2,
        totalNet: 10_000,
        paidTotal: 10_000,
        paidOn: "2026-11-30",
        daysLate: 0,
        state: "paid",
      },
    ],
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

describe("SettlementsListPage — F1 Por pagar", () => {
  beforeEach(() => {
    useSettlementsCalls.length = 0;
    workbench.data = { backlog: [], summary: workbenchCounts.summary };
    workbench.isLoading = false;
    workbench.isFetching = false;
    workbench.isError = false;
    workbench.refetch.mockClear();
    workbenchCounts.summary = {
      pending: 0,
      draft: 0,
      approval: 0,
      payable: 0,
      closed: 0,
      openAdvances: 0,
    };
    workbenchCounts.isLoading = false;
    workbenchCounts.isFetching = false;
    workbenchCounts.isWorkbenchAvailable = true;
    workbenchCounts.refetch.mockClear();
    settlementsList.data = {
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    };
    settlementsList.isLoading = false;
    settlementsList.isFetching = false;
    settlementsList.isError = false;
    settlementsList.refetch.mockClear();
    readiness.items = [];
    readiness.isReady = true;
    readiness.isLoading = false;
    payRuns.data = [
      {
        salaryPeriod: "weekly",
        payDate: "2026-11-10",
        payDateSource: "configured",
        currentPeriod: {
          periodStart: "2026-11-02",
          periodEnd: "2026-11-08",
        },
        daysToPay: -2,
        operatorsCount: 2,
        attentionCount: 0,
        estimatedTotal: 10_000,
        state: "to_review",
        nextPayDate: "2026-11-17",
        toCreate: {
          operatorsCount: 2,
          paymentsCount: 2,
          arrearsPaymentsCount: 0,
          estimatedTotal: 10_000,
          unknownAmountCount: 0,
          needsStartDate: false,
        },
      },
    ];
  });

  it("TEC-B F2: header, riel, puente anticipos, aviso con días tarde (sin KPI)", async () => {
    workbenchCounts.summary = {
      pending: 2,
      draft: 0,
      approval: 1,
      payable: 0,
      closed: 0,
      openAdvances: 4,
      approvalAgingDaysMax: 2,
      advancesDeductibleEstimate: 18_500,
      kpis: {
        toArm: { count: 2, amount: 10_000 },
        inApproval: { count: 1, amount: 5_000 },
        authorizedUnpaid: { count: 0, amount: 0 },
        advancesToDeduct: { count: 4, amount: 18_500 },
      },
    };
    workbench.data = {
      backlog: [
        {
          employeeId: "e1",
          employeeFullName: "Juan",
          branchId: null,
          branchName: null,
          periodStart: "2026-11-02",
          periodEnd: "2026-11-08",
          pendingTripsCount: 1,
          oldestTripAgeDays: 1,
          estimatedNetAmount: 5000,
          rowType: "trips_pending",
          warnings: [],
          periodOverlap: null,
        },
      ],
      summary: workbenchCounts.summary,
    };

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    expect(
      screen.getByRole("heading", { name: settlementsCopy.hub.title }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("pago-fuera-de-ciclo")).toBeInTheDocument();
    expect(screen.queryByTestId("settlement-workbench-kpis")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("settlement-pipeline-chevrons"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("settlement-closed-period-banner"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("settlement-closed-period-days-late")).toHaveTextContent(
      "2 días tarde",
    );
    expect(screen.getByTestId("settlement-closed-period-cal")).toHaveTextContent("nov");
    expect(screen.getByTestId("settlement-closed-period-banner")).toHaveTextContent(
      "Corte 2 – 8 nov: 2 operadores por pagar",
    );
    expect(screen.getByTestId("settlement-closed-period-banner")).toHaveTextContent(
      /se pagaba el/i,
    );
    expect(screen.getByTestId("settlement-open-advances-bridge")).toHaveTextContent(
      "4 anticipos por descontar",
    );
    expect(
      screen.getByRole("link", { name: workbenchCopy.openAdvancesBridge.viewLink }),
    ).toHaveAttribute("href", "/finance/operator-payments/advances?stage=open");
    expect(
      screen.getByRole("checkbox", {
        name: new RegExp(workbenchCopy.actions.includeContractors),
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTitle("Vista de tabla")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Vista de tarjetas")).not.toBeInTheDocument();
  });

  it("QA-43: la línea de viajes pagados fuera solo aparece si el API los registra", () => {
    const { unmount } = renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });
    expect(screen.queryByTestId("external-trips-bridge")).not.toBeInTheDocument();
    unmount();
    externalAccess.isSupported = true;
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });
    expect(screen.getByTestId("external-trips-bridge")).toHaveTextContent(
      "4 viajes pagados fuera de Tlamx",
    );
    externalAccess.isSupported = false;
  });

  it("TB2-P3-1: riel muestra montos de En revisión y Pagados desde kpis", async () => {
    workbenchCounts.summary = {
      pending: 2,
      draft: 2,
      approval: 1,
      payable: 0,
      closed: 4,
      openAdvances: 0,
      kpis: {
        toArm: { count: 2, amount: 10_000 },
        inReview: { count: 2, amount: 18_240 },
        inApproval: { count: 1, amount: 5_000 },
        authorizedUnpaid: { count: 0, amount: 0 },
        paid: { count: 4, amount: 55_000 },
        advancesToDeduct: { count: 0, amount: 0 },
      },
    };
    workbench.data = { backlog: [], summary: workbenchCounts.summary };

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    const rail = screen.getByTestId("settlement-pipeline-chevrons");
    const draftTab = within(rail).getByRole("tab", {
      name: new RegExp(workbenchCopy.buckets.draft),
    });
    const closedTab = within(rail).getByRole("tab", {
      name: new RegExp(workbenchCopy.buckets.closed),
    });
    expect(draftTab).toHaveTextContent(/18[,.]240/);
    expect(closedTab).toHaveTextContent(/55[,.]000/);
    expect(draftTab).not.toHaveTextContent(workbenchCopy.pipeline.amountMissingSum);
    expect(closedTab).not.toHaveTextContent(workbenchCopy.pipeline.amountMissingSum);
  });

  it("TB2-P3-1: sin inReview/paid el riel sigue con «Ver tabla»", async () => {
    workbenchCounts.summary = {
      pending: 0,
      draft: 2,
      approval: 0,
      payable: 0,
      closed: 3,
      openAdvances: 0,
      kpis: {
        toArm: { count: 0, amount: 0 },
        inApproval: { count: 0, amount: 0 },
        authorizedUnpaid: { count: 0, amount: 0 },
        advancesToDeduct: { count: 0, amount: 0 },
      },
    };
    workbench.data = { backlog: [], summary: workbenchCounts.summary };

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=draft"],
    });

    const rail = screen.getByTestId("settlement-pipeline-chevrons");
    const draftTab = within(rail).getByRole("tab", {
      name: new RegExp(workbenchCopy.buckets.draft),
    });
    const closedTab = within(rail).getByRole("tab", {
      name: new RegExp(workbenchCopy.buckets.closed),
    });
    expect(draftTab).toHaveTextContent(workbenchCopy.pipeline.amountMissingSum);
    expect(closedTab).toHaveTextContent(workbenchCopy.pipeline.amountMissingSum);
  });

  it("F3: Armar corte navega a la corrida del periodo con pay_date", async () => {
    const user = userEvent.setup();
    workbenchCounts.summary = {
      pending: 1,
      draft: 0,
      approval: 0,
      payable: 0,
      closed: 0,
      openAdvances: 0,
      kpis: {
        toArm: { count: 1, amount: 5_000 },
        inApproval: { count: 0, amount: 0 },
        authorizedUnpaid: { count: 0, amount: 0 },
        advancesToDeduct: { count: 0, amount: 0 },
      },
    };
    workbench.data = {
      backlog: [
        {
          employeeId: "e1",
          employeeFullName: "Juan",
          branchId: null,
          branchName: null,
          periodStart: "2026-11-02",
          periodEnd: "2026-11-08",
          pendingTripsCount: 1,
          oldestTripAgeDays: 1,
          estimatedNetAmount: 5_000,
          rowType: "trips_pending",
          warnings: [],
          periodOverlap: null,
        },
      ],
      summary: workbenchCounts.summary,
    };

    renderWithTheme(
      <>
        <SettlementsListPage />
        <LocationProbe />
      </>,
      {
        route: ["/finance/operator-payments?bucket=pending"],
      },
    );

    await user.click(
      screen.getAllByRole("button", {
        name: settlementsCopy.hub.createCut,
      })[0]!,
    );

    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/finance/operator-payments/runs/weekly?pay_date=2026-11-10",
    );
  });

  it("TB3-P3-3: sin corrida deshabilita Armar corte", () => {
    payRuns.data = [];
    workbenchCounts.summary = {
      pending: 1,
      draft: 0,
      approval: 0,
      payable: 0,
      closed: 0,
      openAdvances: 0,
      kpis: {
        toArm: { count: 1, amount: 5_000 },
        inApproval: { count: 0, amount: 0 },
        authorizedUnpaid: { count: 0, amount: 0 },
        advancesToDeduct: { count: 0, amount: 0 },
      },
    };
    workbench.data = {
      backlog: [
        {
          employeeId: "e1",
          employeeFullName: "Juan",
          branchId: null,
          branchName: null,
          periodStart: "2026-11-02",
          periodEnd: "2026-11-08",
          pendingTripsCount: 1,
          oldestTripAgeDays: 1,
          estimatedNetAmount: 5000,
          rowType: "trips_pending",
          warnings: [],
          periodOverlap: null,
        },
      ],
      summary: workbenchCounts.summary,
    };

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    const headerArm = screen.getByRole("button", {
      name: settlementsCopy.hub.createCut,
    });
    expect(headerArm).toBeDisabled();
    // Sin corrida tampoco hay corte que anunciar.
    expect(
      screen.queryByTestId("settlement-closed-period-banner"),
    ).not.toBeInTheDocument();
  });

  it("el aviso y «Armar corte» del encabezado abren el mismo corte", async () => {
    const user = userEvent.setup();
    const weekly = payRuns.data[0]!;
    payRuns.data = [
      weekly,
      {
        ...weekly,
        salaryPeriod: "biweekly",
        payDate: "2026-11-03",
        currentPeriod: { periodStart: "2026-10-16", periodEnd: "2026-10-31" },
      },
    ];
    renderWithTheme(
      <>
        <SettlementsListPage />
        <LocationProbe />
      </>,
      { route: ["/finance/operator-payments?bucket=pending"] },
    );

    const banner = screen.getByTestId("settlement-closed-period-banner");
    expect(banner).toHaveTextContent("Corte 16 – 31 oct");
    await user.click(
      screen.getByRole("button", { name: settlementsCopy.hub.createCut }),
    );
    expect(screen.getByTestId("location-probe")).toHaveTextContent(
      "/runs/biweekly?pay_date=2026-11-03",
    );
  });

  it("sin nada por crear no hay aviso", () => {
    const weekly = payRuns.data[0]!;
    payRuns.data = [
      { ...weekly, toCreate: { ...weekly.toCreate, paymentsCount: 0 } },
    ];
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });
    expect(
      screen.queryByTestId("settlement-closed-period-banner"),
    ).not.toBeInTheDocument();
  });

  it("encabezado: Armar corte · Pago fuera de ciclo · Más, sin Historial", () => {
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=approval"],
    });
    const hub = settlementsCopy.hub;
    const names = [hub.createCut, hub.outOfCycle, hub.moreAria];
    const buttons = screen.getAllByRole("button");
    const positions = names.map((name) =>
      buttons.indexOf(screen.getByRole("button", { name })),
    );
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(screen.getByRole("button", { name: hub.moreAria })).toHaveTextContent(
      hub.more,
    );
    expect(
      screen.queryByRole("button", { name: "Historial" }),
    ).not.toBeInTheDocument();
  });

  it("En revisión excluye los rechazados ya pagados y permite verlos", async () => {
    const user = userEvent.setup();
    workbenchCounts.summary = { ...workbenchCounts.summary, rejectedCovered: 1 };
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=draft"],
    });
    const lastRejectedCall = () =>
      useSettlementsCalls.filter((call) => call?.status === "rejected").at(-1);

    expect(lastRejectedCall()).toMatchObject({ excludeCovered: true });
    await user.click(
      screen.getByRole("button", {
        name: workbenchCopy.backlog.rejectedCovered.show(1),
      }),
    );
    expect(lastRejectedCall()).toMatchObject({ excludeCovered: false });
    expect(
      screen.getByRole("button", {
        name: workbenchCopy.backlog.rejectedCovered.hide,
      }),
    ).toBeInTheDocument();
  });

  it("sucursal vive en ListingFilterPanel", async () => {
    const user = userEvent.setup();
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    await user.click(screen.getByRole("button", { name: /Filtros/ }));
    expect(
      screen.getByLabelText(workbenchCopy.filter.branchLabel),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(workbenchCopy.actions.includeContractors),
    ).toBeInTheDocument();
  });

  it("ST-12: con sucursal elegida, el corte y los conteos que no filtran lo dicen", () => {
    externalAccess.isSupported = true;
    workbenchCounts.summary = { ...workbenchCounts.summary, pending: 2, closed: 3, openAdvances: 4 };
    const note = "El corte incluye todas las sucursales, no solo Monterrey.";

    const { unmount } = renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending&branchId=b1"],
    });
    expect(screen.getByTestId("settlement-closed-period-banner")).toHaveTextContent(note);
    expect(screen.getByTestId("arm-cut-branch-note")).toHaveTextContent(note);
    const stages = within(screen.getByTestId("settlement-pipeline-chevrons"));
    expect(stages.getAllByText("Todas las sucursales")).toHaveLength(4);
    expect(
      stages.getByRole("tab", { name: new RegExp(workbenchCopy.buckets.pending) }),
    ).not.toHaveTextContent("Todas las sucursales");
    expect(screen.getByTestId("settlement-open-advances-bridge")).toHaveTextContent(
      "Todas las sucursales",
    );
    expect(screen.getByTestId("external-trips-bridge")).toHaveTextContent("Todas las sucursales");
    unmount();

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });
    expect(screen.queryByText(/todas las sucursales/i)).not.toBeInTheDocument();
    externalAccess.isSupported = false;
  });

  it("bucket vacío listo → bridge tarifas + Empleados en DetailAlertCard.action", async () => {
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    expect(
      await screen.findByText(workbenchCopy.empty.schemesBridgeTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: workbenchCopy.empty.schemesBridgeAction,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: workbenchCopy.empty.schemesBridgeEmployeesAction,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(workbenchCopy.empty.backlogTitle),
    ).not.toBeInTheDocument();
  });

  it("bucket vacío no listo → checklist XOR (sin bridge ni EmptyState backlog)", async () => {
    readiness.isReady = false;
    readiness.items = [
      {
        id: "templates_active",
        label: workbenchCopy.readiness.templatesActiveLabel,
        value: 0,
        status: "empty",
        href: "/finance/operator-payments/tariffs",
      },
    ];

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    expect(
      await screen.findByTestId("settlements-setup-checklist"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(workbenchCopy.empty.schemesBridgeTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(workbenchCopy.empty.backlogTitle),
    ).not.toBeInTheDocument();
  });

  it("error de carga usa DetailAlertCard con Reintentar en action", async () => {
    workbench.isError = true;
    workbenchCounts.isWorkbenchAvailable = false;
    const user = userEvent.setup();

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=pending"],
    });

    expect(
      await screen.findByText(workbenchCopy.loadErrorTitle),
    ).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: workbenchCopy.retry });
    await user.click(retry);
    await waitFor(() => {
      expect(workbench.refetch).toHaveBeenCalled();
      expect(payRunsRefetch).toHaveBeenCalled();
    });
  });

  it("PM-07: ?bucket=to_pay aterriza en Por pagar", async () => {
    workbenchCounts.summary = {
      pending: 0,
      draft: 0,
      approval: 0,
      payable: 1,
      closed: 0,
      openAdvances: 0,
    };
    settlementsList.data = {
      data: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    };

    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=to_pay"],
    });

    const payableTab = await screen.findByRole("tab", {
      name: new RegExp(workbenchCopy.buckets.payable),
    });
    expect(payableTab).toHaveAttribute("aria-selected", "true");
  });

  it("pipeline vacío usa EmptyState único (sin empty local de cola)", async () => {
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=payable"],
    });

    expect(
      await screen.findByText(workbenchCopy.empty.pipelineTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(workbenchCopy.empty.pipelineDescription),
    ).toBeInTheDocument();
  });

  it("H-02: chip de operador en En autorización usa nombre (sin UUID)", async () => {
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=approval&employeeId=emp-9"],
    });

    expect(
      await screen.findByText(workbenchCopy.chip.employee("Xaime Weir")),
    ).toBeInTheDocument();
    expect(screen.queryByText(/emp-9/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Operador filtrado")).not.toBeInTheDocument();
  });

  it("F4: Pagados default Por corte muestra historial y no llama pipeline", async () => {
    const { payRunCopy } = await import("../copy/payRunCopy");
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=closed"],
    });

    expect(await screen.findByTestId("paid-view-toggle")).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: payRunCopy.history.byCut }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Semanal · 23 – 29 nov")).toBeInTheDocument();
    expect(
      screen.getAllByText(payRunCopy.history.onTime).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(payRunCopy.history.footerOnTime)).toBeInTheDocument();
    expect(screen.getByTestId("paid-history-window")).toBeInTheDocument();
    expect(screen.getByText(/cortes/i)).toBeInTheDocument();

    const enabledPipeline = useSettlementsCalls.filter(
      (call) => call?.enabled !== false,
    );
    expect(enabledPipeline.some((call) => call?.status === "disbursed")).toBe(
      false,
    );
  });

  it("H5: Por pago + search pasa search y status disbursed a useSettlements", async () => {
    const user = userEvent.setup();
    const { payRunCopy } = await import("../copy/payRunCopy");
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=closed&search=adriana"],
    });

    await screen.findByTestId("paid-view-toggle");
    await user.click(
      screen.getByRole("radio", { name: payRunCopy.history.byPayment }),
    );

    await waitFor(() => {
      const pipelineCalls = useSettlementsCalls.filter(
        (call) => call?.enabled !== false,
      );
      expect(pipelineCalls.some((call) => call?.search === "adriana")).toBe(
        true,
      );
      expect(pipelineCalls.some((call) => call?.status === "disbursed")).toBe(
        true,
      );
    });
  });

  it("H5: Por pago + branchId de URL llega a useSettlements", async () => {
    const user = userEvent.setup();
    const { payRunCopy } = await import("../copy/payRunCopy");
    renderWithTheme(<SettlementsListPage />, {
      route: [
        "/finance/operator-payments?bucket=closed&branchId=b1&search=adriana",
      ],
    });

    await screen.findByTestId("paid-view-toggle");
    await user.click(
      screen.getByRole("radio", { name: payRunCopy.history.byPayment }),
    );

    await waitFor(() => {
      const pipelineCalls = useSettlementsCalls.filter(
        (call) => call?.enabled !== false,
      );
      expect(
        pipelineCalls.some(
          (call) =>
            call?.branchId === "b1" &&
            call?.search === "adriana" &&
            call?.status === "disbursed",
        ),
      ).toBe(true);
    });
  });

  it("H3: placeholder pipeline no promete viaje", async () => {
    renderWithTheme(<SettlementsListPage />, {
      route: ["/finance/operator-payments?bucket=closed"],
    });

    expect(
      await screen.findByPlaceholderText(workbenchCopy.filter.searchPipeline),
    ).toBeInTheDocument();
    expect(workbenchCopy.filter.searchPipeline).not.toMatch(/viaje/i);
  });
});
