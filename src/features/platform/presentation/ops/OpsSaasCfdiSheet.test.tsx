import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { formatTime24h } from "@shared/utils/dateUtils";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import { opsFichasCopy } from "./opsFichasCopy";
import "./opsTokens.css";

const ATTEMPT_A = "2026-12-14T16:10:00.000Z";
const ATTEMPT_B = "2026-12-14T22:45:33.000Z";

const mocks = vi.hoisted(() => ({
  invoiceCfdis: vi.fn(),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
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
  useRetryPlatformSaasCfdi: () => ({ mutate: vi.fn(), isPending: false }),
  useRequeuePlatformSaasCfdiAfterOps: () => ({ mutate: vi.fn(), isPending: false }),
  useResendPlatformSaasCfdi: () => ({ mutate: vi.fn(), isPending: false }),
  useRequestPlatformFiscalReceiver: () => ({ mutate: vi.fn(), isPending: false }),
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
