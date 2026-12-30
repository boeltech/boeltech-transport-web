import { describe, expect, it } from "vitest";

import { settlementsCopy } from "./settlementsCopy";

describe("diálogo «¿Enviar a autorización?» (HS-77)", () => {
  const text = settlementsCopy.createPage.dialog.voboDescription;

  it("dice quién puede autorizar, o no lo afirma si no se sabe", () => {
    expect(text(true)).toMatch(/podrás hacerlo tú\. Quedará marcado como «Autoaprobado»\.$/);
    expect(text(false)).toMatch(/Debe autorizarlo otra persona\.$/);
    expect(text(null)).toMatch(/En autorización\.$/);
  });
});
