import { describe, expect, it } from "vitest";
import { mapDispatchDocumentItem, mapDispatchLastDispatch } from "./mappers";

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
  dispatch_sent_at: "2026-11-12T18:00:00.000Z",
  group_key: "c-1",
};

describe("mapDispatchDocumentItem last_dispatch (A1-F4)", () => {
  it("maps last_dispatch snake → camel", () => {
    const doc = mapDispatchDocumentItem({
      ...base,
      last_dispatch: {
        recipients: ["CXP@Demo.MX", "cxp@demo.mx"],
        failed_recipients: ["tesoreria@demo.mx"],
        origin: "period_run",
        actor_name: " Rosa ",
        result: "partial",
        error_message: null,
      },
    });
    expect(doc.lastDispatch).toEqual({
      recipients: ["cxp@demo.mx"],
      failedRecipients: ["tesoreria@demo.mx"],
      origin: "period_run",
      actorName: "Rosa",
      result: "partial",
      errorMessage: null,
    });
  });

  it("absent / null → null", () => {
    expect(mapDispatchDocumentItem(base).lastDispatch).toBeNull();
    expect(
      mapDispatchDocumentItem({ ...base, last_dispatch: null }).lastDispatch,
    ).toBeNull();
    expect(mapDispatchLastDispatch(undefined)).toBeNull();
  });
});
