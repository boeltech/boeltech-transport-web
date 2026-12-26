/**
 * Con los hooks reales: la hoja no deja salir el cobro completo sin saber si se puede ajustar.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { platformQueryKeys } from "../../domain/entities";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import "./opsTokens.css";

const api = vi.hoisted(() => ({
  listTenantSaasInvoices: vi.fn(),
  getTenantReconciliationJson: vi.fn(),
  issueSaasInvoice: vi.fn(),
}));
vi.mock("../../infrastructure/platformApi", () => ({ platformApi: api }));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const CHECKING = "Revisando si este cobro se puede ajustar…";
const FAILED = "No pudimos revisar los cobros de esta cuenta. Reintenta antes de emitir.";
const UNAVAILABLE = "El ajuste no está disponible para este mes. El cobro saldría completo.";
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

function show(afterVoid: boolean, cached?: { rows: unknown[]; invalidated: boolean }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryKey = platformQueryKeys.tenantSaasInvoices("t-1");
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
          onOpenChange={vi.fn()}
          defaultPeriodKey="2026-10"
          afterVoid={afterVoid}
        />
      </div>
    </QueryClientProvider>,
  );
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
    ["con el cobro aún activo", [row("open")]],
    ["sin el cobro", []],
  ])("caché vieja que nadie recarga, %s: no cuenta como cargada", async (_name, rows) => {
    api.listTenantSaasInvoices.mockResolvedValue([row("void")]);
    show(true, { rows, invalidated: false });
    await screen.findByText("$3,700.40");
    expect(screen.getByText(FAILED)).toBeInTheDocument();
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
