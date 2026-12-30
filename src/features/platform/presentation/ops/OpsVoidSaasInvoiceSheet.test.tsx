import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsVoidSaasInvoiceSheet } from "./OpsVoidSaasInvoiceSheet";
import "./opsTokens.css";

const mutateAsync = vi.fn();
const toast = vi.hoisted(() => vi.fn());

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useVoidSaasInvoice: () => ({
    mutateAsync,
    isPending: false,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast }),
}));

const invoice = {
  id: "inv-1",
  tenantId: "t-1",
  subscriptionId: null,
  periodKey: "2026-10",
  periodStart: "2026-10-01T06:00:00.000Z",
  periodEnd: "2026-11-01T06:00:00.000Z",
  status: "open",
  currency: "MXN",
  planCode: "FLOTA-S",
  stampsIncluded: 0,
  stampsUsed: 0,
  stampsOverage: 0,
  subtotalCents: 190000,
  taxCents: 30400,
  totalCents: 221000,
  amountDueCents: 221000,
  amountPaidCents: 0,
  issuedAt: null,
  dueDate: null,
  paidAt: null,
  voidedAt: null,
  voidReason: null,
  notes: null,
  daysOverdue: 0,
  origin: "auto_period_issue",
  lastPayment: null,
  createdAt: "2026-10-01T12:00:00.000Z",
  updatedAt: "2026-10-01T12:00:00.000Z",
} as PlatformSaasInvoice;

const STAMPED = {
  statusView: "invoiced_credit",
  series: "TLX",
  folio: 27,
  uuid: "u-1",
  paymentMethodSat: "PPD",
  note: null,
  voidBlock: null,
} as const;
const NO_REISSUE = "Si anulas, este mes ya no se podrá volver a emitir desde aquí.";

describe("OpsVoidSaasInvoiceSheet F11", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.releasePointerCapture = () => {};
  });

  it("renders OpsRiskSheetShell with F11 structure", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <div className="platform-ops">
          <OpsVoidSaasInvoiceSheet
            invoice={{ ...invoice, cfdi: STAMPED }}
            folio="TLX-2611-0027"
            accountLabel="Autotransportes Ruta 57"
            open
            onOpenChange={vi.fn()}
          />
        </div>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("ops-void-invoice-sheet")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Anular el cobro TLX-2611-0027" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Qué cambia")).toBeInTheDocument();
    expect(screen.getByText("Qué no cambia")).toBeInTheDocument();
    expect(screen.getByText("No se puede deshacer")).toBeInTheDocument();
    expect(screen.getByTestId("ops-void-reason-code")).toBeInTheDocument();
    expect(screen.getByTestId("ops-void-confirm")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Anular TLX-2611-0027" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/72 h/)).toBeNull();
    expect(
      screen.getByText(/no se puede reactivar/i),
    ).toBeInTheDocument();
  });

  it("solo tres motivos: los errores se corrigen con su propia hoja", async () => {
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet invoice={invoice} open onOpenChange={vi.fn()} />
      </div>,
    );
    await userEvent.click(screen.getByTestId("ops-void-reason-code"));
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "El servicio no se dio · no deja saldo a pagar",
      "Duplicado",
      "Otro",
    ]);
  });

  it.each([
    ["timbrada", STAMPED],
    ["cancelándose, con UUID", { ...STAMPED, statusView: "cancelling" as const }],
    [
      "sustituta sin timbrar de una ya cancelada",
      { ...STAMPED, uuid: null, statusView: "in_review" as const, voidBlock: "substitute_original_cancelled" as const },
    ],
  ])("factura %s: avisa y no abre «Volver a emitir»", async (_name, cfdi) => {
    const user = userEvent.setup();
    const onVoided = vi.fn();
    mutateAsync.mockResolvedValue({});
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet
          invoice={{ ...invoice, cfdi }}
          open
          onOpenChange={vi.fn()}
          onVoided={onVoided}
        />
      </div>,
    );
    expect(screen.getByText(NO_REISSUE)).toBeInTheDocument();
    expect(screen.queryByText(/Para cobrar hay que emitir uno nuevo/)).toBeNull();
    expect(screen.queryByText(/El cobro anulado no se reactiva/)).toBeNull();
    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(await screen.findByRole("option", { name: "Otro" }));
    await user.type(screen.getByLabelText("Detalle"), "Acuerdo con el cliente");
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));
    expect(onVoided).toHaveBeenCalledWith({
      tenantId: "t-1",
      periodKey: "2026-10",
      followThroughReissue: false,
    });
  });

  it.each([
    ["Otro", true],
    ["Duplicado", false],
  ])("sin factura timbrada, %s: volver a emitir = %s, sin aviso", async (reason, follows) => {
    const user = userEvent.setup();
    const onVoided = vi.fn();
    mutateAsync.mockResolvedValue({});
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet invoice={invoice} open onOpenChange={vi.fn()} onVoided={onVoided} />
      </div>,
    );
    expect(screen.queryByText(NO_REISSUE)).toBeNull();
    expect(
      screen.getByText(
        "Un cobro anulado no vuelve a Pendiente y no se puede reactivar. Para cobrar hay que emitir uno nuevo.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(await screen.findByRole("option", { name: reason }));
    await user.type(screen.getByLabelText("Detalle"), "Se emite de nuevo");
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));
    expect(mutateAsync.mock.calls[0]![0].payload).toEqual({
      voidReasonCode: follows ? "other" : "duplicate",
      voidReason: "Se emite de nuevo",
    });
    expect(onVoided).toHaveBeenCalledWith({
      tenantId: "t-1",
      periodKey: "2026-10",
      followThroughReissue: follows,
    });
  });

  it.each([
    ["SAAS_INVOICE_STAMP_UNCONFIRMED", "Todavía no se puede anular este cobro."],
    ["SAAS_CFDI_CANCEL_UNRESOLVED", "La factura tiene una cancelación sin terminar ante el SAT."],
    ["SAAS_INVOICE_SUBSTITUTE_PENDING", "Su factura sustituye a otra que sigue vigente.", 409],
    ["SAAS_VOID_STAMPED_XML_UNREADABLE", "No se anuló el cobro.", 503],
  ])("%s: muestra el mensaje del api y no cierra", async (code, message, status = 409) => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    mutateAsync.mockRejectedValue(
      ApiError.fromAxiosError({
        // Con `details` pero sin `voided`: no se anuló nada.
        response: { status, data: { error: message, code, details: { original_cfdi_id: "c-0" } } },
      } as never),
    );
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet invoice={invoice} open onOpenChange={onOpenChange} />
      </div>,
    );

    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(await screen.findByRole("option", { name: "Duplicado" }));
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each([
    [502, "SAAS_CFDI_CANCEL_FAILED"],
    [422, "PLATFORM_EMITTER_INCOMPLETE"],
    [500, undefined],
  ])("voided con %i %s: cierra, avisa y abre la factura", async (status, code) => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onVoided = vi.fn();
    const onOpenInvoice = vi.fn();
    mutateAsync.mockRejectedValue(
      ApiError.fromAxiosError({
        response: {
          status,
          data: {
            error: "Falló el PAC",
            code,
            details: { voided: true, replacement_invoice_id: null, cfdi_id: "c-1" },
          },
        },
      } as never),
    );
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet
          invoice={invoice}
          open
          onOpenChange={onOpenChange}
          onVoided={onVoided}
          onOpenInvoice={onOpenInvoice}
        />
      </div>,
    );

    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(await screen.findByRole("option", { name: "Duplicado" }));
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));

    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onVoided).not.toHaveBeenCalled();
    expect(screen.queryByText("Falló el PAC")).toBeNull();
    const shown = toast.mock.calls.at(-1)?.[0];
    expect(shown).toMatchObject({
      title: "El cobro se anuló",
      description: "La cancelación ante el SAT quedó pendiente y se reintenta sola.",
      action: { label: "Abrir factura" },
    });
    shown.action.onClick();
    expect(onOpenInvoice).toHaveBeenCalledWith(invoice);
  });
});
