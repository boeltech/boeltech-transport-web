/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const paymentDetailMock = vi.fn();
const getByIdMock = vi.fn();
const resendMock = vi.fn();
const checkSatMock = vi.fn();
const toastMock = vi.fn();
const permissionMock = vi.fn((_module: string, _action: string) => true);
type ActionOptions = {
  onSuccess?: (result: unknown) => void;
  onError?: (error: Error) => void;
};
const actionOptions: { resend?: ActionOptions; check?: ActionOptions } = {};

vi.mock("@features/finance/application", async () => {
  const actual = await vi.importActual<
    typeof import("@features/finance/application")
  >("@features/finance/application");
  return {
    ...actual,
    usePaymentCollectionDetail: () => paymentDetailMock(),
    useOperationalReceiptBatch: () => ({
      data: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useReceiptCollectionDetail: () => ({
      data: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useRetryPaymentRep: () => ({ mutate: vi.fn(), isPending: false }),
    useResendRepCancellation: (options: ActionOptions) => {
      actionOptions.resend = options;
      return { mutate: resendMock, isPending: false };
    },
    useCheckRepInSat: (options: ActionOptions) => {
      actionOptions.check = options;
      return { mutate: checkSatMock, isPending: false };
    },
    useOpenPaymentRepPdf: () => ({ mutate: vi.fn(), isPending: false }),
    useDownloadPaymentRepXml: () => ({ mutate: vi.fn(), isPending: false }),
    useVoidOperationalReceiptBatch: () => ({
      mutate: vi.fn(),
      isPending: false,
    }),
    useVoidOperationalCashReceiptFromCollection: () => ({
      mutate: vi.fn(),
      isPending: false,
    }),
  };
});

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) => permissionMock(module, action),
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: toastMock }),
}));

vi.mock("@features/invoicing", () => ({
  SendRepDialog: () => null,
  invoicingApi: {
    getById: (...args: unknown[]) => getByIdMock(...args),
  },
}));

import { CollectionDetailSheet } from "./CollectionDetailSheet";

const stampedDetail = {
  channel: "with_invoice" as const,
  id: "pay-1",
  clientId: "cli-1",
  clientName: "Cliente Demo",
  amount: 4980,
  currency: "MXN",
  amountMxn: 4980,
  paymentDate: "2026-11-16",
  paymentTime: "12:00:00",
  paymentForm: "03",
  paymentFormName: "Transferencia electrónica",
  reference: "SPEI 8841207",
  notes: null,
  createdByName: "Rosa Alcántara",
  createdAt: "2026-11-16T16:42:00.000Z",
  status: "stamped",
  allocations: [
    {
      id: "a1",
      ingressInvoiceId: "inv-1",
      amount: 4980,
      currency: "MXN",
      serie: "F",
      folio: 1211,
      receiverName: "Cliente Demo",
      repNumParcialidad: 2,
      repImpSaldoAnt: 8180,
      repImpSaldoInsoluto: 3200,
    },
  ],
  comprobante: {
    emits: true as const,
    repStatus: "stamped" as const,
    repSerieFolio: "P-0312",
    repUuid: "UUID-1",
    stampedAt: "2026-11-16T16:43:00.000Z",
    lastError: null,
    repAttempts: 1,
    fiscalDeadline: { date: "2026-12-16", status: "ok" },
    waitReason: null,
    blockingPaymentId: null,
    dispatchSentAt: null,
  },
};

function renderSheet(paymentId = "pay-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CollectionDetailSheet
          target={{ kind: "payment", paymentId }}
          open
          onOpenChange={vi.fn()}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

type CorrectionOver = Record<string, unknown>;

function showCorrection(over: CorrectionOver | null, comprobante: CorrectionOver = {}) {
  paymentDetailMock.mockReturnValue({
    data: {
      ...stampedDetail,
      comprobante: {
        ...stampedDetail.comprobante,
        repCorrection: over && {
          id: "corr-1",
          state: "in_process",
          originalUuid: "ORIGINAL-1",
          substituteUuid: "UUID-1",
          satMessage: null,
          lastCheckedAt: null,
          blocksNext: false,
          canResend: false,
          resendBlockCode: null,
          resendAvailableAt: null,
          canCheckSat: true,
          ...over,
        },
        repSatCheckAvailable: false,
        ...comprobante,
      },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
}

const RESEND = "Volver a pedir la cancelación";
const CHECK = "Consultar en el SAT";

describe("CollectionDetailSheet · corrección del complemento", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissionMock.mockReturnValue(true);
  });

  it.each([
    [{ state: "pending_stamp", blocksNext: true }, "Corrección pendiente"],
    [{ state: "to_request", blocksNext: true }, "Corrección pendiente"],
    [{ state: "in_process" }, "Sustituido. Cancelación en espera del cliente"],
    [{ state: "unconfirmed" }, "Enviada; el SAT aún no la refleja"],
    [
      { state: "rejected" },
      "El cliente rechazó la cancelación. El complemento anterior sigue vigente",
    ],
    [
      { state: "expired" },
      "El cliente no respondió. El complemento anterior sigue vigente",
    ],
    [
      { state: "review", blocksNext: true },
      "No se pudo cancelar. Requiere revisión",
    ],
    [{ state: "cancelled", canCheckSat: false }, "Sustituido y cancelado"],
  ])("estado %o", (over, text) => {
    showCorrection(over);
    renderSheet();
    expect(screen.getByRole("status")).toHaveTextContent(text);
    expect(
      screen.queryByText("Los complementos siguientes esperan esta corrección.") != null,
    ).toBe(Boolean((over as { blocksNext?: boolean }).blocksNext));
  });

  it("no dice «Sustituido» si el nuevo complemento aún no existe", () => {
    showCorrection({ state: "in_process", substituteUuid: null, blocksNext: true });
    renderSheet();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cancelación en espera del cliente",
    );
    expect(screen.queryByText(/Sustituido/)).toBeNull();
  });

  it("tras un rechazo vuelve a pedir la cancelación una sola vez, con teclado", async () => {
    const user = userEvent.setup();
    showCorrection({ state: "rejected", canResend: true });
    renderSheet();
    const button = screen.getByRole("button", { name: RESEND });
    button.focus();
    await user.keyboard("{Enter}{Enter}");
    fireEvent.click(screen.getByRole("button", { name: CHECK }));
    expect(resendMock).toHaveBeenCalledTimes(1);
    expect(resendMock.mock.calls[0]?.[0]).toEqual({ paymentId: "pay-1" });
    expect(checkSatMock).not.toHaveBeenCalled();
  });

  it("si el botón desaparece al terminar, el foco pasa al estado nuevo", async () => {
    const user = userEvent.setup();
    showCorrection({ state: "rejected", canResend: true, canCheckSat: false });
    const { rerender } = renderSheet();
    await user.click(screen.getByRole("button", { name: RESEND }));
    const pending = screen.getByRole("button", { name: "Pidiendo…" });
    expect(pending).toHaveFocus();
    expect(pending).toHaveAttribute("aria-disabled", "true");

    showCorrection({ state: "in_process", canCheckSat: false });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <CollectionDetailSheet
            target={{ kind: "payment", paymentId: "pay-1" }}
            open
            onOpenChange={() => undefined}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("button", { name: /Pidiendo|Volver a pedir/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole("status")).toHaveFocus());
  });

  it("al terminar se puede volver a usar y muestra la respuesta", async () => {
    const user = userEvent.setup();
    resendMock.mockImplementation(
      (_vars: unknown, opts?: { onSettled?: () => void }) => opts?.onSettled?.(),
    );
    showCorrection({ state: "expired", canResend: true });
    renderSheet();
    await user.click(screen.getByRole("button", { name: RESEND }));
    await user.click(screen.getByRole("button", { name: RESEND }));
    expect(resendMock).toHaveBeenCalledTimes(2);

    actionOptions.resend?.onSuccess?.({ outcome: "requested", message: "Se envió la solicitud." });
    expect(toastMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: "Se envió la solicitud.", variant: "success" }),
    );
    actionOptions.resend?.onSuccess?.({ outcome: "request_failed", message: "No salió." });
    expect(toastMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: "warning" }),
    );
    actionOptions.resend?.onError?.(new Error("El SAT no respondió."));
    expect(toastMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: "error", description: "El SAT no respondió." }),
    );
  });

  it("sin permiso de ejecutar facturas ve el estado, sin botones", () => {
    permissionMock.mockReturnValue(false);
    showCorrection({ state: "rejected", canResend: true });
    renderSheet();
    expect(screen.getByRole("status")).toHaveTextContent(/El cliente rechazó/);
    expect(screen.queryByRole("button", { name: RESEND })).toBeNull();
    expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
    expect(permissionMock).toHaveBeenCalledWith("invoices", "execute");
  });

  it("en espera del cliente solo deja consultar; si aún no se refleja, dice desde cuándo", () => {
    showCorrection({
      state: "unconfirmed",
      resendBlockCode: "CANCELLATION_NOT_REFLECTED_YET",
      resendAvailableAt: "2026-12-28T18:05:00.000Z",
    });
    renderSheet();
    expect(screen.queryByRole("button", { name: RESEND })).toBeNull();
    expect(screen.getByRole("button", { name: CHECK })).toBeInTheDocument();
    expect(screen.getByText(/Podrás volver a pedirla desde el 28/)).toBeInTheDocument();
  });

  it("si el proveedor no puede consultar al SAT, manda al portal: sin fecha ni botones", () => {
    showCorrection(
      {
        state: "unconfirmed",
        canCheckSat: false,
        canResend: true,
        resendBlockCode: "CANCELLATION_NOT_REFLECTED_YET",
        resendAvailableAt: "2026-12-28T18:05:00.000Z",
      },
      { repSatCheckAvailable: true },
    );
    renderSheet();
    expect(screen.getByRole("status")).toHaveTextContent(
      /^Cancelación enviada\. Este proveedor no permite consultar al SAT: revisa el estado en el portal del SAT\.$/,
    );
    expect(screen.queryByText(/aún no la refleja|Podrás volver a pedirla/)).toBeNull();
    expect(screen.queryByRole("button", { name: RESEND })).toBeNull();
    expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
  });

  it("tras plazo vencido, primero hay que volver a pedirla; sin botón no lo dice", () => {
    const hint = "Vuelve a pedirla. Esta vez tu cliente tiene que aceptarla en el SAT.";
    showCorrection({ state: "expired", canResend: true });
    const { unmount } = renderSheet();
    expect(screen.getByText(hint)).toBeInTheDocument();
    expect(screen.queryByText(/^Ahora tu cliente/)).toBeNull();
    unmount();
    showCorrection({ state: "expired", canResend: false, canCheckSat: false });
    renderSheet();
    expect(screen.queryByText(hint)).toBeNull();
  });

  it("pago atorado: ofrece consultar en el SAT en vez de reintentar a ciegas", async () => {
    const user = userEvent.setup();
    showCorrection(null, { repStatus: "failed", repSatCheckAvailable: true });
    renderSheet();
    expect(screen.queryByRole("button", { name: "Reintentar timbrado" })).toBeNull();
    await user.click(screen.getByRole("button", { name: CHECK }));
    expect(checkSatMock.mock.calls[0]?.[0]).toEqual({ paymentId: "pay-1" });
  });

  it("una respuesta sin corrección no agrega nada", () => {
    showCorrection(null, { repCorrection: undefined, repSatCheckAvailable: undefined });
    renderSheet();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
  });
});

describe("CollectionDetailSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissionMock.mockReturnValue(true);
    paymentDetailMock.mockReturnValue({
      data: stampedDetail,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it("renders with-invoice sheet without Anular and with REP block", () => {
    renderSheet();
    expect(screen.getByText("Cobro")).toBeInTheDocument();
    expect(screen.getByText("Con factura")).toBeInTheDocument();
    expect(screen.getByText("Comprobante de pago")).toBeInTheDocument();
    expect(screen.getByText("P-0312")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Anular cobro/i })).toBeNull();
    expect(
      screen.getByRole("button", { name: /Enviar al cliente/i }),
    ).toBeInTheDocument();
  });

  it("pago de hoy antes de su hora: dice desde cuándo se timbra", () => {
    const pending = {
      ...stampedDetail,
      paymentDate: "2026-12-25",
      status: "pending",
      comprobante: {
        ...stampedDetail.comprobante,
        repStatus: "pending" as const,
        repSerieFolio: null,
        repUuid: null,
        stampedAt: null,
        repAttempts: 0,
        waitReason: "payment_time" as string | null,
      },
    };
    const show = (data: unknown) =>
      paymentDetailMock.mockReturnValue({
        data,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      });

    show(pending);
    const { unmount } = renderSheet();
    expect(screen.getByText("Se timbra a partir de las 12:00")).toBeInTheDocument();
    unmount();

    show({ ...pending, comprobante: { ...pending.comprobante, waitReason: null } });
    renderSheet();
    expect(screen.queryByText(/Se timbra a partir/)).toBeNull();
  });

  it("shows Parcialidad / Saldo antes / Saldo después numbers (not —)", () => {
    renderSheet();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText(/\$8,180\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\$3,200\.00/)).toBeInTheDocument();
    expect(screen.queryAllByText("—").length).toBe(0);
  });

  it("Camino A: derives Repartido numbers when allocation REP is null", async () => {
    paymentDetailMock.mockReturnValue({
      data: {
        ...stampedDetail,
        status: "pending",
        allocations: [
          {
            ...stampedDetail.allocations[0],
            repNumParcialidad: null,
            repImpSaldoAnt: null,
            repImpSaldoInsoluto: null,
          },
        ],
        comprobante: {
          ...stampedDetail.comprobante,
          repStatus: "pending" as const,
          repSerieFolio: null,
          repUuid: null,
          stampedAt: null,
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    getByIdMock.mockResolvedValue({
      id: "inv-1",
      total: 8180,
      payments: [
        {
          id: "pay-0",
          amountMxn: 3200,
          paymentDate: "2026-10-01",
          paymentTime: "12:00:00",
          repImpPagado: null,
          repImpSaldoAnt: null,
          repImpSaldoInsoluto: null,
          repNumParcialidad: null,
        },
        {
          id: "pay-1",
          amountMxn: 4980,
          paymentDate: "2026-11-16",
          paymentTime: "12:00:00",
          repImpPagado: null,
          repImpSaldoAnt: null,
          repImpSaldoInsoluto: null,
          repNumParcialidad: null,
        },
      ],
    });

    renderSheet();

    await waitFor(() => {
      expect(getByIdMock).toHaveBeenCalledWith("inv-1");
    });
    await waitFor(() => {
      expect(screen.getByText("2")).toBeInTheDocument();
      // Saldo antes (4980) + abono + total hero/summary pueden repetir el monto
      expect(screen.getAllByText(/\$4,980\.00/).length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText(/\$0\.00/)).toBeInTheDocument();
    });
  });
});
