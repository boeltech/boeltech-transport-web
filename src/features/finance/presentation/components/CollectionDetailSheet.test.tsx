/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  onSuccess?: (result: unknown, variables?: unknown) => void;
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

  describe("reintentar el timbrado", () => {
    const RETRY = "Reintentar timbrado";
    const OLD_ERROR =
      "El PAC no confirmó el timbrado a tiempo. Revise en el PAC antes de reintentar; no reintente a ciegas.";
    const REASON =
      "El PAC no confirmó si timbró este complemento. No se puede reintentar porque podría timbrarse dos veces. Contacta a soporte.";

    it("el PAC no contestó: sin botón y con el motivo en vez del error anterior", () => {
      showCorrection(null, {
        repStatus: "failed",
        lastError: OLD_ERROR,
        canRetryRep: false,
        repRetryBlockCode: "REP_STAMP_UNCONFIRMED",
      });
      renderSheet();
      expect(screen.queryByRole("button", { name: RETRY })).toBeNull();
      expect(screen.getByText(REASON)).toBeInTheDocument();
      expect(screen.queryByText(OLD_ERROR)).toBeNull();
    });

    it("se timbró y no se guardó: sin botón y con el error de hoy", () => {
      showCorrection(null, {
        repStatus: "failed",
        lastError: "Se timbró sin guardarse.",
        canRetryRep: false,
        repRetryBlockCode: "REP_ORPHAN_STAMP",
      });
      renderSheet();
      expect(screen.queryByRole("button", { name: RETRY })).toBeNull();
      expect(screen.getByText("Se timbró sin guardarse.")).toBeInTheDocument();
    });

    it.each([
      ["rechazo del PAC", { canRetryRep: true, repRetryBlockCode: null }],
      ["api anterior", { canRetryRep: null, repRetryBlockCode: null }],
    ])("%s: se puede reintentar", (_name, over) => {
      showCorrection(null, { repStatus: "failed", lastError: "CRP20101", ...over });
      renderSheet();
      expect(screen.getByRole("button", { name: RETRY })).toBeEnabled();
      expect(screen.getByText("CRP20101")).toBeInTheDocument();
    });
  });

  describe("confirmar antes de sustituir", () => {
    const TITLE = "El complemento sigue vigente";
    const needsConfirm = (paymentId = "pay-1") =>
      act(() =>
        actionOptions.check?.onSuccess?.(
          { outcome: "confirmation_required", message: "El SAT reporta vigente el complemento." },
          { paymentId },
        ),
      );
    const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
      checkSatMock.mockImplementation(
        (_vars: unknown, opts?: { onSettled?: () => void }) => opts?.onSettled?.(),
      );
      showCorrection(null, { repStatus: "failed", repSatCheckAvailable: true });
      renderSheet();
      await user.click(screen.getByRole("button", { name: CHECK }));
      needsConfirm();
      return screen.findByRole("alertdialog", { name: TITLE });
    };

    it("explica qué pasará y solo al aceptar manda la confirmación", async () => {
      const user = userEvent.setup();
      const dialog = await openDialog(user);
      expect(dialog).toHaveAccessibleDescription(
        "El SAT reporta vigente el complemento anterior. Si continúas, se timbra uno nuevo que lo sustituye y se pide cancelar el anterior. Quizá tu cliente tenga que aceptar la cancelación en el SAT.",
      );
      // El diálogo ya lo dice: sin aviso repetido.
      expect(toastMock).not.toHaveBeenCalled();
      expect(checkSatMock).toHaveBeenCalledTimes(1);
      expect(checkSatMock.mock.calls[0]?.[0]).toEqual({ paymentId: "pay-1" });

      await user.dblClick(screen.getByRole("button", { name: "Sustituir y cancelar" }));
      expect(checkSatMock).toHaveBeenCalledTimes(2);
      expect(checkSatMock.mock.calls[1]?.[0]).toEqual({ paymentId: "pay-1", confirm: true });
      expect(screen.queryByRole("alertdialog")).toBeNull();
      actionOptions.check?.onSuccess?.(
        { outcome: "correction_started", message: "Empezó la corrección del complemento" },
        { paymentId: "pay-1", confirm: true },
      );
      expect(toastMock).toHaveBeenLastCalledWith({
        title: "Empezó la corrección del complemento",
        variant: "success",
      });
    });

    it.each(["Volver", "Escape"])("«%s» no manda nada y devuelve el foco", async (how) => {
      const user = userEvent.setup();
      await openDialog(user);
      if (how === "Escape") await user.keyboard("{Escape}");
      else await user.click(screen.getByRole("button", { name: how }));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(checkSatMock).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.getByRole("button", { name: CHECK })).toHaveFocus());
    });

    describe("el foco después de aceptar", () => {
      const ACCEPT = "Sustituir y cancelar";
      const started = { state: "pending_stamp", substituteUuid: null, canCheckSat: false };
      const tree = (client = new QueryClient()) => (
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <CollectionDetailSheet
              target={{ kind: "payment", paymentId: "pay-1" }}
              open
              onOpenChange={() => undefined}
            />
          </MemoryRouter>
        </QueryClientProvider>
      );
      /** Acepta con teclado; `onConfirm` corre dentro del envío, antes de que el diálogo cierre. */
      const accept = async (onConfirm: (settle: () => void) => void) => {
        const user = userEvent.setup();
        const settle: { current?: () => void } = {};
        checkSatMock.mockImplementation(
          (vars: { confirm?: true }, opts?: { onSettled?: () => void }) => {
            if (vars.confirm) {
              settle.current = opts?.onSettled;
              onConfirm(() => opts?.onSettled?.());
            } else opts?.onSettled?.();
          },
        );
        showCorrection(null, { repStatus: "failed", repSatCheckAvailable: true });
        const view = render(tree());
        await user.click(screen.getByRole("button", { name: CHECK }));
        needsConfirm();
        await screen.findByRole("alertdialog");
        await user.tab();
        expect(screen.getByRole("button", { name: ACCEPT })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(screen.queryByRole("alertdialog")).toBeNull();
        return { user, refresh: () => view.rerender(tree()), settle: () => act(() => settle.current?.()) };
      };

      it("respuesta lenta: espera en el botón y pasa al estado cuando el botón se va", async () => {
        const { refresh, settle } = await accept(() => undefined);
        await waitFor(() =>
          expect(screen.getByRole("button", { name: "Consultando…" })).toHaveFocus(),
        );
        showCorrection(started);
        settle();
        refresh();
        await waitFor(() => expect(screen.getByRole("status")).toHaveFocus());
      });

      it("respuesta inmediata: el botón ya no está al cerrar el diálogo", async () => {
        await accept((settle) => {
          showCorrection(started);
          settle();
        });
        expect(screen.queryByRole("button", { name: CHECK })).toBeNull();
        await waitFor(() => expect(screen.getByRole("status")).toHaveFocus());
      });

      it("si la hoja vuelve a cargar, el foco llega al estado al terminar", async () => {
        const { refresh, settle } = await accept(() => undefined);
        paymentDetailMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
        settle();
        refresh();
        expect(document.body).toHaveFocus();
        showCorrection(started);
        refresh();
        await waitFor(() => expect(screen.getByRole("status")).toHaveFocus());
      });

      it("si ya estaba recargando al cerrar el diálogo, también llega", async () => {
        const { refresh } = await accept((settle) => {
          paymentDetailMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
          settle();
        });
        // Deja pasar el cierre del diálogo, que devuelve el foco en otro turno.
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
        showCorrection(started);
        refresh();
        await waitFor(() => expect(screen.getByRole("status")).toHaveFocus());
      });

      it("sin corrección que mostrar, queda en el título del comprobante", async () => {
        const { refresh, settle } = await accept(() => undefined);
        showCorrection(null);
        settle();
        refresh();
        await waitFor(() =>
          expect(screen.getByRole("heading", { name: "Comprobante de pago" })).toHaveFocus(),
        );
      });

      it("error del api: el foco sigue en el botón", async () => {
        const { settle } = await accept(() => undefined);
        act(() => actionOptions.check?.onError?.(new Error("El SAT no respondió.")));
        settle();
        await waitFor(() => expect(screen.getByRole("button", { name: CHECK })).toHaveFocus());
      });

      it("si la persona ya se movió a otro control, no le quita el foco", async () => {
        const { refresh, settle } = await accept(() => undefined);
        await waitFor(() =>
          expect(screen.getByRole("button", { name: "Consultando…" })).toHaveFocus(),
        );
        const close = screen.getAllByRole("button", { name: "Cerrar" })[0]!;
        close.focus();
        showCorrection(started, { repStatus: "pending" });
        settle();
        refresh();
        expect(close).toHaveFocus();
      });
    });

    it("la respuesta de otro cobro no abre el diálogo en este", () => {
      showCorrection(null, { repStatus: "failed", repSatCheckAvailable: true });
      renderSheet();
      needsConfirm("pay-otro");
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    it("mientras falta confirmar, no dice que se espera al cliente", () => {
      showCorrection({
        state: "in_process",
        substituteUuid: null,
        blocksNext: true,
        confirmationRequired: true,
      });
      renderSheet();
      expect(
        screen.getByText("El complemento anterior sigue vigente. Confirma si quieres sustituirlo."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/en espera del cliente/)).toBeNull();
      expect(screen.getByRole("button", { name: CHECK })).toBeEnabled();
    });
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
