import { describe, expect, it } from "vitest";

import type { Trip } from "@features/trips/domain";
import { buildTripChangeInvoiceCopy } from "./buildTripChangeInvoiceCopy";

function trip(overrides?: Partial<Trip>): Trip {
  return {
    id: "t1",
    status: "scheduled",
    costs: { baseRate: 12_500 },
    invoicing: {
      invoiceFolio: "F-9",
      invoiceStatus: "draft",
    },
    changePolicy: {
      invoice: {
        id: "inv-1",
        folio: "F-9",
        state: "draft",
        stampingState: null,
      },
      types: {},
    },
    stops: [{ id: "s1" }, { id: "s2" }],
    totalDistRec: 120,
    ...overrides,
  } as Trip;
}

describe("buildTripChangeInvoiceCopy", () => {
  it("borrador · ruta: frase de borrador y efectos de CP + flete", () => {
    const result = buildTripChangeInvoiceCopy({
      trip: trip(),
      kind: "route",
      preview: {
        outcome: "allowed",
        requiresReason: false,
        effects: [{ kind: "none" }],
      },
      previewFailed: false,
      stopCount: 2,
      totalDistKm: 120,
    });
    expect(result.phrase).toContain("borrador");
    expect(result.effects.some((line) => line.includes("Carta Porte"))).toBe(
      true,
    );
    expect(result.effects.some((line) => line.includes("flete"))).toBe(true);
  });

  it("timbrada: atención fiscal", () => {
    const result = buildTripChangeInvoiceCopy({
      trip: trip({
        changePolicy: {
          invoice: {
            id: "inv-1",
            folio: "F-9",
            state: "stamped",
            stampingState: null,
          },
          types: {},
        },
      }),
      kind: "fleet",
      preview: {
        outcome: "allowed",
        requiresReason: true,
        effects: [{ kind: "fiscal_attention" }],
      },
      previewFailed: false,
    });
    expect(result.phrase).toContain("timbrada");
    expect(result.effects[0]).toContain("Atención fiscal");
  });

  it("preview fallido: mensaje de red", () => {
    const result = buildTripChangeInvoiceCopy({
      trip: trip(),
      kind: "rate",
      preview: null,
      previewFailed: true,
    });
    expect(result.phrase).toContain("No pudimos calcular");
  });

  it("route_type + stamped: no dice Atención fiscal", () => {
    const result = buildTripChangeInvoiceCopy({
      trip: trip({
        changePolicy: {
          invoice: {
            id: "inv-1",
            folio: "F-9",
            state: "stamped",
            stampingState: null,
          },
          types: {},
        },
      }),
      kind: "route_type",
      preview: {
        outcome: "allowed",
        requiresReason: true,
        effects: [{ kind: "none" }],
      },
      previewFailed: false,
    });
    expect(result.phrase).not.toContain("Atención fiscal");
    expect(result.effects.join(" ")).not.toContain("Atención fiscal");
    expect(result.effects.join(" ")).not.toContain("Carta Porte");
  });
});
