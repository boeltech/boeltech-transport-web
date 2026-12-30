/**
 * QA F8 (2026-12-04) — consola «A quién facturamos» (F9): 422/400 reales por campo,
 * errores del GET al abrir y correo solo si se editó.
 * Pedido 2026-12-01-saas-cfdi-cobros · handoff-bld-f8.md.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";
import { mockToast } from "@/test/mocks/toast";
import { OpsFiscalReceiverSheet } from "./OpsFiscalReceiverSheet";

const mockAccount: { data: unknown } = { data: undefined };
const mockMutate = vi.fn();
let mutationOptions: { onError?: (e: unknown) => void; onSuccess?: (data: unknown) => void } = {};

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock());

vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: () => ({
    data: mockAccount.data,
    isLoading: mockAccount.data === undefined,
  }),
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", () => ({
  usePutPlatformFiscalReceiver: (options: typeof mutationOptions) => {
    mutationOptions = options;
    return { mutate: mockMutate, isPending: false };
  },
}));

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

const SA_MESSAGE =
  "La razón social no debe incluir el régimen societario («SA»). Escríbela como en tu constancia de situación fiscal.";

const RECEIVER = {
  legalName: "INNOVACION VALOR Y DESARROLLO SA",
  rfc: "IVD920810GU2",
  postalCode: "26015",
  taxRegime: "601",
  cfdiUse: "G03",
  billingEmail: "facturas@ivd.mx",
  complete: false,
  missing: [],
  errors: [{ code: "legal_name_has_societary_regime", field: "legal_name", message: SA_MESSAGE }],
};

function renderSheet() {
  return render(<OpsFiscalReceiverSheet accountId="acc-1" open onOpenChange={vi.fn()} />);
}

describe("QA F8 · OpsFiscalReceiverSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAccount.data = {
      fiscalReceiver: RECEIVER,
      cfdiSummary: { stampedYear: 0, waitingReceiver: 1, inReview: 0, items: [] },
    };
    mutationOptions = {};
  });

  it("GET con error de razón social: marcado al abrir", () => {
    renderSheet();
    expect(screen.getByText(SA_MESSAGE)).toBeInTheDocument();
  });

  it("422 real: toast concreto (no genérico) y campo enfocado", async () => {
    renderSheet();
    mutationOptions.onError?.(
      axiosError(422, {
        error: "Datos fiscales del receptor incompletos o inválidos",
        code: "FISCAL_RECEIVER_INVALID",
        details: {
          missing: [],
          errors: [{ code: "legal_name_has_societary_regime", field: "legal_name", message: SA_MESSAGE }],
        },
      }),
    );
    await waitFor(() =>
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: `Razón social: ${SA_MESSAGE}`, variant: "error" }),
      ),
    );
    expect(mockToast.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: "No se pudieron guardar los datos" }),
    );
    expect(screen.getByLabelText("Razón social")).toHaveFocus();
  });

  it("400 real (zod 4): «Revisa 2 datos marcados» y CP marcado", async () => {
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
    await waitFor(() =>
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Revisa 2 datos marcados" }),
      ),
    );
    expect(screen.getByText("Deben ser 5 dígitos.")).toBeInTheDocument();
  });

  it("correo sin editar no viaja; editado sí (billingEmail)", async () => {
    renderSheet();
    const legal = screen.getByLabelText("Razón social");
    await userEvent.clear(legal);
    await userEvent.type(legal, "INNOVACION VALOR Y DESARROLLO");
    await userEvent.click(screen.getByRole("button", { name: "Guardar datos fiscales" }));
    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1));
    expect(mockMutate.mock.calls[0][0].input).not.toHaveProperty("billingEmail");

    const email = screen.getByLabelText("Correo para recibir facturas");
    await userEvent.clear(email);
    await userEvent.type(email, "cobros@ivd.mx");
    await userEvent.click(screen.getByRole("button", { name: "Guardar datos fiscales" }));
    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(2));
    expect(mockMutate.mock.calls[1][0].input.billingEmail).toBe("cobros@ivd.mx");
  });

  it("la cuenta carga con la ficha abierta: conserva régimen y uso al guardar", async () => {
    const loaded = {
      fiscalReceiver: { ...RECEIVER, legalName: "IVD", cfdiUse: "S01", errors: [] },
    };
    mockAccount.data = undefined;
    const { rerender } = renderSheet();
    mockAccount.data = loaded;
    rerender(<OpsFiscalReceiverSheet accountId="acc-1" open onOpenChange={vi.fn()} />);

    expect(await screen.findByLabelText("Régimen fiscal")).toHaveTextContent("601");
    expect(screen.getByLabelText("Uso CFDI")).toHaveTextContent("S01");
    await userEvent.click(screen.getByRole("button", { name: "Guardar datos fiscales" }));
    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1));
    expect(mockMutate.mock.calls[0][0].input).toMatchObject({ taxRegime: "601", cfdiUse: "S01" });
  });

  it.each([
    [1, 0, "Datos guardados. 1 factura sustituta quedó detenida porque cambió el RFC. Ábrela en Cobranza para ver qué hacer.", "warning"],
    [2, 0, "Datos guardados. 2 facturas sustitutas quedaron detenidas porque cambió el RFC. Ábrelas en Cobranza para ver qué hacer.", "warning"],
    [0, 1, "Datos guardados. 1 factura sustituta volvió a la cola. Se timbra solo si la anterior sigue vigente en el SAT.", "success"],
    [0, 2, "Datos guardados. 2 facturas sustitutas volvieron a la cola. Cada una se timbra solo si su factura anterior sigue vigente en el SAT.", "success"],
    [0, 0, "Datos fiscales guardados", "success"],
  ])("aviso al guardar: %i detenidas, %i reanudadas", (substitutesHeld, substitutesResumed, title, variant) => {
    renderSheet();
    mutationOptions.onSuccess?.({
      fiscalReceiver: { ...RECEIVER, complete: true },
      substitutesHeld,
      substitutesResumed,
    });
    expect(mockToast.toast).toHaveBeenCalledTimes(1);
    expect(mockToast.toast).toHaveBeenCalledWith({ title, variant });
  });

  it("régimen y uso son selects de catálogo, no texto libre (Q16 corregido en F8b)", () => {
    renderSheet();
    const regime = screen.getByLabelText("Régimen fiscal");
    const use = screen.getByLabelText("Uso CFDI");
    expect(regime.tagName).not.toBe("INPUT");
    expect(use.tagName).not.toBe("INPUT");
    expect(regime).toHaveAttribute("role", "combobox");
    expect(use).toHaveAttribute("role", "combobox");
    expect(regime).toHaveTextContent("601 · General de Ley Personas Morales");
    expect(use).toHaveTextContent("G03 · Gastos en general");
  });
});
