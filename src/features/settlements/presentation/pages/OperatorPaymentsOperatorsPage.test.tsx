import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router-dom";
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
    mockPermissions: { granted: new Set<string>(), role: "admin" },
  };
});

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    role: mockPermissions.role,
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

const mockListState = vi.hoisted(() => ({
  isError: false,
  isLoading: false,
  refetch: vi.fn(),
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
    if (!enabled || mockListState.isError || mockListState.isLoading) {
      return {
        data: undefined,
        isLoading: mockListState.isLoading,
        isFetching: mockListState.isLoading,
        isError: mockListState.isError,
        isSuccess: false,
        refetch: mockListState.refetch,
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
      refetch: mockListState.refetch,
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
    operators: { employeeId: string; currentTemplate?: { id: string } | null }[];
  }) =>
    open ? (
      <div
        data-testid="change-tariff-sheet-open"
        data-employees={operators.map((operator) => operator.employeeId).join(",")}
      >
        {operators.map((operator) => operator.currentTemplate?.id ?? "sin actual").join(",")}
      </div>
    ) : null,
  ScheduledChangeSheet: () => null,
}));

const mockPaySchedule = vi.hoisted(() => ({
  enabled: false,
  isLoading: false,
  refresh: vi.fn(),
  schedule: new Map<
    string,
    { nextPay: string | null; blockedByTariff: boolean; owedSince: string | null }
  >(),
}));

vi.mock("../hooks/useOperatorPaySchedule", () => ({
  useOperatorPaySchedule: () => ({ ...mockPaySchedule, failed: false }),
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
  totalPages = 1,
): PageResult {
  return {
    data: rows,
    pagination: { page: 1, limit: 25, total, totalPages },
    summary,
  };
}

const ROUTE = "/finance/operator-payments/operators";

/** Deja la URL y el `state` a la vista de la prueba. */
function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location" data-state={JSON.stringify(location.state)}>
      {`${location.pathname}${location.search}`}
    </output>
  );
}

function renderPage(query = "") {
  return renderWithTheme(
    <>
      <Routes>
        <Route path={ROUTE} element={<OperatorPaymentsOperatorsPage />} />
        <Route path="*" element={null} />
      </Routes>
      <LocationProbe />
    </>,
    { route: [`${ROUTE}${query}`] },
  );
}

const bucketTab = (name: string) => screen.getByRole("tab", { name: new RegExp(name) });
const currentUrl = () => screen.getByTestId("location").textContent;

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

  it("bucket inicial = Requieren atención cuando summary lo indica; tabla full-bleed + ficha Sheet", async () => {
    const user = userEvent.setup();
    renderWithTheme(<OperatorPaymentsOperatorsPage />);

    await waitFor(() => {
      expect(bucketTab("Requieren atención")).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });

    expect(screen.getByRole("heading", { name: copy.title })).toBeInTheDocument();
    expect(screen.getByTestId("operators-row-emp-m")).toBeInTheDocument();
    expect(screen.queryByTestId("operators-readiness-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("operators-selection-bar")).not.toBeInTheDocument();
    expect(bucketTab("Todos")).toHaveTextContent("41");
    expect(bucketTab("Sin tarifa")).toHaveTextContent("1");

    await user.click(screen.getByTestId("operators-row-emp-m"));
    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("operators-readiness-panel")).toBeInTheDocument();
    expect(screen.getByTestId("operators-panel-tabs")).toBeInTheDocument();
  });

  it("bucket Sin tarifa usa status=no_template (una sola query de lista)", async () => {
    const user = userEvent.setup();
    renderWithTheme(<OperatorPaymentsOperatorsPage />);

    await waitFor(() => {
      expect(bucketTab("Sin tarifa")).toBeInTheDocument();
    });

    await user.click(bucketTab("Sin tarifa"));

    await waitFor(() => {
      expect(mockList).toHaveBeenCalledWith(
        expect.objectContaining({ attention: "all", status: "no_template" }),
      );
    });
  });

  it("bucket inicial = Todos cuando nadie requiere atención", async () => {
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
      expect(bucketTab("Todos")).toHaveAttribute(
        "aria-selected",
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

  it("TB2-P2-1: ?ficha= de operador Listo abre ficha aunque el bucket inicial sea atención", async () => {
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
      expect(bucketTab("Todos")).toHaveAttribute(
        "aria-selected",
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
    mockPaySchedule.schedule = new Map([["emp-m", { nextPay: "2026-12-11", blockedByTariff: false, owedSince: "2026-11-23" }]]);
    renderWithTheme(<OperatorPaymentsOperatorsPage />);
    await screen.findByTestId("operators-row-emp-m");
    const table = screen.getByTestId("operators-table");
    expect(
      within(table).getByRole("columnheader", { name: copy.columns.nextPay }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("operators-next-pay-emp-m")).toHaveTextContent("Vie 11 dic");
  });
});

describe("OperatorPaymentsOperatorsPage workbench", () => {
  const nextChange = {
    assignmentId: "asg-1",
    templateName: "Local estándar",
    templateVersion: 3,
    effectiveFrom: "2027-01-04",
  };
  const noClabeRow: OperatorPaymentReadiness = {
    ...readyRow,
    employeeId: "emp-h",
    fullName: "Héctor Vázquez",
    status: "no_clabe",
    hasClabe: false,
    attentionReasons: ["no_clabe"],
  };
  const calm = { all: 4, noTemplate: 0, scheduled: 0, needsAttention: 0 };

  beforeEach(() => {
    mockPermissions.granted = new Set(["settlements.read", "settlements.update"]);
    mockPermissions.role = "admin";
    mockList.mockReset();
    attentionResponses.needs_attention = pageOf([attentionRow, noClabeRow], 2);
    attentionResponses.all = pageOf([attentionRow, noClabeRow, readyRow], 41, summaryBase, 2);
    attentionResponses.no_template = pageOf([attentionRow], 1);
    attentionResponses.scheduled = pageOf([], 0);
  });
  afterEach(() => {
    mockPermissions.role = "admin";
    mockListState.isError = false;
    mockListState.isLoading = false;
    mockListState.refetch.mockReset();
    mockPaySchedule.isLoading = false;
  });

  it("escribe el bucket inicial en la URL; uno desconocido se corrige", async () => {
    renderPage("?bucket=ready");
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=needs_attention`));
  });

  it("`bucket=all` sobrevive a la recarga y a «Limpiar filtros» (CA18)", async () => {
    const user = userEvent.setup();
    renderPage("?bucket=all&search=zzz&tariff=Otra&role=helper");
    expect(bucketTab("Todos")).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText(copy.emptyFilteredPage.title)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: copy.clearFilters }));
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=all`));
    expect(screen.getByTestId("operators-row-emp-j")).toBeInTheDocument();
  });

  it("ST-22: la búsqueda avisa que solo revisa esta página, si hay más de una", async () => {
    const view = renderPage("?bucket=all&search=juan");
    expect(
      await screen.findByText("La búsqueda revisa solo los 3 operadores de esta página."),
    ).toBeInTheDocument();
    view.unmount();

    const noSearch = renderPage("?bucket=all");
    await screen.findByTestId("operators-row-emp-j");
    expect(screen.queryByTestId("operators-search-scope")).not.toBeInTheDocument();
    noSearch.unmount();

    renderPage("?bucket=needs_attention&search=salas");
    await screen.findByTestId("operators-row-emp-m");
    expect(screen.queryByTestId("operators-search-scope")).not.toBeInTheDocument();
  });

  it("filtro sin coincidencias con una sola página no habla de otras", async () => {
    renderPage("?bucket=needs_attention&search=zzz");
    expect(await screen.findByText(copy.emptyFiltered.title)).toBeInTheDocument();
  });

  it.each([
    ["needs_attention", copy.emptyBuckets.needs_attention.title],
    ["no_template", copy.emptyBuckets.no_template.title],
    ["scheduled", copy.emptyBuckets.scheduled.title],
  ])("bucket explícito %s en 0: su vacío y «Ver todos» (CA17)", async (bucket, title) => {
    const user = userEvent.setup();
    attentionResponses[bucket] = pageOf([], 0, calm);
    renderPage(`?bucket=${bucket}&search=zzz`);
    expect(await screen.findByText(title)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: copy.viewAll }));
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=all`));
  });

  it("sin operadores: el vacío general, sin botón", async () => {
    attentionResponses.no_template = pageOf([], 0, { ...calm, all: 0 });
    renderPage("?bucket=no_template");
    expect(await screen.findByText(copy.emptyAllTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.viewAll })).not.toBeInTheDocument();
  });

  it("una página que ya no existe va a la última válida", async () => {
    renderPage("?bucket=all&page=9");
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=all&page=2`));
  });

  it("error sin conteo previo: sin riel ni ceros, con «Reintentar»", async () => {
    const user = userEvent.setup();
    mockListState.isError = true;
    renderPage();
    expect(screen.getByText("No se pudieron cargar los operadores")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.retry }));
    expect(mockListState.refetch).toHaveBeenCalled();
  });

  it("al cambiar de bucket el riel conserva el conteo mientras carga", async () => {
    const user = userEvent.setup();
    renderPage("?bucket=needs_attention");
    mockListState.isLoading = true;
    await user.click(bucketTab("Todos"));
    expect(screen.getByTestId("operators-table-loading")).toBeInTheDocument();
    expect(bucketTab("Todos")).toHaveTextContent("41");
    expect(bucketTab("Todos")).toBeEnabled();
  });

  it("mientras carga la corrida no dice «Fuera de la corrida»", async () => {
    mockPaySchedule.isLoading = true;
    renderPage("?bucket=all");
    expect(
      screen.getByRole("columnheader", { name: copy.columns.nextPay }),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.notInPayRun)).not.toBeInTheDocument();
  });

  it("lote: barra, casilla a medias y una sola acción con lo marcado", async () => {
    const user = userEvent.setup();
    renderPage("?bucket=all");
    await user.click(screen.getByTestId("operators-select-emp-m"));
    await user.click(screen.getByTestId("operators-select-emp-j"));

    expect(screen.getByTestId("operators-select-all")).toHaveAttribute(
      "aria-checked",
      "mixed",
    );
    expect(screen.getByTestId("operators-row-emp-j")).toHaveClass("bg-primary-50");
    expect(screen.getByTestId("operators-selection-bar")).toHaveTextContent("2 seleccionados");

    await user.click(screen.getByTestId("operators-bulk-change"));
    expect(screen.getByTestId("change-tariff-sheet-open")).toHaveAttribute(
      "data-employees",
      "emp-m,emp-j",
    );
  });

  it("la selección se limpia al cambiar de página y de bucket", async () => {
    const user = userEvent.setup();
    renderPage("?bucket=all");
    await user.click(screen.getByTestId("operators-select-emp-m"));
    await user.click(screen.getByRole("button", { name: /siguiente/i }));
    await waitFor(() => expect(currentUrl()).toContain("page=2"));
    expect(screen.queryByTestId("operators-selection-bar")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("operators-select-emp-m"));
    await user.click(bucketTab("Sin tarifa"));
    expect(currentUrl()).toBe(`${ROUTE}?bucket=no_template`);
    expect(screen.queryByTestId("operators-selection-bar")).not.toBeInTheDocument();
  });

  /** Elige una opción de un `Select` de filtro por teclado (jsdom no abre Radix con el puntero). */
  const pick = async (user: ReturnType<typeof userEvent.setup>, testId: string, name: string) => {
    screen.getByTestId(testId).focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("option", { name }));
  };
  it.each<[string, (user: ReturnType<typeof userEvent.setup>) => Promise<void>, string]>([
    ["la búsqueda", (user) => user.type(screen.getByPlaceholderText(copy.searchPlaceholder), "Juan"), "search=Juan"],
    ["Tarifa", (user) => pick(user, "operators-filter-tariff", "Foráneo estándar"), "tariff="],
    ["Puesto", (user) => pick(user, "operators-filter-role", "Operador"), "role=operator"],
  ])("la selección se limpia al cambiar %s (QA-65)", async (_name, change, param) => {
    const user = userEvent.setup();
    renderPage("?bucket=all");
    await user.click(screen.getByTestId("operators-select-emp-j"));
    expect(screen.getByTestId("operators-selection-bar")).toBeInTheDocument();
    await change(user);
    await waitFor(() => expect(currentUrl()).toContain(param));
    await waitFor(() =>
      expect(screen.queryByTestId("operators-selection-bar")).not.toBeInTheDocument(),
    );
  });

  it("si al recargar sale un operador marcado, no se cuenta ni se envía (QA-65)", async () => {
    const user = userEvent.setup();
    renderPage("?bucket=all");
    await user.click(screen.getByTestId("operators-select-emp-m"));
    await user.click(screen.getByTestId("operators-select-emp-j"));
    attentionResponses.all = pageOf([noClabeRow, readyRow], 2);
    await user.click(screen.getByTestId("operators-select-emp-h"));
    expect(screen.getByTestId("operators-selection-bar")).toHaveTextContent("2 seleccionados");
    await user.click(screen.getByTestId("operators-bulk-change"));
    expect(screen.getByTestId("change-tariff-sheet-open")).toHaveAttribute(
      "data-employees",
      "emp-h,emp-j",
    );
  });

  it("«Actualizar» recarga la lista y el corte (QA-64)", async () => {
    const user = userEvent.setup();
    mockPaySchedule.refresh.mockReset().mockResolvedValue(undefined);
    renderPage("?bucket=all");
    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(mockListState.refetch).toHaveBeenCalledTimes(1);
    expect(mockPaySchedule.refresh).toHaveBeenCalledTimes(1);
  });

  it("sin permiso: ni casillas ni acción; la fila abre la ficha (CA16)", async () => {
    const user = userEvent.setup();
    mockPermissions.granted = new Set(["settlements.read"]);
    renderPage("?bucket=all");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: copy.columns.action }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId("operators-row-emp-m"));
    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
  });

  it("Sin CLABE con cambio: insignia del pendiente en la tabla (CA10)", async () => {
    attentionResponses.needs_attention = pageOf([{ ...noClabeRow, nextChange }], 1);
    renderPage("?bucket=needs_attention");
    const row = screen.getByTestId("operators-row-emp-h");
    expect(within(row).getByText("Sin CLABE")).toBeInTheDocument();
    expect(within(row).getByText("Local estándar v3")).toBeInTheDocument();
    expect(within(row).queryByText("Cambio programado")).not.toBeInTheDocument();
  });

  it("solo tarifa futura: «En uso» con «—» y la futura una vez, en «Próximo cambio»", () => {
    const scheduledRow: OperatorPaymentReadiness = {
      ...readyRow,
      employeeId: "emp-e",
      fullName: "Esteban Ku",
      status: "template_scheduled",
      template: {
        id: "tpl-l3",
        name: "Local estándar",
        version: 3,
        effectiveFrom: "2027-01-04",
        payability: "active",
      },
      attentionReasons: ["template_scheduled"],
      nextChange,
    };
    attentionResponses.needs_attention = pageOf([scheduledRow], 1);
    renderPage("?bucket=needs_attention");
    const cells = within(screen.getByTestId("operators-row-emp-e")).getAllByRole("cell");
    // Casilla · Nombre · Tarifa en uso · Próximo cambio
    expect(cells[2]).toHaveTextContent(/^—$/);
    expect(cells[3]).toHaveTextContent("Local estándar v3");
    expect(screen.getByTestId("operators-row-action-emp-e")).toHaveTextContent(
      copy.viewScheduled,
    );
  });

  it("Contador: «Completar CLABE» va a editar con regreso y no abre la ficha (CA14)", async () => {
    const user = userEvent.setup();
    mockPermissions.role = "accountant";
    renderPage("?bucket=needs_attention");
    await user.click(screen.getByRole("button", { name: copy.completeClabe }));
    expect(currentUrl()).toBe("/employees/emp-h/edit");
    expect(JSON.parse(screen.getByTestId("location").dataset.state!)).toEqual({
      from: `${ROUTE}?bucket=needs_attention`,
      fromLabel: copy.title,
    });
    expect(screen.queryByTestId("operators-ficha-sheet")).not.toBeInTheDocument();
  });

  it("Gerente: «Ver ficha», y la ficha no enlaza a capturar la CLABE (CA15)", async () => {
    const user = userEvent.setup();
    mockPermissions.role = "manager";
    renderPage("?bucket=needs_attention");
    expect(screen.queryByRole("button", { name: copy.completeClabe })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.viewFicha }));
    const ficha = await screen.findByTestId("operators-ficha-sheet");
    expect(within(ficha).getByText(copy.panel.stepAccountMissingReadOnly)).toBeInTheDocument();
    expect(screen.queryByTestId("change-tariff-sheet-open")).not.toBeInTheDocument();
  });

  it("?ficha= deja la URL en Todos, página 1", async () => {
    renderPage("?ficha=emp-j&bucket=needs_attention&page=2");
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=all`));
    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
  });

  it("?employee=a,b pasa todos al Sheet y limpia la URL", async () => {
    renderPage("?employee=emp-m,emp-h");
    expect(await screen.findByTestId("change-tariff-sheet-open")).toHaveAttribute(
      "data-employees",
      "emp-m,emp-h",
    );
    expect(screen.getByTestId("operators-ficha-sheet")).toBeInTheDocument();
    await waitFor(() => expect(currentUrl()).toBe(`${ROUTE}?bucket=needs_attention`));
  });
});
