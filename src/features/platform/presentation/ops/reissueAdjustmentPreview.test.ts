import { describe, expect, it } from "vitest";
import { canAdjustReissue, computeReissueAdjustment } from "./reissueAdjustmentPreview";

const CUT = { monthlyPriceCents: 319_000, modulesTotalCents: 0, overageTotalCents: 0, qFact: 10 };
const run = (billedMotrices: string, discountPercent: string, cut = CUT) =>
  computeReissueAdjustment(cut, { billedMotrices, discountPercent });

const EXCEEDS = "No puedes cobrar más motrices de las que contó el corte (10).";
const NOT_EXACT = "El cargo del corte no se divide exacto entre sus motrices. Usa solo el descuento.";
const NO_EFFECT =
  "El ajuste no cambia el cobro o lo deja en cero. Revisa las motrices y el descuento.";

describe("computeReissueAdjustment", () => {
  it("caso del piloto: 8 motrices y 15 %", () => {
    expect(run("8", "15")).toEqual({
      ok: true,
      billedMotrices: 8,
      discountPercent: 15,
      discountCents: 38_280,
      subtotalCents: 216_920,
      ivaCents: 34_707,
      totalCents: 251_627,
    });
  });

  it("solo motrices, solo descuento y 33.33 %", () => {
    expect(run("8", "")).toEqual({
      ok: true,
      billedMotrices: 8,
      discountCents: 0,
      subtotalCents: 255_200,
      ivaCents: 40_832,
      totalCents: 296_032,
    });
    expect(run("", "15")).toMatchObject({ discountCents: 47_850, subtotalCents: 271_150 });
    expect(run("", "33.33")).toMatchObject({ discountPercent: 33.33, discountCents: 106_323 });
    // Mismas motrices del corte, pero con descuento.
    expect(run("10", "15")).toMatchObject({ billedMotrices: 10, discountCents: 47_850 });
  });

  it("el descuento no toca módulos ni excedente", () => {
    const cut = { ...CUT, modulesTotalCents: 500_000, overageTotalCents: 6_000 };
    expect(run("8", "15", cut)).toMatchObject({
      discountCents: 38_280,
      subtotalCents: 216_920 + 506_000,
    });
  });

  it("sin usar los campos no hay ajuste", () => {
    expect(run("", "")).toBeNull();
  });

  it.each([
    ["11", "", "billedMotrices", EXCEEDS],
    ["10", "", "billedMotrices", NO_EFFECT],
    ["0", "", "billedMotrices", NO_EFFECT],
    ["8.5", "", "billedMotrices", "Escribe un número entero."],
    ["-8", "", "billedMotrices", "Escribe un número entero."],
    [" 8", "", "billedMotrices", "Escribe un número entero."],
    ["", "0", "discountPercent", NO_EFFECT],
    ["", "100", "discountPercent", NO_EFFECT],
    ["", "15,5", "discountPercent", "Escribe un número con punto y hasta 2 decimales."],
    ["", "15.555", "discountPercent", "Escribe un número con punto y hasta 2 decimales."],
  ])("rechaza motrices «%s» y descuento «%s»", (motrices, discount, field, message) => {
    expect(run(motrices, discount)).toEqual({ ok: false, field, message });
  });

  it("unitario no exacto: solo estorba si vienen motrices", () => {
    const cut = { ...CUT, monthlyPriceCents: 319_001 };
    expect(run("8", "15", cut)).toEqual({ ok: false, field: "billedMotrices", message: NOT_EXACT });
    expect(run("", "15", cut)).toMatchObject({ ok: true });
  });

  it("descuento que redondea a cero se rechaza", () => {
    expect(run("", "0.01", { ...CUT, monthlyPriceCents: 100 })).toMatchObject({
      ok: false,
      message: NO_EFFECT,
    });
  });
});

describe("canAdjustReissue", () => {
  const issuedAt = "2026-12-01T06:05:00.000Z";
  const row = (status: "draft" | "open" | "paid" | "void", over = {}) => ({
    periodKey: "2026-11",
    status,
    issuedAt: issuedAt as string | null,
    ...over,
  });

  it("solo con un cobro emitido y anulado del periodo, y ninguno activo", () => {
    expect(canAdjustReissue([row("void")], "2026-11")).toBe(true);
    expect(canAdjustReissue([row("void"), row("open", { periodKey: "2026-10" })], "2026-11")).toBe(true);
    expect(canAdjustReissue([], "2026-11")).toBe(false);
    expect(canAdjustReissue([row("void", { periodKey: "2026-10" })], "2026-11")).toBe(false);
    // Borrador anulado: nunca se emitió.
    expect(canAdjustReissue([row("void", { issuedAt: null })], "2026-11")).toBe(false);
    for (const active of ["draft", "open", "paid"] as const) {
      expect(canAdjustReissue([row("void"), row(active)], "2026-11")).toBe(false);
    }
  });
});
