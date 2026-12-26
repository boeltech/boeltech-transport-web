/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Invoice } from "@features/invoicing/domain";
import { mapPayment } from "@features/invoicing/infrastructure/mappers";
import { InvoiceCobrosSection } from "./InvoiceCobrosSection";

const REJECTED =
  "El cliente rechazó la cancelación. El complemento anterior sigue vigente";

function invoice(correction?: Record<string, unknown> | null): Invoice {
  return {
    id: "inv-1",
    receiverRfc: "XAXX010101000",
    total: 1000,
    totalPaid: 500,
    balanceDue: 500,
    payments: [
      mapPayment({
        id: "pay-1",
        invoice_id: "inv-1",
        amount: 500,
        amount_mxn: 500,
        currency: "MXN",
        exchange_rate: 1,
        payment_date: "2026-12-20",
        payment_form: "03",
        created_at: "2026-12-20T18:00:00.000Z",
        rep_status: "stamped",
        rep_correction: correction,
      }),
    ],
  } as unknown as Invoice;
}

function renderSection(value: Invoice, onViewCobro?: (id: string) => void) {
  render(
    <MemoryRouter>
      <InvoiceCobrosSection
        invoice={value}
        canRegister={false}
        onViewCobro={onViewCobro}
      />
    </MemoryRouter>,
  );
}

const correction = { id: "c-1", state: "rejected", original_uuid: "U-1" };

describe("InvoiceCobrosSection · pago registrado tarde", () => {
  it("calcula su saldo después de los ya registrados, no por fecha", () => {
    const base = {
      invoice_id: "inv-1",
      currency: "MXN",
      exchange_rate: 1,
      payment_form: "03",
      created_at: "2026-12-20T18:00:00.000Z",
    };
    renderSection({
      ...invoice(),
      payments: [
        mapPayment({
          ...base,
          id: "pay-1",
          amount: 400,
          amount_mxn: 400,
          payment_date: "2026-12-10",
          rep_status: "stamped",
          rep_num_parcialidad: 1,
          rep_imp_pagado: 400,
          rep_imp_saldo_ant: 1000,
          rep_imp_saldo_insoluto: 600,
        }),
        mapPayment({
          ...base,
          id: "pay-2",
          amount: 100,
          amount_mxn: 100,
          payment_date: "2026-12-01",
          rep_status: "pending",
          rep_num_parcialidad: 2,
        }),
      ],
    } as unknown as Invoice);

    expect(screen.getByRole("cell", { name: "$500.00" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "$900.00" })).toBeNull();
  });
});

describe("InvoiceCobrosSection · corrección del complemento", () => {
  it("dice que el complemento anterior sigue vigente", () => {
    renderSection(invoice(correction), vi.fn());
    expect(screen.getByText(REJECTED)).toBeInTheDocument();
  });

  it("enviada sin poder consultar al SAT: manda al portal del SAT", () => {
    renderSection(invoice({ ...correction, state: "unconfirmed", can_check_sat: false }), vi.fn());
    expect(
      screen.getByText(
        "Cancelación enviada. Este proveedor no permite consultar al SAT: revisa el estado en el portal del SAT.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/aún no la refleja/)).toBeNull();
  });

  it("no lo muestra en el portal del cliente, ni si ya se canceló o no hay corrección", () => {
    renderSection(invoice(correction));
    renderSection(invoice({ ...correction, state: "cancelled" }), vi.fn());
    renderSection(invoice(), vi.fn());
    expect(screen.queryByText(/complemento anterior|Sustituido/)).toBeNull();
  });
});
