import { describe, expect, it } from "vitest";
import {
  clabeToCopy,
  formatClabeDisplay,
  oldestOpenCharge,
  receiptMailto,
  resolveTransferConcept,
  transferAmountToCopy,
  transferConceptFromAccountName,
  transferConceptFromFolio,
} from "./bankTransfer";

/** Única CLABE permitida en pruebas. */
const FIXTURE_CLABE = "000123000456789014";

describe("bankTransfer", () => {
  it("elige el cargo de menor periodKey y, en empate, el de menor issuedAt", () => {
    const oldest = oldestOpenCharge([
      {
        periodKey: "2026-12",
        issuedAt: "2026-12-01T00:00:00.000Z",
        folio: "TLXC-2612-0002",
      },
      {
        periodKey: "2026-11",
        issuedAt: "2026-12-02T00:00:00.000Z",
        folio: "TLXC-2611-0012",
      },
      {
        periodKey: "2026-11",
        issuedAt: "2026-11-01T00:00:00.000Z",
        folio: "TLXC-2611-0001",
      },
    ]);
    expect(oldest?.folio).toBe("TLXC-2611-0001");
  });

  it("arma el concepto sin guiones para TLXC, TLX y SAAS", () => {
    expect(transferConceptFromFolio("TLXC-2611-0012")).toBe("TLXC26110012");
    expect(transferConceptFromFolio("TLX-2611-0012")).toBe("TLX26110012");
    expect(transferConceptFromFolio("SAAS-2611-0001")).toBe("SAAS26110001");
  });

  it("sin folio usa el nombre de la cuenta, sin acentos ni signos, máximo 40", () => {
    expect(
      transferConceptFromAccountName("Transportes del Bajío, S.A. de C.V."),
    ).toBe("Transportes del Bajio SA de CV");
    expect(transferConceptFromAccountName("A".repeat(50))).toHaveLength(40);
    expect(
      resolveTransferConcept(
        [{ periodKey: "2026-11", issuedAt: null, folio: null }],
        "Cuenta Ñandú",
      ),
    ).toBe("Cuenta Nandu");
  });

  it("copia el monto sin signo ni comas y muestra la CLABE en grupos", () => {
    expect(transferAmountToCopy(259028)).toBe("2590.28");
    expect(formatClabeDisplay(FIXTURE_CLABE)).toBe("000 123 00045678901 4");
    expect(clabeToCopy(FIXTURE_CLABE)).toBe(FIXTURE_CLABE);
    expect(clabeToCopy(FIXTURE_CLABE)).toHaveLength(18);
  });

  it("el correo de comprobante lleva el folio y no datos bancarios", () => {
    const href = receiptMailto("billing@boeltech.com", "TLXC-2611-0012");
    expect(href).toBe(
      "mailto:billing@boeltech.com?subject=TLXC-2611-0012",
    );
    expect(href).not.toContain(FIXTURE_CLABE);
  });
});
