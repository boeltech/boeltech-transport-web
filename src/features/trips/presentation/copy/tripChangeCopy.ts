/**
 * Namespace: trips.copy.tripChange.*
 * Textos M2-3 — diálogo «Al confirmar», avisos de timbrado/colgado y bloqueos.
 */

import { tripChangeBlockedCopy } from "@features/trips/domain";

export const tripChangeCopy = {
  dialog: {
    title: {
      route: "¿Confirmar cambio de ruta?",
      fleet: "¿Confirmar cambio de unidad u operador?",
      schedule: "¿Confirmar cambio de horario?",
      rate: "¿Confirmar cambio de tarifa?",
      cargo: "¿Confirmar cambio de carga?",
      route_type: "¿Confirmar cambio de clase de ruta?",
    },
    changesHeading: "Cambios",
    invoiceEffectsHeading: "En la factura",
    cancel: "Cancelar",
    confirm: "Confirmar",
    confirming: "Guardando…",
    reasonLabel: "Motivo",
    reasonPlaceholder: "Describe por qué se hace este cambio",
    reasonTooShort: "El motivo debe tener al menos 5 caracteres.",
    previewFailed:
      "No pudimos calcular el efecto en la factura. Puedes confirmar: la validación se hace al guardar.",
    concurrentConflict:
      "Alguien más cambió este viaje. Revisa los datos y vuelve a guardar.",
    phrase: {
      draft:
        "El flete está en borrador: no hay factura timbrada y no se marca Atención fiscal.",
      stamped: (folio: string) => `${folio} ya está timbrada.`,
      unresponsive: (folio: string) =>
        `El PAC no ha respondido por ${folio}.`,
    },
    invoiceEffects: {
      draftRoute: (folio: string, stops: number, km: number | null) =>
        km != null
          ? `Al timbrar ${folio}, la Carta Porte sale con ${stops} paradas y ${km} km.`
          : `Al timbrar ${folio}, la Carta Porte sale con los datos nuevos.`,
      draftGeneric: (folio: string) =>
        `Al timbrar ${folio}, la Carta Porte sale con los datos nuevos.`,
      draftFreightUnchanged: (amount: string) =>
        `El borrador no cambia: flete ${amount}.`,
      draftRate: (folio: string, amount: string) =>
        `${folio} conserva ${amount}. Actualízalo en el borrador antes de timbrar.`,
      stamped:
        "El viaje quedará en Atención fiscal. La operación puede continuar; sustituye la factura después.",
      unresponsive:
        "El viaje quedará en Atención fiscal hasta saber si la factura se timbró.",
    },
  },
  stamping: {
    inProgress: tripChangeBlockedCopy.inProgress,
    retry: "Reintentar",
    unresponsiveConsult: (folio: string) =>
      `El PAC no ha respondido por la factura ${folio}. Consulta si ya se timbró para poder cambiar el viaje.`,
    consultPac: "Consultar en el PAC",
    unresponsiveAskBilling: (folio: string) =>
      `El PAC no ha respondido por la factura ${folio}. Pide a facturación que la consulte.`,
    viewInvoice: "Ver factura",
    unresponsiveOps: tripChangeBlockedCopy.unresponsiveOps,
  },
  blocked: {
    completedRoute: tripChangeBlockedCopy.completedRoute,
    completedSchedule: tripChangeBlockedCopy.completedRoute,
    cargoPickedUp:
      "Ya se recogió. Puedes corregir sus datos, pero no quitarla.",
    stopInOperation: "Bloqueada · en operación · Gestionar en Seguimiento",
    generic: tripChangeBlockedCopy.generic,
    forbidden: null,
  },
  control: {
    correctCargo: "Corregir carga",
    removeCargo: "Quitar",
  },
} as const;
