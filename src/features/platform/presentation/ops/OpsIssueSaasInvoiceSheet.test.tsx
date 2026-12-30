import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import "./opsTokens.css";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  refetch: vi.fn(),
  toast: vi.fn(),
  invoices: {} as Record<string, unknown[]>,
  preview: {} as Record<string, unknown>,
  previewLoading: false,
  onError: null as ((error: unknown, variables: unknown) => void) | null,
}));

vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useIssueSaasInvoice: (options: { onError: typeof mocks.onError }) => {
    mocks.onError = options.onError;
    return { mutate: mocks.mutate, isPending: false };
  },
  usePlatformTenantSaasInvoices: (tenantId: string) => ({
    data: mocks.invoices[tenantId],
    isFetching: false,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useTenantReconciliationPreview: (tenantId: string, periodKey: string, enabled: boolean) => ({
    data: enabled ? mocks.preview[`${tenantId}:${periodKey}`] : undefined,
    isFetching: mocks.previewLoading,
    refetch: mocks.refetch,
  }),
}));
vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccounts: () => ({
    data: {
      data: [
        {
          id: "acc-1",
          displayName: "Cuenta Uno",
          rfc: null,
          subscriptions: [
            { id: "t-1", productCode: "tlamx", planCode: "FLOTA", subdomain: "uno" },
            { id: "t-2", productCode: "tlamx", planCode: "FLOTA", subdomain: "dos" },
          ],
        },
      ],
    },
    isLoading: false,
  }),
}));

const cut = (over: Record<string, unknown> = {}) => ({
  monthlyPriceCents: 319_000,
  modulesTotalCents: 0,
  overageTotalCents: 0,
  subtotalCents: 319_000,
  ivaCents: 51_040,
  totalCents: 370_040,
  qFact: 10,
  ...over,
});
const voided = (periodKey: string) => ({
  periodKey,
  status: "void",
  issuedAt: "2026-12-01T06:05:00.000Z",
});
const REASON = "Descuento de tenant piloto";
const fields = () => screen.queryByTestId("ops-issue-adjustment");
const show = (tenantId: string | null = "t-1") =>
  render(
    <div className="platform-ops">
      <OpsIssueSaasInvoiceSheet
        tenantId={tenantId}
        open
        onOpenChange={vi.fn()}
        defaultPeriodKey="2026-10"
      />
    </div>,
  );
const submit = () => userEvent.setup().click(screen.getByRole("button", { name: "Emitir cobro" }));
const fill = async (motrices: string, discount: string, reason = REASON) => {
  const user = userEvent.setup();
  if (motrices) await user.type(screen.getByLabelText("Motrices a cobrar"), motrices);
  if (discount) await user.type(screen.getByLabelText("Descuento (%)"), discount);
  if (reason) await user.type(screen.getByLabelText("Motivo del ajuste"), reason);
};
const PLAIN = {
  tenantId: "t-1",
  payload: { periodKey: "2026-10", status: "open", notes: null, dueDays: 14 },
};

describe("OpsIssueSaasInvoiceSheet · ajuste al volver a emitir", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.previewLoading = false;
    mocks.invoices = {
      "t-1": [voided("2026-10"), voided("2026-09")],
      "t-2": [voided("2026-10")],
    };
    mocks.preview = {
      "t-1:2026-10": cut(),
      "t-1:2026-09": cut(),
      "t-2:2026-10": cut(),
    };
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.releasePointerCapture = () => {};
    HTMLElement.prototype.scrollIntoView = () => {};
  });

  it("textos del plan", () => {
    show();
    for (const text of [
      "Ajustar este cobro (opcional). Se conservan el precio por motriz y los timbres incluidos del corte.",
      "El corte contó 10. Déjalo vacío para cobrar todas.",
      "Se aplica solo al cargo por motrices, antes de IVA.",
      "Queda en la bitácora. El cliente no lo ve.",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it.each([
    ["sin anulado", () => (mocks.invoices["t-1"] = [])],
    ["corte estimado", () => (mocks.preview["t-1:2026-10"] = cut({ qFact: null }))],
    ["api anterior", () => (mocks.preview["t-1:2026-10"] = cut({ qFact: undefined }))],
  ])("%s: sin campos y el envío de siempre", async (_name, arrange) => {
    arrange();
    show();
    expect(fields()).toBeNull();
    await submit();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0]![0]).toStrictEqual(PLAIN);
  });

  it("con uno activo: sin campos y no emite", async () => {
    mocks.invoices["t-1"]!.push({ ...voided("2026-10"), status: "open" });
    show();
    expect(fields()).toBeNull();
    expect(
      screen.getByText(
        "La lista muestra un cobro activo de este mes. Reintenta para actualizarla. Si sigue activo, revísalo en Cobranza: no se puede emitir otro.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Emitir cobro" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("button", { name: "Emitir cobro" }).closest("form")!);
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("campos visibles y vacíos: mismo total y mismo envío", async () => {
    show();
    expect(fields()).toBeInTheDocument();
    expect(screen.getByText("$3,700.40")).toBeInTheDocument();
    await submit();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0]![0]).toStrictEqual(PLAIN);
  });

  it("8 motrices y 15 %: muestra el total y manda ese mismo", async () => {
    show();
    await fill("8", "15");
    const preview = within(screen.getByTestId("ops-issue-preview"));
    expect(preview.getByText("$2,516.27")).toBeInTheDocument();
    expect(preview.getByText("$2,169.20")).toBeInTheDocument();
    expect(preview.getByText("$347.07")).toBeInTheDocument();
    expect(
      preview.getByText("Descuento del 15 % sobre el cargo por motrices").nextSibling,
    ).toHaveTextContent("-$382.80");
    await submit();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate).toHaveBeenCalledWith({
      ...PLAIN,
      payload: {
        ...PLAIN.payload,
        adjustment: {
          billedMotrices: 8,
          discountPercent: 15,
          reason: REASON,
          expectedTotalCents: 251_627,
        },
      },
    });
  });

  it("ajuste inválido: lo dice en lugar del total y no envía", async () => {
    show();
    await fill("11", "");
    const message = "No puedes cobrar más motrices de las que contó el corte (10).";
    const preview = within(screen.getByTestId("ops-issue-preview"));
    expect(preview.getByText(message)).toBeInTheDocument();
    expect(preview.queryByText("$3,700.40")).toBeNull();
    await submit();
    await waitFor(() =>
      expect(screen.getByLabelText("Motrices a cobrar")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it.each([
    ["sin motivo", "8", "", "Escribe el motivo, de 10 a 500 caracteres."],
    [
      "solo el motivo",
      "",
      REASON,
      "El ajuste no cambia el cobro o lo deja en cero. Revisa las motrices y el descuento.",
    ],
  ])("%s: no envía", async (_name, motrices, reason, message) => {
    show();
    await fill(motrices, "", reason);
    await submit();
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("al cambiar de periodo se borra lo escrito", async () => {
    show();
    await fill("8", "15");
    fireEvent.change(screen.getByLabelText("Mes a emitir"), { target: { value: "2026-09" } });
    await waitFor(() => expect(screen.getByLabelText("Motrices a cobrar")).toHaveValue(""));
    expect(screen.getByLabelText("Descuento (%)")).toHaveValue("");
    expect(screen.getByLabelText("Motivo del ajuste")).toHaveValue("");
    expect(screen.getByText("$3,700.40")).toBeInTheDocument();
    await submit();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0]![0]).toStrictEqual({
      ...PLAIN,
      payload: { ...PLAIN.payload, periodKey: "2026-09" },
    });
  });

  it("al pasar a borrador y volver no revive el ajuste", async () => {
    const user = userEvent.setup();
    show();
    await fill("8", "15");
    await user.click(screen.getByLabelText("Estado inicial"));
    await user.click(await screen.findByRole("option", { name: "Borrador" }));
    expect(fields()).toBeNull();
    expect(screen.getByText("$3,700.40")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0]![0]).toStrictEqual({
      ...PLAIN,
      payload: { ...PLAIN.payload, status: "draft" },
    });
    await user.click(screen.getByLabelText("Estado inicial"));
    await user.click(await screen.findByRole("option", { name: "Emitida (pendiente de cobro)" }));
    expect(screen.getByLabelText("Motrices a cobrar")).toHaveValue("");
  });

  it("al cambiar de suscripción se borra lo escrito", async () => {
    const user = userEvent.setup();
    show(null);
    const pick = async (label: string, option: RegExp) => {
      await user.click(screen.getByRole("combobox", { name: label }));
      await user.click(await screen.findByRole("option", { name: option }));
    };
    await pick("Cuenta", /Cuenta Uno/);
    await pick("Suscripción", /uno/);
    await fill("8", "15");
    await pick("Suscripción", /dos/);
    expect(screen.getByLabelText("Motrices a cobrar")).toHaveValue("");
    await submit();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0]![0]).toStrictEqual({ ...PLAIN, tenantId: "t-2" });
  });

  it("mientras recalcula no deja emitir con ajuste", async () => {
    const view = show();
    await fill("8", "15");
    mocks.previewLoading = true;
    view.rerender(
      <div className="platform-ops">
        <OpsIssueSaasInvoiceSheet tenantId="t-1" open onOpenChange={vi.fn()} defaultPeriodKey="2026-10" />
      </div>,
    );
    expect(screen.getByRole("button", { name: "Emitir cobro" })).toBeDisabled();
  });

  it("si el mes ya tuvo factura timbrada, muestra completo el mensaje del api", () => {
    show();
    const message =
      "Este mes ya tuvo una factura timbrada, así que no se puede volver a emitir desde aquí: la nueva tendría que indicar a cuál sustituye. Consulta a tu contador.";
    mocks.onError!(
      ApiError.fromAxiosError({
        response: { status: 409, data: { error: message, code: "SAAS_REISSUE_PERIOD_WAS_INVOICED" } },
      } as never),
      PLAIN,
    );
    expect(mocks.toast).toHaveBeenLastCalledWith({
      title: "No se pudo emitir el cobro",
      description: message,
      variant: "error",
    });
  });

  it("si el monto cambió, muestra el mensaje del api y vuelve a pedir el corte", () => {
    show();
    const message = "El monto cambió mientras lo revisabas. Revisa el nuevo total y vuelve a emitir.";
    const fail = (code: string) =>
      mocks.onError!(
        ApiError.fromAxiosError({
          response: { status: 409, data: { error: message, code } },
        } as never),
        PLAIN,
      );
    fail("SAAS_REISSUE_NOT_ELIGIBLE");
    expect(mocks.refetch).not.toHaveBeenCalled();
    fail("SAAS_REISSUE_TOTAL_CHANGED");
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenLastCalledWith({
      title: "No se pudo emitir el cobro",
      description: message,
      variant: "error",
    });
  });
});
