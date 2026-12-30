import { describe, expect, it } from "vitest";

import { collectionDetailCopy } from "./collectionDetailCopy";

describe("plazo SAT del comprobante (HS-78)", () => {
  it.each([
    [3, "Plazo SAT · 5 ene 2027 · en plazo"],
    [2, "Plazo SAT · 5 ene 2027 · vence en 2 días"],
    [1, "Plazo SAT · 5 ene 2027 · vence mañana"],
    [0, "Plazo SAT · 5 ene 2027 · vence hoy"],
    [-1, "Plazo SAT · 5 ene 2027 · vencido hace 1 día"],
    [-4, "Plazo SAT · 5 ene 2027 · vencido hace 4 días"],
    [null, "Plazo SAT · 5 ene 2027"],
  ])("faltan %s días", (daysLeft, text) => {
    expect(collectionDetailCopy.comprobante.fiscalDeadline("5 ene 2027", daysLeft)).toBe(text);
  });
});
