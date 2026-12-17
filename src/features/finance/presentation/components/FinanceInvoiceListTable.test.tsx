import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { FinanceInvoiceListItem } from "@features/finance/domain";
import { financeCopy } from "../copy";
import {
  AttentionRowActions,
  FinanceInvoiceListTable,
  resolvePortalDueYmd,
} from "./FinanceInvoiceListTable";

function buildInvoice(
  overrides: Partial<FinanceInvoiceListItem> = {},
): FinanceInvoiceListItem {
  return {
    id: "inv-1",
    serie: "A",
    folio: 1,
    receiverRfc: "IIA040805DZ4",
    receiverName: "INDUSTRIA ILUMINADORA DE ALMACENES",
    issuedAt: "2026-08-17T12:00:00.000Z",
    dueDate: null,
    paymentMethod: "PUE",
    total: 31920,
    balanceDue: 31920,
    totalPaid: 0,
    tripCodes: ["TRP-260816-0004"],
    status: "stamped",
    clientId: "client-1",
    portalPaymentStatus: "por_pagar",
    dispatchSentAt: null,
    pueCollection: { phase: "in_term" },
    ...overrides,
  };
}

function renderTable(
  props: Partial<ComponentProps<typeof FinanceInvoiceListTable>> = {},
) {
  const { invoices, isLoading, onView, ...rest } = props;
  return render(
    <MemoryRouter>
      <FinanceInvoiceListTable
        invoices={invoices ?? []}
        isLoading={isLoading ?? false}
        onView={onView ?? vi.fn()}
        {...rest}
      />
    </MemoryRouter>,
  );
}

describe("FinanceInvoiceListTable", () => {
  it("does not render a local empty row (shell owns EmptyState)", () => {
    const { container } = renderTable({ invoices: [], isLoading: false });

    expect(
      screen.queryByText(financeCopy.invoices.empty.title),
    ).not.toBeInTheDocument();
    expect(container.querySelector("table")).not.toBeInTheDocument();
  });

  it("shows Cobro Por cobrar for stamped PUE and never Liquidada (X23)", () => {
    renderTable({
      invoices: [
        buildInvoice({
          totalPaid: 0,
          balanceDue: 31920,
          pueCollection: {
            phase: "approaching",
            deadline: "2026-08-31",
            daysRemaining: 2,
          },
        }),
      ],
    });

    // P2-27: «PUE · Por cobrar» en una línea; monto abajo.
    expect(screen.getByText("PUE · Por cobrar")).toBeInTheDocument();
    expect(screen.queryByText("Liquidada")).not.toBeInTheDocument();
    expect(screen.getByText("Sin enviar")).toBeInTheDocument();
  });

  it("shows Cobrada for settled PUE", () => {
    renderTable({
      invoices: [
        buildInvoice({
          balanceDue: 0,
          totalPaid: 31920,
          pueCollection: { phase: "ok" },
        }),
      ],
    });

    // Q-15: una sola línea «PUE · Cobrada» (sin repetir Cobrada abajo).
    expect(screen.getByText("PUE · Cobrada")).toBeInTheDocument();
    expect(screen.queryByText("Liquidada")).not.toBeInTheDocument();
  });

  it("formats issuedAt in Mexico civil date (not UTC calendar day)", () => {
    renderTable({
      invoices: [
        buildInvoice({
          folio: 6,
          issuedAt: "2026-08-23T01:50:00.000Z",
        }),
      ],
    });

    expect(screen.getByText("22 ago 2026")).toBeInTheDocument();
    expect(screen.queryByText("23 ago 2026")).not.toBeInTheDocument();
  });

  it("shows tipo under folio for split_share", () => {
    renderTable({
      invoices: [
        buildInvoice({
          billingScope: "split_share",
          sharePercent: 40,
          receiverName: "Cliente B",
        }),
      ],
    });

    expect(screen.getByText(/Porción del flete · 40%/)).toBeInTheDocument();
  });

  it("hides client / RFC column in client portal mode", () => {
    renderTable({
      invoices: [buildInvoice()],
      isClientPortal: true,
    });

    expect(screen.queryByText("Cliente")).not.toBeInTheDocument();
    expect(screen.queryByText("IIA040805DZ4")).not.toBeInTheDocument();
    expect(
      screen.queryByText("INDUSTRIA ILUMINADORA DE ALMACENES"),
    ).not.toBeInTheDocument();
  });

  it("hides Envío column and uses estados por pago in client portal (F7)", () => {
    renderTable({
      invoices: [buildInvoice({ portalPaymentStatus: "por_pagar" })],
      isClientPortal: true,
    });

    expect(screen.queryByText("Envío")).not.toBeInTheDocument();
    expect(screen.queryByText("Sin enviar")).not.toBeInTheDocument();
    expect(screen.getByText("Por pagar")).toBeInTheDocument();
    expect(screen.queryByText("Facturado")).not.toBeInTheDocument();
  });

  it("F6 X19: sin showAmounts oculta Total · Cobro · Envío", () => {
    renderTable({
      invoices: [buildInvoice()],
      showAmounts: false,
    });

    expect(screen.queryByText("Total (MXN)")).not.toBeInTheDocument();
    expect(screen.queryByText("Cobro (MXN)")).not.toBeInTheDocument();
    expect(screen.queryByText("Envío")).not.toBeInTheDocument();
    expect(screen.getByText("Factura")).toBeInTheDocument();
    expect(screen.getByText("Cliente")).toBeInTheDocument();
  });

  it("shows Vigente for stamped staff rows (FA10)", () => {
    renderTable({
      invoices: [buildInvoice()],
    });

    expect(screen.getByText("Vigente")).toBeInTheDocument();
    expect(screen.queryByText("Emitida")).not.toBeInTheDocument();
  });

  it("shows configured label for stamping status (not raw enum)", () => {
    renderTable({
      invoices: [
        buildInvoice({
          folio: 7,
          status: "stamping",
          balanceDue: 0,
          pueCollection: null,
        }),
      ],
    });

    expect(screen.getByText("Timbrando…")).toBeInTheDocument();
    expect(screen.queryByText(/^stamping$/)).not.toBeInTheDocument();
  });

  it("shows Enviada when dispatchSentAt is set on stamped rows", () => {
    renderTable({
      invoices: [
        buildInvoice({
          dispatchSentAt: "2026-09-11T12:00:00.000Z",
        }),
      ],
    });

    expect(screen.getByText(/Enviada/)).toBeInTheDocument();
    expect(screen.getByText("Vigente")).toBeInTheDocument();
  });

  it("shows Envío falló without No enviada when auto-dispatch failed", () => {
    renderTable({
      invoices: [
        buildInvoice({
          dispatchSentAt: null,
          autoDispatch: { lastItemStatus: "failed" },
        }),
      ],
    });

    expect(screen.getByText("Envío falló")).toBeInTheDocument();
    expect(screen.queryByText("Sin enviar")).not.toBeInTheDocument();
  });

  it("W15: Requieren atención pinta la acción por fila según attention_reason", () => {
    const handlers = {
      onCorrect: vi.fn(),
      onConsultPac: vi.fn(),
      onResumeCancel: vi.fn(),
      onSubstitutePpd: vi.fn(),
      onSubstitute: vi.fn(),
    };
    const invoices = [
      buildInvoice({ id: "a", folio: 1, attentionReason: "pue_sin_cobro" }),
      buildInvoice({ id: "b", folio: 2, attentionReason: "fiscal_attention" }),
      buildInvoice({ id: "c", folio: 3, attentionReason: "stamp_failed" }),
      buildInvoice({ id: "d", folio: 4, attentionReason: "stamp_no_response" }),
      buildInvoice({
        id: "e",
        folio: 5,
        attentionReason: "substitution_cancel_pending",
      }),
    ];
    renderTable({
      invoices,
      attentionLayout: true,
      renderRowAction: (invoice) => (
        <AttentionRowActions
          invoice={invoice}
          canResumeCancel
          {...handlers}
        />
      ),
    });

    const a = financeCopy.invoices.attention;
    for (const label of [
      a.substitutePpd,
      a.substitute,
      a.correct,
      a.consultPac,
      a.resumeCancel,
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    // A1-14: Viajes también en Requieren atención.
    expect(
      screen.getByRole("columnheader", { name: financeCopy.invoices.table.trips }),
    ).toBeInTheDocument();
  });

  it("W16: Factura, Cliente y Cobro pueden bajar a 2 líneas (no empujan Estado)", () => {
    renderTable({ invoices: [buildInvoice()] });
    const cells = screen.getAllByRole("cell");
    const client = cells.find((c) =>
      c.textContent?.includes("INDUSTRIA ILUMINADORA"),
    );
    expect(client?.className).toMatch(/max-w-\[12rem\]/);
    expect(client?.className).toMatch(/whitespace-normal/);
  });

  it("W22: portal muestra Vence de una PUE vencida con la fecha límite de cobro", () => {
    renderTable({
      isClientPortal: true,
      invoices: [
        buildInvoice({
          dueDate: null,
          portalPaymentStatus: "vencida",
          pueCollection: { phase: "overdue_unpaid", deadline: "2026-10-31" },
        }),
      ],
    });
    expect(screen.getByText("31 oct 2026")).toBeInTheDocument();
  });

  it("W22: resolvePortalDueYmd prefiere due_date y cae a pue_collection.deadline", () => {
    expect(
      resolvePortalDueYmd({ dueDate: "2026-12-19", pueCollection: null }),
    ).toBe("2026-12-19");
    expect(
      resolvePortalDueYmd({
        dueDate: null,
        pueCollection: { phase: "overdue_unpaid", deadline: "2026-10-31" },
      }),
    ).toBe("2026-10-31");
    expect(
      resolvePortalDueYmd({ dueDate: null, pueCollection: { phase: "in_term" } }),
    ).toBeNull();
  });
});

describe("AttentionRowActions — M2-0 Reintentar timbrado", () => {
  const retryLabel = financeCopy.invoices.attention.retryStamp;
  const consultLabel = financeCopy.invoices.attention.consultPac;

  const hanging = () =>
    buildInvoice({
      id: "inv-1",
      status: "stamping",
      attentionReason: "stamp_no_response",
    });

  function renderActions(
    props: Partial<ComponentProps<typeof AttentionRowActions>> = {},
  ) {
    const handlers = {
      onCorrect: vi.fn(),
      onConsultPac: vi.fn(),
      onResumeCancel: vi.fn(),
      onSubstitutePpd: vi.fn(),
      onSubstitute: vi.fn(),
      onRetryStamp: vi.fn(),
    };
    render(
      <AttentionRowActions
        invoice={hanging()}
        canResumeCancel
        {...handlers}
        {...props}
      />,
    );
    return handlers;
  }

  it("sin consulta previa solo ofrece consultar", () => {
    renderActions();

    expect(screen.getByRole("button", { name: consultLabel })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it("cuando la página lo habilita, ofrece el reintento junto a consultar y lo ejecuta", async () => {
    const user = userEvent.setup();
    const handlers = renderActions({ offerRetryStamp: true });

    expect(screen.getByRole("button", { name: consultLabel })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: retryLabel }));

    expect(handlers.onRetryStamp).toHaveBeenCalledWith("inv-1");
    expect(handlers.onConsultPac).not.toHaveBeenCalled();
  });

  it("si la página no lo habilita (sin permiso, sin can_retry_stamp u otro outcome) no hay reintento", () => {
    renderActions({ offerRetryStamp: false });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });

  it("se deshabilita mientras la fila está ocupada", () => {
    renderActions({ offerRetryStamp: true, busy: true });

    expect(screen.getByRole("button", { name: retryLabel })).toBeDisabled();
  });

  it("el reintento solo aparece en filas de timbrado sin respuesta", () => {
    renderActions({
      offerRetryStamp: true,
      invoice: buildInvoice({
        id: "inv-1",
        status: "stamped",
        attentionReason: "stamp_failed",
      }),
    });

    expect(
      screen.queryByRole("button", { name: retryLabel }),
    ).not.toBeInTheDocument();
  });
});
