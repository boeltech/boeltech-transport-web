import { describe, expect, it } from "vitest";
import type { StampingReadiness } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { buildStampingChecklistItems } from "./InvoiceCreateReadinessChecklist";

const copy = invoicingCopy.checklist;

function readiness(overrides: Partial<StampingReadiness> = {}): StampingReadiness {
  return {
    preparation: {
      identity: "ready",
      certificate: "ready",
      certificateDaysRemaining: 400,
      numbering: "ready",
      finkokEmitter: "n/a",
      pacPing: "ok",
    },
    stamps: {
      included: 420,
      used: 382,
      overage: 0,
      prepaidRemaining: 38,
      periodEnd: "2026-12-31",
      blocksStamping: false,
    },
    canStamp: true,
    blockReasons: [],
    ...overrides,
  };
}

describe("buildStampingChecklistItems (W6)", () => {
  it("sin datos no inventa filas", () => {
    expect(buildStampingChecklistItems(undefined)).toEqual([]);
  });

  it("Sello vigente y Timbres con bolsa", () => {
    const [cert, stamps] = buildStampingChecklistItems(readiness());
    expect(cert).toMatchObject({ key: "certificate", ok: true, warn: false });
    expect(stamps?.hint).toContain(copy.stampsRemaining(38, 420));
  });

  it("Sello por vencer avisa; vencido bloquea", () => {
    const base = readiness();
    const [expiring] = buildStampingChecklistItems({
      ...base,
      preparation: { ...base.preparation, certificate: "expiring", certificateDaysRemaining: 5 },
    });
    expect(expiring).toMatchObject({ ok: true, warn: true });
    const [expired] = buildStampingChecklistItems({
      ...base,
      preparation: { ...base.preparation, certificate: "expired" },
    });
    expect(expired).toMatchObject({ ok: false, hint: copy.certificateExpired });
  });

  it("5b: sello sin verificar avisa en ámbar sin bloquear", () => {
    const base = readiness();
    const [unverified] = buildStampingChecklistItems({
      ...base,
      preparation: {
        ...base.preparation,
        certificate: "unverified",
        certificateDaysRemaining: null,
      },
    });
    expect(unverified).toMatchObject({
      ok: true,
      warn: true,
      hint: copy.certificateUnverified,
    });
  });

  it("W18 (E13): «Quedan» = bolsa − usados (no el prepago); 0 usados → sin aviso", () => {
    const [, stamps] = buildStampingChecklistItems(
      readiness({
        stamps: {
          included: 210,
          used: 0,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
    );
    expect(stamps?.hint).toContain(copy.stampsRemaining(210, 210));
    expect(stamps).toMatchObject({ ok: true, warn: false });
  });

  it("W18: bolsa agotada (excedente) → «!» ámbar, no bloquea", () => {
    const [, stamps] = buildStampingChecklistItems(
      readiness({
        stamps: {
          included: 210,
          used: 212,
          overage: 2,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
    );
    expect(stamps?.hint).toContain(copy.stampsRemaining(0, 210));
    expect(stamps).toMatchObject({ ok: true, warn: true });
  });

  it("Timbres sin permiso de billing → pide a un administrador", () => {
    const [, stamps] = buildStampingChecklistItems(readiness({ stamps: null }));
    expect(stamps?.hint).toBe(copy.stampsNoAccess);
  });
});
