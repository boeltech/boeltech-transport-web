import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { Invoice } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { InvoiceDetailContextStrip } from "./InvoiceDetailContextStrip";

function renderStrip(
  baseRate: number | null,
  isClientPortal: boolean,
  trip: Partial<Invoice["trips"][number]> = {},
) {
  const invoice = {
    status: "stamped",
    trips: [
      {
        tripId: "trip-1",
        tripCode: "V-1",
        clientName: "Cliente Demo",
        scheduledDeparture: "2026-12-28T12:00:00.000Z",
        originCity: "Monterrey",
        originState: "NLE",
        destinationCity: "Querétaro",
        destinationState: "QUE",
        baseRate,
        billingScope: "primary_transport",
        ...trip,
      },
    ],
  } as unknown as Invoice;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <InvoiceDetailContextStrip
          invoice={invoice}
          fromPath="/invoices/inv-1"
          isClientPortal={isClientPortal}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("InvoiceDetailContextStrip — tarifa del viaje (HS-61)", () => {
  it.each([
    ["cliente, aunque el API la mande", 18000, true],
    ["cliente, sin la clave", null, true],
    ["oficina, sin la clave", null, false],
  ])("no muestra importe: %s", (_case, baseRate, isClientPortal) => {
    renderStrip(baseRate, isClientPortal);
    expect(screen.getByText("V-1")).toBeInTheDocument();
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
  });

  it.each([
    ["cliente", true, 0],
    ["oficina", false, 1],
  ])("porcentaje del reparto, vista de %s", (_view, isClientPortal, count) => {
    renderStrip(18000, isClientPortal, {
      billingScope: "split_share",
      sharePercent: 37,
      attachCartaPorte: true,
    });
    expect(screen.queryAllByText(/37/)).toHaveLength(count);
    expect(
      screen.getByText(invoicingCopy.splitShare.cartaPorteOnInvoice),
    ).toBeInTheDocument();
  });

  it.each([
    [18000, "$18,000.00"],
    [0, "$0.00"],
  ])("la oficina conserva la tarifa %s", (baseRate, label) => {
    renderStrip(baseRate, false);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
