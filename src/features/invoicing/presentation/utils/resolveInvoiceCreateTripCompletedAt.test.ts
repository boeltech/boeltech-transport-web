import { describe, expect, it } from "vitest";
import { resolveInvoiceCreateTripCompletedAt } from "./resolveInvoiceCreateTripCompletedAt";

const ARRIVAL = "2026-11-17T18:00:00.000Z";
const SCHEDULED = "2026-11-15T08:00:00.000Z";

describe("resolveInvoiceCreateTripCompletedAt · H-4", () => {
  it("alta usa actualArrival", () => {
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "create",
        createActualArrival: ARRIVAL,
      }),
    ).toBe(ARRIVAL);
  });

  it("edición usa actualArrival del viaje ligado", () => {
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "edit",
        editActualArrival: ARRIVAL,
        createActualArrival: SCHEDULED,
      }),
    ).toBe(ARRIVAL);
  });

  it("edición no cae a scheduledDeparture: sin llegada omite el tramo", () => {
    // El caller no debe pasar scheduledDeparture; si solo hay salida programada,
    // el helper recibe null/undefined y omite el tramo.
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "edit",
        editActualArrival: null,
      }),
    ).toBeNull();
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "edit",
        editActualArrival: undefined,
      }),
    ).toBeNull();
  });

  it("alta sin llegada omite el tramo", () => {
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "create",
        createActualArrival: null,
      }),
    ).toBeNull();
  });
});
