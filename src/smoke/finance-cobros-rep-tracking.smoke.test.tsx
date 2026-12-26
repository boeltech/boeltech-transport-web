/**
 * Smoke — Cobros: bandeja «Cobros de hoy» + poll rep-status + excepciones
 * + F5 atajo N=1 Enviar comprobante (SendRepDialog + send-recipients mock).
 * Mock de hooks; no requiere backend ni worker.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  FinanceInvoiceListItem,
  FinanceOpenPpdSummary,
  FinanceRepExceptionItem,
  FinanceRepStatusItem,
} from "@features/finance/domain";
import { REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE } from "@features/finance/domain";
import { FinanceCobrosPage } from "@features/finance/presentation/pages/FinanceCobrosPage";
import {
  COBROS_TODAY_TRAY_STORAGE_KEY,
} from "@features/finance/presentation/utils/cobrosFollowThrough";
import { invoicingCopy } from "@features/invoicing/presentation/copy/invoicingCopy";

const {
  openPpd,
  openPpdSummary,
  registerPayment,
  repExceptions,
  repStatusByIds,
  retryFinanceRepStamp,
  sendBatch,
} = vi.hoisted(() => ({
  openPpd: {
    data: undefined as
      | {
          data: FinanceInvoiceListItem[];
          pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
          };
        }
      | undefined,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  },
  openPpdSummary: {
    data: undefined as FinanceOpenPpdSummary | undefined,
    isLoading: false,
    refetch: vi.fn(),
  },
  registerPayment: {
    mutate: vi.fn(),
    isPending: false,
  },
  repExceptions: {
    data: undefined as
      | {
          data: FinanceRepExceptionItem[];
          pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
          };
        }
      | undefined,
    isLoading: false,
    isFetched: true,
    isError: false,
    refetch: vi.fn(),
  },
  repStatusByIds: {
    data: undefined as FinanceRepStatusItem[] | undefined,
    isLoading: false,
  },
  retryFinanceRepStamp: {
    mutate: vi.fn(),
    isPending: false,
    variables: undefined as { invoiceId: string; paymentId: string } | undefined,
  },
  sendBatch: vi.fn(),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
    isLoading: false,
    isAuthenticated: true,
    role: "admin",
    can: () => true,
    hasRole: () => true,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
    useQueryErrorToast: vi.fn(),
  };
});

vi.mock("@features/catalogs", () => ({
  useFormaPagoLabel: () => ({
    label: "03 - Transferencia",
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@boeltech/cfdi-domain", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@boeltech/cfdi-domain")>();
  return {
    ...actual,
    getTodayMexicoDateString: () => "2026-10-10",
  };
});

vi.mock("@features/finance/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/finance/application")>();
  return {
    ...actual,
    useOpenPpdInvoices: () => openPpd,
    useOpenPpdSummary: () => openPpdSummary,
    useRegisterFinancePayment: () => registerPayment,
    useRepExceptions: () => repExceptions,
    useRepStatusByIds: () => repStatusByIds,
    useRetryFinanceRepStamp: () => retryFinanceRepStamp,
  };
});

vi.mock("@features/invoicing/application", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@features/invoicing/application")
    >();
  return {
    ...actual,
    usePaymentSendRecipients: () => ({
      data: {
        clientId: "client-1",
        clientName: "Cliente Demo",
        recipients: [
          {
            key: "billing_email",
            kind: "billing_email",
            label: "Correo de facturación",
            email: "billing@demo.test",
          },
          {
            key: "contact:ana",
            kind: "contact",
            contactId: "ana",
            label: "Ana Contabilidad",
            email: "ana@demo.test",
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useSendInvoicesBatch: () => ({
      sendBatch,
      isPending: false,
      progress: null,
    }),
  };
});

function buildInvoice(
  overrides: Partial<FinanceInvoiceListItem> = {},
): FinanceInvoiceListItem {
  return {
    id: "inv-1",
    serie: "A",
    folio: 10,
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Demo",
    clientId: null,
    issuedAt: "2026-08-01T12:00:00.000Z",
    dueDate: null,
    paymentMethod: "PPD",
    total: 1160,
    balanceDue: 1160,
    totalPaid: 0,
    tripCodes: ["TRP-001"],
    status: "stamped",
    dispatchSentAt: null,
    ...overrides,
  };
}

function renderCobros() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/finance/payments"]}>
        <Routes>
          <Route path="/finance/payments" element={<FinanceCobrosPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("smoke: finance-cobros-rep-tracking", () => {
  beforeEach(() => {
    openPpd.data = {
      data: [buildInvoice()],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    };
    openPpd.isLoading = false;
    openPpd.isError = false;
    openPpdSummary.data = {
      open: 1,
      partial: 0,
      repExceptions: 1,
      totalBalance: 1160,
    };
    openPpdSummary.isLoading = false;
    registerPayment.mutate = vi.fn();
    registerPayment.isPending = false;
    repExceptions.data = undefined;
    repStatusByIds.data = undefined;
    retryFinanceRepStamp.mutate = vi.fn();
    sendBatch.mockReset();
    sendBatch.mockResolvedValue([
      {
        groupKey: "payment:pay-a",
        clientLabel: "Cliente Demo",
        invoiceIds: [],
        paymentIds: ["pay-a"],
        folioLabels: [invoicingCopy.send.repDialog.documentLabel],
        ok: true,
        status: "queued",
      },
    ]);
    sessionStorage.removeItem(COBROS_TODAY_TRAY_STORAGE_KEY);
  });

  it("shows Cobros de hoy stages for multiple session cobros and updates to timbrado", async () => {
    sessionStorage.setItem(
      COBROS_TODAY_TRAY_STORAGE_KEY,
      JSON.stringify([
        {
          paymentId: "pay-a",
          receiverRfc: "XAXX010101000",
          amount: 1160,
          paymentDate: "2026-10-10",
          repStatus: "pending",
          invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
          recordedAt: "2026-10-10T12:00:00.000Z",
        },
        {
          paymentId: "pay-b",
          receiverRfc: "XBXX010101000",
          amount: 2000,
          paymentDate: "2026-10-10",
          repStatus: "pending",
          invoices: [{ id: "inv-2", serie: "B", folio: 20, amount: 2000 }],
          recordedAt: "2026-10-10T12:01:00.000Z",
        },
      ]),
    );
    repStatusByIds.data = [
      {
        paymentId: "pay-a",
        repStatus: "pending",
        repAttempts: 0,
        repLastError: null,
        repCfdiUuid: null,
        repStampedAt: null,
        repNextAttemptAt: null,
        waitReason: "queued",
        repErrorKind: null,
        invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
      },
      {
        paymentId: "pay-b",
        repStatus: "pending",
        repAttempts: 0,
        repLastError: null,
        repCfdiUuid: null,
        repStampedAt: null,
        repNextAttemptAt: null,
        waitReason: "retry_scheduled",
        repErrorKind: null,
        invoices: [{ id: "inv-2", serie: "B", folio: 20, amount: 2000 }],
      },
    ];

    const { rerender } = renderCobros();

    expect(screen.getByText("Cobros de hoy")).toBeInTheDocument();
    expect(screen.getByText("Esperando turno")).toBeInTheDocument();
    expect(screen.getByText("Timbrando…")).toBeInTheDocument();
    expect(screen.queryByText(/N de M/i)).not.toBeInTheDocument();

    repStatusByIds.data = [
      {
        paymentId: "pay-a",
        repStatus: "stamped",
        repAttempts: 1,
        repLastError: null,
        repCfdiUuid: "uuid-a",
        repStampedAt: "2026-10-10T12:02:00.000Z",
        repNextAttemptAt: null,
        waitReason: null,
        repErrorKind: null,
        invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
      },
      {
        paymentId: "pay-b",
        repStatus: "stamped",
        repAttempts: 1,
        repLastError: null,
        repCfdiUuid: "uuid-b",
        repStampedAt: "2026-10-10T12:03:00.000Z",
        repNextAttemptAt: null,
        waitReason: null,
        repErrorKind: null,
        invoices: [{ id: "inv-2", serie: "B", folio: 20, amount: 2000 }],
      },
    ];

    rerender(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <MemoryRouter initialEntries={["/finance/payments"]}>
          <Routes>
            <Route path="/finance/payments" element={<FinanceCobrosPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Comprobante timbrado").length).toBe(2);
    });
  });

  it("pago de hoy antes de su hora: la bandeja dice desde cuándo se timbra", () => {
    sessionStorage.setItem(
      COBROS_TODAY_TRAY_STORAGE_KEY,
      JSON.stringify([
        {
          paymentId: "pay-noon",
          receiverRfc: "XAXX010101000",
          amount: 1160,
          paymentDate: "2026-10-10",
          repStatus: "pending",
          invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
          recordedAt: "2026-10-10T12:00:00.000Z",
        },
      ]),
    );
    repStatusByIds.data = [
      {
        paymentId: "pay-noon",
        repStatus: "pending",
        repAttempts: 0,
        repLastError: null,
        repCfdiUuid: null,
        repStampedAt: null,
        repNextAttemptAt: "2026-10-10T18:00:00.000Z",
        waitReason: "payment_time",
        paymentTime: "12:00:00",
        repErrorKind: null,
        repCorrection: {
          id: "c-1",
          state: "rejected",
          originalUuid: "U-1",
          substituteUuid: "U-2",
          satMessage: null,
          lastCheckedAt: null,
          blocksNext: false,
          canResend: true,
          resendBlockCode: null,
          resendAvailableAt: null,
          canCheckSat: true,
        },
        invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
      },
    ];

    renderCobros();

    expect(
      screen.getByText(
        "El cliente rechazó la cancelación. El complemento anterior sigue vigente",
      ),
    ).toBeInTheDocument();

    expect(screen.getByText("Se timbra a partir de las 12:00")).toBeInTheDocument();
    expect(screen.getByText("Esperando turno")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reintentar timbrado" }),
    ).toBeNull();
  });

  it.each(["queued", "retry_scheduled"] as const)(
    "si falta confirmar la sustitución, la bandeja no dice que espera turno (%s)",
    (waitReason) => {
      sessionStorage.setItem(
        COBROS_TODAY_TRAY_STORAGE_KEY,
        JSON.stringify([
          {
            paymentId: "pay-confirm",
            receiverRfc: "XAXX010101000",
            amount: 1160,
            paymentDate: "2026-10-10",
            repStatus: "pending",
            invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
            recordedAt: "2026-10-10T12:00:00.000Z",
          },
        ]),
      );
      repStatusByIds.data = [
        {
          paymentId: "pay-confirm",
          repStatus: "pending",
          repAttempts: 1,
          repLastError: null,
          repCfdiUuid: null,
          repStampedAt: null,
          repNextAttemptAt: null,
          waitReason,
          repErrorKind: null,
          repCorrection: {
            id: "c-1",
            state: "in_process",
            originalUuid: "U-1",
            substituteUuid: null,
            satMessage: null,
            lastCheckedAt: null,
            blocksNext: true,
            canResend: false,
            resendBlockCode: null,
            resendAvailableAt: null,
            canCheckSat: true,
            confirmationRequired: true,
          },
          invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
        },
      ];

      renderCobros();

      expect(screen.getByText("Espera confirmación")).toBeInTheDocument();
      expect(
        screen.getByText("El complemento anterior sigue vigente. Confirma si quieres sustituirlo."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Esperando turno|Timbrando…|Reintento programado/)).toBeNull();
      expect(
        screen.getByText("0 listos · 0 en proceso · 1 requieren atención"),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Ver excepciones" })).toBeInTheDocument();
    },
  );

  describe("Comprobantes por atender", () => {
    const UNCONFIRMED =
      "El PAC no confirmó si timbró este complemento. No se puede reintentar porque podría timbrarse dos veces. Contacta a soporte.";
    const RETRY = { name: "Reintentar timbrado" };
    const show = async (over: Partial<FinanceRepExceptionItem>) => {
      repExceptions.data = {
        data: [
          {
            paymentId: "pay-x",
            paymentDate: "2026-10-01",
            amount: 900,
            amountMxn: 900,
            paymentForm: "03",
            receiverRfc: "XAXX010101000",
            receiverName: "Cliente Demo",
            repStatus: "failed",
            repCfdiUuid: null,
            repLastError: "Error anterior",
            allocations: [{ ingressInvoiceId: "inv-1", amount: 900, serie: "A", folio: 10 }],
            deadlineDate: "2026-11-05",
            deadlineStatus: "ok",
            daysUntilDeadline: 20,
            ...over,
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      };
      renderCobros();
      await userEvent.setup().click(screen.getByRole("tab", { name: /REP sin timbrar/i }));
    };

    it("si falta confirmar la sustitución, lo dice y no ofrece otra acción", async () => {
      await show({
        repStatus: "pending",
        repCfdiUuid: "U-1",
        canRetryRep: false,
        repCorrection: {
          id: "c-1",
          state: "in_process",
          originalUuid: "U-1",
          substituteUuid: null,
          satMessage: null,
          lastCheckedAt: null,
          blocksNext: true,
          canResend: false,
          resendBlockCode: null,
          resendAvailableAt: null,
          canCheckSat: true,
          confirmationRequired: true,
        },
      });
      expect(screen.getByText("Espera confirmación")).toBeInTheDocument();
      expect(
        screen.getByText("El complemento anterior sigue vigente. Confirma si quieres sustituirlo."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/En cola de timbrado|Error anterior/)).toBeNull();
      expect(screen.queryByRole("button", RETRY)).toBeNull();
    });

    it("el PAC no confirmó: sin reintento y con el motivo en vez del error anterior", async () => {
      await show({
        repLastError: REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE,
        canRetryRep: false,
        repRetryBlockCode: "REP_STAMP_UNCONFIRMED",
      });
      expect(screen.getByText(UNCONFIRMED)).toBeInTheDocument();
      expect(screen.queryByText(/antes de reintentar/)).toBeNull();
      expect(screen.queryByRole("button", RETRY)).toBeNull();
    });

    it.each([
      ["el api lo permite", true, REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE, true],
      ["el api no lo permite", false, "Error anterior", false],
      ["api anterior, error reintentable", undefined, "Error anterior", true],
      ["api anterior, sin respuesta del PAC", null, REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE, false],
    ])("reintentar: %s", async (_case, canRetryRep, repLastError, visible) => {
      await show({ canRetryRep, repLastError });
      expect(screen.queryByRole("button", RETRY) != null).toBe(visible);
      expect(screen.getByText(repLastError)).toBeInTheDocument();
    });
  });

  it("does not invite blind retry on manual_review timeout in exceptions", async () => {
    const user = userEvent.setup();
    repExceptions.data = {
      data: [
        {
          paymentId: "pay-manual",
          paymentDate: "2026-10-01",
          amount: 900,
          amountMxn: 900,
          paymentForm: "03",
          receiverRfc: "XAXX010101000",
          receiverName: "Cliente Demo",
          repStatus: "failed",
          repCfdiUuid: null,
          repLastError: REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE,
          allocations: [
            {
              ingressInvoiceId: "inv-1",
              amount: 900,
              serie: "A",
              folio: 10,
            },
          ],
          deadlineDate: "2026-11-05",
          deadlineStatus: "ok",
          daysUntilDeadline: 20,
        },
      ],
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    };

    renderCobros();
    await user.click(screen.getByRole("tab", { name: /REP sin timbrar/i }));

    expect(
      screen.getByText(REP_PAC_TIMEOUT_MANUAL_REVIEW_MESSAGE),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reintentar timbrado" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Abrir factura A-10/i }),
    ).toHaveAttribute("href", "/invoices/inv-1#invoice-payments");
  });

  it("F5: bandeja Enviar comprobante abre SendRepDialog con destinatarios mock", async () => {
    const user = userEvent.setup();
    const repCopy = invoicingCopy.send.repDialog;
    sessionStorage.setItem(
      COBROS_TODAY_TRAY_STORAGE_KEY,
      JSON.stringify([
        {
          paymentId: "pay-a",
          receiverRfc: "XAXX010101000",
          amount: 1160,
          paymentDate: "2026-10-10",
          repStatus: "stamped",
          invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
          recordedAt: "2026-10-10T12:00:00.000Z",
        },
      ]),
    );
    repStatusByIds.data = [
      {
        paymentId: "pay-a",
        repStatus: "stamped",
        repAttempts: 1,
        repLastError: null,
        repCfdiUuid: "uuid-a",
        repStampedAt: "2026-10-10T12:02:00.000Z",
        repNextAttemptAt: null,
        waitReason: null,
        repErrorKind: null,
        invoices: [{ id: "inv-1", serie: "A", folio: 10, amount: 1160 }],
      },
    ];

    renderCobros();

    await user.click(
      screen.getByRole("button", { name: repCopy.cta }),
    );

    expect(
      await screen.findByRole("heading", { name: repCopy.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(repCopy.recipientsHeading)).toBeInTheDocument();
    expect(screen.getByText("Correo de facturación")).toBeInTheDocument();
    expect(screen.getByText("Ana Contabilidad")).toBeInTheDocument();
    expect(screen.getByText("billing@demo.test")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: repCopy.submit }));

    await waitFor(() => {
      expect(sendBatch).toHaveBeenCalledWith([
        expect.objectContaining({
          paymentIds: ["pay-a"],
          invoiceIds: [],
        }),
      ]);
    });
  });

  it("multi-invoice Cobros de hoy uses Ver en factura… without auto-nav to [0]", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(
      COBROS_TODAY_TRAY_STORAGE_KEY,
      JSON.stringify([
        {
          paymentId: "pay-multi",
          receiverRfc: "XAXX010101000",
          amount: 2320,
          paymentDate: "2026-10-10",
          repStatus: "stamped",
          invoices: [
            { id: "inv-1", serie: "A", folio: 10, amount: 1160 },
            { id: "inv-2", serie: "A", folio: 25, amount: 1160 },
          ],
          recordedAt: "2026-10-10T12:00:00.000Z",
        },
      ]),
    );
    repStatusByIds.data = [
      {
        paymentId: "pay-multi",
        repStatus: "stamped",
        repAttempts: 1,
        repLastError: null,
        repCfdiUuid: "uuid-multi",
        repStampedAt: "2026-10-10T12:02:00.000Z",
        repNextAttemptAt: null,
        waitReason: null,
        repErrorKind: null,
        invoices: [
          { id: "inv-1", serie: "A", folio: 10, amount: 1160 },
          { id: "inv-2", serie: "A", folio: 25, amount: 1160 },
        ],
      },
    ];

    renderCobros();

    expect(
      screen.queryByRole("link", { name: "Ir a factura" }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Ver el cobro en una factura del lote",
      }),
    );

    expect(
      screen.getByRole("menuitem", { name: "Abrir factura A-10" }),
    ).toHaveAttribute("href", "/invoices/inv-1#invoice-payments");
    expect(
      screen.getByRole("menuitem", { name: "Abrir factura A-25" }),
    ).toHaveAttribute("href", "/invoices/inv-2#invoice-payments");
  });
});
