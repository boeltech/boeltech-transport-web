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
  useRequeuePlatformSaasCfdiAfterOps: () => ({ mutate: vi.fn(), isPending: false }),
  useResendPlatformSaasCfdi: () => ({ mutate: vi.fn(), isPending: false }),
  useRequestPlatformFiscalReceiver: () => ({ mutate: vi.fn(), isPending: false }),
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
