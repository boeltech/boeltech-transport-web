/**
 * F4 pedido facturación rediseño: capa B «Cómo le mandamos el correo» + EN10.
 */
import { describe, expect, it } from "vitest";
import { CLIENT_CONTACT_ROLE_LABELS } from "../../domain";
import { clientDetailCopy } from "./clientDetailCopy";

describe("clientDetailCopy product glossary (EN10)", () => {
  it("capa B: Sale solo / Lo confirmas tú; Correo del periodo", () => {
    const id = clientDetailCopy.identification;
    const dispatch = clientDetailCopy.invoiceDispatch;

    expect(dispatch.title).toBe("Cómo le mandamos el correo");
    expect(dispatch.description).toMatch(/frecuencia/i);
    expect(dispatch.description).toMatch(/sale solo|confirmas tú/i);
    expect(dispatch.description).toMatch(/comprobantes de pago/i);
    expect(dispatch.edit).toBe("Editar");

    expect(id.billingScheme).toBe("Frecuencia de envío");
    expect(id.billingSchemeNone).toBe("Sin frecuencia");
    expect(id.billingSchemeEmptyNote).toMatch(/correo del periodo/i);
    expect(id.billingSchemeCatalogHref).toBe("/settings/billing-schemes");
    expect(id.billingSchemeCatalogLink).toMatch(/Administrar/i);
    expect(id.nextCut).toBe("Próximo corte");
    expect(id.recipients).toBe("Destinatarios");

    expect(id.invoiceAutoDispatch).toBe("Facturas");
    expect(id.invoiceAutoDispatchOn).toBe("Sale solo");
    expect(id.invoiceAutoDispatchOff).toBe("Lo confirmas tú");
    expect(id.repAutoDispatch).toBe("Comprobantes de pago");
    expect(id.repAutoDispatchOn).toBe("Sale solo");
    expect(id.repAutoDispatchOff).toBe("Lo confirmas tú");

    const surfaceBlob = [
      dispatch.title,
      dispatch.description,
      id.billingScheme,
      id.invoiceAutoDispatchOn,
      id.invoiceAutoDispatchOff,
      id.repAutoDispatchOn,
      id.repAutoDispatchOff,
    ].join("\n");
    expect(surfaceBlob).not.toMatch(/\bcorrida\b/i);
    expect(surfaceBlob).not.toMatch(/billing_scheme/i);
    expect(surfaceBlob).not.toMatch(/invoice_auto_dispatch/i);
  });

  it("rol de contacto sin jerga Carta Porte en superficie (D5)", () => {
    expect(CLIENT_CONTACT_ROLE_LABELS.signsCartaPorte).toBe(
      "Firma documentos de viaje",
    );
  });
});
