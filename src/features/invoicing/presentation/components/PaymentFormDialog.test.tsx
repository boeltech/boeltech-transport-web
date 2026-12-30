import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Invoice } from "@features/invoicing/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TooltipProvider } from "@shared/ui/tooltip";
import { invoicingCopy } from "../copy/invoicingCopy";
import { PaymentFormDialog } from "./PaymentFormDialog";

const mutateMock = vi.fn();
const toastMock = vi.fn();
let registerPaymentOnError: ((err: Error) => void) | undefined;
let registerPaymentOnSuccess:
  | ((payment: { repStatus: string }) => void)
  | undefined;

vi.mock("@features/invoicing/application", () => ({
  useRegisterPayment: (
    _invoiceId: string,
    options?: {
      onError?: (err: Error) => void;
      onSuccess?: (payment: { repStatus: string }) => void;
    },
  ) => {
    registerPaymentOnError = options?.onError;
    registerPaymentOnSuccess = options?.onSuccess;
    return {
      mutate: mutateMock,
      isPending: false,
    };
  },
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: toastMock }),
  };
});

vi.mock("@features/catalogs/presentation/components", () => ({
  FormaPagoSelect: ({
    value,
    onValueChange,
    excludeCodes,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    excludeCodes?: readonly string[];
  }) => (
    <select
      aria-label="Forma de pago"
      data-excluded={excludeCodes?.join()}
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
    >
      <option value="03">03</option>
      <option value="99">99</option>
    </select>
  ),
}));

function buildInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    tenantId: "tenant-1",
    serie: "A",
    folio: 10,
    cfdiUuid: "uuid",
    invoiceType: "ingreso",
    parentInvoiceId: null,
    activeReplacement: null,
    issuerRfc: "AAA010101AAA",
    issuerName: "Emisor",
    issuerTaxRegime: "601",
    issueLocation: "26015",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Demo SA",
    cfdiUsage: "G03",
    receiverTaxRegime: "616",
    receiverPostalCode: "26015",
    issuedAt: "2026-06-01T12:00:00.000Z",
    paymentForm: "99",
    paymentMethod: "PPD",
    currency: "USD",
    exchangeRate: 18.5,
    subtotal: 1000,
    discount: 0,
    totalTax: 160,
    retainedTax: 0,
    total: 1160,
    status: "stamped",
    satCancellationStatus: "none",
    satCancellationMessage: null,
    satCancellationUpdatedAt: null,
    pacProvider: "finkok",
    xmlContent: null,
    hasStampedXml: false,
    qrCode: null,
    pdfUrl: null,
    stampedAt: "2026-06-01T12:05:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    cancellationCode: null,
    replacementCfdiUuid: null,
    notes: null,
    customerNotes: null,
    trips: [],
    concepts: [],
    payments: [],
    totalPaid: 0,
    balanceDue: 1160,
    canSubstituteInvoice: false,
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-01T12:05:00.000Z",
    createdBy: "user-1",
    updatedBy: "user-1",
    createdByName: "Admin",
    updatedByName: "Admin",
    ...overrides,
  };
}

function renderDialog(invoice: Invoice = buildInvoice()) {
  return render(
    <TooltipProvider>
      <PaymentFormDialog invoice={invoice} open onOpenChange={vi.fn()} />
    </TooltipProvider>,
  );
}

describe("PaymentFormDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerPaymentOnError = undefined;
    registerPaymentOnSuccess = undefined;
  });

  it("toasts without REP queue copy for PUE (not_required)", () => {
    renderDialog(
      buildInvoice({
        paymentMethod: "PUE",
        paymentForm: "03",
        currency: "MXN",
        exchangeRate: 1,
      }),
    );
    expect(registerPaymentOnSuccess).toBeTypeOf("function");

    act(() => {
      registerPaymentOnSuccess?.({ repStatus: "not_required" });
    });

    expect(toastMock).toHaveBeenCalledWith({
      title: invoicingCopy.detail.toast.paymentRegistered,
    });
  });

  it("toasts REP queued copy for PPD pending stamp", () => {
    renderDialog(
      buildInvoice({
        paymentMethod: "PPD",
        currency: "MXN",
        exchangeRate: 1,
      }),
    );

    act(() => {
      registerPaymentOnSuccess?.({ repStatus: "pending" });
    });

    expect(toastMock).toHaveBeenCalledWith({
      title: invoicingCopy.detail.toast.paymentRegisteredRepQueued,
    });
  });

  it("shows operative title, folio, client and balance without PPD/REP in the title", () => {
    renderDialog(
      buildInvoice({
        currency: "MXN",
        exchangeRate: 1,
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Registrar cobro" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/PPD\s*\/\s*REP/i)).not.toBeInTheDocument();
    expect(screen.getByText("A-10 · Cliente Demo SA")).toBeInTheDocument();
    expect(screen.getByText("Por cobrar")).toBeInTheDocument();
    expect(screen.getByText("Datos adicionales")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Más sobre factura a crédito/i }),
    ).toBeInTheDocument();
  });

  it("blocks PPD non-MXN before submit with clear message", () => {
    renderDialog();

    expect(
      screen.getByText("Solo MXN para comprobante de pago"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Esta factura está en USD/i),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /^Registrar cobro$/i }),
    ).toBeDisabled();
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it("submits invoice exchange rate and effective balance for MXN PPD", async () => {
    const user = userEvent.setup();
    renderDialog(
      buildInvoice({
        currency: "MXN",
        exchangeRate: 1,
      }),
    );

    await user.click(screen.getByRole("button", { name: /^Registrar cobro$/i }));

    expect(mutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        exchangeRate: 1,
        currency: "MXN",
        amount: 1160,
      }),
    );
  });

  it("HS-52: «99» no se ofrece ni se registra; pide la forma real", async () => {
    const user = userEvent.setup();
    renderDialog(buildInvoice({ currency: "MXN", exchangeRate: 1 }));
    const form = screen.getByLabelText("Forma de pago");
    expect(form).toHaveAttribute("data-excluded", "99");

    await user.selectOptions(form, "99");
    await user.click(screen.getByRole("button", { name: /^Registrar cobro$/i }));
    expect(
      (await screen.findAllByText("Forma de pago requerida")).length,
    ).toBeGreaterThan(0);
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it("maps REP_CURRENCY_NOT_SUPPORTED to clear Alert copy", () => {
    renderDialog(
      buildInvoice({
        currency: "MXN",
        exchangeRate: 1,
      }),
    );
    expect(registerPaymentOnError).toBeTypeOf("function");

    act(() => {
      registerPaymentOnError?.(
        new ApiError("Moneda no soportada", 422, "REP_CURRENCY_NOT_SUPPORTED"),
      );
    });

    expect(screen.getByText("Error al registrar pago")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Solo se admiten cobros y complementos de pago (REP) en MXN.",
      ),
    ).toBeInTheDocument();
  });

  it("allows PUE registration with financial balance and without PPD chain hint", async () => {
    const user = userEvent.setup();
    renderDialog(
      buildInvoice({
        paymentMethod: "PUE",
        paymentForm: "03",
        currency: "MXN",
        exchangeRate: 1,
        totalPaid: 0,
        balanceDue: 1160,
      }),
    );

    expect(screen.getByText("Por cobrar")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Más sobre factura a crédito/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Registrar cobro$/i }));

    expect(mutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 1160,
        currency: "MXN",
        exchangeRate: 1,
      }),
    );
  });

  it("shows Alert when API rejects overpayment (stale balance)", () => {
    renderDialog(
      buildInvoice({
        currency: "MXN",
        exchangeRate: 1,
      }),
    );
    expect(registerPaymentOnError).toBeTypeOf("function");

    const overpayMessage =
      "El monto del pago excede el saldo pendiente de la factura";
    act(() => {
      registerPaymentOnError?.(new Error(overpayMessage));
    });

    expect(screen.getByText("Error al registrar pago")).toBeInTheDocument();
    expect(screen.getByText(overpayMessage)).toBeInTheDocument();
  });

  it("disables submit while chain repair dialog is open", () => {
    renderDialog(
      buildInvoice({
        currency: "MXN",
        exchangeRate: 1,
      }),
    );
    expect(registerPaymentOnError).toBeTypeOf("function");

    act(() => {
      registerPaymentOnError?.(
        new ApiError("Cadena requiere reparación", 409, "CHAIN_REORDER_REQUIRED"),
      );
    });

    expect(
      screen.getByRole("heading", {
        name: /Actualizar comprobantes de pago anteriores/i,
      }),
    ).toBeInTheDocument();

    const submit = document.querySelector(
      'form button[type="submit"]',
    ) as HTMLButtonElement | null;
    expect(submit).not.toBeNull();
    expect(submit).toBeDisabled();
  });

  // Pedido 2026-12-07-cobro-fecha-emision-y-conform-facturacion (Q1 = solo PPD · Q2 = día CDMX).
  describe("cobro con fecha anterior a la emisión", () => {
    it("blocks submit inline when the date precedes the issue day", async () => {
      const user = userEvent.setup();
      renderDialog(
        buildInvoice({
          currency: "MXN",
          exchangeRate: 1,
          // Emisión posterior a hoy: la fecha por omisión (hoy) queda antes.
          issuedAt: "2099-01-01T18:00:00.000Z",
        }),
      );

      await user.click(screen.getByRole("button", { name: /^Registrar cobro$/i }));

      expect(mutateMock).not.toHaveBeenCalled();
      expect(
        screen.getByText(
          /La fecha del cobro no puede ser anterior a la emisión de la factura \(01 ene\.? 2099\)\./,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("Error al registrar pago")).not.toBeInTheDocument();
    });

    it("does not block locally on a substitute (Q5: the API compares against the original)", async () => {
      const user = userEvent.setup();
      renderDialog(
        buildInvoice({
          currency: "MXN",
          exchangeRate: 1,
          issuedAt: "2099-01-01T18:00:00.000Z",
          parentInvoiceId: "orig-1",
        }),
      );

      await user.click(screen.getByRole("button", { name: /^Registrar cobro$/i }));

      expect(mutateMock).toHaveBeenCalled();
    });

    it("maps PAYMENT_DATE_BEFORE_ISSUANCE from the API to the date field, not the overlay", async () => {
      renderDialog(
        buildInvoice({
          currency: "MXN",
          exchangeRate: 1,
        }),
      );
      const apiMessage =
        "La fecha del cobro no puede ser anterior a la emisión de la factura (05 dic 2026).";

      act(() => {
        registerPaymentOnError?.(
          new ApiError(apiMessage, 422, "PAYMENT_DATE_BEFORE_ISSUANCE", {
            payment_date: apiMessage,
          }),
        );
      });

      expect(await screen.findByText(apiMessage)).toBeInTheDocument();
      expect(screen.queryByText("Error al registrar pago")).not.toBeInTheDocument();
    });
  });
});
