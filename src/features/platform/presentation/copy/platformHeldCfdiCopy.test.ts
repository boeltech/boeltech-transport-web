import { expect, it } from "vitest";
import { platformCopy } from "./platformCopy";

// Los seis cambian juntos cuando «Cerrar sin timbrar» cubra este caso. Ninguna otra prueba copia su texto.
it("textos temporales de la factura detenida, tal como se aprobaron", () => {
  expect(platformCopy.ar.heldCfdi).toEqual({
    otherInvoiceStep:
      "¿Ya hay otra factura vigente y correcta de este cobro? No timbres esta: déjala detenida, guarda el folio fiscal de la otra y atiende el cobro a mano con tu contador. Si la otra es a crédito, cada pago lleva un complemento hecho a mano, a más tardar el día 5 del mes siguiente al pago. La consola no te avisará.",
    readOnly:
      "Puedes reunir el acuse y la búsqueda en el SAT. Liberar lo hace el propietario de la plataforma.",
    releaseHint: "Libérala solo si se cumple el paso 2.",
    substitutedReason:
      "No se puede liberar: el acuse dice que otra factura sustituye a la anterior. Búscala con ese folio. Esta sigue detenida: atiende el cobro a mano con tu contador.",
    otherActive:
      "No se puede liberar: quedarían dos facturas del mismo cobro. Esta sigue detenida: atiende el cobro a mano con tu contador.",
    rfcChanged:
      "El RFC de la cuenta no es el de la factura anterior, así que esta no se puede liberar. Si el de la cuenta está mal, corrígelo primero. Si el correcto es el nuevo, tu contador hace la factura a mano, con relación 04 a la anterior, y esta sigue detenida. Si esa factura es a crédito, cada pago lleva un complemento hecho a mano, a más tardar el día 5 del mes siguiente al pago. La consola no te avisará.",
  });
});
