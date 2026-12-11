import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { InvoiceCreateTripSubline } from "./InvoiceCreateTripSubline";
import { invoicingCopy } from "../copy/invoicingCopy";

describe("InvoiceCreateTripSubline (A1-F2)", () => {
  it("renderiza folio · ruta · completado · Ver viaje", () => {
    render(
      <MemoryRouter>
        <InvoiceCreateTripSubline
          tripId="trip-1"
          tripCode="TRP-0986"
          originCity="Querétaro"
          destinationCity="Monterrey"
          completedAt="2026-11-17T18:00:00.000Z"
          tripReturnFrom="/finance/invoiceable"
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("TRP-0986")).toBeInTheDocument();
    expect(screen.getByText(/Querétaro → Monterrey/)).toBeInTheDocument();
    expect(screen.getByText(/completado/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: invoicingCopy.create.viewTrip });
    expect(link).toHaveAttribute("href", "/trips/trip-1");
  });

  it("sin tripCode no renderiza", () => {
    const { container } = render(
      <MemoryRouter>
        <InvoiceCreateTripSubline tripId="t1" tripCode="" />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
