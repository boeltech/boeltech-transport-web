import { describe, expect, it } from "vitest";
import { mapDispatchDocumentItem, mapShippingClientSource } from "./mappers";

const base = {
  document_kind: "invoice",
  id: "inv-1",
  client_id: "c-1",
  client_name: "Cliente",
  receiver_rfc: "AAA010101AAA",
  folio_label: "A-1",
  amount: 1000,
  currency: "MXN",
  stamped_at: null,
  dispatch_sent_at: null,
  group_key: "c-1",
};

describe("mapDispatchDocumentItem cliente de envío (R1 = A)", () => {
  it("mapea shipping_client_source, trip_client_name y receiver_name", () => {
    const doc = mapDispatchDocumentItem({
      ...base,
      group_key: "fallback:c-1:LOB950913MSA",
      receiver_rfc: "LOB950913MSA",
      receiver_name: " LUCES & OBRAS ",
      shipping_client_source: "trip_fallback",
      trip_client_name: " INMOBILIARIA CVA ",
    });
    expect(doc.shippingClientSource).toBe("trip_fallback");
    expect(doc.tripClientName).toBe("INMOBILIARIA CVA");
    expect(doc.receiverName).toBe("LUCES & OBRAS");
    expect(doc.groupKey).toBe("fallback:c-1:LOB950913MSA");
  });

  it("respuesta previa sin campos nuevos → null", () => {
    const doc = mapDispatchDocumentItem(base);
    expect(doc.shippingClientSource).toBeNull();
    expect(doc.tripClientName).toBeNull();
    expect(doc.receiverName).toBeNull();
  });

  it("origen desconocido → null", () => {
    expect(mapShippingClientSource("split_leg")).toBe("split_leg");
    expect(mapShippingClientSource("receiver")).toBe("receiver");
    expect(mapShippingClientSource("otro")).toBeNull();
    expect(mapShippingClientSource(undefined)).toBeNull();
  });
});
