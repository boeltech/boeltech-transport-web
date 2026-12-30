import { describe, expect, it } from "vitest";

import {
  canCollectPue,
  resolvePueCollectionTerm,
  resolvePuePaymentFormIssue,
} from "./pueCollectionTerm";

describe("pueCollectionTerm", () => {
  it("no afirma un plazo si la API no lo manda", () => {
    expect(
      resolvePueCollectionTerm({ pueCollection: { phase: "in_term" } }),
    ).toEqual({ deadline: null, fromOriginal: false, closed: false });
    expect(resolvePueCollectionTerm({ pueCollection: null }).closed).toBe(false);
  });

  it("con el mes cerrado conserva el límite de la factura original", () => {
    expect(
      resolvePueCollectionTerm({
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: "2026-12-31",
          deadlineFromOriginal: true,
        },
      }),
    ).toEqual({ deadline: "2026-12-31", fromOriginal: true, closed: true });
  });

  it("solo se cobra con saldo y sin cobros previos", () => {
    expect(canCollectPue({ balanceDue: 100, totalPaid: 0 })).toBe(true);
    expect(canCollectPue({ balanceDue: 0, totalPaid: 100 })).toBe(false);
    expect(canCollectPue({ balanceDue: 60, totalPaid: 40 })).toBe(false);
  });

  it("distingue «99» de una forma distinta", () => {
    expect(resolvePuePaymentFormIssue("99", "99")).toBe("undefined");
    expect(resolvePuePaymentFormIssue("03", "01")).toBe("mismatch");
    expect(resolvePuePaymentFormIssue("03", "03")).toBeNull();
    expect(resolvePuePaymentFormIssue("03", "")).toBeNull();
  });
});
