import { describe, expect, it } from "vitest";
import {
  formatOperatorSettlementMeta,
  formatSettlementFolioRange,
} from "./formatSettlementFolioRange";

describe("formatSettlementFolioRange", () => {
  it("un folio completo", () => {
    expect(formatSettlementFolioRange(["PAG-0611"])).toBe("PAG-0611");
  });

  it("rango consecutivo ≥3 → «a»", () => {
    expect(
      formatSettlementFolioRange(["PAG-0601", "PAG-0602", "PAG-0603"]),
    ).toBe("PAG-0601 a 0603");
  });

  it("dos o no consecutivos → lista", () => {
    expect(formatSettlementFolioRange(["PAG-0604", "PAG-0605"])).toBe(
      "PAG-0604, 0605",
    );
    expect(formatSettlementFolioRange(["PAG-0601", "PAG-0603"])).toBe(
      "PAG-0601, 0603",
    );
  });
});

describe("formatOperatorSettlementMeta", () => {
  const weeksLabel = (n: number) => (n === 1 ? "1 semana" : `${n} semanas`);

  it("multi-semana con folios", () => {
    expect(
      formatOperatorSettlementMeta({
        weekCount: 3,
        settlementNumbers: ["PAG-0601", "PAG-0602", "PAG-0603"],
        weeksLabel,
      }),
    ).toBe("3 semanas · PAG-0601 a 0603");
  });

  it("una semana → solo folio", () => {
    expect(
      formatOperatorSettlementMeta({
        weekCount: 1,
        settlementNumbers: ["PAG-0611"],
        weeksLabel,
      }),
    ).toBe("PAG-0611");
  });
});
