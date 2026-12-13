import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { DispatchDocumentItem } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { FinanceDispatchPendingPanel } from "./FinanceDispatchPendingPanel";

const mockHasPermission = vi.fn();
const mockUseDispatchDocuments = vi.fn();

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: mockHasPermission }),
}));

vi.mock("@features/invoicing/application", () => ({
  useDispatchDocuments: (...args: unknown[]) =>
    mockUseDispatchDocuments(...args),
  useInvoiceSendRecipients: () => ({
    data: { recipients: [{ email: "facturas@cliente.mx" }] },
    isLoading: false,
    isError: false,
  }),
  usePaymentSendRecipients: () => ({
    data: { recipients: [] },
    isLoading: false,
    isError: false,
  }),
}));

function buildDocument(
  overrides: Partial<DispatchDocumentItem> = {},
): DispatchDocumentItem {
  return {
    id: "inv-1",
    documentKind: "invoice",
    clientId: "client-a",
    clientName: "Cliente A",
    receiverRfc: "XAXX010101000",
    folioLabel: "A-10",
    amount: 1160,
    currency: "MXN",
    stampedAt: "2026-08-01T12:00:00.000Z",
    dispatchSentAt: null,
    groupKey: "client-a",
    relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
              lastDispatch: null,
    ...overrides,
  };
}

function renderPanel(
  requestSend = vi.fn(),
  documents: DispatchDocumentItem[] = [
    buildDocument(),
    buildDocument({
      id: "inv-2",
      folioLabel: "A-11",
      clientId: "client-b",
      clientName: "Cliente B",
      receiverRfc: "XEXX010101000",
      groupKey: "client-b",
    }),
  ],
  queryOverrides: {
    isError?: boolean;
    refetch?: ReturnType<typeof vi.fn>;
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  } = {},
  initialEntry = "/finance/dispatch",
) {
  const refetch = queryOverrides.refetch ?? vi.fn();
  mockUseDispatchDocuments.mockReturnValue({
    data: queryOverrides.isError
      ? undefined
      : {
          data: documents,
          pagination: queryOverrides.pagination ?? {
            page: 1,
            limit: 25,
            total: documents.length,
            totalPages: 1,
          },
        },
    isLoading: false,
    isError: queryOverrides.isError ?? false,
    error: queryOverrides.isError ? new Error("load failed") : null,
    refetch,
    isFetching: false,
  });

  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    requestSend,
    refetch,
    ...render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <FinanceDispatchPendingPanel requestSend={requestSend} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

describe("FinanceDispatchPendingPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "invoices" && action === "execute",
    );
  });

  it("search usa placeholder corto, aria y ancho listing maduro", () => {
    const { container } = renderPanel();
    const copy = dispatchRunsCopy.workbench.pending;

    expect(
      screen.getByPlaceholderText(copy.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: copy.searchAriaLabel }),
    ).toBeInTheDocument();
    expect(container.querySelector(".sm\\:min-w-\\[20rem\\]")).toBeTruthy();
  });

  it("shows Enviar N with the correct count after multi-client selection", async () => {
    const user = userEvent.setup();
    const { requestSend } = renderPanel();

    await user.click(
      screen.getAllByRole("checkbox", { name: "Seleccionar A-10" })[0]!,
    );
    await user.click(
      screen.getAllByRole("checkbox", { name: "Seleccionar A-11" })[0]!,
    );

    const sendButton = screen.getByRole("button", {
      name: "Enviar 2 documentos",
    });
    expect(sendButton).toBeInTheDocument();
    expect(sendButton.closest(".sticky")).toBeNull();
    const table = screen.getByRole("table");
    expect(
      sendButton.compareDocumentPosition(table) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);

    await user.click(sendButton);
    expect(requestSend).toHaveBeenCalledTimes(1);
    expect(requestSend.mock.calls[0]![0]).toHaveLength(2);
  });

  it("renders typed REP rows with short seudofolio label", () => {
    renderPanel(vi.fn(), [
      buildDocument({
        id: "pay-1",
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        groupKey: "client-a",
      }),
    ]);

    expect(screen.getAllByText("REP-abcdef12").length).toBeGreaterThan(0);
    expect(
      screen.queryByText("Comprobante de pago (REP) · REP-abcdef12"),
    ).not.toBeInTheDocument();
  });

  it("exposes Filtros panel with Tipo select and closed value without Tipo: prefix", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: /Filtros/ }));
    expect(screen.getByLabelText("Tipo")).toBeInTheDocument();
    const typeSelect = screen.getByRole("combobox", {
      name: /Filtrar por tipo de documento/i,
    });
    expect(typeSelect).toHaveTextContent("Todos");
    expect(typeSelect).not.toHaveTextContent("Tipo:");
  });

  it("shows empty state when the pending queue is empty", () => {
    renderPanel(vi.fn(), []);

    expect(
      screen.getByText("Todos los documentos listos ya fueron enviados"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ver enviados" }),
    ).toBeInTheDocument();
  });

  it("queue load error uses DetailAlertCard with Reintentar in action", async () => {
    const user = userEvent.setup();
    const { refetch } = renderPanel(vi.fn(), [], {
      isError: true,
      refetch: vi.fn().mockResolvedValue(undefined),
    });

    expect(screen.getByText("No se pudo cargar la cola")).toBeInTheDocument();
    expect(
      screen.getByText(/Error al cargar los documentos por enviar/),
    ).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Reintentar" });
    await user.click(retry);
    expect(refetch).toHaveBeenCalled();
  });

  it("hides selection and CTA without invoices.execute", () => {
    mockHasPermission.mockReturnValue(false);
    renderPanel();

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Enviar/i }),
    ).not.toBeInTheDocument();
  });

  it("passes document_kind filter from URL to the list hook", () => {
    renderPanel(vi.fn(), [], {}, "/finance/dispatch?document_kind=rep");

    expect(mockUseDispatchDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "pending",
        documentKind: "rep",
      }),
    );
  });

  it("with data and one page: shows results summary and no pager controls", () => {
    const docs = Array.from({ length: 23 }, (_, i) =>
      buildDocument({
        id: `inv-${i + 1}`,
        folioLabel: `A-${i + 1}`,
        groupKey: `client-${i + 1}`,
        clientId: `client-${i + 1}`,
        clientName: `Cliente ${i + 1}`,
      }),
    );
    renderPanel(vi.fn(), docs, {
      pagination: { page: 1, limit: 25, total: 23, totalPages: 1 },
    });

    expect(screen.getByText(/Mostrando/)).toBeInTheDocument();
    expect(screen.getByText("1-23")).toBeInTheDocument();
    expect(screen.getByText("23")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Anterior" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Siguiente" }),
    ).not.toBeInTheDocument();
  });

  it("with totalPages > 1: shows pager; selection clears on page change", async () => {
    const user = userEvent.setup();
    const docs = Array.from({ length: 25 }, (_, i) =>
      buildDocument({
        id: `inv-${i + 1}`,
        folioLabel: `A-${i + 1}`,
        groupKey: `client-${i + 1}`,
        clientId: `client-${i + 1}`,
        clientName: `Cliente ${i + 1}`,
      }),
    );
    renderPanel(vi.fn(), docs, {
      pagination: { page: 1, limit: 25, total: 40, totalPages: 2 },
    });

    expect(screen.getByRole("button", { name: "Siguiente" })).toBeInTheDocument();

    await user.click(
      screen.getAllByRole("checkbox", { name: "Seleccionar A-1" })[0]!,
    );
    const sendOne = screen.getByRole("button", { name: "Enviar 1 documento" });
    expect(sendOne).toBeInTheDocument();
    expect(sendOne.closest(".sticky")).toBeNull();
    expect(
      sendOne.compareDocumentPosition(screen.getByRole("table")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(dispatchRunsCopy.workbench.pending.selectedHint)
        .length,
    ).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(
      screen.queryByRole("button", { name: /Enviar \d+ documento/ }),
    ).not.toBeInTheDocument();
  });
});
