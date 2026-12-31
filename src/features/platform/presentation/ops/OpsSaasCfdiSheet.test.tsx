import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { formatTime24h } from "@shared/utils/dateUtils";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import { opsFichasCopy } from "./opsFichasCopy";
import { platformCopy } from "../copy/platformCopy";
import "./opsTokens.css";

const ATTEMPT_A = "2026-12-14T16:10:00.000Z";
const ATTEMPT_B = "2026-12-14T22:45:33.000Z";

interface MutationOptions {
  onSuccess: (data?: unknown) => void;
  onError: (error: unknown) => void;
}

const mocks = vi.hoisted(() => ({
  invoiceCfdis: vi.fn(),
  toast: vi.fn(),
  retryMutate: vi.fn(),
  cancelMutate: vi.fn(),
  requeueMutate: vi.fn(),
  resendMutate: vi.fn(),
  cancelPending: false,
  role: "platform_owner",
  retryOptions: null as MutationOptions | null,
  requeueOptions: null as MutationOptions | null,
  cancelOptions: null as MutationOptions | null,
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      platformRole: mocks.role,
      scope: "platform",
      email: "o@t.com",
      firstName: "O",
      lastName: "T",
    },
  }),
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", () => ({
  usePlatformInvoiceCfdis: (...a: unknown[]) => mocks.invoiceCfdis(...a),
  useRetryPlatformSaasCfdi: (options: MutationOptions) => {
    mocks.retryOptions = options;
    return { mutate: mocks.retryMutate, isPending: false };
  },
  useRetryPlatformSaasCfdiCancellation: (options: MutationOptions) => {
    mocks.cancelOptions = options;
    return { mutate: mocks.cancelMutate, isPending: mocks.cancelPending };
  },
  useRequeuePlatformSaasCfdiAfterOps: (options: MutationOptions) => {
    mocks.requeueOptions = options;
    return { mutate: mocks.requeueMutate, isPending: false };
  },
  useResendPlatformSaasCfdi: () => ({ mutate: mocks.resendMutate, isPending: false }),
  useRequestPlatformFiscalReceiver: () => ({ mutate: vi.fn(), isPending: false }),
  useClosePlatformSaasCfdiExternally: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePlatformExternalClosePreview: () => ({ isLoading: true, refetch: vi.fn() }),
  useReleasePlatformSaasCfdi: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: (id: string) => ({
    data: id ? { fiscalReceiver: { billingEmail: "pagos@cliente.mx" } } : undefined,
  }),
}));

vi.mock("./useExternalCloseSatCheck", () => ({ useExternalCloseSatCheck: () => null }));

vi.mock("./OpsExternalComplementSheet", () => ({
  OpsExternalComplementSheet: ({
    complementId,
    canMutate,
    onClose,
  }: {
    complementId: string | null;
    canMutate: boolean;
    onClose: () => void;
  }) =>
    complementId ? (
      <button data-testid="hoja-complemento" onClick={onClose}>
        {complementId} {canMutate ? "captura" : "solo lee"}
      </button>
    ) : null,
}));

vi.mock("./OpsFiscalReceiverSheet", () => ({
  OpsFiscalReceiverSheet: ({ open }: { open: boolean }) =>
    open ? <div data-testid="ficha-fiscal" /> : null,
}));

vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: {
    downloadPdf: vi.fn(),
    downloadXml: vi.fn(),
  },
}));

const rejectedIngreso = {
  id: "cfdi-1",
  kind: "I",
  status: "rejected",
  statusView: "in_review",
  series: "SAAS",
  folio: 42,
  uuid: null,
  paymentMethodSat: "PUE",
  paymentFormSat: "03",
  relatedCfdiId: null,
  relationType: null,
  stampedAt: null,
  hasXml: false,
  hasPdf: false,
  receiverSnapshot: null,
  lastError: {
    kind: "stamp",
    code: "401",
    message: "Stamp error [401]",
  },
  attempts: [
    {
      id: "att-1",
      attemptedAt: ATTEMPT_A,
      outcome: "rejected",
      errorKind: "stamp",
      satCode: null,
      pacCode: "401",
      message: "Stamp error [401]",
    },
    {
      id: "att-2",
      attemptedAt: ATTEMPT_B,
      outcome: "rejected",
      errorKind: "stamp",
      satCode: null,
      pacCode: "401",
      message: "Stamp error [401] nuevamente",
    },
  ],
  createdAt: ATTEMPT_A,
  updatedAt: ATTEMPT_B,
};

describe("OpsSaasCfdiSheet · Historial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoiceCfdis.mockReturnValue({
      data: {
        invoiceId: "inv-1",
        tenantId: "t-1",
        cfdis: [rejectedIngreso],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it("muestra fecha y hora CDMX (HH:mm:ss + zona) debajo en cada intento", () => {
    render(
      <div className="platform-ops">
        <OpsSaasCfdiSheet
          tenantId="t-1"
          invoiceId="inv-1"
          accountId={null}
          folio="SAAS-2612-0042"
          open
          onOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText("Historial")).toBeInTheDocument();

    const first = screen.getByTestId("ops-saas-cfdi-attempt-at-att-1");
    expect(first).toHaveTextContent(formatCollectionsDate(ATTEMPT_A));
    expect(first).toHaveTextContent(formatTime24h(ATTEMPT_A, { withZone: true }));

    const second = screen.getByTestId("ops-saas-cfdi-attempt-at-att-2");
    expect(second).toHaveTextContent(formatCollectionsDate(ATTEMPT_B));
    expect(second).toHaveTextContent(formatTime24h(ATTEMPT_B, { withZone: true }));

    // Misma fecha civil; horas distintas para distinguir el intento en curso.
    expect(formatCollectionsDate(ATTEMPT_A)).toBe(formatCollectionsDate(ATTEMPT_B));
    expect(formatTime24h(ATTEMPT_A)).not.toBe(formatTime24h(ATTEMPT_B));
  });
});

describe("OpsSaasCfdiSheet · Descargas P/E", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoiceCfdis.mockReturnValue({
      data: {
        invoiceId: "inv-ipe",
        tenantId: "t-1",
        cfdis: [
          {
            id: "cfdi-i",
            kind: "I",
            status: "stamped",
            statusView: "with_credit_note",
            series: "TLX",
            folio: 1,
            uuid: "uuid-i",
            paymentMethodSat: "PPD",
            paymentFormSat: "99",
            relatedCfdiId: null,
            relationType: null,
            stampedAt: "2026-10-01T12:00:00.000Z",
            hasXml: true,
            hasPdf: true,
            receiverSnapshot: null,
            lastError: null,
            attempts: [],
            createdAt: "2026-10-01T12:00:00.000Z",
            updatedAt: "2026-10-01T12:00:00.000Z",
          },
          {
            id: "cfdi-p",
            kind: "P",
            status: "stamped",
            statusView: "invoiced_credit",
            series: "TLX",
            folio: 2,
            uuid: "uuid-p",
            paymentMethodSat: null,
            paymentFormSat: "03",
            relatedCfdiId: "cfdi-i",
            relationType: "09",
            stampedAt: "2026-10-05T12:00:00.000Z",
            hasXml: true,
            hasPdf: true,
            receiverSnapshot: null,
            lastError: null,
            attempts: [],
            createdAt: "2026-10-05T12:00:00.000Z",
            updatedAt: "2026-10-05T12:00:00.000Z",
          },
          {
            id: "cfdi-e",
            kind: "E",
            status: "stamped",
            statusView: "with_credit_note",
            series: "TLX",
            folio: 3,
            uuid: "uuid-e",
            paymentMethodSat: "PUE",
            paymentFormSat: "03",
            relatedCfdiId: "cfdi-i",
            relationType: "01",
            stampedAt: "2026-10-06T12:00:00.000Z",
            hasXml: true,
            hasPdf: true,
            receiverSnapshot: null,
            lastError: null,
            attempts: [],
            createdAt: "2026-10-06T12:00:00.000Z",
            updatedAt: "2026-10-06T12:00:00.000Z",
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it("F4: PDF/XML por relacionado timbrado; primaria de ingreso intacta", () => {
    render(
      <div className="platform-ops">
        <OpsSaasCfdiSheet
          tenantId="t-1"
          invoiceId="inv-ipe"
          accountId={null}
          folio="SAAS-2610-0001"
          open
          onOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText("Complementos de pago y notas")).toBeInTheDocument();
    expect(screen.getByText(/Complemento de pago:/)).toBeInTheDocument();
    expect(screen.getByText(/Nota de crédito:/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Descargar PDF y XML" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${opsFichasCopy.account.saasInvoices.downloadPdf} · Complemento de pago`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${opsFichasCopy.account.saasInvoices.downloadXml} · Nota de crédito`,
      }),
    ).toBeEnabled();
  });
});

describe("OpsSaasCfdiSheet · Cancelación sin terminar", () => {
  const refetch = vi.fn();

  function renderCancel(
    code: string,
    kind = "validation",
    reviewKind: "cancel" | "stamp" | null = null,
  ) {
    mocks.invoiceCfdis.mockReturnValue({
      data: {
        invoiceId: "inv-1",
        tenantId: "t-1",
        cfdis: [
          {
            ...rejectedIngreso,
            status: "in_review",
            uuid: "uuid-1",
            hasXml: true,
            hasPdf: true,
            reviewKind,
            lastError: { kind, code, message: "detalle" },
            attempts: [],
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch,
    });
    render(
      <div className="platform-ops">
        <OpsSaasCfdiSheet
          tenantId="t-1"
          invoiceId="inv-1"
          accountId="acc-1"
          folio="SAAS-2612-0042"
          open
          onOpenChange={vi.fn()}
        />
      </div>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cancelPending = false;
  });

  it.each([
    ["CANCEL_REJECTED_BY_RECEIVER", "validation", "El cliente no aceptó la cancelación", true],
    ["CANCEL_PENDING_TIMEOUT", "validation", "El cliente no respondió a tiempo", true],
    ["CANCEL_RETRY_EXHAUSTED", "transport", "No se pudo enviar la cancelación", false],
  ])("%s: título, pasos y una sola acción", async (code, kind, title, asksClient) => {
    renderCancel(code, kind);

    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(/sigue vigente ante el SAT/)).toBeInTheDocument();
    expect(screen.getByText(/consultamos su estado en el SAT/)).toBeInTheDocument();
    expect(screen.queryByText("Acuerda con el cliente la cancelación.") !== null).toBe(asksClient);
    expect(screen.queryByText("Qué respondió el PAC")).toBeNull();
    expect(screen.queryByText(/ya está anulado/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Corregir receptor" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar ahora" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reencolar timbrado" })).toBeNull();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Volver a solicitar cancelación" }));
    expect(mocks.cancelMutate).toHaveBeenCalledWith("cfdi-1");
    expect(mocks.retryMutate).not.toHaveBeenCalled();
  });

  it("review_kind = cancel con otro código no ofrece pasos de timbrado", () => {
    renderCancel("OTRO", "config", "cancel");
    expect(screen.getByText("La cancelación no se completó")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Volver a solicitar cancelación" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Reencolar timbrado" })).toBeNull();
  });

  it("deshabilita el botón mientras responde", () => {
    mocks.cancelPending = true;
    renderCancel("CANCEL_PENDING_TIMEOUT");
    expect(screen.getByRole("button", { name: "Volver a solicitar cancelación" })).toBeDisabled();
  });

  it.each([
    ["already_cancelled", "success"],
    ["cancelled", "success"],
    ["requested", "success"],
    ["in_process", "info"],
    ["request_failed", "warning"],
  ])("aviso con el message del api: %s → %s", (cancellationOutcome, variant) => {
    renderCancel("CANCEL_PENDING_TIMEOUT");
    mocks.cancelOptions?.onSuccess({ cancellationOutcome, message: "Texto del api" });
    expect(mocks.toast).toHaveBeenCalledWith({ title: "Texto del api", variant });
    expect(refetch).toHaveBeenCalled();
  });

  it.each([
    [503, "SAAS_CFDI_SAT_STATUS_UNAVAILABLE", "No pudimos consultar el estado de la factura en el SAT."],
    [422, "SAAS_CFDI_SUBSTITUTE_REQUIRED", "Falta timbrar la factura que sustituye a esta."],
    [422, "SAAS_CFDI_CANCEL_RETRY_NOT_APPLICABLE", "Esta factura no tiene una cancelación por atender."],
  ])("error %i %s muestra el mensaje del api", (status, code, message) => {
    renderCancel("CANCEL_PENDING_TIMEOUT");
    mocks.cancelOptions?.onError(
      ApiError.fromAxiosError({ response: { status, data: { error: message, code } } } as never),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: message, variant: "error" }),
    );
  });

  it("el reintento de timbrado conserva su aviso", () => {
    renderCancel("NET", "transport");
    expect(screen.getByRole("button", { name: "Reintentar ahora" })).toBeEnabled();
    expect(screen.getByText("Qué respondió el PAC")).toBeInTheDocument();
    mocks.retryOptions?.onSuccess();
    expect(mocks.toast).toHaveBeenCalledWith({ title: "Reintento encolado", variant: "success" });
  });
});

describe("OpsSaasCfdiSheet · G6, pagos y notas", () => {
  const show = (cfdis: Record<string, unknown>[], wrapper?: typeof MemoryRouter) => {
    mocks.invoiceCfdis.mockReturnValue({
      data: { invoiceId: "inv-1", tenantId: "t-1", cfdis },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(
      <div className="platform-ops">
        <OpsSaasCfdiSheet
          tenantId="t-1"
          invoiceId="inv-1"
          accountId="acc-1"
          folio="C-1"
          open
          onOpenChange={vi.fn()}
        />
      </div>,
      { wrapper },
    );
  };
  const doc = (over: Record<string, unknown>) => ({
    ...rejectedIngreso,
    status: "in_review",
    lastError: null,
    attempts: [],
    ...over,
  });
  const stampedI = doc({ status: "stamped", statusView: "invoiced_credit", uuid: "u-1" });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cancelPending = false;
  });

  it("muestra importe, cobro anulado, motivo, sustituta y solicitudes", () => {
    show([
      doc({
        uuid: "u-1",
        reviewKind: "cancel",
        lastError: { kind: "validation", code: "CANCEL_REJECTED_BY_RECEIVER", message: "x" },
        totalCents: 612000,
        charge: { folio: "C-1", status: "void" },
        cancellation: {
          reasonSat: "01",
          requests: [
            {
              requestedAt: "2026-11-25T16:20:00.000Z",
              result: "rejected",
              resolvedAt: "2026-11-26T22:00:00.000Z",
            },
          ],
          substitute: {
            id: "cfdi-2",
            series: "TLX",
            folio: 1031,
            statusView: "credit_open",
            chargeFolio: "C-2",
          },
        },
      }),
    ]);
    expect(
      screen.getByText(/vigente ante el SAT por \$6,120\.00, aunque el cobro ya está anulado\. No es/),
    ).toBeInTheDocument();
    const box = screen.getByTestId("ops-saas-cfdi-cancellation");
    expect(box).toHaveTextContent("Con errores, sustituida 01");
    expect(box).toHaveTextContent("TLX 1031 · vigente · cobro C-2");
    expect(box).toHaveTextContent(/1 · 25 nov.* · rechazada el 26 nov/);
    expect(screen.queryByText("Último resultado de la cancelación")).toBeNull();
    expect(screen.getByRole("link", { name: "Escribir al cliente" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:pagos%40cliente\.mx\?subject=/),
    );
  });

  it.each([
    ["CANCEL_RETRY_FAILED", /el envío falló; se reintenta solo$/],
    ["SAAS_CFDI_CANCEL_FAILED", /el envío falló; se reintenta solo$/],
    [null, /en espera de respuesta$/],
  ])("cancelación en curso con %s", (code, text) => {
    show([
      doc({
        status: "cancel_requested",
        statusView: "cancelling",
        reviewKind: null,
        lastError: code ? { kind: "transport", code, message: "x" } : null,
        cancellation: {
          reasonSat: "03",
          requests: [
            { requestedAt: "2026-11-25T16:20:00.000Z", result: "pending", resolvedAt: null },
          ],
          substitute: null,
        },
      }),
    ]);
    const box = screen.getByTestId("ops-saas-cfdi-cancellation");
    expect(box.querySelector("dd:last-child")?.textContent).toMatch(text);
    expect(screen.queryByText("Qué respondió el PAC")).toBeNull();
  });

  it.each([
    ["CANCEL_REJECTED_BY_RECEIVER", "El cliente no aceptó la cancelación"],
    ["CANCEL_PENDING_TIMEOUT", "El cliente no respondió a tiempo"],
  ])("pasos de la lámina G6 (%s): exactos, en orden y sin plazo", (code, title) => {
    show([
      doc({
        uuid: "u-1",
        reviewKind: "cancel",
        lastError: { kind: "validation", code, message: "x" },
      }),
    ]);
    expect(screen.getByText(title)).toBeInTheDocument();
    const steps = screen.getAllByRole("listitem").filter((li) => li.closest("ol"));
    expect(steps.map((li) => li.textContent)).toEqual([
      "Acuerda con el cliente la cancelación.",
      "Vuelve a solicitarla y pídele que la acepte en el Portal del SAT. Si no responde, la factura sigue vigente.",
    ]);
    expect(screen.queryByText(/otros 3 días|Buzón Tributario/)).toBeNull();
  });

  it("solicitud resuelta sin fecha: ni fecha inventada ni «en espera»", () => {
    const attempt = { errorKind: null, satCode: null, message: null };
    show([
      doc({
        reviewKind: "cancel",
        lastError: { kind: "validation", code: "CANCEL_PENDING_TIMEOUT", message: "x" },
        cancellation: {
          reasonSat: "02",
          requests: ["failed", "rejected", "timeout"].map((result) => ({
            requestedAt: "2026-11-25T16:20:00.000Z",
            result,
            resolvedAt: null,
          })),
          substitute: null,
        },
        attempts: ["CANCEL_REJECTED_BY_RECEIVER", "CANCEL_PENDING_TIMEOUT"].map((pacCode) => ({
          ...attempt,
          id: pacCode,
          attemptedAt: "2026-11-26T18:00:00.000Z",
          outcome: "cancel_rejected",
          pacCode,
        })),
      }),
    ]);
    const box = screen.getByTestId("ops-saas-cfdi-cancellation");
    const rows = Array.from(box.querySelectorAll("li"), (li) => li.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/ · no se completó$/),
      expect.stringMatching(/ · rechazada$/),
      expect.stringMatching(/ · sin respuesta del cliente$/),
    ]);
    expect(screen.getAllByText("El cliente no aceptó la cancelación")).toHaveLength(1);
    expect(screen.getAllByText("El cliente no respondió a la cancelación")).not.toHaveLength(0);
  });

  it("no dice que el cobro está anulado si no lo está", () => {
    show([
      doc({
        reviewKind: "cancel",
        lastError: { kind: "transport", code: "CANCEL_RETRY_EXHAUSTED", message: "x" },
        charge: { folio: "C-1", status: "open" },
      }),
    ]);
    expect(screen.queryByText(/ya está anulado/)).toBeNull();
  });

  it("nota y pago en revisión: su error y su acción", async () => {
    const user = userEvent.setup();
    show([
      stampedI,
      doc({
        id: "nota",
        kind: "E",
        folio: 7,
        lastError: { kind: "config", code: "CODIGO_NUEVO", message: "x" },
      }),
      doc({
        id: "pago",
        kind: "P",
        folio: 8,
        lastError: { kind: "unknown", code: "SAAS_CFDI_STAMP_UNCONFIRMED", message: "x" },
      }),
      doc({ id: "pago-ok", kind: "P", folio: 9, status: "stamped", statusView: "invoiced_credit" }),
    ]);
    expect(screen.getByTestId("ops-saas-cfdi-related-nota")).toHaveTextContent(
      "No se pudo timbrar la nota de crédito.",
    );
    expect(screen.queryByRole("link", { name: "Ir a Emisor fiscal" })).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Reencolar timbrado · Nota de crédito · SAAS 7" }),
    );
    expect(mocks.requeueMutate).toHaveBeenCalledWith("nota");
    await user.click(
      screen.getByRole("button", { name: "Reintentar ahora · Complemento de pago · SAAS 8" }),
    );
    expect(mocks.retryMutate).toHaveBeenCalledWith("pago");
    await user.click(
      screen.getByRole("button", { name: "Reenviar por correo · Complemento de pago · SAAS 9" }),
    );
    expect(mocks.resendMutate).toHaveBeenCalledWith("pago-ok");
  });

  it("rechazo del PAC sin causa conocida: reintentar en los tres; EGRESO_* sin botón", async () => {
    const user = userEvent.setup();
    const lastError = { kind: "validation", code: "CRP20101", message: "x" };
    show([
      doc({ lastError }),
      doc({ id: "pago", kind: "P", folio: 8, lastError }),
      doc({ id: "nota", kind: "E", folio: 7, lastError }),
      doc({
        id: "nota-2",
        kind: "E",
        folio: 9,
        lastError: { kind: "validation", code: "EGRESO_AMOUNT_EXCEEDS_REMAINING", message: "x" },
      }),
    ]);
    expect(screen.getAllByRole("button", { name: /^Reintentar ahora/ })).toHaveLength(3);
    expect(screen.queryByRole("link", { name: "Ir a Emisor fiscal" })).toBeNull();
    const other = screen.getByTestId("ops-saas-cfdi-related-nota-2");
    expect(other).toHaveTextContent("Pide a soporte técnico que lo revise.");
    expect(other.querySelector("button")).toBeNull();

    await user.click(screen.getByRole("button", { name: /^Reintentar ahora · Nota/ }));
    expect(mocks.retryMutate).toHaveBeenCalledWith("nota");
    const message =
      "Los datos no han cambiado desde que se rechazó este comprobante. Corrige y guarda la ficha fiscal de la cuenta o Emisor fiscal, según el motivo, y vuelve a intentarlo.";
    mocks.retryOptions?.onError(
      ApiError.fromAxiosError({
        response: { status: 422, data: { error: message, code: "SAAS_CFDI_RETRY_NOT_USEFUL" } },
      } as never),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: message, variant: "error" }),
    );
  });

  it("un envío en curso deshabilita las demás acciones", () => {
    mocks.cancelPending = true;
    show([
      stampedI,
      doc({ id: "nota", kind: "E", lastError: { kind: "transport", code: null, message: "x" } }),
    ]);
    expect(screen.getByRole("button", { name: /^Reintentar ahora · Nota/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reenviar por correo" })).toBeDisabled();
  });

  it("falta un dato del cobro: sin reintentar ni reencolar", () => {
    show([doc({ lastError: { kind: "config", code: "PAYMENT_FORM_UNKNOWN", message: "x" } })]);
    expect(screen.getByText(/Pide a soporte técnico/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reintentar|Reencolar/ })).toBeNull();
  });

  it("detenida por cambio de RFC: solo corregir receptor", async () => {
    show([doc({ lastError: { kind: "config", code: "RECEIVER_RFC_CHANGED", message: "x" } })]);
    expect(
      screen.getByText(/^Esta factura sustituye a otra emitida con otro RFC y no se timbró\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reintentar|Reencolar|solicitar/ })).toBeNull();
    // La detuvo el sistema: el PAC no respondió nada.
    expect(screen.queryByText("Qué respondió el PAC")).toBeNull();
    expect(screen.queryByText(/RECEIVER_RFC_CHANGED/)).toBeNull();
    expect(screen.queryByTestId("ficha-fiscal")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Corregir receptor" }));
    expect(screen.getByTestId("ficha-fiscal")).toBeInTheDocument();
  });

  describe("cerrar sin timbrar", () => {
    const held = (over: Record<string, unknown> = {}) =>
      doc({
        lastError: { kind: "config", code: "RECEIVER_RFC_CHANGED", message: "x" },
        canCloseExternal: true,
        ...over,
      });
    const entry = () => screen.queryByRole("button", { name: "Cerrar sin timbrar" });

    beforeEach(() => {
      mocks.role = "platform_owner";
    });

    it("dueño y permitido: abre la hoja encima, y al volver el foco queda en la factura", async () => {
      const user = userEvent.setup();
      show([held()]);
      expect(screen.getByRole("button", { name: "Corregir receptor" })).toBeInTheDocument();
      await user.click(entry()!);
      expect(
        screen.getByRole("dialog", { name: "Cerrar la factura del cobro C-1 sin timbrarla" }),
      ).toBeInTheDocument();
      expect(screen.getByTestId("ops-saas-cfdi-sheet")).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(screen.queryByTestId("ops-close-external-sheet")).toBeNull();
      await vi.waitFor(() => expect(screen.getByTestId("ops-saas-cfdi-sheet")).toHaveFocus());
    });

    it.each([
      ["el API no lo permite", "platform_owner", { canCloseExternal: false }],
      ["API anterior", "platform_owner", { canCloseExternal: undefined }],
      ["otro rol", "platform_support", {}],
    ])("sin botón: %s", (_name, role, over) => {
      mocks.role = role;
      show([held(over)]);
      expect(entry()).toBeNull();
    });

    it("cerrada: folio, fecha y motivo, sin acciones de envío ni descarga", () => {
      show([
        doc({
          status: "invoiced_externally",
          statusView: "invoiced_externally",
          reviewKind: null,
          lastError: { kind: "config", code: "RECEIVER_RFC_CHANGED", message: "x" },
          canCloseExternal: false,
          externalInvoice: {
            uuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
            reason: "El RFC anterior estaba equivocado",
            closedAt: "2026-12-25T18:00:00.000Z",
            paymentMethod: null,
          },
        }),
      ]);
      expect(screen.getByText("Facturado por fuera")).toBeInTheDocument();
      expect(screen.queryByText(/^Complemento de pago/)).toBeNull();
      expect(
        screen.getByText(
          "Esta factura se cerró sin timbrar el 25 dic 2026. El cobro se facturó a mano con el folio fiscal 3F2504E0-4F89-41D3-9A0C-0305E82C3301. Si hay una devolución, la nota de crédito la hace tu contador.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("El RFC anterior estaba equivocado")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Reintentar|Reencolar|Reenviar|Descargar|Corregir|sin timbrar/ }),
      ).toBeNull();
      expect(screen.queryByText(/RECEIVER_RFC_CHANGED/)).toBeNull();
    });

    describe("cerrada con método", () => {
      const REP = "E5E5E5E5-5555-4555-8555-000000000005";
      const MANUAL = "F6F6F6F6-6666-4666-8666-000000000006";
      const closed = (invoice: Record<string, unknown>, over: Record<string, unknown> = {}) =>
        doc({
          status: "invoiced_externally",
          statusView: "invoiced_externally",
          reviewKind: null,
          lastError: null,
          canCloseExternal: false,
          charge: { folio: "C-1", status: "open" },
          externalInvoice: {
            uuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
            reason: "El RFC anterior estaba equivocado",
            closedAt: "2026-12-25T18:00:00.000Z",
            paymentMethod: "PPD",
            responsibleName: "Julia Campos",
            ppdAfterPaymentCase: null,
            replacedPueUuid: null,
            closedByName: "Andrea Solís",
            ...invoice,
          },
          externalComplement: null,
          cancelledComplementUuids: [],
          ...over,
        });
      const paid = (complement: Record<string, unknown>, invoice: Record<string, unknown> = {}) =>
        closed(invoice, {
          charge: { folio: "C-1", status: "paid" },
          externalComplement: {
            id: "ec-1",
            responsibleName: "Laura Ortiz",
            responsibleAssumed: false,
            deadline: "2026-12-05",
            daysLeft: 3,
            currentFolio: null,
            coexistsWith: null,
            ...complement,
          },
        });
      const REST =
        "con todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emite.";
      const END = "Si ya se hizo, no hagas otro: captura su folio.";

      it.each([
        ["PUE", "de contado"],
        ["PPD", "a crédito"],
      ])("%s: dice cómo se facturó", (paymentMethod, text) => {
        show([closed({ paymentMethod })]);
        expect(
          screen.getByText(
            `Esta factura se cerró sin timbrar el 25 dic 2026. El cobro se facturó a mano, ${text}, con el folio fiscal 3F2504E0-4F89-41D3-9A0C-0305E82C3301. Si hay una devolución, la nota de crédito la hace tu contador.`,
          ),
        ).toBeInTheDocument();
        expect(screen.queryAllByText(/^Complemento de pago:/)).toHaveLength(
          paymentMethod === "PPD" ? 1 : 0,
        );
      });

      it.each([
        [
          "sin pagar",
          closed({}),
          "Complemento de pago: lo hace Julia Campos a mano cuando se pague el cobro. La consola no lo emite.",
        ],
        [
          "sin pagar y sin responsable",
          closed({ responsibleName: null }),
          "Complemento de pago: falta confirmar quién lo hace. Se hace a mano cuando se pague el cobro. La consola no lo emite. Esta factura la cerró Andrea Solís.",
        ],
        [
          "sin pagar, sin responsable y usuario borrado",
          closed({ responsibleName: null, closedByName: null }),
          "Complemento de pago: falta confirmar quién lo hace. Se hace a mano cuando se pague el cobro. La consola no lo emite.",
        ],
        [
          "pagada, vence hoy",
          paid({ daysLeft: 0 }),
          `Complemento de pago pendiente: lo hace Laura Ortiz a mano, a más tardar el 5 dic 2026, ${REST} ${END}`,
        ],
        [
          "pagada, vencida",
          paid({ daysLeft: -1 }),
          `Complemento de pago pendiente: lo hace Laura Ortiz a mano, cuanto antes, porque el plazo venció el 5 dic 2026, ${REST} ${END}`,
        ],
        [
          "pagada, falta confirmar quién",
          paid({ responsibleAssumed: true }),
          `Complemento de pago pendiente: falta confirmar quién lo hace. Se hace a mano, a más tardar el 5 dic 2026, ${REST} Esta factura la cerró Andrea Solís. ${END}`,
        ],
        [
          "pagada, vencida, falta confirmar y usuario borrado",
          paid({ responsibleAssumed: true, daysLeft: -4 }, { closedByName: null }),
          `Complemento de pago pendiente: falta confirmar quién lo hace. Se hace a mano, cuanto antes, porque el plazo venció el 5 dic 2026, ${REST} ${END}`,
        ],
      ])("a crédito, %s", (_name, document, text) => {
        show([document]);
        expect(screen.getByText(text)).toBeInTheDocument();
      });

      it.each([
        ["platform_owner", "ec-1 captura"],
        ["platform_support", "ec-1 solo lee"],
      ])("%s: abre el complemento encima, y al volver el foco queda en la factura", async (role, text) => {
        mocks.role = role;
        const user = userEvent.setup();
        show([paid({})]);
        await user.click(screen.getByRole("button", { name: "Ver complemento" }));
        expect(screen.getByTestId("hoja-complemento")).toHaveTextContent(text);
        fireEvent.click(screen.getByTestId("hoja-complemento"));
        expect(screen.queryByTestId("hoja-complemento")).toBeNull();
        await vi.waitFor(() => expect(screen.getByTestId("ops-saas-cfdi-sheet")).toHaveFocus());
      });

      it("sin complemento todavía, no hay qué abrir", () => {
        show([closed({})]);
        expect(screen.queryByRole("button", { name: "Ver complemento" })).toBeNull();
      });

      it("con el folio del complemento capturado, lo dice y ya no pide nada", () => {
        show([paid({ currentFolio: { uuid: MANUAL, issuedOn: null } })]);
        expect(screen.getByText(`Complemento de pago: hecho a mano, con el folio fiscal ${MANUAL}.`)).toBeInTheDocument();
        expect(screen.queryByText(/pendiente|El de la consola/)).toBeNull();
      });

      it.each([
        ["stamped", `El de la consola, ${REP}, cubre las demás facturas de ese pago. No canceles ninguno.`],
        ["cancel_in_progress", `El de la consola, ${REP}, cubre las demás facturas de ese pago. No canceles ninguno.`],
        ["cancelled", `El de la consola, ${REP}, ya está cancelado y cubría las demás facturas de ese pago. Consulta a tu contador.`],
      ])("con dos complementos, el de la consola %s", (status, text) => {
        show([paid({ currentFolio: { uuid: MANUAL, issuedOn: null }, coexistsWith: { uuid: REP, status } })]);
        expect(screen.getByText(text)).toBeInTheDocument();
      });

      const MISSING = "Falta el folio del complemento hecho a mano. Las demás facturas de ese pago ya están en el de la consola, " + REP + ". Si el hecho a mano está bien, ";
      it.each([
        ["platform_owner", 3, `${MISSING}captura otra vez su folio y su monto. Si se canceló o está mal, no hagas otro ni canceles el de la consola: avisa a soporte técnico para que lo revise un contador. El plazo vence el 5 dic 2026.`],
        ["platform_support", -1, `${MISSING}el propietario debe capturar otra vez su folio y su monto. Si se canceló o está mal, no hagas otro ni canceles el de la consola: avisa al propietario para que lo revise un contador. El plazo venció el 5 dic 2026.`],
      ])("se quitó el folio y el de la consola sigue vigente, %s", (role, daysLeft, text) => {
        mocks.role = role;
        show([paid({ daysLeft, responsibleAssumed: true, coexistsWith: { uuid: REP, status: "stamped" } })]);
        expect(screen.getByText(text)).toBeInTheDocument();
        expect(screen.queryByText(/^Complemento de pago/)).toBeNull();
      });

      it("se quitó el folio y el de la consola ya está cancelado: el pendiente de siempre", () => {
        show([
          {
            ...paid({ coexistsWith: { uuid: REP, status: "cancelled" } }),
            cancelledComplementUuids: [REP],
          },
        ]);
        expect(screen.getByText(/^Complemento de pago pendiente: lo hace Laura Ortiz/)).toBeInTheDocument();
        expect(screen.getByText(/^El complemento que la consola emitió para ese pago/)).toBeInTheDocument();
      });

      it("sin cancelados en la lista, el de la consola cancelado no se menciona: queda el pendiente y su botón", () => {
        show([paid({ coexistsWith: { uuid: REP, status: "cancelled" } })]);
        expect(screen.getByText(/^Complemento de pago pendiente: lo hace Laura Ortiz/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Ver complemento" })).toBeInTheDocument();
        expect(screen.queryByText(/que la consola emitió/)).toBeNull();
      });

      it("sustituye a una de contado, y el complemento de la consola está cancelado", () => {
        show([
          {
            ...paid({}, { ppdAfterPaymentCase: "replaces_unpaid_pue", replacedPueUuid: "C3C3" }),
            cancelledComplementUuids: [REP],
          },
        ]);
        expect(
          screen.getByText(
            "Sustituye a la factura de contado C3C3, que no se pagó en su mes. Comprueba que el SAT ya la muestre cancelada.",
          ),
        ).toBeInTheDocument();
        expect(
          screen.getByText(/^El complemento que la consola emitió para ese pago, E5E5.*, está cancelado\./),
        ).toBeInTheDocument();
      });

      it("otro caso: la marca «Pagada antes de facturar»", () => {
        show([{ ...paid({}, { ppdAfterPaymentCase: "other" }), paidBeforeInvoice: true }]);
        expect(screen.getByText("Pagada antes de facturar")).toBeInTheDocument();
      });
    });
  });

  describe("detenida con la anterior cancelada", () => {
    const texts = platformCopy.ar.heldCfdi;
    const B1 =
      "Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro.";
    const HELD_ERROR = { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED", message: "x" };
    const held = (over: Record<string, unknown> = {}) =>
      doc({
        reviewKind: "stamp",
        series: null,
        folio: null,
        paymentMethodSat: "PPD",
        paymentFormSat: "99",
        lastError: HELD_ERROR,
        totalCents: 719200,
        charge: { folio: "C-1", status: "open" },
        canCloseExternal: false,
        canRelease: true,
        releaseBlockedCode: null,
        release: null,
        releasePreview: {
          legalName: "EJEMPLO DEL CENTRO",
          rfc: "TEC000000XX1",
          totalCents: 719200,
          paymentMethod: "PPD",
          yearCrossing: null,
        },
        original: { series: "TLX", folio: 2041, cancelled: true },
        ...over,
      });
    const footer = () => document.querySelector<HTMLElement>(".ops-sheet-footer");
    const footerButtons = () =>
      within(footer()!)
        .getAllByRole("button")
        .map((button) => button.textContent);
    const releaseButton = () => screen.getByRole("button", { name: "Liberar para timbrar" });

    beforeEach(() => {
      mocks.role = "platform_owner";
    });

    it("propietario: por qué, los tres pasos, a cuál sustituye y un botón a todo el ancho", () => {
      show([held()]);
      const sheet = screen.getByRole("dialog", { name: "Factura del cobro" });
      expect(sheet).toHaveAccessibleDescription(
        /^EJEMPLO DEL CENTRO · cobro C-1, por cobrar · \$7,192\.00/,
      );
      expect(screen.getByText("Factura detenida")).toBeInTheDocument();
      expect(screen.getByText(B1)).toBeInTheDocument();
      expect(screen.getAllByRole("listitem").map((step) => step.textContent)).toEqual([
        texts.otherInvoiceStep,
        "¿No hay otra, ni vigente ni cancelada, la anterior se canceló con motivo 02 o 03 y el servicio sí se dio? Usa «Liberar para timbrar».",
        "¿Es otro caso o no sabes el motivo? Déjala detenida y consulta a tu contador.",
      ]);
      expect(
        screen.getByText("Liberar para timbrar", { selector: "li strong" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "El motivo está en el acuse de la solicitud de cancelación. Lo descarga el emisor en el Portal del SAT.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Sustituye a").nextElementSibling).toHaveTextContent(
        /^TLX\D?2041 · cancelada$/,
      );
      expect(screen.queryByText(/^(Serie y folio|UUID|Emitida)$/)).toBeNull();
      expect(screen.getByText(texts.releaseHint)).toBeInTheDocument();
      expect(footerButtons()).toEqual(["Liberar para timbrar"]);
      expect(releaseButton().parentElement).not.toHaveClass("sm:grid-cols-2");
      expect(screen.queryByText(/venció|Solo lectura|^Detalle$/)).toBeNull();
    });

    it("con un complemento detenido por datos distintos: cada uno con su motivo y sus botones", () => {
      const complement = doc({
        id: "rep-1",
        kind: "P",
        lastError: { kind: "config", code: "COMPLEMENT_RECEIVER_DATA_DIFFERS", message: "x" },
      });
      show([held(), complement]);
      const row = within(screen.getByTestId("ops-saas-cfdi-related-rep-1"));
      expect(row.getByText(/No registres el pago otra vez\./)).toBeInTheDocument();
      expect(row.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Corregir receptor",
        "Reencolar timbrado",
      ]);
      expect(row.queryByText(B1)).toBeNull();
      expect(screen.getByText(B1)).toBeInTheDocument();
      expect(screen.getAllByText(/No registres el pago otra vez\./)).toHaveLength(1);
      expect(footerButtons()).toEqual(["Liberar para timbrar"]);
      expect(screen.getAllByRole("button", { name: /Liberar/ })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: /Reencolar/ })).toHaveLength(1);
    });

    it("con los dos permisos: dos botones, primero «Cerrar sin timbrar»", () => {
      show([held({ canCloseExternal: true })]);
      expect(footerButtons()).toEqual(["Cerrar sin timbrar", "Liberar para timbrar"]);
      expect(releaseButton().parentElement).toHaveClass("sm:grid-cols-2");
      expect(screen.getAllByText("Cerrar sin timbrar", { selector: "li strong" })).toHaveLength(1);
    });

    it("receptor: «copia al emitir»", () => {
      show([held({ receiverSnapshot: { legal_name: "EJEMPLO", rfc: "TEC000000XX1" } })]);
      expect(screen.getByText("· copia al emitir")).toBeInTheDocument();
    });

    it("con el cobro pagado, el subtítulo lo dice", () => {
      show([held({ charge: { folio: "C-1", status: "paid" } })]);
      expect(screen.getByRole("dialog")).toHaveAccessibleDescription(/cobro C-1, pagado ·/);
    });

    it("soporte: los mismos pasos y «Solo lectura», sin pie", () => {
      mocks.role = "platform_support";
      show([held({ canCloseExternal: true })]);
      expect(screen.getAllByRole("listitem")).toHaveLength(3);
      expect(screen.getByText("Solo lectura").parentElement).toHaveTextContent(texts.readOnly);
      expect(screen.queryByText(texts.releaseHint)).toBeNull();
      expect(footer()).toBeNull();
      expect(screen.queryByRole("button", { name: /timbrar/ })).toBeNull();
    });

    it("liberación vencida: avisa y se puede liberar otra vez", () => {
      const releasedAt = "2026-11-17T18:00:00.000Z";
      show([held({ release: { status: "expired", releasedAt, releasedByName: "Ana" } })]);
      expect(
        screen.getByText(
          "La liberación del 17 nov 2026 venció sin que se timbrara. Alguien pudo hacer otra factura mientras tanto: repite la búsqueda en el Portal del SAT antes de liberarla de nuevo.",
        ),
      ).toBeInTheDocument();
      expect(footerButtons()).toEqual(["Liberar para timbrar"]);
    });

    it("abre la hoja de liberar encima, sin sugerir motivo, y al volver el foco queda en la factura", async () => {
      const user = userEvent.setup();
      show([held({ cancellation: { reasonSat: "02", requests: [], substitute: null } })]);
      await user.click(releaseButton());
      const sheet = screen.getByRole("dialog", { name: "Liberar la factura del cobro C-1" });
      expect(within(sheet).getByText("Con qué datos saldría").parentElement).toHaveTextContent(
        "EJEMPLO DEL CENTRO · TEC000000XX1 · $7,192.00 · a crédito",
      );
      for (const radio of within(sheet).getAllByRole("radio")) expect(radio).not.toBeChecked();
      expect(screen.getByTestId("ops-saas-cfdi-sheet")).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(screen.queryByTestId("ops-release-sheet")).toBeNull();
      await vi.waitFor(() => expect(screen.getByTestId("ops-saas-cfdi-sheet")).toHaveFocus());
    });

    it("si hoy algo la impide, la hoja de liberar lo dice al abrir", async () => {
      const user = userEvent.setup();
      show([held({ releaseBlockedCode: "SAAS_CFDI_RELEASE_RFC_CHANGED" })]);
      await user.click(releaseButton());
      const sheet = within(screen.getByTestId("ops-release-sheet"));
      expect(sheet.getByText(texts.rfcChanged)).toBeInTheDocument();
      expect(sheet.getByRole("button", { name: "Liberar para timbrar" })).toBeDisabled();
    });

    it("API anterior: el motivo y el pie de siempre, sin pasos ni botón", () => {
      show([doc({ reviewKind: "stamp", lastError: HELD_ERROR })]);
      expect(screen.getByText(B1)).toBeInTheDocument();
      expect(screen.getByText("Serie y folio")).toBeInTheDocument();
      expect(screen.queryByText(/^(Factura detenida|Qué sigue|Sustituye a)$/)).toBeNull();
      expect(screen.queryByText(texts.releaseHint)).toBeNull();
      expect(footerButtons()).toEqual(["Cerrar"]);
    });

    it("detenida por RFC con el cobro pagado: conserva su texto y «Cerrar sin timbrar»", () => {
      show([
        held({
          lastError: { kind: "config", code: "RECEIVER_RFC_CHANGED", message: "x" },
          charge: { folio: "C-1", status: "paid" },
          canCloseExternal: true,
          canRelease: false,
          releasePreview: null,
        }),
      ]);
      expect(
        screen.getByText(
          /^Esta factura sustituye a otra .* usa «Cerrar sin timbrar», aunque el cobro no esté pagado; /,
        ),
      ).toBeInTheDocument();
      expect(footerButtons()).toEqual(["Cerrar sin timbrar", "Corregir receptor"]);
      expect(screen.queryByText(/Liberar para timbrar|^Sustituye a$/)).toBeNull();
    });

    describe("liberada hoy", () => {
      const C22 =
        "La liberó Andrea Solís hoy a las 10:32. Está en cola de timbrado. Si hoy no se timbra, se detiene otra vez.";
      const releasedAt = "2026-11-18T16:32:00.000Z";
      const released = (over: Record<string, unknown> = {}) =>
        held({
          status: "pending",
          statusView: "emitting",
          reviewKind: null,
          lastError: null,
          canRelease: false,
          releasePreview: null,
          release: { status: "active", releasedAt, releasedByName: "Andrea Solís" },
          ...over,
        });

      it.each(["platform_owner", "platform_support"])(
        "%s: quién y a qué hora, sin repetir la cola",
        (role) => {
          mocks.role = role;
          show([released()]);
          expect(screen.getByText(C22)).toBeInTheDocument();
          expect(screen.queryByText("En cola de timbrado.")).toBeNull();
          expect(screen.queryByRole("button", { name: "Liberar para timbrar" })).toBeNull();
        },
      );

      it.each([
        [
          "ORIGINAL_SAT_UNCONFIRMED",
          "El SAT no confirmó el estado de la factura anterior. Esta sigue en espera; volveremos a consultar en cerca de una hora.",
        ],
        [
          "ORIGINAL_CANCEL_IN_PROCESS",
          "La factura anterior tiene una cancelación en proceso en el SAT. Esta espera hasta saber si se cancela.",
        ],
      ])("si espera al SAT (%s): quién la liberó y, debajo, qué espera", (code, text) => {
        const lastError = { kind: "transport", code, message: "x" };
        show([released({ originalCheckMinutes: 60, lastError })]);
        expect(screen.getByText(C22).nextElementSibling).toHaveTextContent(text);
      });

      it.each(["pending", "retry_wait"])("enviada sin confirmar (%s): solo dice eso", (status) => {
        const code = "SAAS_CFDI_STAMP_UNCONFIRMED";
        show([released({ status, lastError: { kind: "transport", code, message: "x" } })]);
        expect(
          screen.getByText(
            "El PAC no confirmó si la factura quedó timbrada. Se le vuelve a preguntar cada hora; no se timbra otra vez hasta saberlo.",
          ),
        ).toBeInTheDocument();
        expect(screen.queryByText(/La liberó/)).toBeNull();
      });

      describe.each([
        [
          "account_not_enabled",
          "La facturación de esta cuenta no está activada.",
          " El comprobante queda en espera y sale solo cuando se active.",
        ],
        [
          "before_account_start",
          "Este cobro es anterior al inicio de facturación de la cuenta.",
          " El comprobante queda en espera y no sale solo.",
        ],
      ])("con la emisión apagada (%s)", (holdReason, first, rest) => {
        it("liberada hoy: debajo, solo la primera frase", () => {
          show([released({ holdReason })]);
          expect(screen.getByText(C22).nextElementSibling?.textContent).toBe(first);
        });

        it("en cola ya sin liberación, pasada la medianoche: igual", () => {
          show([released({ holdReason, release: null })]);
          expect(screen.getByText(first)).toBeInTheDocument();
          expect(screen.queryByText(/La liberó|En cola de timbrado|queda en espera/)).toBeNull();
        });

        it.each([
          ["otra factura", null],
          ["con la original vigente", { series: "TLX", folio: 2041, cancelled: false }],
        ])("%s: el texto completo", (_case, original) => {
          show([released({ holdReason, release: null, original })]);
          expect(screen.getByText(first + rest)).toBeInTheDocument();
        });
      });

      describe("sin nombre de quien la liberó", () => {
        const F8 = "Esta factura ya se liberó hoy y está en cola de timbrado.";
        const release = { status: "active", releasedAt, releasedByName: null };
        const waiting = (code: string) => ({
          release,
          lastError: { kind: "transport", code, message: "x" },
        });

        it("lo dice sin nombre y sin repetir la cola", () => {
          show([released({ release })]);
          expect(screen.getByText(F8)).toBeInTheDocument();
          expect(screen.queryByText("En cola de timbrado.")).toBeNull();
        });

        it("si espera al SAT, debajo dice qué espera", () => {
          show([released(waiting("ORIGINAL_CANCEL_IN_PROCESS"))]);
          expect(screen.getByText(F8).nextElementSibling).toHaveTextContent(
            /^La factura anterior tiene una cancelación en proceso/,
          );
        });

        it("si se envió sin confirmar, no sale", () => {
          show([released(waiting("SAAS_CFDI_STAMP_UNCONFIRMED"))]);
          expect(screen.getByText(/^El PAC no confirmó/)).toBeInTheDocument();
          expect(screen.queryByText(F8)).toBeNull();
        });
      });
    });
  });

  const PENDING = { requestedAt: "2026-12-14T16:20:00.000Z", result: "pending", resolvedAt: null };
  const REJECTED = {
    requestedAt: "2026-12-01T16:20:00.000Z",
    result: "rejected",
    resolvedAt: "2026-12-02T18:00:00.000Z",
  };
  const requested = (code: string | null, requests: unknown[]) =>
    doc({
      status: "cancel_requested",
      statusView: "cancelling",
      uuid: "u-1",
      reviewKind: null,
      lastError: code ? { kind: "validation", code, message: "reintento diferido" } : null,
      cancellation: {
        reasonSat: "01",
        requiresExplicitAcceptance: false,
        requests,
        substitute: null,
      },
    });

  describe.each([
    [
      "SUBSTITUTE_NOT_STAMPED",
      "La cancelación se pide al SAT cuando se timbre la factura que la sustituye. Mientras tanto, esta factura sigue vigente.",
    ],
    [
      "SUBSTITUTE_NOT_VALID",
      "La factura que la sustituye ya no está vigente, así que la cancelación no se puede pedir con motivo 01. Esta factura sigue vigente. Atiéndelo con tu contador o en el portal del SAT.",
    ],
  ])("cancelación sin enviar (%s)", (code, text) => {
    it("explica la espera, oculta su código y no dice que el SAT la tiene", () => {
      show([requested(code, [PENDING])]);
      expect(screen.getByText("Cancelando")).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByText("Comprobante del cobro SaaS.")).toBeNull();
      expect(screen.queryByText(/^(Qué respondió el PAC|Detalle)$/)).toBeNull();
      expect(screen.queryByText(/SUBSTITUTE_NOT|reintento diferido/)).toBeNull();
      const cancellation = screen.getByTestId("ops-saas-cfdi-cancellation");
      expect(cancellation).toHaveTextContent(/1 · .+ · sin enviar al SAT/);
      expect(cancellation).not.toHaveTextContent("en espera de respuesta");
    });

    it("la solicitud anterior ya rechazada no cambia", () => {
      show([requested(code, [REJECTED, PENDING])]);
      const [first, last] = screen
        .getByTestId("ops-saas-cfdi-cancellation")
        .querySelectorAll("li");
      expect(first).toHaveTextContent(/rechazada el 2 dic$/);
      expect(last).toHaveTextContent(/sin enviar al SAT$/);
    });
  });

  it("última solicitud ya resuelta: conserva su resultado aunque falte la sustituta", () => {
    show([requested("SUBSTITUTE_NOT_VALID", [REJECTED])]);
    const cancellation = screen.getByTestId("ops-saas-cfdi-cancellation");
    expect(cancellation).toHaveTextContent(/rechazada el 2 dic/);
    expect(cancellation).not.toHaveTextContent("sin enviar al SAT");
  });

  it("solicitud en camino sin error: sigue en espera de respuesta", () => {
    show([requested(null, [PENDING])]);
    expect(screen.getByTestId("ops-saas-cfdi-cancellation")).toHaveTextContent(
      /en espera de respuesta/,
    );
  });

  it.each([null, { kind: "transport", code: "CANCEL_RETRY_FAILED", message: "x" }])(
    "cancelación pedida con otro resultado (%j): conserva su texto",
    (lastError) => {
      show([
        doc({ status: "cancel_requested", statusView: "cancelling", reviewKind: null, lastError }),
      ]);
      expect(screen.getByText("Comprobante del cobro SaaS.")).toBeInTheDocument();
      expect(screen.queryByText(/cuando se timbre la factura que la sustituye/)).toBeNull();
    },
  );

  const T4 =
    "La facturación de esta cuenta no está activada. El comprobante queda en espera y sale solo cuando se active.";
  const T5 =
    "Este cobro es anterior al inicio de facturación de la cuenta. El comprobante queda en espera y no sale solo.";

  it.each([
    ["account_not_enabled", T4, "pending", "emitting"],
    ["account_not_enabled", T4, "blocked_receiver", "waiting_receiver"],
    ["before_account_start", T5, "pending", "emitting"],
    ["before_account_start", T5, "blocked_receiver", "waiting_receiver"],
  ])("factura retenida (%s): %s · %s", (holdReason, text, status, statusView) => {
    show([doc({ status, statusView, holdReason })]);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText(/En cola de timbrado|Se timbra sola/)).toBeNull();
  });

  it("complemento y nota retenidos: su texto, no «Se reintenta solo»", () => {
    const held = { statusView: "emitting", holdReason: "account_not_enabled" };
    show([
      stampedI,
      doc({ id: "pago", kind: "P", status: "pending", ...held }),
      doc({ id: "nota", kind: "E", status: "retry_wait", ...held }),
      doc({ id: "libre", kind: "P", status: "retry_wait", statusView: "emitting" }),
    ]);
    expect(screen.getByTestId("ops-saas-cfdi-related-pago")).toHaveTextContent(T4);
    const nota = screen.getByTestId("ops-saas-cfdi-related-nota");
    expect(nota).toHaveTextContent(T4);
    expect(nota).not.toHaveTextContent("Se reintenta solo");
    expect(screen.getByTestId("ops-saas-cfdi-related-libre")).toHaveTextContent(
      "El último intento falló. Se reintenta solo.",
    );
  });

  it("en revisión manda el error, aunque llegara un motivo de espera", () => {
    show([
      doc({
        statusView: "in_review",
        holdReason: "account_not_enabled",
        lastError: { kind: "unknown", code: "SAAS_CFDI_STAMP_UNCONFIRMED", message: "x" },
      }),
    ]);
    expect(screen.queryByText(T4)).toBeNull();
    expect(screen.getByText(/El PAC no confirmó/)).toBeInTheDocument();
  });

  it("api anterior, sin hold_reason: «En cola de timbrado.»", () => {
    show([doc({ status: "pending", statusView: "emitting" })]);
    expect(screen.getByText("En cola de timbrado.")).toBeInTheDocument();
  });

  it.each([
    [
      "account_not_enabled",
      "La facturación de esta cuenta no está activada, así que el comprobante no se puede timbrar. Pide que se active y vuelve a intentarlo.",
    ],
    [
      "before_account_start",
      "Este cobro es anterior al inicio de facturación de la cuenta, así que el comprobante no se puede timbrar.",
    ],
  ])("422 al reintentar o reencolar (%s): el mensaje del api tal cual", (hold_reason, message) => {
    show([doc({})]);
    const error = ApiError.fromAxiosError({
      response: {
        status: 422,
        data: { error: message, code: "SAAS_CFDI_ACCOUNT_NOT_ENABLED", details: { hold_reason } },
      },
    } as never);
    mocks.retryOptions!.onError(error);
    expect(mocks.toast).toHaveBeenLastCalledWith({
      title: "No se pudo reintentar",
      description: message,
      variant: "error",
    });
    mocks.requeueOptions!.onError(error);
    expect(mocks.toast).toHaveBeenLastCalledWith({
      title: "No se pudo reencolar",
      description: message,
      variant: "error",
    });
  });

  it("detenida porque la anterior ya está cancelada: explica y no ofrece ningún envío", () => {
    show([
      doc({
        reviewKind: "stamp",
        lastError: { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED", message: "x" },
      }),
    ]);
    expect(
      screen.getByText("Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reintentar|Reencolar|Corregir receptor/ })).toBeNull();
    expect(screen.queryByText(/ORIGINAL_CANCELLED|^Detalle$/)).toBeNull();
  });

  it.each([
    ["ORIGINAL_SAT_UNCONFIRMED", 60, "El SAT no confirmó el estado de la factura anterior. Esta sigue en espera; volveremos a consultar en cerca de una hora."],
    ["ORIGINAL_SAT_UNCONFIRMED", undefined, "El SAT no confirmó el estado de la factura anterior. Esta sigue en espera; volveremos a consultar en cerca de una hora."],
    ["ORIGINAL_SAT_UNCONFIRMED", 15, "El SAT no confirmó el estado de la factura anterior. Esta sigue en espera; volveremos a consultar en unos 15 minutos."],
    ["ORIGINAL_CANCEL_IN_PROCESS", null, "La factura anterior tiene una cancelación en proceso en el SAT. Esta espera hasta saber si se cancela."],
    ["SAAS_CFDI_STAMP_UNCONFIRMED", null, "El PAC no confirmó si la factura quedó timbrada. Se le vuelve a preguntar cada hora; no se timbra otra vez hasta saberlo."],
  ])("sustituta en espera (%s, %s minutos): dice qué falta, sin acción", (code, originalCheckMinutes, text) => {
    show([
      doc({
        status: "pending",
        statusView: "emitting",
        reviewKind: null,
        originalCheckMinutes,
        lastError: { kind: "transport", code, message: "x" },
      }),
    ]);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText(/En cola de timbrado|^Detalle$/)).toBeNull();
    expect(screen.queryByText(new RegExp(code))).toBeNull();
    expect(screen.queryByRole("button", { name: /Reintentar|Reencolar/ })).toBeNull();
  });

  it("enviada sin confirmar y en revisión: conserva Reintentar", () => {
    show([
      doc({
        reviewKind: "stamp",
        lastError: { kind: "unknown", code: "SAAS_CFDI_STAMP_UNCONFIRMED", message: "x" },
      }),
    ]);
    expect(screen.getByRole("button", { name: "Reintentar ahora" })).toBeEnabled();
  });

  it("cobro sin resultado: dice que espera a Stripe, sin acción ni error de timbrado", () => {
    show([
      doc({
        status: "pending",
        statusView: "emitting",
        reviewKind: null,
        lastError: { kind: "unknown", code: "CHARGE_RESULT_PENDING", message: "x" },
      }),
    ]);
    expect(
      screen.getByText(
        "Hay un cobro con tarjeta sin terminar. La factura espera a que se resuelva.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/En cola de timbrado|No se pudo timbrar|CHARGE_RESULT/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Reintentar/ })).toBeNull();
  });

  it("se agotó la espera: pide revisar Stripe y ofrece el reintento que ya existe", async () => {
    show([
      doc({
        reviewKind: "stamp",
        lastError: { kind: "unknown", code: "CHARGE_RESULT_UNKNOWN", message: "x" },
      }),
    ]);
    expect(
      screen.getByText(
        "Stripe no confirmó a tiempo si cobró la tarjeta. Revisa el cobro en Stripe y después reintenta.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No se pudo timbrar|CHARGE_RESULT/)).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar ahora" }));
    expect(mocks.retryMutate).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, 1],
    [false, 0],
    [undefined, 0],
  ])("«Pagada antes de facturar» solo si el API lo dice (%s)", (paidBeforeInvoice, count) => {
    show([doc({ status: "stamped", statusView: "invoiced_credit", lastError: null, paidBeforeInvoice })]);
    expect(screen.queryAllByText("Pagada antes de facturar")).toHaveLength(count);
  });

  it.each([
    ["config", "RECEIVER_INCOMPLETE"],
    ["config", "PLATFORM_EMITTER_INCOMPLETE"],
    ["config", "PLATFORM_CSD_MISSING"],
    ["unknown", "SAAS_CFDI_STAMP_UNCONFIRMED"],
    ["unknown", "SAAS_CFDI_SIGNED_XML_UNREADABLE"],
  ])("código propio que el recuadro ya explica (%s + %s): sin bloque", (kind, code) => {
    show([doc({ lastError: { kind, code, message: "x" } })], MemoryRouter);
    expect(screen.queryByText(/^(Qué respondió el PAC|Detalle)$/)).toBeNull();
    expect(screen.queryByText(new RegExp(code))).toBeNull();
  });

  it.each([
    ["config", "PAYMENT_FORM_UNKNOWN"],
    ["config", "CODIGO_NUEVO"],
    ["unknown", "SAAS_CFDI_OTRO"],
    ["discarded", "VOID_BEFORE_STAMP"],
  ])("otro error propio (%s + %s): se muestra, pero no como del PAC", (kind, code) => {
    show([doc({ lastError: { kind, code, message: "x" } })]);
    expect(screen.queryByText("Qué respondió el PAC")).toBeNull();
    expect(screen.getByText("Detalle")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(code))).toBeInTheDocument();
  });

  it.each([
    ["validation", "CRP20101"],
    ["config", "701"],
    ["unknown", null],
  ])("respuesta del PAC (%s + %s): se conserva", (kind, code) => {
    show([doc({ lastError: { kind, code, message: "respuesta del PAC" } })]);
    expect(screen.getByText("Qué respondió el PAC")).toBeInTheDocument();
    expect(
      screen.getByText([code, "respuesta del PAC"].filter(Boolean).join(" · ")),
    ).toBeInTheDocument();
  });

  const pue = doc({
    status: "stamped",
    statusView: "invoiced_cash",
    uuid: "u-1",
    paymentMethodSat: "PUE",
    paymentFormSat: "03",
  });
  const cancelledRelated = (over: Record<string, unknown>) =>
    doc({ status: "cancelled", statusView: "cancelled", folio: 8, uuid: null, ...over });

  it("PUE con complemento y nota descartados sin timbrar: no los muestra", () => {
    show([
      cancelledRelated({
        id: "pago",
        kind: "P",
        lastError: { kind: "discarded", code: "PAID_BEFORE_STAMP", message: "x" },
      }),
      cancelledRelated({ id: "nota", kind: "E" }),
      pue,
    ]);
    expect(screen.getByText("PUE")).toBeInTheDocument();
    expect(screen.queryByText(/[Cc]omplementos? de pago|[Nn]ota de crédito/)).toBeNull();
    expect(screen.queryByText(/se timbra el complemento de pago/)).toBeNull();
    expect(screen.queryByText(/PAID_BEFORE_STAMP/)).toBeNull();
  });

  describe("factura a crédito: en qué va su complemento (HS-82)", () => {
    const credit = (charge: string | null) =>
      doc({
        status: "stamped",
        statusView: "credit_open",
        uuid: "u-1",
        paymentMethodSat: "PPD",
        charge: charge ? { folio: "C-1", status: charge } : null,
      });
    const complement = (over: Record<string, unknown>) =>
      doc({ id: "pago", kind: "P", folio: 8, uuid: null, lastError: null, reviewKind: null, ...over });
    const review = { status: "in_review", statusView: "in_review" };
    const pending = { status: "pending", statusView: "emitting" };
    const paid = "El pago ya está registrado. ";

    it.each([
      ["open", "Al registrar el pago se timbra el complemento de pago.", "Complemento de pago: se timbra al registrar el pago."],
      ["paid", `${paid}Falta timbrar el complemento de pago.`, "Complemento de pago: falta timbrarlo."],
      ["void", "El cobro está anulado. No lleva complemento de pago.", null],
      [null, "Factura a crédito. Requiere complemento de pago.", null],
    ])("sin complemento, cobro %s", (charge, top, bottom) => {
      show([credit(charge)]);
      expect(screen.getByText(top)).toBeInTheDocument();
      if (bottom) expect(screen.getByText(bottom)).toBeInTheDocument();
      else expect(screen.queryByText(/^Complemento de pago:/)).toBeNull();
    });

    it.each([
      ["por timbrar", [pending], "El complemento de pago está por timbrarse."],
      ["reintento", [{ status: "retry_wait", statusView: "emitting" }], "El complemento de pago aún no se timbra; se reintenta solo."],
      ["sin datos fiscales", [{ status: "blocked_receiver", statusView: "waiting_receiver" }], "El complemento de pago espera los datos fiscales del cliente."],
      ["en espera", [{ ...pending, holdReason: "account_not_enabled" }], "El complemento de pago está en espera; abajo está el motivo."],
      ["en revisión", [review], "El complemento de pago está en revisión; abajo está el motivo."],
      ["timbrado en parte", [{ status: "stamped", statusView: "invoiced_credit", uuid: "p-1" }], "Falta timbrar el complemento de una parte del pago."],
      ["cancelado", [{ status: "cancelled", statusView: "cancelled", uuid: "p-1" }], "El complemento de pago se canceló y falta timbrar otro."],
      ["varios: manda la revisión", [pending, review], "El complemento de pago está en revisión; abajo está el motivo."],
    ])("pagada, %s", (_when, docs, text) => {
      show([
        credit("paid"),
        ...docs.map((over, index) => complement({ id: `pago-${index}`, ...over })),
      ]);
      expect(screen.getByText(`${paid}${text}`)).toBeInTheDocument();
      expect(screen.queryByText(/[Aa]l registrar el pago/)).toBeNull();
    });
  });

  it("complemento y nota cancelados con UUID: se siguen mostrando", () => {
    show([
      stampedI,
      cancelledRelated({ id: "pago", kind: "P", uuid: "u-2" }),
      cancelledRelated({ id: "nota", kind: "E", uuid: "u-3" }),
    ]);
    expect(screen.getByTestId("ops-saas-cfdi-related-pago")).toHaveTextContent(
      "Complemento de pago: Factura cancelada · SAAS 8",
    );
    expect(screen.getByTestId("ops-saas-cfdi-related-nota")).toHaveTextContent(
      "Nota de crédito: Factura cancelada · SAAS 8",
    );
  });

  const IN_PROCESS =
    "Pedimos la cancelación y esperamos la respuesta del SAT. La factura sigue vigente hasta que el SAT la cancele; lo consultamos solo.";
  const NOTICE =
    "La cancelación sigue sin respuesta final del SAT y la factura sigue vigente. Lo seguimos consultando. Los días festivos y las vacaciones del SAT pueden alargar la respuesta. Conviene pedir al cliente que revise su Buzón Tributario y responda la solicitud en el Portal del SAT.";
  const EXPLICIT =
    " El cliente no aceptó una solicitud anterior: si no responde a esta, la factura no se cancela sola. Tiene que aceptarla.";

  it.each([
    ["en proceso", false, false, IN_PROCESS],
    ["en proceso con aviso", true, false, NOTICE],
    ["en proceso tras un rechazo", false, true, IN_PROCESS + EXPLICIT],
    ["con aviso tras un rechazo", true, true, NOTICE + EXPLICIT],
    ["en proceso, api anterior", false, undefined, IN_PROCESS],
  ])("cancelación %s", (_, notice, requiresExplicitAcceptance, text) => {
    show([
      doc({
        status: "cancel_pending",
        statusView: "cancelling",
        uuid: "u-1",
        reviewKind: null,
        totalCents: 11600,
        lastError: notice
          ? { kind: "unknown", code: "CANCEL_PENDING_NOTICE", message: "detalle del api" }
          : null,
        cancellation: {
          reasonSat: "03",
          requiresExplicitAcceptance,
          requests: [
            { requestedAt: "2026-12-14T16:20:00.000Z", result: "pending", resolvedAt: null },
          ],
          substitute: null,
        },
      }),
    ]);
    expect(screen.getByText("Cancelando")).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText("Comprobante del cobro SaaS.")).toBeNull();
    expect(screen.queryByText("Qué respondió el PAC")).toBeNull();
    expect(screen.queryByText(/CANCEL_PENDING_NOTICE/)).toBeNull();
    expect(screen.queryByRole("button", { name: /solicitar|Reintentar|Reencolar/ })).toBeNull();
  });

  it("solicitud que el SAT no muestra: volver a solicitar", async () => {
    show([
      doc({
        uuid: "u-1",
        reviewKind: "cancel",
        lastError: { kind: "unknown", code: "CANCEL_NOT_REFLECTED", message: "x" },
      }),
    ]);
    expect(screen.getByText("La cancelación no se completó")).toBeInTheDocument();
    expect(screen.queryByText(/Acuerda con el cliente/)).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Volver a solicitar cancelación" }));
    expect(mocks.cancelMutate).toHaveBeenCalledWith("cfdi-1");
  });

  describe("complemento detenido por datos distintos", () => {
    const differs = doc({
      id: "rep-1",
      kind: "P",
      lastError: {
        kind: "config",
        code: "COMPLEMENT_RECEIVER_DATA_DIFFERS",
        message:
          "Las facturas de este pago son del mismo RFC con datos distintos, y ese RFC ya no es el de la cuenta",
      },
    });

    it("explica por renglones y ofrece corregir y reencolar", async () => {
      show([stampedI, differs]);
      const row = within(screen.getByTestId("ops-saas-cfdi-related-rep-1"));
      const reason = row.getByText(/No registres el pago otra vez\./);
      expect(reason).toHaveClass("whitespace-pre-line");
      expect(reason.textContent?.split("\n")).toHaveLength(4);
      expect(row.getByText(/^COMPLEMENT_RECEIVER_DATA_DIFFERS · /)).toBeInTheDocument();
      expect(row.getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Corregir receptor",
        "Reencolar timbrado",
      ]);
      await userEvent.setup().click(row.getByRole("button", { name: /^Reencolar timbrado/ }));
      expect(mocks.requeueMutate).toHaveBeenCalledWith("rep-1");
    });

    it("con datos incompletos, reencolar sigue primero", () => {
      show([stampedI, { ...differs, lastError: { kind: "config", code: "RECEIVER_INCOMPLETE", message: "x" } }]);
      const row = within(screen.getByTestId("ops-saas-cfdi-related-rep-1"));
      expect(row.getAllByRole("button").map((b) => b.textContent)).toEqual([
        "Reencolar timbrado",
        "Corregir receptor",
      ]);
    });

    it("soporte lee la explicación, sin botones", () => {
      mocks.role = "platform_support";
      try {
        show([stampedI, differs]);
        const row = within(screen.getByTestId("ops-saas-cfdi-related-rep-1"));
        expect(row.getByText(/No registres el pago otra vez\./)).toBeInTheDocument();
        expect(row.queryByRole("button", { name: /Corregir receptor|Reencolar/ })).toBeNull();
      } finally {
        mocks.role = "platform_owner";
      }
    });
  });

  it("faltan datos del cliente: corregir receptor y reencolar", () => {
    show([doc({ lastError: { kind: "config", code: "RECEIVER_INCOMPLETE", message: "x" } })]);
    expect(screen.getByRole("button", { name: "Corregir receptor" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reencolar timbrado" })).toBeEnabled();
  });
});
