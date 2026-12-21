import { describe, expect, it } from "vitest";

import { wizardCopy } from "../../../../copy";
import {
  contactFoldSummary,
  counterpartyFoldSummary,
  counterpartyMissingAtStamp,
  notesFoldSummary,
} from "./stopFormFlatSummaries";

const empty = wizardCopy.route.stopForm.flat.summaryEmpty;

describe("stopFormFlatSummaries", () => {
  it("resume vacío como Sin capturar", () => {
    expect(counterpartyFoldSummary({})).toBe(empty);
    expect(contactFoldSummary({})).toBe(empty);
    expect(notesFoldSummary("  ")).toBe(empty);
  });

  it("junta nombre, RFC, contacto y llegada en una línea", () => {
    expect(
      counterpartyFoldSummary({
        name: "Destino SA",
        rfc: "EKU9003173C9",
      }),
    ).toBe("Destino SA · EKU9003173C9");
    expect(
      contactFoldSummary({
        contactName: "Marta Ruiz",
        contactPhone: "871 555 0142",
      }),
    ).toBe("Marta Ruiz · 871 555 0142");
    expect(notesFoldSummary("Dejar en rampa 3")).toBe("Dejar en rampa 3");
  });

  it("marca Falta al timbrar si falta RFC o razón social", () => {
    expect(
      counterpartyMissingAtStamp({ rfc: "", name: "Destino SA" }),
    ).toBe(true);
    expect(
      counterpartyMissingAtStamp({
        rfc: "EKU9003173C9",
        name: "Destino SA",
      }),
    ).toBe(false);
    expect(
      counterpartyMissingAtStamp({
        rfc: "EKU9003173C9",
        name: "Entrega SA",
        deliveryRfc: "",
        deliveryName: "Recibe SA",
        waypointPickup: true,
        waypointDelivery: true,
      }),
    ).toBe(true);
  });
});
