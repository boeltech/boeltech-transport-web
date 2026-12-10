/**
 * Copy — catálogo de ubicaciones (Clientes → Direcciones / Bodegas).
 * Tú; sentence-case. Sin textos fijos nuevos en los TSX del layout catalog.
 */

import type { AddressCatalogScope } from "../config/clientAddressPurpose";
import type { ClientAddressTypeValue } from "../validation/clientAddressSchema";

export const addressCatalogCopy = {
  sheet: {
    contextClient: (clientName: string) => `${clientName} · Direcciones`,
    contextTenant: "Configuración · Bodegas",
    createTitle: "Nueva dirección",
    editTitle: "Editar dirección",
    createTitleTenant: "Nueva ubicación",
    editTitleTenant: "Editar ubicación",
    createDescription:
      "Un solo paso: busca para prellenar o captura directo. Se guarda al confirmar.",
    editDescription:
      "Los cambios se guardan al confirmar. Lo que falta está marcado.",
    cancel: "Cancelar",
    saveCreate: "Guardar dirección",
    saveEdit: "Guardar cambios",
    saveCreateTenant: "Guardar ubicación",
    retry: "Reintentar",
    saving: "Guardando…",
    saveErrorTitle: "No se pudo guardar",
    saveErrorBody:
      "Revisa tu conexión e inténtalo de nuevo. Si el problema continúa, contacta a soporte.",
  },
  type: {
    legend: "Tipo",
    hints: {
      shipping: "Sale en paradas",
      pickup: "Sale en paradas",
      warehouse: "Sale en paradas",
      billing: "Domicilio fiscal",
      office: "No sale en viajes",
      other: "No sale en viajes",
    } satisfies Partial<Record<ClientAddressTypeValue, string>>,
    titles: {
      shipping: "Entrega",
      pickup: "Recolección",
      warehouse: "Bodega",
      billing: "Facturación",
      office: "Oficina",
      other: "Otra",
    } satisfies Partial<Record<ClientAddressTypeValue, string>>,
    tenantTitles: {
      warehouse: "Bodega o patio",
      other: "Otra ubicación",
    } as const,
    tenantHints: {
      warehouse: "Sale en paradas",
      other: "Sale en paradas",
    } as const,
  },
  fields: {
    locationName: "Nombre del lugar",
    locationNamePlaceholder: "Ej. Bodega Soriana Torreón",
    prefillLabel: "Buscar la dirección para prellenar",
    prefillPlaceholder: "calle número colonia…",
    prefillHint:
      "Opcional. Lo que trae el mapa llena el domicilio y el punto; revisa y completa.",
    domicilioTitle: "Domicilio",
    mapTitle: "Punto en el mapa",
    mapRequiredHint:
      "Obligatorio porque este lugar sale en las paradas de los viajes: con él se calculan los kilómetros.",
    mapOptionalHidden: "Este tipo no usa punto en el mapa.",
    coordinatesRequired:
      "Fija el punto en el mapa para guardar. Sin él no se calculan los kilómetros entre paradas.",
    /** Texto corto del FormValidationSummary cuando falta el pin. */
    coordinatesRequiredSummary: "Ubica el punto en el mapa",
  },
  chips: {
    cartaPorteReady: "Lista para Carta Porte",
    cartaPorteNotReady: "Faltan datos para Carta Porte",
    onMap: "En el mapa",
    adjustedByHand: "Ajustada a mano",
    approximate: "Punto aproximado",
    noPin: "Sin punto en el mapa",
    fromPostalCode: "Del CP",
  },
  optional: {
    groupLabel: "Opcional · se puede completar después",
    partyReceivesTitle: "Quién recibe aquí (Carta Porte)",
    partyDeliversOrReceivesTitle: "Quién entrega o recibe aquí (Carta Porte)",
    partyEmptySummary: "Se pide al timbrar. Puedes dejarlo para el viaje.",
    partyEmptySummaryTenant:
      "Opcional. Se pide al timbrar; puedes dejarlo para el viaje.",
    contactTitle: "Contacto y horario",
    contactEmptySummary: "Sin capturar",
    notesTitle: "Notas e instrucciones",
    notesEmptySummary: "Sin capturar",
    rfcLabel: "RFC en esta ubicación",
    nombreLabel: "Nombre",
    useClientData: "Usar datos del cliente",
  },
  duplicate: {
    title: "Parece que esta ubicación ya está registrada",
    body: "Revisa la registrada. Puedes seguir y guardar de todos modos.",
    openRegistered: "Abrir la registrada",
  },
  validation: {
    summaryTitle: "Revisa la dirección",
  },
} as const;

export function catalogTypeTitle(
  type: ClientAddressTypeValue,
  scope: AddressCatalogScope,
): string {
  if (scope === "tenant") {
    if (type === "warehouse") return addressCatalogCopy.type.tenantTitles.warehouse;
    if (type === "other") return addressCatalogCopy.type.tenantTitles.other;
  }
  return addressCatalogCopy.type.titles[type] ?? type;
}

export function catalogTypeHint(
  type: ClientAddressTypeValue,
  scope: AddressCatalogScope,
): string {
  if (scope === "tenant") {
    if (type === "warehouse") return addressCatalogCopy.type.tenantHints.warehouse;
    if (type === "other") return addressCatalogCopy.type.tenantHints.other;
  }
  return addressCatalogCopy.type.hints[type] ?? "";
}
