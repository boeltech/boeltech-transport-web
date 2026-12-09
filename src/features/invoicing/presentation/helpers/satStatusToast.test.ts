import { describe, expect, it } from "vitest";
import type { Invoice, SatStatusResult } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { satStatusToastDescription } from "./satStatusToast";

const copy = invoicingCopy.detail.expediente;

function result(overrides: Partial<SatStatusResult> = {}): SatStatusResult {
  return {
    invoice: {} as Invoice,
    satStatus: "Vigente",
    cancellable: true,
    cancellationStatus: null,
    rawCode: null,
    message: "S - Comprobante obtenido satisfactoriamente.",
    syncedToCancelled: false,
    ...overrides,
  };
}

describe("satStatusToastDescription", () => {
  it("cancelled → ya la marca cancelada", () => {
    expect(
      satStatusToastDescription(
        result({ outcome: "cancelled", syncedToCancelled: true }),
      ),
    ).toBe(copy.satSyncedCancelled);
  });

  it("pending_receiver por sub-estado", () => {
    expect(
      satStatusToastDescription(
        result({ outcome: "pending_receiver", satState: "in_process" }),
      ),
    ).toBe("El SAT la muestra en proceso: esperando al receptor.");
    expect(
      satStatusToastDescription(
        result({ outcome: "pending_receiver", satState: "unconfirmed" }),
      ),
    ).toBe("El SAT aún no refleja la solicitud.");
    expect(
      satStatusToastDescription(
        result({ outcome: "pending_receiver", satState: "rejected" }),
      ),
    ).toBe("El receptor rechazó la cancelación.");
  });

  it("no_change → sin cambios", () => {
    expect(
      satStatusToastDescription(result({ outcome: "no_change" })),
    ).toBe("Sin cambios ante el SAT.");
  });

  it("API previa (sin outcome) conserva el mensaje del SAT", () => {
    expect(satStatusToastDescription(result())).toBe(
      "S - Comprobante obtenido satisfactoriamente.",
    );
    expect(satStatusToastDescription(result({ message: "" }))).toBe(
      copy.satStillPending,
    );
  });
});
