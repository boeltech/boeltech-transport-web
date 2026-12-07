/**
 * P10 — alta de cliente precargada desde «Agregar como cliente» de Envíos
 * (pedido envios-titulos-y-avisos-receptor). Copy exacto de PRD.
 */
export const clientCreateFromInvoiceCopy = {
  prefillTitle: "Datos tomados de la factura",
  prefillBody: (folio: string) =>
    `Tomamos RFC, razón social, régimen fiscal y código postal del receptor de la factura ${folio}. Revísalos y agrega un correo de facturación: sin él, sus facturas se quedan sin destinatarios.`,
  prefillLoadError:
    "No pudimos leer los datos de la factura. Captura el cliente a mano.",
} as const;
