import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { formatTime24h } from "@shared/utils/dateUtils";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import { opsFichasCopy } from "./opsFichasCopy";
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
  retryOptions: null as MutationOptions | null,
  cancelOptions: null as MutationOptions | null,
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      platformRole: "platform_owner",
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
  useRequeuePlatformSaasCfdiAfterOps: () => ({ mutate: mocks.requeueMutate, isPending: false }),
  useResendPlatformSaasCfdi: () => ({ mutate: mocks.resendMutate, isPending: false }),
  useRequestPlatformFiscalReceiver: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: (id: string) => ({
    data: id ? { fiscalReceiver: { billingEmail: "pagos@cliente.mx" } } : undefined,
  }),
}));

vi.mock("./OpsFiscalReceiverSheet", () => ({ OpsFiscalReceiverSheet: () => null }));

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
    expect(screen.queryByText(/Buzón Tributario/) !== null).toBe(asksClient);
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
  const show = (cfdis: Record<string, unknown>[]) => {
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

  it("faltan datos del cliente: corregir receptor y reencolar", () => {
    show([doc({ lastError: { kind: "config", code: "RECEIVER_INCOMPLETE", message: "x" } })]);
    expect(screen.getByRole("button", { name: "Corregir receptor" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reencolar timbrado" })).toBeEnabled();
  });
});
