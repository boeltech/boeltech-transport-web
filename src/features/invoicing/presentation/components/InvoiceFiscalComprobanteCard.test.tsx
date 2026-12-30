import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { InvoiceFiscalComprobanteCard } from "./InvoiceFiscalComprobanteCard";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { InvoiceFormValues } from "../validation/invoiceFormSchema";

vi.mock("@features/catalogs", () => ({
  CatalogTypeCode: {
    SAT_REGIMEN_FISCAL: "sat_regimen_fiscal",
    SAT_USO_CFDI: "sat_uso_cfdi",
    SAT_FORMA_PAGO: "sat_forma_pago",
    SAT_METODO_PAGO: "sat_metodo_pago",
  },
  useCatalogOptions: (typeCode: string) => {
    const options: Record<string, Array<{ code: string; name: string }>> = {
      sat_regimen_fiscal: [
        {
          code: "603",
          name: "Personas Morales con Fines no Lucrativos",
        },
      ],
      sat_uso_cfdi: [{ code: "S01", name: "Sin efectos fiscales" }],
      sat_forma_pago: [{ code: "99", name: "Por definir" }],
      sat_metodo_pago: [
        { code: "PUE", name: "Pago en una sola exhibición" },
      ],
    };
    return { data: options[typeCode] ?? [] };
  },
}));

vi.mock("@features/catalogs/presentation/components", () => ({
  MetodoPagoSelect: ({
    value,
    triggerId,
    onValueChange,
  }: {
    value?: string;
    triggerId?: string;
    onValueChange?: (value: string) => void;
  }) => (
    <div data-testid="metodo-pago-select" id={triggerId}>
      {value}
      <button type="button" onClick={() => onValueChange?.("PPD")}>
        a crédito
      </button>
      <button type="button" onClick={() => onValueChange?.("PUE")}>
        de contado
      </button>
    </div>
  ),
  FormaPagoSelect: ({
    value,
    triggerId,
    excludeCodes,
  }: {
    value?: string;
    triggerId?: string;
    excludeCodes?: readonly string[];
  }) => (
    <div
      data-testid="forma-pago-select"
      data-excluded={excludeCodes?.join() ?? ""}
      id={triggerId}
    >
      {value}
    </div>
  ),
}));

const dual = invoicingCopy.labelDual;
const comprobanteCopy = invoicingCopy.comprobante;

function renderCard(
  onEdit = vi.fn(),
  receiverReady = true,
) {
  function Harness() {
    const form = useForm<InvoiceFormValues>({
      defaultValues: {
        receiver_tax_regime: "603",
        receiver_postal_code: "63734",
        cfdi_usage: "S01",
        payment_form: "03",
        payment_method: "PUE",
        currency: "MXN",
      } as InvoiceFormValues,
    });

    return (
      <InvoiceFiscalComprobanteCard
        control={form.control}
        onEdit={onEdit}
        receiverReady={receiverReady}
      />
    );
  }

  return { onEdit, ...render(<Harness />) };
}

describe("InvoiceFiscalComprobanteCard", () => {
  it("is expanded by default (W6) and collapses from the title", async () => {
    const user = userEvent.setup();
    renderCard();

    expect(screen.getByText(comprobanteCopy.title)).toBeInTheDocument();
    expect(
      screen.getByText(comprobanteCopy.collapsedReady),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Personas Morales con Fines no Lucrativos"),
    ).toBeInTheDocument();

    await user.click(screen.getByText(comprobanteCopy.title));
    expect(
      screen.queryByText("Personas Morales con Fines no Lucrativos"),
    ).not.toBeInTheDocument();
  });

  it("renders dual labels and catalog names when expanded", () => {
    renderCard();

    expect(screen.getByText(dual.taxRegime)).toBeInTheDocument();
    expect(screen.getByText(`(${dual.taxRegimeSat})`)).toBeInTheDocument();
    expect(
      screen.getByText("Personas Morales con Fines no Lucrativos"),
    ).toBeInTheDocument();
    expect(screen.getByText(dual.cfdiUsage)).toBeInTheDocument();
    expect(screen.getByText("Sin efectos fiscales")).toBeInTheDocument();
    expect(screen.getByText("63734")).toBeInTheDocument();
    // Q-10: cobro / medio / moneda editables inline (no solo resumen).
    expect(screen.getByText(dual.paymentMethod)).toBeInTheDocument();
    expect(screen.getByText(dual.paymentForm)).toBeInTheDocument();
    expect(screen.getByTestId("metodo-pago-select")).toHaveTextContent("PUE");
    expect(screen.getByTestId("forma-pago-select")).toHaveTextContent("03");
    expect(screen.getByText(invoicingCopy.label.currency)).toBeInTheDocument();
  });

  it("HS-52: a crédito pone 99; de contado la vacía y no la ofrece", async () => {
    const user = userEvent.setup();
    renderCard();
    const form = screen.getByTestId("forma-pago-select");
    expect(form).toHaveAttribute("data-excluded", "99");

    await user.click(screen.getByRole("button", { name: "a crédito" }));
    expect(form).toHaveTextContent("99");
    expect(form).toHaveAttribute("data-excluded", "");

    await user.click(screen.getByRole("button", { name: "de contado" }));
    expect(form).toBeEmptyDOMElement();
  });

  it("shows pending status when receiver is not ready", () => {
    renderCard(vi.fn(), false);

    expect(
      screen.getByText(comprobanteCopy.collapsedPending),
    ).toBeInTheDocument();
  });

  it("opens the fiscal correction sheet from the card action", async () => {
    const user = userEvent.setup();
    const { onEdit } = renderCard();

    await user.click(
      screen.getByRole("button", { name: comprobanteCopy.edit }),
    );

    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
