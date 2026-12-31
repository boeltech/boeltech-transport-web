import { expect, it } from "vitest";
import { platformCopy } from "./platformCopy";

// Ninguna otra prueba copia su texto.
it("textos de la factura detenida, tal como se aprobaron", () => {
  expect(platformCopy.ar.heldCfdi).toEqual({
    otherInvoiceStep:
      "¿Ya hay otra factura vigente y correcta de este cobro? No timbres esta: usa «Cerrar sin timbrar» con el folio fiscal de la otra.",
    readOnly:
      "Puedes reunir el acuse y la búsqueda en el SAT. Liberar o cerrar lo hace el propietario de la plataforma.",
    releaseHint:
      "Elige según lo que viste en el SAT.",
    substitutedReason:
      "No se puede liberar: el acuse dice que otra factura sustituye a la anterior. Búscala con ese folio. Si es de este cobro y está bien, usa «Cerrar sin timbrar». Si no, consulta a tu contador.",
    otherActive:
      "No se puede liberar: quedarían dos facturas del mismo cobro. Si la otra está bien, usa «Cerrar sin timbrar». Si tiene un error, consulta a tu contador.",
    rfcChanged:
      "El RFC de la cuenta no es el de la factura anterior, así que esta no se puede liberar. Si el de la cuenta está mal, corrígelo primero. Si el correcto es el nuevo, tu contador hace la factura a mano, con relación 04 a la anterior, y después usas «Cerrar sin timbrar».",
  });
});
