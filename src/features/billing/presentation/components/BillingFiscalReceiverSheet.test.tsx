import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { mockToast } from "@/test/mocks/toast";
import type {
  BillingFiscalReceiver,
  BillingFiscalReceiverInput,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { BillingFiscalReceiverSheet } from "./BillingFiscalReceiverSheet";
import {
  fiscalReceiverFixtures,
  fiscalReceiverInvalidLegalNameBody,
} from "./BillingFiscalReceiverSheet.fixtures";

const sheetCopy = billingCopy.fiscalReceiver.sheet;

const mockReceiver: { data: BillingFiscalReceiver | undefined } = { data: undefined };
const mockCompany: { data: Record<string, unknown> | undefined } = { data: undefined };
const mockMutate = vi.fn();
const mockRefetch = vi.fn();
const mockQuery = { isError: false, isPending: false };
let mutationOptions: {
  onSuccess?: (data: BillingFiscalReceiver) => void;
  onError?: (error: unknown) => void;
} = {};

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock());

vi.mock("@features/settings", () => ({
  useCompanySettings: () => ({ data: mockCompany.data, isLoading: false }),
}));

vi.mock("@features/catalogs/presentation", async () => {
  const { forwardRef: fr } = await import("react");
  type Props = {
    value?: string;
    onValueChange?: (v: string) => void;
    triggerId?: string;
    placeholder?: string;
    disabled?: boolean;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  };
  const make = (options: string[]) =>
    fr<HTMLSelectElement, Props>((props, ref) => (
      <select
        ref={ref}
        id={props.triggerId}
        value={props.value ?? ""}
        disabled={props.disabled}
        aria-invalid={props["aria-invalid"]}
        aria-describedby={props["aria-describedby"]}
        onChange={(e) => props.onValueChange?.(e.target.value)}
      >
        <option value="">{props.placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    ));
  return {
    RegimenFiscalSelect: make(["601", "612", "626"]),
    UsoCfdiSelect: make(["G03", "S01"]),
  };
});

vi.mock("../../application/hooks/useBilling", () => ({
  useBillingFiscalReceiver: () => ({
    data: mockReceiver.data,
    isLoading: false,
    isError: mockQuery.isError,
    isFetching: false,
    refetch: mockRefetch,
  }),
  usePutBillingFiscalReceiver: (options: typeof mutationOptions) => {
    mutationOptions = options;
    return { mutate: mockMutate, isPending: mockQuery.isPending };
  },
}));

function renderSheet(canEdit = true) {
  return render(
    <BillingFiscalReceiverSheet open onOpenChange={vi.fn()} canEdit={canEdit} />,
  );
}

describe("BillingFiscalReceiverSheet (FS4 · F8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReceiver.data = undefined;
    mockCompany.data = undefined;
    mutationOptions = {};
    mockQuery.isError = false;
    mockQuery.isPending = false;
  });

  it("incompleto: «Falta.» por campo, conteo en vivo y foco del artboard", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    renderSheet();

    expect(screen.getByText(sheetCopy.eyebrow)).toBeInTheDocument();
    expect(screen.getByText(sheetCopy.sectionReceiver)).toBeInTheDocument();
    expect(screen.getByText(sheetCopy.sectionDelivery)).toBeInTheDocument();
    expect(screen.getByText(sheetCopy.missingPostalCode)).toBeInTheDocument();
    expect(screen.getByText(sheetCopy.missing)).toBeInTheDocument();
    expect(screen.getByTestId("fiscal-receiver-missing-count")).toHaveTextContent(
      "Faltan 2 datos",
    );

    const cp = screen.getByLabelText(/Código postal fiscal/);
    expect(cp).toHaveAttribute("aria-invalid", "true");
    expect(cp.getAttribute("aria-describedby")).toContain(`${cp.id}-error`);

    await userEvent.type(cp, "37000");
    expect(screen.getByTestId("fiscal-receiver-missing-count")).toHaveTextContent(
      "Falta 1 dato",
    );
    await userEvent.selectOptions(screen.getByLabelText(sheetCopy.fields.taxRegime), "601");
    expect(screen.getByTestId("fiscal-receiver-missing-count")).toHaveTextContent("");
    expect(screen.queryByText(sheetCopy.missing)).not.toBeInTheDocument();
  });

  it("completo: envía billing_email editable con el resto", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    renderSheet();

    const email = screen.getByLabelText(sheetCopy.fields.billingEmail);
    expect(email).not.toBeDisabled();
    await userEvent.clear(email);
    await userEvent.type(email, "pagos@tbajio.mx");
    await userEvent.click(screen.getByRole("button", { name: sheetCopy.save }));

    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1));
    const input = mockMutate.mock.calls[0][0] as BillingFiscalReceiverInput;
    expect(input).toEqual({
      legalName: "TRANSPORTES DEL BAJIO",
      rfc: "TBA0903128K1",
      postalCode: "37000",
      taxRegime: "601",
      cfdiUse: "G03",
      billingEmail: "pagos@tbajio.mx",
    });
  });

  it("Copiar quita el sufijo societario, avisa y «Deshacer» restaura el nombre copiado", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    mockCompany.data = {
      legalName: "INNOVACION VALOR Y DESARROLLO SA",
      rfc: "IVD920810GU2",
      regimenFiscal: "601",
      fiscalAddress: { postalCode: "37000" },
    };
    renderSheet();

    await userEvent.click(
      screen.getByRole("button", { name: billingCopy.fiscalReceiver.copyFromCompanyCta }),
    );
    const legal = screen.getByLabelText(sheetCopy.fields.legalName);
    expect(legal).toHaveValue("INNOVACION VALOR Y DESARROLLO");
    expect(screen.getByTestId("fiscal-receiver-stripped-notice")).toHaveTextContent(
      sheetCopy.strippedSuffix("SA"),
    );

    await userEvent.click(screen.getByRole("button", { name: sheetCopy.undoStrip }));
    expect(legal).toHaveValue("INNOVACION VALOR Y DESARROLLO SA");
    expect(screen.queryByTestId("fiscal-receiver-stripped-notice")).not.toBeInTheDocument();
    // Persona moral con sufijo: aviso en vivo, no bloquea.
    expect(screen.getByTestId("fiscal-receiver-suffix-warning")).toHaveTextContent(
      sheetCopy.legalNameSuffixWarning("SA"),
    );
  });

  it("error de razón social del GET: marcado al abrir", () => {
    mockReceiver.data = fiscalReceiverFixtures.legalNameError;
    renderSheet();

    const message = fiscalReceiverFixtures.legalNameError.errors[0].message;
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(sheetCopy.fields.legalName)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("422 con un error: marca el campo, enfoca y el toast es breve (VIS P2-3)", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    renderSheet();
    const body = fiscalReceiverInvalidLegalNameBody;

    mutationOptions.onError?.(
      new ApiError(body.error, 422, body.code, body.details),
    );

    const message = body.details.errors[0].message;
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewOne));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(sheetCopy.fields.legalName)).toHaveFocus();
  });

  it("422/400 con varios datos: «Revisa N datos marcados», nunca el genérico", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    renderSheet();

    mutationOptions.onError?.(
      new ApiError("Datos de entrada inválidos", 400, "VALIDATION_ERROR", {
        rfc: ["Too small: expected string to have >=12 characters"],
        postal_code: ["Invalid string: must match pattern /^\\d{5}$/"],
      }),
    );
    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewMany(2)),
    );
    expect(screen.getByText("Deben ser 5 dígitos.")).toBeInTheDocument();
    expect(screen.getByLabelText(sheetCopy.fields.rfc)).toHaveFocus();
  });

  it("solo lectura: lista de datos sin inputs ni instrucciones, sin «Falta.» ni Guardar (VIS P2-5)", () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    renderSheet(false);

    expect(screen.getByText(billingCopy.fiscalReceiver.readOnlyHint)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(fiscalReceiverFixtures.incomplete.rfc ?? "")).toBeInTheDocument();
    expect(screen.getAllByText(sheetCopy.readOnlyEmpty).length).toBeGreaterThan(0);
    expect(screen.queryByText(sheetCopy.intro)).not.toBeInTheDocument();
    expect(screen.queryByText(sheetCopy.hints.legalName)).not.toBeInTheDocument();
    expect(screen.queryByText(sheetCopy.missing)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: sheetCopy.save })).not.toBeInTheDocument();
    // «Cerrar» del pie + la X del Sheet (sr-only).
    expect(screen.getAllByRole("button", { name: sheetCopy.close })).toHaveLength(2);
  });

  it("Q19: GET fallido → estado de error con «Reintentar», sin «Faltan N datos»", async () => {
    mockQuery.isError = true;
    renderSheet();

    expect(screen.getByTestId("fiscal-receiver-load-error")).toHaveTextContent(sheetCopy.loadError);
    expect(screen.getByTestId("fiscal-receiver-missing-count")).toHaveTextContent("");
    expect(screen.queryByLabelText(sheetCopy.fields.rfc)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: sheetCopy.save })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: sheetCopy.retry }));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it("VIS P1-2: con el envío en curso el foco espera y llega al campo al terminar", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    mockQuery.isPending = true;
    const { rerender } = renderSheet();
    const legal = screen.getByLabelText(sheetCopy.fields.legalName);
    expect(legal).toBeDisabled();

    const body = fiscalReceiverInvalidLegalNameBody;
    act(() => {
      mutationOptions.onError?.(new ApiError(body.error, 422, body.code, body.details));
    });
    expect(legal).not.toHaveFocus();

    mockQuery.isPending = false;
    rerender(<BillingFiscalReceiverSheet open onOpenChange={vi.fn()} canEdit />);
    await waitFor(() => expect(legal).toHaveFocus());
    expect(document.activeElement).toBe(legal);
  });

  it("VIS P2-4: al abrir, foco en el primer campo vacío sin seleccionar el RFC", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    renderSheet();
    await waitFor(() => expect(screen.getByLabelText(/Código postal fiscal/)).toHaveFocus());
  });

  it("VIS P2-4: completo → foco en el título", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    renderSheet();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: sheetCopy.title })).toHaveFocus(),
    );
  });

  it("VIS P2-2 / Q17: faltante con borde warning; solo espacios cuenta como vacío", async () => {
    mockReceiver.data = fiscalReceiverFixtures.complete;
    renderSheet();
    const legal = screen.getByLabelText(sheetCopy.fields.legalName);
    expect(legal).not.toHaveClass("border-warning");
    await userEvent.clear(legal);
    await userEvent.type(legal, "   ");
    expect(legal).toHaveClass("border-warning");
    await userEvent.click(screen.getByRole("button", { name: sheetCopy.save }));
    expect(mockMutate).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewOne);
  });

  it("VIS P2-8: con aviso de sufijo se oculta el hint redundante de Razón social", () => {
    mockReceiver.data = { ...fiscalReceiverFixtures.complete, legalName: "ALFA SA" };
    renderSheet();
    expect(screen.getByTestId("fiscal-receiver-suffix-warning")).toBeInTheDocument();
    expect(screen.queryByText(sheetCopy.hints.legalName)).not.toBeInTheDocument();
  });
});
