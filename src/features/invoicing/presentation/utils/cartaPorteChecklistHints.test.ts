import { describe, expect, it } from "vitest";
import type { CartaPorteReadiness } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import {
  formatCartaPortePendingHint,
  formatCartaPorteReadyHint,
} from "./cartaPorteChecklistHints";

const copy = invoicingCopy.checklist;

function readiness(
  overrides: Partial<CartaPorteReadiness> = {},
): CartaPorteReadiness {
  return {
    applies: true,
    ready: true,
    summary: {
      stopsTotal: 2,
      stopsReady: 2,
      cargosTotal: 3,
      cargosReady: 3,
    },
    issues: [],
    ...overrides,
  };
}

describe("cartaPorteChecklistHints (A1-F1)", () => {
  it("resumen listo usa totales de paradas y cargas", () => {
    expect(formatCartaPorteReadyHint(readiness())).toBe(
      copy.cartaPorteSummary(2, 3),
    );
  });

  it("pendiente nombra el primer issue y +N más", () => {
    const hint = formatCartaPortePendingHint(
      readiness({
        ready: false,
        issues: [
          {
            code: "STOP_POSTAL_CODE_INVALID",
            message: "El CP del destino no está en el catálogo del SAT",
            target: {
              kind: "stop",
              id: "stop-2",
              label: "Parada 2 · Bodega Saltillo Norte",
            },
          },
          {
            code: "CARGO_SAT_KEY_MISSING",
            message: "Falta clave SAT",
            target: { kind: "cargo", id: "c-1", label: "Carga 1" },
          },
        ],
      }),
    );
    expect(hint).toContain("Parada 2 · Bodega Saltillo Norte");
    expect(hint).toContain("El CP del destino no está en el catálogo del SAT");
    expect(hint).toContain(copy.cartaPorteMore(1));
  });
});
