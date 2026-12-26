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
            invoice={invoice}
            folio="TLX-2611-0027"
            accountLabel="Autotransportes Ruta 57"
            cfdiStatusView="invoiced_credit"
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
    // Replacement aparece tras elegir motivo de error (cubierto en voidSaasInvoiceUi.test).
    expect(screen.queryByTestId("ops-void-replacement")).not.toBeInTheDocument();
    expect(screen.queryByText(/72 h/)).toBeNull();
    expect(
      screen.getByText(/no se puede reactivar/i),
    ).toBeInTheDocument();
  });

  it("precarga subtotal sin IVA y muestra preview al corregir monto timbrado", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <div className="platform-ops">
          <OpsVoidSaasInvoiceSheet
            invoice={invoice}
            folio="TLX-2611-0027"
            cfdiStatusView="invoiced_credit"
            open
            onOpenChange={vi.fn()}
          />
        </div>
      </QueryClientProvider>,
    );

    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(
      await screen.findByRole("option", {
        name: "Error en el monto · se emite el cobro corregido",
      }),
    );

    expect(screen.getByTestId("ops-void-replacement")).toBeInTheDocument();
    expect(screen.getByTestId("ops-void-repl-price")).toHaveValue(190000);
    expect(screen.getByTestId("ops-void-repl-price")).not.toHaveValue(221000);
    expect(screen.getByTestId("ops-void-replacement-preview")).toHaveTextContent(
      "$1,900.00",
    );
    expect(screen.getByTestId("ops-void-replacement-preview")).toHaveTextContent(
      "$304.00",
    );
    expect(screen.getByTestId("ops-void-replacement-preview")).toHaveTextContent(
      "$2,204.00",
    );
  });

  it("no timbrado no pide cobro corregido y avisa follow-through solo si corrige monto", async () => {
    const user = userEvent.setup();
    const onVoided = vi.fn();
    const onOpenChange = vi.fn();
    mutateAsync.mockResolvedValue({});
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <div className="platform-ops">
          <OpsVoidSaasInvoiceSheet
            invoice={invoice}
            cfdiStatusView={null}
            open
            onOpenChange={onOpenChange}
            onVoided={onVoided}
          />
        </div>
      </QueryClientProvider>,
    );

    await user.click(screen.getByTestId("ops-void-reason-code"));
    expect(
      screen.queryByRole("option", {
        name: /se emite el cobro corregido/,
      }),
    ).toBeNull();
    await user.click(
      await screen.findByRole("option", { name: "Error en el monto" }),
    );
    expect(screen.queryByTestId("ops-void-replacement")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));

    expect(mutateAsync).toHaveBeenCalled();
    expect(onVoided).toHaveBeenCalledWith({
      tenantId: "t-1",
      periodKey: "2026-10",
      stamped: false,
      followThroughReissue: true,
    });
  });

  it.each([
    ["SAAS_INVOICE_STAMP_UNCONFIRMED", "Todavía no se puede anular este cobro."],
    ["SAAS_CFDI_CANCEL_UNRESOLVED", "La factura tiene una cancelación sin terminar ante el SAT."],
    ["SAAS_INVOICE_SUBSTITUTE_PENDING", "Su factura sustituye a otra que sigue vigente.", 409],
    ["SAAS_VOID_STAMPED_XML_UNREADABLE", "No se anuló el cobro.", 503],
    ["SAAS_VOID_RECEIVER_INCOMPLETE", "Faltan datos fiscales del cliente.", 422],
    ["SAAS_VOID_RECEIVER_UNCHANGED", "Los datos fiscales son iguales a los de la factura.", 422],
    ["SAAS_VOID_RECEIVER_RFC_CHANGED", "El RFC de la cuenta cambió.", 422],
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
    await user.click(await screen.findByRole("option", { name: "Error en el monto" }));
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("cuenta sin activar al sustituir: mensaje del api y nada dice que se anuló", async () => {
    const message =
      "La facturación de esta cuenta no está activada, así que no se puede emitir la factura que sustituye a la actual. No se anuló el cobro. Pide que se active y vuelve a intentarlo.";
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onVoided = vi.fn();
    mutateAsync.mockRejectedValue(
      ApiError.fromAxiosError({
        response: {
          status: 422,
          data: {
            error: message,
            code: "SAAS_CFDI_ACCOUNT_NOT_ENABLED",
            details: { hold_reason: "account_not_enabled" },
          },
        },
      } as never),
    );
    render(
      <div className="platform-ops">
        <OpsVoidSaasInvoiceSheet
          invoice={invoice}
          cfdiStatusView="invoiced_credit"
          open
          onOpenChange={onOpenChange}
          onVoided={onVoided}
        />
      </div>,
    );

    await user.click(screen.getByTestId("ops-void-reason-code"));
    await user.click(await screen.findByRole("option", { name: /^Error en el monto/ }));
    await user.click(screen.getByTestId("ops-void-confirm"));
    await user.click(screen.getByRole("button", { name: /Anular/ }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      title: "No se pudo anular el cobro",
      description: message,
      variant: "error",
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onVoided).not.toHaveBeenCalled();
    expect(screen.queryByText(/^(Cobro anulado|El cobro se anuló)$/)).toBeNull();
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
    await user.click(await screen.findByRole("option", { name: "Error en el monto" }));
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
