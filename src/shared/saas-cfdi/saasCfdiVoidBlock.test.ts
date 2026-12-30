import { describe, expect, it } from "vitest";
import { mapSaasCfdiArAddon } from "./types";

const raw = {
  status_view: "invoiced_credit",
  series: "TLX",
  folio: 987,
  uuid: "u",
  payment_method_sat: "PPD",
  note: null,
};

describe("void_block", () => {
  it("distingue nada lo impide, no se sabe y un motivo", () => {
    expect(mapSaasCfdiArAddon({ ...raw, void_block: null })?.voidBlock).toBeNull();
    expect(mapSaasCfdiArAddon(raw)?.voidBlock).toBeUndefined();
    expect(mapSaasCfdiArAddon({ ...raw, void_block: "algo_nuevo" })?.voidBlock).toBeUndefined();
    expect(
      mapSaasCfdiArAddon({ ...raw, void_block: "substitute_original_cancelled" })?.voidBlock,
    ).toBe("substitute_original_cancelled");
  });
});
