import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import { OperatorPaymentsOperatorsPage } from "./OperatorPaymentsOperatorsPage";
import { settlementsCopy } from "../copy/settlementsCopy";
import type {
  OperatorPaymentReadiness,
  OperatorPaymentReadinessSummary,
} from "../../domain/entities";

const copy = settlementsCopy.operatorsList;

type PageResult = {
  data: OperatorPaymentReadiness[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: OperatorPaymentReadinessSummary;
};

const {
  mockList,
  mockPermissions,
  attentionResponses,
} = vi.hoisted(() => {
  const attentionResponses: Record<string, PageResult> = {};
  return {
    attentionResponses,
    mockList: vi.fn(),
    mockPermissions: { granted: new Set<string>() },
  };
});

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

const mockFichaLookup = vi.hoisted(() => ({
  data: null as import("../../domain/entities").OperatorPaymentReadiness | null,
  isSuccess: false,
  isError: false,
}));

vi.mock("../../application/hooks", () => ({
  useOperatorPaymentReadiness: (params: {
    attention?: string;
    status?: string;
    page?: number;
    pageSize?: number;
    enabled?: boolean;
  } = {}) => {
    const enabled = params.enabled ?? true;
    if (!enabled) {
      return {
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: false,
        isSuccess: false,
        refetch: vi.fn(),
      };
    }
    mockList(params);
    const key =
      params.status === "no_template"
        ? "no_template"
        : params.status === "scheduled"
          ? "scheduled"
          : ((params.attention ?? "all") as string);
    const data = attentionResponses[key];
    return {
      data,
      isLoading: false,
      isFetching: false,
      isError: false,
      isSuccess: Boolean(data),
      refetch: vi.fn(),
    };
  },
  useOperatorFichaLookup: (employeeId: string | null) => {
    mockList({ attention: "all", fichaEmployeeId: employeeId, pageSize: 100 });
    if (!employeeId) {
      return { data: undefined, isSuccess: false, isError: false };
    }
    return {
      data: mockFichaLookup.data,
      isSuccess: mockFichaLookup.isSuccess,
      isError: mockFichaLookup.isError,
    };
  },
  useSettlements: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@features/compensation/presentation", () => ({
  ChangeTariffSheet: ({
    open,
    operators,
  }: {
    open: boolean;
    operators: { currentTemplate?: { id: string } | null }[];
  }) =>
    open ? (
      <div data-testid="change-tariff-sheet-open">
        {operators.map((operator) => operator.currentTemplate?.id ?? "sin actual").join(",")}
      </div>
    ) : null,
  ScheduledChangeSheet: () => null,
}));

const mockPaySchedule = vi.hoisted(() => ({
  enabled: false,
  schedule: new Map<string, { nextPay: string | null; owedSince: string | null }>(),
}));

vi.mock("../hooks/useOperatorPaySchedule", () => ({
  useOperatorPaySchedule: () => ({ ...mockPaySchedule, isLoading: false, failed: false }),
}));

vi.mock("../hooks/useOperatorChangeFromHint", () => ({
  useOperatorChangeFromHint: () => ({
    suggestedFrom: "2026-12-01",
    isLoading: false,
    hasActiveTariffs: true,
  }),
}));

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
  useAssignmentSettlements: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
  useCompensationTemplates: () => ({
    data: { data: [], pagination: { total: 0 } },
    isLoading: false,
    isError: false,
  }),
  useBatchAssignmentPreview: () => ({ data: undefined, isFetching: false, isSuccess: false }),
  useRescheduleAssignment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelScheduledAssignment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const summaryBase: OperatorPaymentReadinessSummary = {
  all: 41,
  noTemplate: 1,
  scheduled: 0,
  needsAttention: 1,
};

const attentionRow: OperatorPaymentReadiness = {
  employeeId: "emp-m",
  fullName: "Martín Salas",
  employmentType: "permanent",
  status: "no_template",
  template: null,
  salary: { amount: 2500, period: "weekly" },
  hasClabe: true,
  openAdvancesCount: 0,
  openAdvancesBalance: 0,
  attentionReasons: ["no_template"],
  nextChange: null,
};

const readyRow: OperatorPaymentReadiness = {
  employeeId: "emp-j",
  fullName: "Juan Pérez Ramírez",
  employmentType: "permanent",
  status: "ready",
  template: {
    id: "tpl-1",
    name: "Foráneo estándar",
    version: 1,
    effectiveFrom: "2026-09-01",
    payability: "active",
  },
  salary: { amount: 2500, period: "weekly" },
  hasClabe: true,
  openAdvancesCount: 1,
  openAdvancesBalance: 3000,
  attentionReasons: [],
  nextChange: null,
};

function pageOf(
  rows: OperatorPaymentReadiness[],
  total = rows.length,
  summary: OperatorPaymentReadinessSummary = summaryBase,
): PageResult {
  return {
    data: rows,
    pagination: { page: 1, limit: 25, total, totalPages: 1 },
    summary,
  };
}

describe("OperatorPaymentsOperatorsPage F3", () => {
  beforeEach(() => {
    mockPermissions.granted = new Set([
      "settlements.read",
      "settlements.update",
    ]);
    mockList.mockReset();
    const summary = { ...summaryBase, needsAttention: 1, all: 41 };
    attentionResponses.needs_attention = pageOf([attentionRow], 1, summary);
    attentionResponses.all = pageOf([attentionRow, readyRow], 41, summary);
    attentionResponses.no_template = pageOf([attentionRow], 1, summary);
    attentionResponses.scheduled = pageOf([], 0, summary);
    attentionResponses.ready = pageOf([readyRow], 37, summary);
  });

  it("default chip = Requieren atención cuando summary lo indica; tabla full-bleed + ficha Sheet", async () => {
    const user = userEvent.setup();
    renderWithTheme(<OperatorPaymentsOperatorsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("operators-chip-needs_attention")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });

    expect(screen.getByRole("heading", { name: copy.title })).toBeInTheDocument();
    expect(screen.getByTestId("operators-row-emp-m")).toBeInTheDocument();
    expect(screen.queryByTestId("operators-readiness-panel")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.assignBatch }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("operators-chip-all")).toHaveTextContent("41");
    expect(screen.getByTestId("operators-chip-no_template")).toHaveTextContent("1");

    await user.click(screen.getByTestId("operators-row-emp-m"));
    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("operators-readiness-panel")).toBeInTheDocument();
    expect(screen.getByTestId("operators-panel-tabs")).toBeInTheDocument();
  });

  it("chip Sin tarifa usa status=no_template (una sola query de lista)", async () => {
    const user = userEvent.setup();
    renderWithTheme(<OperatorPaymentsOperatorsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("operators-chip-no_template")).toBeInTheDocument();
    });

    await user.click(screen.getByTestId("operators-chip-no_template"));

    await waitFor(() => {
      expect(mockList).toHaveBeenCalledWith(
        expect.objectContaining({ attention: "all", status: "no_template" }),
      );
    });
  });

  it("default chip = Todos cuando nadie requiere atención", async () => {
    const summary = {
      all: 1,
      noTemplate: 0,
      scheduled: 0,
      needsAttention: 0,
    };
    attentionResponses.all = pageOf([readyRow], 1, summary);
    attentionResponses.needs_attention = pageOf([], 0, summary);

    renderWithTheme(<OperatorPaymentsOperatorsPage />);

    await waitFor(() => {
      expect(screen.getByTestId("operators-chip-all")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
  });

  it("columna Próximo cambio y acción Ver cambio", async () => {
    const scheduled: OperatorPaymentReadiness = {
      ...readyRow,
      employeeId: "emp-l",
      fullName: "Laura Ortiz",
      nextChange: {
        assignmentId: "asg-1",
        templateName: "Foráneo estándar",
        templateVersion: 2,
        effectiveFrom: "2026-12-16",
      },
    };
    const summary = { ...summaryBase, scheduled: 1, needsAttention: 1 };
    attentionResponses.needs_attention = pageOf([scheduled], 1, summary);
    attentionResponses.all = pageOf([scheduled], 1, summary);

    renderWithTheme(<OperatorPaymentsOperatorsPage />);
    await screen.findByTestId("operators-row-emp-l");
    const table = screen.getByTestId("operators-table");
    expect(
      within(table).getByRole("columnheader", { name: copy.columns.nextChange }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("operators-row-action-emp-l")).toHaveTextContent(
      copy.viewScheduled,
    );
  });
});

describe("OperatorPaymentsOperatorsPage F4-P2-1 deep-links", () => {
  beforeEach(() => {
    mockList.mockReset();
    mockFichaLookup.data = null;
    mockFichaLookup.isSuccess = false;
    mockFichaLookup.isError = false;
    const summary = { ...summaryBase, needsAttention: 1, all: 41 };
    attentionResponses.needs_attention = pageOf([attentionRow], 1, summary);
    attentionResponses.all = pageOf([attentionRow, readyRow], 41, summary);
    attentionResponses.no_template = pageOf([attentionRow], 1, summary);
    attentionResponses.scheduled = pageOf([], 0, summary);
    attentionResponses.ready = pageOf([readyRow], 37, summary);
  });

  it("?ficha= abre la ficha sin Sheet Cambiar tarifa (sin canAssign)", async () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?ficha=emp-m"],
    });

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(screen.queryByTestId("change-tariff-sheet-open")).not.toBeInTheDocument();
  });

  it("TB2-P2-1: ?ficha= de operador Listo abre ficha aunque el chip default sea atención", async () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    // Solo atención en needs_attention; Listo solo aparece en all.
    attentionResponses.needs_attention = pageOf([attentionRow], 1, summaryBase);
    attentionResponses.all = pageOf([attentionRow, readyRow], 41, summaryBase);
    mockFichaLookup.data = readyRow;
    mockFichaLookup.isSuccess = true;

    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?ficha=emp-j"],
    });

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(screen.queryByTestId("change-tariff-sheet-open")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("operators-chip-all")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });
  });

  it("TB3-P3-4: ?ficha= usa lookup paginado (no se limita a la 1.ª página)", async () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    attentionResponses.needs_attention = pageOf([attentionRow], 1, summaryBase);
    attentionResponses.all = pageOf([attentionRow], 150, summaryBase);
    // Operador solo disponible vía lookup (simula página 2+).
    mockFichaLookup.data = readyRow;
    mockFichaLookup.isSuccess = true;

    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?ficha=emp-j"],
    });

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(mockList).toHaveBeenCalledWith(
      expect.objectContaining({ fichaEmployeeId: "emp-j", pageSize: 100 }),
    );
  });

  it("?employee= con canAssign abre ficha + Cambiar tarifa", async () => {
    mockPermissions.granted = new Set(["settlements.read", "settlements.update"]);
    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?employee=emp-m"],
    });

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(await screen.findByTestId("change-tariff-sheet-open")).toBeInTheDocument();
  });

  it.each([
    ["vigente", "2026-09-01", "tpl-1"],
    ["programada", "2999-01-04", "sin actual"],
  ])("pasa al Sheet la tarifa actual solo si ya empezó (%s)", async (_case, effectiveFrom, shown) => {
    mockPermissions.granted = new Set(["settlements.read", "settlements.update"]);
    const row: OperatorPaymentReadiness = {
      ...readyRow,
      template: { ...readyRow.template!, effectiveFrom },
    };
    attentionResponses.needs_attention = pageOf([row], 1);
    attentionResponses.all = pageOf([row], 1);
    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?employee=emp-j"],
    });

    await waitFor(() => {
      expect(screen.getByTestId("change-tariff-sheet-open")).toHaveTextContent(shown);
    });
  });

  it("?employee= sin canAssign no abre ficha ni Sheet", async () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    renderWithTheme(<OperatorPaymentsOperatorsPage />, {
      route: ["/finance/operator-payments/operators?employee=emp-m"],
    });

    await waitFor(() => {
      expect(screen.getByTestId("operators-row-emp-m")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("operators-ficha-sheet")).not.toBeInTheDocument();
    expect(screen.queryByTestId("change-tariff-sheet-open")).not.toBeInTheDocument();
  });
});

describe("OperatorPaymentsOperatorsPage F8 (D15)", () => {
  beforeEach(() => {
    mockPermissions.granted = new Set(["settlements.read", "settlements.update"]);
    mockList.mockReset();
    const summary = summaryBase;
    attentionResponses.needs_attention = pageOf([attentionRow], 1, summary);
    attentionResponses.all = pageOf([attentionRow, readyRow], 41, summary);
  });
  afterEach(() => {
    mockPaySchedule.enabled = false;
    mockPaySchedule.schedule = new Map();
  });

  it("sin datos de corrida no muestra «Próximo pago»", async () => {
    renderWithTheme(<OperatorPaymentsOperatorsPage />);
    await screen.findByTestId("operators-row-emp-m");
    const table = screen.getByTestId("operators-table");
    expect(
      within(table).queryByRole("columnheader", { name: copy.columns.nextPay }),
    ).not.toBeInTheDocument();
  });

  it("con datos de corrida muestra el próximo pago", async () => {
    mockPaySchedule.enabled = true;
    mockPaySchedule.schedule = new Map([["emp-m", { nextPay: "2026-12-11", owedSince: "2026-11-23" }]]);
    renderWithTheme(<OperatorPaymentsOperatorsPage />);
    await screen.findByTestId("operators-row-emp-m");
    const table = screen.getByTestId("operators-table");
    expect(
      within(table).getByRole("columnheader", { name: copy.columns.nextPay }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("operators-next-pay-emp-m")).toHaveTextContent("Vie 11 dic");
  });
});
