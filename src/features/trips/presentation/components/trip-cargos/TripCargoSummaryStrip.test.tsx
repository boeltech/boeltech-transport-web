import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { TripCargoSummaryStrip } from "./TripCargoSummaryStrip";

const base = {
  capacityKg: null,
  loadedKg: 14500,
  isCapacityUnknown: false,
  capacityMutable: true,
  cargoCount: 1,
  totalUnits: 10,
  pickupSummaryLabel: null,
  inTransitCount: 0,
  deliveredCount: 0,
};

describe("TripCargoSummaryStrip por rol (HS-75)", () => {
  it("Cliente: la unidad del viaje, sin comentar la capacidad", () => {
    render(<TripCargoSummaryStrip {...base} isCapacityUnknown unitNumber="U-001" portal="client" />);
    expect(screen.getByText("Unidad U-001")).toBeInTheDocument();
    expect(screen.queryByText(/Sin unidad asignada|Asigna flota|capacidad/i)).toBeNull();
  });

  it("Cliente: sin unidad ni peso", () => {
    render(<TripCargoSummaryStrip {...base} loadedKg={0} unitNumber={null} portal="client" />);
    expect(screen.getByText("Peso sin registrar")).toBeInTheDocument();
    expect(screen.getByText("Unidad por asignar")).toBeInTheDocument();
  });

  it("Conductor: sin unidad, avisa a operación", () => {
    render(<TripCargoSummaryStrip {...base} unitNumber={null} portal="driver" />);
    expect(screen.getByText("Sin unidad asignada")).toBeInTheDocument();
    expect(screen.getByText("Avisa a operación.")).toBeInTheDocument();
  });

  it("oficina: sin unidad, asigna flota", () => {
    render(<TripCargoSummaryStrip {...base} unitNumber={null} />);
    expect(screen.getByText(/Asigna flota/)).toBeInTheDocument();
  });
});
