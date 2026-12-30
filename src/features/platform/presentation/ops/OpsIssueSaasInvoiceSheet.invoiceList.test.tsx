/**
 * Con los hooks reales: la hoja no deja salir el cobro completo sin saber si se puede ajustar.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { platformQueryKeys } from "../../domain/entities";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import "./opsTokens.css";

const api = vi.hoisted(() => ({
  listTenantSaasInvoices: vi.fn(),
  getTenantReconciliationJson: vi.fn(),
  issueSaasInvoice: vi.fn(),
}));
vi.mock("../../infrastructure/platformApi", () => ({ platformApi: api }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));

const CHECKING = "Revisando si este cobro se puede ajustar…";
const FAILED = "No pudimos revisar los cobros de esta cuenta. Reintenta antes de emitir.";
const UNAVAILABLE = "El ajuste no está disponible para este mes. El cobro saldría completo.";
const CUT_FAILED =
  "No puedes continuar sin el monto del mes. Reintenta; si sigue igual, repórtalo.";
const ACTIVE =
  "La lista muestra un cobro activo de este mes. Reintenta para actualizarla. Si sigue activo, revísalo en Cobranza: no se puede emitir otro.";
const PREVIEW_FAILED = "El monto de este mes no está disponible.";
const cut = (qFact: number | null) => ({
  monthlyPriceCents: 319_000,
  modulesTotalCents: 0,
  overageTotalCents: 0,
  subtotalCents: 319_000,
  ivaCents: 51_040,
  totalCents: 370_040,
  qFact,
});
const row = (status: string) => ({
  periodKey: "2026-10",
  status,
  issuedAt: "2026-11-01T06:05:00.000Z",
});
const deferred = () => {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};
const button = () => screen.getByRole("button", { name: "Emitir cobro" });
const fields = () => screen.queryByTestId("ops-issue-adjustment");
const preview = () => within(screen.getByTestId("ops-issue-preview"));
const listKey = platformQueryKeys.tenantSaasInvoices("t-1");
const cutKey = platformQueryKeys.tenantReconciliationPreview("t-1", "2026-10");
const retry = () => userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
/** El botón está bloqueado y enviar el formulario (Enter) tampoco emite. */
const expectBlocked = async () => {
  expect(button()).toBeDisabled();
  await act(async () => {
    fireEvent.submit(button().closest("form")!);
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(api.issueSaasInvoice).not.toHaveBeenCalled();
};

function show(
  afterVoid: boolean,
  cached?: { rows: unknown[]; invalidated: boolean },
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  onOpenChange: (open: boolean) => void = vi.fn(),
) {
  const queryKey = listKey;
  if (cached) {
    client.setQueryData(queryKey, cached.rows);
    if (cached.invalidated) void client.invalidateQueries({ queryKey });
  }
  render(
    <QueryClientProvider client={client}>
      <div className="platform-ops">
        <OpsIssueSaasInvoiceSheet
          tenantId="t-1"
          open
          onOpenChange={onOpenChange}
          defaultPeriodKey="2026-10"
          afterVoid={afterVoid}
        />
      </div>
    </QueryClientProvider>,
  );
  return client;
}

describe("OpsIssueSaasInvoiceSheet · lista de cobros de la cuenta", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.getTenantReconciliationJson.mockResolvedValue(cut(10));
    api.issueSaasInvoice.mockResolvedValue({});
  });

  it.each([true, false])("carga lenta (afterVoid %s): no emite hasta ofrecer el ajuste", async (afterVoid) => {
    const list = deferred();
    api.listTenantSaasInvoices.mockReturnValue(list.promise);
    show(afterVoid);
    await screen.findByText("$3,700.40");
    expect(screen.getByText(CHECKING)).toBeInTheDocument();
    expect(button()).toBeDisabled();
    fireEvent.submit(button().closest("form")!);
    await act(async () => list.resolve([row("void")]));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
    expect(screen.queryByText(CHECKING)).toBeNull();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    expect(api.issueSaasInvoice).not.toHaveBeenCalled();
  });

  it.each([true, false])("si la lista falla (afterVoid %s) no emite y permite reintentar", async (afterVoid) => {
    api.listTenantSaasInvoices.mockRejectedValueOnce(new Error("500"));
    show(afterVoid);
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    await screen.findByText("$3,700.40");
    expect(button()).toBeDisabled();
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it("HS-40: el API rechaza el cobro: un solo aviso, la hoja sigue abierta y nada queda sin atender", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      api.listTenantSaasInvoices.mockResolvedValue([]);
      api.issueSaasInvoice.mockRejectedValue(new Error("La cuenta no tiene corte"));
      const onOpenChange = vi.fn();
      show(false, undefined, undefined, onOpenChange);
      await waitFor(() => expect(button()).toBeEnabled());
      await userEvent.setup().click(button());

      await waitFor(() => expect(toast).toHaveBeenCalled());
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ description: "La cuenta no tiene corte", variant: "error" }),
      );
      expect(api.issueSaasInvoice).toHaveBeenCalledTimes(1);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(button()).toBeEnabled();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("caché de antes de anular: espera la recarga", async () => {
    const list = deferred();
    api.listTenantSaasInvoices.mockReturnValue(list.promise);
    show(true, { rows: [row("open")], invalidated: true });
    await screen.findByText("$3,700.40");
    expect(screen.getByText(CHECKING)).toBeInTheDocument();
    expect(button()).toBeDisabled();
    await act(async () => list.resolve([row("void")]));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
  });

  it.each([
    ["con el cobro aún activo", [row("open")], ACTIVE],
    ["sin el cobro", [], FAILED],
  ])("caché vieja que nadie recarga, %s: no cuenta como cargada", async (_name, rows, notice) => {
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    show(true, { rows, invalidated: false });
    await screen.findByText("$3,700.40");
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(button()).toBeDisabled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
  });

  it.each([true, false])("sin q_fact (afterVoid %s): lo dice y deja emitir completo", async (afterVoid) => {
    api.getTenantReconciliationJson.mockResolvedValue(cut(null));
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    show(afterVoid);
    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
    expect(fields()).toBeNull();
    await userEvent.setup().click(button());
    await waitFor(() => expect(api.issueSaasInvoice).toHaveBeenCalledTimes(1));
    expect(api.issueSaasInvoice.mock.calls[0]![1]).not.toHaveProperty("adjustment");
  });

  it("con anulado, espera también el corte antes de dejar emitir", async () => {
    const preview = deferred();
    api.getTenantReconciliationJson.mockReturnValue(preview.promise);
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    show(false);
    await waitFor(() => expect(screen.queryByText(CHECKING)).toBeNull());
    expect(button()).toBeDisabled();
    await act(async () => preview.resolve(cut(10)));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
  });

  it("cobro normal, sin anulados: emite como hoy en cuanto carga", async () => {
    api.listTenantSaasInvoices.mockResolvedValue([]);
    show(false);
    await waitFor(() => expect(button()).toBeEnabled());
    for (const text of [CHECKING, FAILED, UNAVAILABLE]) {
      expect(screen.queryByText(text)).toBeNull();
    }
    expect(fields()).toBeNull();
    await userEvent.setup().click(button());
    await waitFor(() => expect(api.issueSaasInvoice).toHaveBeenCalledTimes(1));
    expect(api.issueSaasInvoice).toHaveBeenCalledWith("t-1", {
      periodKey: "2026-10",
      status: "open",
      notes: null,
      dueDays: 14,
    });
  });
});

describe("OpsIssueSaasInvoiceSheet · falla una consulta del ajuste", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    api.getTenantReconciliationJson.mockResolvedValue(cut(10));
    api.issueSaasInvoice.mockResolvedValue({});
  });
  afterEach(() => onlineManager.setOnline(true));

  it.each([true, false])("con anulado, el corte falla (afterVoid %s): bloquea y reintenta", async (afterVoid) => {
    api.getTenantReconciliationJson.mockRejectedValueOnce(new Error("500"));
    show(afterVoid);
    expect(await screen.findByText(CUT_FAILED)).toBeInTheDocument();
    expect(preview().getByText(PREVIEW_FAILED)).toBeInTheDocument();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    await expectBlocked();
    await retry();
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
    expect(screen.queryByText(CUT_FAILED)).toBeNull();
  });

  it("el corte falla al actualizar: bloquea, no muestra el total viejo y conserva lo escrito", async () => {
    const client = show(false);
    await waitFor(() => expect(fields()).toBeInTheDocument());
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Motrices a cobrar"), "8");
    await user.type(screen.getByLabelText("Descuento (%)"), "15");
    await user.type(screen.getByLabelText("Motivo del ajuste"), "Descuento de tenant piloto");
    expect(preview().getByText("$2,516.27")).toBeInTheDocument();
    api.getTenantReconciliationJson.mockRejectedValueOnce(new Error("500"));
    await act(() => client.invalidateQueries({ queryKey: cutKey }));
    expect(await screen.findByText(CUT_FAILED)).toBeInTheDocument();
    expect(preview().getByText(PREVIEW_FAILED)).toBeInTheDocument();
    expect(preview().queryByText(/\$/)).toBeNull();
    await expectBlocked();
    await retry();
    expect(await preview().findByText("$2,516.27")).toBeInTheDocument();
    expect(screen.getByLabelText("Motrices a cobrar")).toHaveValue("8");
    expect(screen.getByLabelText("Descuento (%)")).toHaveValue("15");
    expect(screen.getByLabelText("Motivo del ajuste")).toHaveValue("Descuento de tenant piloto");
    await waitFor(() => expect(button()).toBeEnabled());
  });

  it.each([
    ["la lista, sin datos", undefined, "fresh", FAILED],
    ["la lista, con datos", "old", "fresh", FAILED],
    ["el corte, sin datos", "fresh", undefined, CUT_FAILED],
    ["el corte, con datos", "fresh", "old", CUT_FAILED],
  ])("sin conexión, %s: bloquea con aviso y sigue al volver", async (_name, list, preview, notice) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const age = (kind: string) => ({ updatedAt: kind === "old" ? 1 : Date.now() });
    if (list) client.setQueryData(listKey, [row("void")], age(list));
    if (preview) client.setQueryData(cutKey, cut(10), age(preview));
    onlineManager.setOnline(false);
    show(false, undefined, client);
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    await expectBlocked();
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
    expect(api.issueSaasInvoice).not.toHaveBeenCalled();
  });

  it.each([true, false])("el corte responde sin fila (afterVoid %s): bloquea", async (afterVoid) => {
    api.getTenantReconciliationJson.mockResolvedValue(null);
    show(afterVoid);
    expect(await screen.findByText(CUT_FAILED)).toBeInTheDocument();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    await expectBlocked();
  });

  it.each([true, false])("la lista trae un cobro activo (afterVoid %s): bloquea hasta actualizarla", async (afterVoid) => {
    api.listTenantSaasInvoices.mockResolvedValueOnce([row("void"), row("open")]);
    show(afterVoid);
    expect(await screen.findByText(ACTIVE)).toBeInTheDocument();
    await screen.findByText("$3,700.40");
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    await expectBlocked();
    await retry();
    await waitFor(() => expect(button()).toBeEnabled());
    expect(fields()).toBeInTheDocument();
    expect(screen.queryByText(ACTIVE)).toBeNull();
  });

  it("fallan las dos: un solo «Reintentar» vuelve a pedir ambas", async () => {
    api.listTenantSaasInvoices.mockRejectedValueOnce(new Error("500"));
    api.getTenantReconciliationJson.mockRejectedValueOnce(new Error("500"));
    show(false);
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(await preview().findByText(PREVIEW_FAILED)).toBeInTheDocument();
    expect(screen.queryByText(CUT_FAILED)).toBeNull();
    await expectBlocked();
    await retry();
    await waitFor(() => expect(button()).toBeEnabled());
    expect(api.listTenantSaasInvoices).toHaveBeenCalledTimes(2);
    expect(api.getTenantReconciliationJson).toHaveBeenCalledTimes(2);
    expect(fields()).toBeInTheDocument();
  });

  it("borrador recién anulado: «Reintentar» pide solo el corte, no una lista sin cuenta", async () => {
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.scrollIntoView = () => {};
    api.getTenantReconciliationJson.mockRejectedValueOnce(new Error("500"));
    show(true);
    await screen.findByText(CUT_FAILED);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Estado inicial"));
    await user.click(await screen.findByRole("option", { name: "Borrador" }));
    const draft = screen.getByRole("button", { name: "Guardar borrador" });
    expect(draft).toBeDisabled();
    await retry();
    await waitFor(() => expect(draft).toBeEnabled());
    expect(api.getTenantReconciliationJson).toHaveBeenCalledTimes(2);
    expect(api.listTenantSaasInvoices.mock.calls).toEqual([["t-1"]]);
  });

  it("sin anulados y con el corte fallido: emite completo una vez", async () => {
    api.listTenantSaasInvoices.mockResolvedValue([]);
    api.getTenantReconciliationJson.mockRejectedValue(new Error("500"));
    show(false);
    await waitFor(() => expect(button()).toBeEnabled());
    await userEvent.setup().click(button());
    await waitFor(() => expect(api.issueSaasInvoice).toHaveBeenCalledTimes(1));
    expect(api.issueSaasInvoice).toHaveBeenCalledWith("t-1", {
      periodKey: "2026-10",
      status: "open",
      notes: null,
      dueDays: 14,
    });
    expect(screen.queryByText(CUT_FAILED)).toBeNull();
    expect(preview().getByText(PREVIEW_FAILED)).toBeInTheDocument();
  });
});
