import { describe, expect, it } from "vitest";
import {
  formatSaasCfdiSeriesFolio,
  saasCfdiColumnCell,
  saasCfdiStatusLabel,
  saasCfdiStatusNote,
  saasCfdiStatusTone,
} from "./saasCfdiStatusCopy";
import type { SaasCfdiArAddon } from "./types";

const base = (over: Partial<SaasCfdiArAddon> = {}): SaasCfdiArAddon => ({
  statusView: "credit_open",
  series: "TLX",
  folio: 987,
  uuid: "uuid-1",
  paymentMethodSat: "PPD",
  note: null,
  ...over,
});

describe("saasCfdiStatusCopy FS8", () => {
  it("maps status_view to plain labels (console and tenant)", () => {
    expect(saasCfdiStatusLabel("waiting_receiver")).toBe("Esperando datos");
    expect(saasCfdiStatusLabel("invoiced_cash", "tenant")).toBe("Facturado · contado");
    expect(saasCfdiStatusLabel("credit_open")).toBe("Factura a crédito");
    expect(saasCfdiStatusLabel("invoiced_credit")).toBe("Facturado · a crédito");
    expect(saasCfdiStatusLabel("no_invoice")).toBe("Sin factura");
  });

  it("builds console note with series/folio and missing field", () => {
    expect(saasCfdiStatusNote(base({ statusView: "credit_open", note: { code: "x", since: "2026-10-02T12:00:00.000Z" } }))).toMatch(
      /TLX 987 · emitida/,
    );
    expect(
      saasCfdiStatusNote(
        base({
          statusView: "waiting_receiver",
          series: null,
          folio: null,
          note: { code: "tax_regime", since: "2026-11-02T12:00:00.000Z" },
        }),
      ),
    ).toMatch(/falta régimen fiscal · desde/);
  });

  it("keeps tenant in_review note free of SAT keys", () => {
    const note = saasCfdiStatusNote(
      base({
        statusView: "in_review",
        note: { code: "validation", since: "2026-11-02T12:00:00.000Z" },
      }),
      "tenant",
    );
    expect(note).not.toMatch(/SAT|RFC|PAC_CODE/i);
    expect(note).toMatch(/revisamos/i);
  });

  it("formats series folio and tones", () => {
    expect(formatSaasCfdiSeriesFolio("TLX", 12)).toBe("TLX 12");
    expect(formatSaasCfdiSeriesFolio(null, 1)).toBeNull();
    expect(saasCfdiStatusTone("in_review")).toBe("danger");
    expect(saasCfdiStatusTone("invoiced_cash")).toBe("ok");
    expect(saasCfdiColumnCell(null).label).toBe("Sin factura");
  });
});
