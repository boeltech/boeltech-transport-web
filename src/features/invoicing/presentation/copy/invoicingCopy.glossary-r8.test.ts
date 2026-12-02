import { describe, expect, it } from "vitest";
import { invoicingCopy } from "./invoicingCopy";
import { financeCopy } from "@features/finance/presentation/copy";

const SELLAR_RE = /sell(ar|ad[oa]s?)/i;

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
    return out;
  }
  if (typeof value === "function") {
    try {
      const sample = value(
        "x",
        "y",
        "z",
        1,
        2,
        3,
        true,
        false,
        null,
        undefined,
      );
      if (typeof sample === "string") out.push(sample);
    } catch {
      /* ignore arity */
    }
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
    return out;
  }
  if (value && typeof value === "object") {
    for (const child of Object.values(value as Record<string, unknown>)) {
      collectStrings(child, out);
    }
  }
  return out;
}

describe("R8 glossary — sin sellar/sellada/sellado", () => {
  it("invoicingCopy no contiene sellar/sellada/sellado", () => {
    const hits = collectStrings(invoicingCopy).filter((s) => SELLAR_RE.test(s));
    expect(hits).toEqual([]);
  });

  it("financeCopy no contiene sellar/sellada/sellado", () => {
    const hits = collectStrings(financeCopy).filter((s) => SELLAR_RE.test(s));
    expect(hits).toEqual([]);
  });
});
