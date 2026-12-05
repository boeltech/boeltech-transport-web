import { describe, expect, it } from "vitest";
import { mapDispatchDocumentItem } from "./mappers";

const base = {
  document_kind: "rep",
  id: "pay-1",
  client_id: "c-1",
  client_name: "Cliente",
  receiver_rfc: "AAA010101AAA",
  folio_label: "9f8e7d6c",
  amount: 1000,
  currency: "MXN",
  stamped_at: null,
  dispatch_sent_at: null,
  group_key: "c-1",
};

describe("mapDispatchDocumentItem rep_serie_folio (A4)", () => {
  it("mapea rep_serie_folio", () => {
    expect(
      mapDispatchDocumentItem({ ...base, rep_serie_folio: " REP-30 " })
        .repSerieFolio,
    ).toBe("REP-30");
  });

  it("null / ausente → null", () => {
    expect(
      mapDispatchDocumentItem({ ...base, rep_serie_folio: null }).repSerieFolio,
    ).toBeNull();
    expect(mapDispatchDocumentItem(base).repSerieFolio).toBeNull();
  });
});
