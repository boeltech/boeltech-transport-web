import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { Trip } from "@features/trips/domain";

import { tripInvoicingFixture } from "../../../test/tripInvoicingFixture";
import { resolveFreightCancellation } from "../../helpers/resolveFreightCancellation";
import { tripInvoiceNavState } from "../../utils/tripWayfinding";
import { TripFreightCancellationAlert } from "./TripFreightCancellationAlert";
import { TripHeaderInternalBadges } from "./TripHeaderInternalBadges";

describe("TripHeaderInternalBadges", () => {
  const trip = {
    requiresFiscalAttention: true,
    settlementException: { status: "in_progress" },
  } as unknown as Trip;

  it("oficina ve las dos etiquetas; Cliente y Conductor, ninguna", () => {
    const { rerender } = render(
      <TripHeaderInternalBadges trip={trip} isLeanTripPortal={false} />,
    );
    expect(screen.getByText("Atención fiscal")).toBeInTheDocument();
    expect(screen.getByText("Solicitud pendiente")).toBeInTheDocument();

    rerender(<TripHeaderInternalBadges trip={trip} isLeanTripPortal />);
    expect(screen.queryByText("Atención fiscal")).not.toBeInTheDocument();
    expect(screen.queryByText("Solicitud pendiente")).not.toBeInTheDocument();
  });
});

describe("TripFreightCancellationAlert", () => {
  const cancellation = resolveFreightCancellation(
    tripInvoicingFixture({
      hasActiveInvoice: true,
      invoiceId: "inv-1",
      invoiceFolio: "F-12",
      primaryTransportCancellation: "in_process",
    }),
    true,
  )!;
  const renderAlert = (invoiceId: string | null) =>
    render(
      <MemoryRouter>
        <TripFreightCancellationAlert
          cancellation={cancellation}
          invoiceId={invoiceId}
          linkState={tripInvoiceNavState("t1", "TRP-1")}
        />
      </MemoryRouter>,
    );

  it("con la cancelación pedida no pide cancelarla y abre la factura", () => {
    renderAlert("inv-1");
    expect(screen.getByText("Cancelación pedida")).toBeInTheDocument();
    expect(screen.queryByText("Cancela la factura de flete")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir factura" })).toHaveAttribute(
      "href",
      "/invoices/inv-1",
    );
  });

  it("sin acceso a la factura no ofrece abrirla", () => {
    renderAlert(null);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
