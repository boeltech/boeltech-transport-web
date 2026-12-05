/**
 * QA F8 (2026-12-04) — Sheet «A quién te facturamos» con los cuerpos REALES del API
 * (AxiosError → ApiError.fromAxiosError, zod 4 en el API) y casos de Copiar.
 * Pedido 2026-12-01-saas-cfdi-cobros · handoff-bld-f8.md.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { mockToast } from "@/test/mocks/toast";
import type { BillingFiscalReceiver } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { BillingFiscalReceiverSheet } from "./BillingFiscalReceiverSheet";
import { fiscalReceiverFixtures } from "./BillingFiscalReceiverSheet.fixtures";

const sheetCopy = billingCopy.fiscalReceiver.sheet;
const GENERIC = billingCopy.fiscalReceiver.saveError;

const mockReceiver: { data: BillingFiscalReceiver | undefined } = { data: undefined };
const mockCompany: { data: Record<string, unknown> | undefined } = { data: undefined };
const mockMutate = vi.fn();
let mutationOptions: { onError?: (error: unknown) => void } = {};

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
  };
  const make = (options: string[]) =>
    fr<HTMLSelectElement, Props>((props, ref) => (
      <select
        ref={ref}
        id={props.triggerId}
        value={props.value ?? ""}
        disabled={props.disabled}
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
  useBillingFiscalReceiver: () => ({ data: mockReceiver.data, isLoading: false }),
  usePutBillingFiscalReceiver: (options: typeof mutationOptions) => {
    mutationOptions = options;
    return { mutate: mockMutate, isPending: false };
  },
}));

/** Error tal como lo entrega axios con el cuerpo JSON del API. */
function axiosError(status: number, data: unknown): AxiosError {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", config, {}, {
    status,
    statusText: "",
    data,
    headers: {},
    config,
  });
}

/** Cuerpo real del 422 (corrida QA contra BD: fiscal-receiver-f8.qa.integration.test.ts). */
const REAL_422_SA = {
  error: "Datos fiscales del receptor incompletos o inválidos",
  code: "FISCAL_RECEIVER_INVALID",
  details: {
    missing: [],
    errors: [
      {
        code: "legal_name_has_societary_regime",
        field: "legal_name",
        message:
          "La razón social no debe incluir el régimen societario («SA»). Escríbela como en tu constancia de situación fiscal.",
      },
    ],
  },
};

function renderSheet() {
  return render(<BillingFiscalReceiverSheet open onOpenChange={vi.fn()} canEdit />);
}

describe("QA F8 · BillingFiscalReceiverSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReceiver.data = fiscalReceiverFixtures.complete;
    mockCompany.data = undefined;
    mutationOptions = {};
  });

  for (const [label, wrap] of [
    ["AxiosError", (s: number, d: unknown) => axiosError(s, d)],
    ["ApiError.fromAxiosError", (s: number, d: unknown) => ApiError.fromAxiosError(axiosError(s, d) as never)],
  ] as const) {
    it(`422 real (${label}): toast breve (F8b · VIS P2-3), campo marcado y enfocado`, async () => {
      renderSheet();
      mutationOptions.onError?.(wrap(422, REAL_422_SA));
      const message = REAL_422_SA.details.errors[0].message;
      // F8b · VIS P2-3: con un solo error el toast no repite el mensaje del campo.
      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewOne));
      expect(mockToast.error).not.toHaveBeenCalledWith(GENERIC);
      expect(screen.getByText(message)).toBeInTheDocument();
      const legal = screen.getByLabelText(sheetCopy.fields.legalName);
      expect(legal).toHaveAttribute("aria-invalid", "true");
      expect(legal).toHaveFocus();
    });
  }

  it("422 real con correo inválido y faltante: «Revisa 2 datos marcados» y ambos campos", async () => {
    renderSheet();
    mutationOptions.onError?.(
      axiosError(422, {
        error: "x",
        code: "FISCAL_RECEIVER_INVALID",
        details: {
          missing: ["postal_code"],
          errors: [{ code: "invalid_billing_email", field: "billing_email", message: "El correo no es válido." }],
        },
      }),
    );
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewMany(2)));
    expect(screen.getByText("El correo no es válido.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Código postal fiscal/)).toHaveFocus();
  });

  it("422 real solo correo: toast breve y el mensaje en el campo (F8b · VIS P2-3)", async () => {
    renderSheet();
    mutationOptions.onError?.(
      axiosError(422, {
        error: "x",
        code: "FISCAL_RECEIVER_INVALID",
        details: {
          missing: [],
          errors: [{ code: "invalid_billing_email", field: "billing_email", message: "El correo no es válido." }],
        },
      }),
    );
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewOne));
    expect(screen.getByText("El correo no es válido.")).toBeInTheDocument();
  });

  it("400 real (zod 4 del API): campos marcados y toast concreto, nunca el genérico", async () => {
    renderSheet();
    mutationOptions.onError?.(
      axiosError(400, {
        error: "Datos de entrada inválidos",
        code: "VALIDATION_ERROR",
        details: {
          rfc: ["Too small: expected string to have >=12 characters"],
          postal_code: ["Invalid string: must match pattern /^\\d{5}$/"],
        },
      }),
    );
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewMany(2)));
    expect(mockToast.error).not.toHaveBeenCalledWith(GENERIC);
    expect(screen.getByText("Deben ser 5 dígitos.")).toBeInTheDocument();
    expect(screen.getByLabelText(sheetCopy.fields.rfc)).toHaveFocus();
  });

  it("400 real (zod 4) con razón social vacía: «Falta.» en el campo, no «Revisa la razón social.» (Q17)", async () => {
    renderSheet();
    mutationOptions.onError?.(
      axiosError(400, {
        error: "Datos de entrada inválidos",
        code: "VALIDATION_ERROR",
        details: { legal_name: ["Too small: expected string to have >=1 characters"] },
      }),
    );
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(sheetCopy.reviewOne));
    expect(screen.getByText(sheetCopy.missing)).toBeInTheDocument();
    expect(screen.queryByText("Revisa la razón social.")).not.toBeInTheDocument();
    expect(screen.getByLabelText(sheetCopy.fields.legalName)).toHaveFocus();
  });

  it("Copiar «S.A. de C.V.» (moral): quita el sufijo largo, avisa y Deshacer restaura", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    mockCompany.data = {
      legalName: "Innovación Valor y Desarrollo, S.A. de C.V.",
      rfc: "IVD920810GU2",
      regimenFiscal: "601",
      fiscalAddress: { postalCode: "37000" },
    };
    renderSheet();
    await userEvent.click(
      screen.getByRole("button", { name: billingCopy.fiscalReceiver.copyFromCompanyCta }),
    );
    const legal = screen.getByLabelText(sheetCopy.fields.legalName);
    expect(legal).toHaveValue("Innovación Valor y Desarrollo");
    expect(screen.getByTestId("fiscal-receiver-stripped-notice")).toHaveTextContent(
      sheetCopy.strippedSuffix("SA DE CV"),
    );
    await userEvent.click(screen.getByRole("button", { name: sheetCopy.undoStrip }));
    expect(legal).toHaveValue("Innovación Valor y Desarrollo, S.A. de C.V.");
  });

  it("Copiar sin sufijo («SC JOHNSON» moral): no quita nada ni avisa", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    mockCompany.data = {
      legalName: "SC JOHNSON",
      rfc: "IVD920810GU2",
      regimenFiscal: "601",
      fiscalAddress: { postalCode: "37000" },
    };
    renderSheet();
    await userEvent.click(
      screen.getByRole("button", { name: billingCopy.fiscalReceiver.copyFromCompanyCta }),
    );
    expect(screen.getByLabelText(sheetCopy.fields.legalName)).toHaveValue("SC JOHNSON");
    expect(screen.queryByTestId("fiscal-receiver-stripped-notice")).not.toBeInTheDocument();
    expect(screen.queryByTestId("fiscal-receiver-suffix-warning")).not.toBeInTheDocument();
  });

  // Q15 — decisión 22: la regla societaria es solo persona moral. Copiar recorta igual a una
  // persona física («MARIA SC» → «MARIA»), que ya no coincidiría con su constancia.
  // Corregido en F8b: solo se recorta con RFC de persona moral (12).
  it("Copiar persona física «MARIA SC» conserva el nombre (Q15)", async () => {
    mockReceiver.data = fiscalReceiverFixtures.incomplete;
    mockCompany.data = {
      legalName: "MARIA SC",
      rfc: "GOMM800101AB1",
      regimenFiscal: "612",
      fiscalAddress: { postalCode: "37000" },
    };
    renderSheet();
    await userEvent.click(
      screen.getByRole("button", { name: billingCopy.fiscalReceiver.copyFromCompanyCta }),
    );
    expect(screen.getByLabelText(sheetCopy.fields.legalName)).toHaveValue("MARIA SC");
    expect(screen.queryByTestId("fiscal-receiver-stripped-notice")).not.toBeInTheDocument();
  });

  it("«Faltan N datos»: vaciar dos campos (incluido solo espacios) cuenta 2; volver a llenarlos limpia", async () => {
    renderSheet();
    const count = screen.getByTestId("fiscal-receiver-missing-count");
    expect(count).toHaveTextContent("");
    const legal = screen.getByLabelText(sheetCopy.fields.legalName);
    const email = screen.getByLabelText(sheetCopy.fields.billingEmail);
    await userEvent.clear(legal);
    await userEvent.type(legal, "   ");
    await userEvent.clear(email);
    expect(count).toHaveTextContent("Faltan 2 datos");
    await userEvent.type(legal, "ALFA");
    await userEvent.type(email, "a@b.mx");
    expect(count).toHaveTextContent("");
  });

  it("aviso en vivo solo para moral: física «MARIA SC» sin aviso; moral «ALFA SA» con aviso", async () => {
    mockReceiver.data = { ...fiscalReceiverFixtures.complete, rfc: "GOMM800101AB1", legalName: "MARIA SC" };
    const { unmount } = renderSheet();
    expect(screen.queryByTestId("fiscal-receiver-suffix-warning")).not.toBeInTheDocument();
    unmount();
    mockReceiver.data = { ...fiscalReceiverFixtures.complete, legalName: "ALFA SA" };
    renderSheet();
    expect(screen.getByTestId("fiscal-receiver-suffix-warning")).toHaveTextContent(
      sheetCopy.legalNameSuffixWarning("SA"),
    );
  });
});
