import { describe, expect, it } from "vitest";

import { mapApiTripListItem } from "./mappers";

type ApiItem = Parameters<typeof mapApiTripListItem>[0];

const completed = {
  id: "t1",
  trip_code: "TRP-1",
  status: "completed",
  scheduled_departure: "2027-01-04T18:00:00.000Z",
  created_at: "2027-01-04T18:00:00.000Z",
} as unknown as ApiItem;

describe("viaje sin bloque de facturación (HS-74)", () => {
  it("no queda listo para facturar", () => {
    const { invoicing } = mapApiTripListItem(completed);
    expect(invoicing.canGenerateInvoice).toBe(false);
    expect(invoicing.canGenerateAccessoryInvoice).toBe(false);
    expect(invoicing.invoiceId).toBeNull();
  });

  it("con el bloque, un API anterior sin el permiso conserva la regla", () => {
    const item = { ...completed, invoicing: {} } as unknown as ApiItem;
    expect(mapApiTripListItem(item).invoicing.canGenerateInvoice).toBe(true);
  });
});
