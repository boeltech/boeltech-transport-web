import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { FinanceInvoiceListItem } from "@features/finance/domain";

import { financeCopy } from "../copy";
import { CLIENT_PORTAL_INVOICES_ORIENTATION_STORAGE_KEY } from "../components/ClientPortalInvoicesOrientationAlert";
import { FinanceInvoicesPage } from "./FinanceInvoicesPage";
import {
  currentMonthKey,
  formatMonthLabel,
  formatMonthLongLabel,
  monthBounds,
} from "../utils/invoiceListPeriod";

// Radix Select en jsdom (mismo patrón que finance/settlements tests).
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};

const {
  mockUseAuth,
  mockHasPermission,
  mockCanShowInvoiceFromTripCta,
  mockIsFinanceAnalyticsEnabled,
  mockUseFinanceSummary,
  mockUseFinanceInvoicesList,
  mockUseClientInvoicePayments,
  mockNavigate,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockHasPermission: vi.fn((_resource: string, _action: string) => false),
  mockCanShowInvoiceFromTripCta: vi.fn((..._args: unknown[]) => false),
  mockIsFinanceAnalyticsEnabled: vi.fn((..._args: unknown[]) => false),
  mockUseFinanceSummary: vi.fn((): { data: unknown; isLoading: boolean } => ({
    data: undefined,
    isLoading: false,
  })),
  mockUseFinanceInvoicesList: vi.fn(),
  mockUseClientInvoicePayments: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
    hasRole: () => false,
  }),
  useRole: () => mockUseAuth()?.user?.role ?? "admin",
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const mod = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...mod,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@shared/hooks", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...mod,
    useToast: () => ({ toast: vi.fn() }),
    useQueryErrorToast: () => undefined,
  };
});

vi.mock("@features/trips", () => ({
  InvoiceableTripPickerSheet: () => null,
}));

vi.mock("@features/trips/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/trips/application")>();
  return {
    ...actual,
    useInvoiceableWorkbenchSummary: () => ({
      data: { total: 0 },
      isLoading: false,
    }),
  };
});

vi.mock("@features/invoicing/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/invoicing/application")>();
  return {
    ...actual,
    useConsultPac: () => ({ mutate: vi.fn(), isPending: false }),
  };
});

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: {
    resumeSubstitutionCancel: vi.fn(),
  },
}));

vi.mock("@features/invoicing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/invoicing")>();
  return {
    ...actual,
    canShowInvoiceFromTripCta: (...args: unknown[]) =>
      mockCanShowInvoiceFromTripCta(...args),
    InvoiceBulkDownloadSheet: () => null,
    useStampingReadiness: () => ({
      data: {
        preparation: {
          identity: "ready",
          certificate: "ready",
          certificateDaysRemaining: 120,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 420,
          used: 382,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-11-30",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
      },
      isLoading: false,
      isError: false,
    }),
  };
});

vi.mock("@features/finance/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/finance/application")>();
  return {
    ...actual,
    isFinanceAnalyticsEnabled: (...args: unknown[]) =>
      mockIsFinanceAnalyticsEnabled(...args),
    useFinanceInvoicesList: (...args: unknown[]) =>
      mockUseFinanceInvoicesList(...args),
    useClientInvoicePayments: (...args: unknown[]) =>
      mockUseClientInvoicePayments(...args),
    useFinanceSummary: () => mockUseFinanceSummary(),
    // useFinanceListingFilters real — hotfix URL atómico (TEC T5)
  };
});

function emptyListResult() {
  return {
    data: {
      data: [] as FinanceInvoiceListItem[],
      pagination: { page: 1, totalPages: 1, total: 0, limit: 10 },
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  };
}

function buildInvoice(
  overrides: Partial<FinanceInvoiceListItem> = {},
): FinanceInvoiceListItem {
  return {
    id: "inv-42",
    serie: "A",
    folio: 42,
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Demo",
    clientId: "client-1",
    issuedAt: "2026-08-01T12:00:00.000Z",
    dueDate: null,
    paymentMethod: "PUE",
    total: 1160,
    balanceDue: 1160,
    totalPaid: 0,
    tripCodes: ["TRP-001"],
    status: "stamped",
    portalPaymentStatus: "por_pagar",
    dispatchSentAt: null,
    ...overrides,
  };
}

function emptyPaymentsResult() {
  return {
    data: {
      data: [],
      pagination: { page: 1, totalPages: 1, total: 0, limit: 50 },
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  };
}

function LocationEcho() {
  const loc = useLocation();
  return (
    <div data-testid="loc-echo">
      {loc.pathname}
      {loc.search}
      {loc.state != null ? JSON.stringify(loc.state) : ""}
    </div>
  );
}

function renderPage(role: string, route = "/finance/invoices") {
  mockUseAuth.mockReturnValue({ user: { role } });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <LocationEcho />
        <Routes>
          <Route path="/finance/invoices" element={<FinanceInvoicesPage />} />
          <Route path="/invoices/:id" element={<div>invoice-detail</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FinanceInvoicesPage — portal F7", () => {
  beforeEach(() => {
    window.localStorage.removeItem(
      CLIENT_PORTAL_INVOICES_ORIENTATION_STORAGE_KEY,
    );
    mockNavigate.mockReset();
    mockHasPermission.mockReturnValue(false);
    mockCanShowInvoiceFromTripCta.mockReturnValue(false);
    mockIsFinanceAnalyticsEnabled.mockReturnValue(false);
    mockUseFinanceSummary.mockReturnValue({ data: undefined, isLoading: false });
    mockUseFinanceInvoicesList.mockReturnValue(emptyListResult());
    mockUseClientInvoicePayments.mockReturnValue(emptyPaymentsResult());
  });

  it("titula Mis facturas con tabs Facturas|Pagos y sin Nueva factura", () => {
    renderPage("client");

    expect(
      screen.getByRole("heading", { name: financeCopy.page.portal.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: financeCopy.page.portal.invoicesTab }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: financeCopy.page.portal.paymentsTab }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(financeCopy.page.clientOrientation.title),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(financeCopy.page.portal.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: financeCopy.invoices.newInvoiceCta.label,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Descarga masiva/i }),
    ).not.toBeInTheDocument();
  });

  it("pasa excludeDrafts en el listado portal", () => {
    renderPage("client");
    expect(mockUseFinanceInvoicesList).toHaveBeenCalled();
    const filters = mockUseFinanceInvoicesList.mock.calls[0]?.[0] as {
      excludeDrafts?: boolean;
    };
    expect(filters.excludeDrafts).toBe(true);
  });
});

describe("FinanceInvoicesPage — Workbench F1", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockHasPermission.mockImplementation(
      (resource: string, action: string) =>
        (resource === "finance" && action === "read") ||
        (resource === "invoices" && action === "execute"),
    );
    mockCanShowInvoiceFromTripCta.mockReturnValue(true);
    mockIsFinanceAnalyticsEnabled.mockReturnValue(true);
    mockUseFinanceSummary.mockReturnValue({
      data: {
        totalReceivable: 0,
        collectedThisMonth: 0,
        totalOverdue: 0,
        expensesThisMonth: 0,
        invoicesByStatus: {
          draft: 2,
          stamped: 5,
          cancellationPending: 0,
          cancelled: 1,
        },
      },
      isLoading: false,
    });
    mockUseFinanceInvoicesList.mockReturnValue(emptyListResult());
    mockUseClientInvoicePayments.mockReturnValue(emptyPaymentsResult());
  });

  it("usa shell EmptyState, Por facturar · N y Descarga masiva outline (R11)", () => {
    renderPage("admin");

    expect(
      screen.getByRole("heading", { name: financeCopy.invoices.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(financeCopy.invoices.description),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: financeCopy.invoices.newInvoiceCta.label,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: financeCopy.invoices.workbench.goInvoiceableWithCount(0),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Descarga masiva/i }),
    ).toBeInTheDocument();
    // No empty local de tabla (celda "No se encontraron…").
    expect(
      screen.queryByText("No se encontraron facturas."),
    ).not.toBeInTheDocument();
  });

  it("empty de bucket vacío ≠ empty de filtros (P1.2)", () => {
    renderPage("admin", "/finance/invoices?bucket=requires_attention");

    expect(
      screen.getByText(
        financeCopy.invoices.empty.byBucket.requires_attention.title,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(financeCopy.invoices.empty.withFilters),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: financeCopy.invoices.empty.clearFilters,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: financeCopy.invoices.workbench.goInvoiceableEmpty,
      }),
    ).toBeInTheDocument();
  });

  it("X25: toolbar staff usa ListingFilterPanel «Filtros» (no 3 selects sueltos)", () => {
    renderPage("admin");

    expect(
      screen.getByRole("button", {
        name: new RegExp(financeCopy.invoices.workbench.showFilters, "i"),
      }),
    ).toBeInTheDocument();
    // Selects del panel cerrados: no hay combobox Tipo/Cobro/Mes visibles.
    expect(
      screen.queryByRole("combobox", {
        name: financeCopy.invoices.tipo.filterLabel,
      }),
    ).not.toBeInTheDocument();
  });

  it("W23: sin bucket la lista usa el Mes del pipe, el pie lo dice y Canceladas es «historial»", () => {
    const monthKey = currentMonthKey();
    const bounds = monthBounds(monthKey)!;
    mockUseFinanceInvoicesList.mockClear();
    mockUseFinanceInvoicesList.mockReturnValue({
      ...emptyListResult(),
      data: {
        data: [buildInvoice({ issuedAt: `${bounds.dateFrom}T18:00:00.000Z` })],
        pagination: { page: 1, totalPages: 1, total: 1, limit: 10 },
        meta: {
          bucketCounts: {
            requiresAttention: 0,
            drafts: 0,
            unsent: 0,
            vigentes: 1,
            cancellationPending: 0,
            cancelled: 3,
          },
        },
      },
    });

    renderPage("admin");

    const listCall = mockUseFinanceInvoicesList.mock.calls.find(
      ([f]) => !(f as { includeBucketCounts?: boolean }).includeBucketCounts,
    )?.[0] as { dateFrom?: string; dateTo?: string };
    expect(listCall.dateFrom).toBe(bounds.dateFrom);
    expect(listCall.dateTo).toBe(bounds.dateTo);

    expect(screen.getByTestId("invoices-list-footer")).toHaveTextContent(
      financeCopy.invoices.listFooter.inMonth(1, formatMonthLongLabel(monthKey)),
    );
    expect(
      screen.getByText(
        financeCopy.invoices.workbench.bucketDescriptions.cancelled,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        financeCopy.invoices.workbench.bucketMeta.inMonth(
          formatMonthLabel(monthKey),
        ),
      ),
    ).toBeInTheDocument();
  });

  it("W23: Canceladas abre sin mes (historial)", () => {
    mockUseFinanceInvoicesList.mockClear();
    renderPage("admin", "/finance/invoices?bucket=cancelled");
    const listCall = mockUseFinanceInvoicesList.mock.calls.find(
      ([f]) => (f as { status?: string }).status === "cancelled",
    )?.[0] as { dateFrom?: string };
    expect(listCall).toBeDefined();
    expect(listCall.dateFrom).toBeUndefined();
  });

  it("hotfix URL: clic bucket deja ?bucket= y no lo pisa el reset de mes", async () => {
    const user = userEvent.setup();
    renderPage("admin");

    await user.click(
      screen.getByRole("tab", {
        name: new RegExp(
          financeCopy.invoices.workbench.bucketLabels.vigentes,
          "i",
        ),
      }),
    );

    expect(screen.getByTestId("loc-echo")).toHaveTextContent("bucket=vigentes");
    const listCall = mockUseFinanceInvoicesList.mock.calls.find((call) => {
      const filters = call[0] as { status?: string; attention?: boolean };
      return filters?.status === "stamped" && !filters.attention;
    });
    expect(listCall?.[0]).toMatchObject({ status: "stamped" });
  });

  async function chooseSelectOption(
    user: ReturnType<typeof userEvent.setup>,
    comboboxName: string,
    optionName: string,
  ) {
    await user.click(screen.getByRole("combobox", { name: comboboxName }));
    const listbox = await screen.findByRole("listbox");
    await user.click(within(listbox).getByRole("option", { name: optionName }));
  }

  it("hotfix URL: Tipo / Cobro / Mes persisten en un gesto (commitSearch)", async () => {
    const user = userEvent.setup();
    renderPage("admin");

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(financeCopy.invoices.workbench.showFilters, "i"),
      }),
    );

    await chooseSelectOption(
      user,
      financeCopy.invoices.tipo.filterLabel,
      financeCopy.invoices.tipo.filterPrimary,
    );

    expect(screen.getByTestId("loc-echo")).toHaveTextContent(
      "tipo=primary_transport",
    );

    await chooseSelectOption(
      user,
      financeCopy.invoices.cobro.filterLabel,
      financeCopy.invoices.cobro.filterPue,
    );

    const echo = screen.getByTestId("loc-echo").textContent ?? "";
    expect(echo).toMatch(/tipo=primary_transport/);
    expect(echo).toMatch(/metodo=PUE/);

    await chooseSelectOption(
      user,
      financeCopy.invoices.month.filterLabel,
      financeCopy.invoices.month.filterAll,
    );

    const echoAfterMonth = screen.getByTestId("loc-echo").textContent ?? "";
    expect(echoAfterMonth).toMatch(/tipo=primary_transport/);
    expect(echoAfterMonth).toMatch(/metodo=PUE/);
    // Mes «Todos» con default all → param ausente o mes=all según default del bucket.
    expect(echoAfterMonth).not.toMatch(/mes=\d{4}-\d{2}/);

    const typedCall = mockUseFinanceInvoicesList.mock.calls
      .map((call) => call[0] as Record<string, unknown>)
      .find(
        (f) =>
          f.billingScope === "primary_transport" && f.paymentMethod === "PUE",
      );
    expect(typedCall).toBeTruthy();
  });

  it("hotfix URL: Limpiar filtros deja URL limpia de recortes en un navigate", async () => {
    const user = userEvent.setup();
    renderPage(
      "admin",
      "/finance/invoices?tipo=accessory&metodo=PPD&mes=all&page=2",
    );

    // Toolbar + empty-state secondary CTA comparten el mismo handler.
    await user.click(
      screen.getAllByRole("button", { name: "Limpiar filtros" })[0]!,
    );

    const echo = screen.getByTestId("loc-echo").textContent ?? "";
    expect(echo).not.toMatch(/tipo=/);
    expect(echo).not.toMatch(/metodo=/);
    expect(echo).not.toMatch(/cobro=/);
    expect(echo).not.toMatch(/mes=/);
  });

  it("muestra buckets por tarea y buscar en el workbench", () => {
    renderPage("admin");

    expect(
      screen.getByRole("tablist", {
        name: financeCopy.invoices.workbench.bucketsAriaLabel,
      }),
    ).toBeInTheDocument();
    const strip = screen.getByRole("tablist", {
      name: financeCopy.invoices.workbench.bucketsAriaLabel,
    });
    expect(strip.closest("[data-awareness-layout='pipe']")).not.toBeNull();
    expect(
      screen.getByRole("tab", {
        name: new RegExp(
          financeCopy.invoices.workbench.bucketLabels.requires_attention,
          "i",
        ),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", {
        name: new RegExp(
          financeCopy.invoices.workbench.bucketLabels.vigentes,
          "i",
        ),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(financeCopy.invoices.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: financeCopy.invoices.searchAriaLabel,
      }),
    ).toBeInTheDocument();
  });

  it("al ir a detalle propaga state.from con pathname+search (bucket/filtros)", async () => {
    const user = userEvent.setup();
    mockUseFinanceInvoicesList.mockReturnValue({
      ...emptyListResult(),
      data: {
        data: [buildInvoice()],
        pagination: { page: 1, totalPages: 1, total: 1, limit: 10 },
      },
    });

    renderPage("admin", "/finance/invoices?bucket=vigentes");

    // EntityListTable: navegación por Link primario (no useNavigate/onView).
    await user.click(screen.getByRole("link", { name: /A-42/i }));

    expect(screen.getByTestId("loc-echo")).toHaveTextContent("/invoices/inv-42");
    expect(screen.getByTestId("loc-echo")).toHaveTextContent(
      JSON.stringify({ from: "/finance/invoices?bucket=vigentes" }),
    );
  });
});
