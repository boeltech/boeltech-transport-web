/** Textos del panel «¿Qué quieres hacer?» (pedido 2026-12-26 · láminas QH1 a QH5). */

import { tripChangeBlockedCopy } from "@features/trips/domain";

const ASK_OPERATION = "Pídelo a un Administrador, Gerente o Despachador.";

export const tripQuickActionsCopy = {
  title: "¿Qué quieres hacer?",
  group: {
    available: "Puedes hacerlo ahora",
    missing: "Falta algo",
    otherRole: "Lo hace otra persona",
    notApplicableForNow: "No aplica por ahora",
    notApplicable: "No aplica a este viaje",
  },
  missingPrefix: "Falta:",
  doneSr: "Listo:",
  loading: "Cargando las opciones de este viaje.",
  loadError: "No se pudieron cargar las opciones de este viaje",
  retry: "Reintentar",
  viewGuide: "Ver la guía",
  viewGuideAria: (title: string) => `Ver la guía: ${title}`,
  actionAria: (cta: string, title: string) => `${cta}: ${title}`,

  adjust: {
    title: "Ajustar el viaje",
    before: "Ruta, horarios, cargas y tarifa.",
    beforeNoRate: "Ruta, horarios y cargas.",
    onRoute: "Paradas pendientes, cargas nuevas y tarifa.",
    onRouteNoRate: "Paradas pendientes y cargas nuevas.",
    onlyRate: "Solo la tarifa.",
    beforeStamp:
      "Carga en Cargas y flete en Facturación, antes de timbrar.",
    beforeStampSplit: "Solo la carga, antes de timbrar.",
    lateExpenses: (until: string | null) =>
      until ? `Solo gastos tardíos, hasta el ${until}.` : "Solo gastos tardíos.",
    windowClosed: "El viaje se completó y ya cerró el plazo para gastos tardíos.",
    cancelled: "El viaje está cancelado.",
    locked: "Este viaje ya no admite cambios.",
    askOperation: ASK_OPERATION,
    askExpenses: "Pídelo a un Administrador, Gerente o Contador.",
    cta: "Ajustar",
    ctaCosts: "Ir a Costos",
  },

  supportStaff: {
    title: "Agregar personal de apoyo",
    description: "Segundo conductor o ayudante.",
    closed: "Se puede hasta que el viaje está En ruta.",
    askOperation: ASK_OPERATION,
    cta: "Agregar",
  },

  falseTrip: {
    title: "Cobrar un viaje en falso",
    description: "El cliente canceló y la unidad ya se movió.",
    thenBilling:
      "Tú lo declaras. Después, facturación cancela la factura de flete y emite la del viaje en falso.",
    alreadyDeclared: "Este viaje ya se declaró en falso.",
    beforeRoute: "Se puede cuando el viaje está En ruta y ya llegó a una parada.",
    completed: "El viaje ya se completó.",
    cancelled: "El viaje está cancelado.",
    sinFactura: "Este viaje es «Sin factura».",
    delivered: "Ya se entregó una carga de este viaje.",
    returned:
      "Hay una carga devuelta. El viaje se cierra normal y se cobra el flete.",
    unavailable: "Este viaje no se puede declarar en falso.",
    askOperation: ASK_OPERATION,
    reqOnRoute: "Viaje En ruta y «Con factura»",
    reqNoDelivered: "Sin cargas entregadas",
    reqNoSplit: "cancelar el reparto del flete",
    reqArrivalDone: "Llegada registrada en una parada",
    reqArrival: "registrar la llegada a una parada",
    cta: "Declarar viaje en falso",
    ctaArrival: "Registrar llegada",
    ctaSplit: "Ver reparto",
  },

  split: {
    title: "Repartir el flete entre clientes",
    description: "Al menos dos, que sumen 100 %.",
    draft: "Tienes un reparto en borrador.",
    active: "El flete ya está repartido.",
    invoiced: "El flete ya se facturó a un solo cliente.",
    draftInvoice: "El flete ya tiene una factura en borrador a un solo cliente.",
    falseTrip: "Un viaje en falso no se reparte.",
    cancelled: "El viaje está cancelado.",
    sinFactura: "Este viaje es «Sin factura».",
    askOperation: ASK_OPERATION,
    cta: "Repartir flete",
    ctaContinue: "Continuar reparto",
    ctaView: "Ver reparto",
  },

  invoice: {
    title: "Facturar el viaje",
    description: "Ruta y cargas listas.",
    falseTripReady: "Factura del viaje en falso, sin Carta Porte.",
    splitReady: "Una factura por cada cliente del reparto.",
    draft: "Ya hay una factura en borrador. Revísala y tímbrala.",
    stamping: "La factura se está timbrando.",
    invoiced: (folio: string | null) =>
      folio
        ? `El flete ya está facturado en ${folio}.`
        : "El flete ya está facturado.",
    falseTripInvoiced: "El viaje en falso ya está facturado.",
    splitInvoiced: "Todas las partes del flete ya tienen factura.",
    cancelled: "Los viajes cancelados no se facturan.",
    sinFactura: "Este viaje es «Sin factura».",
    unavailable: "Este viaje no se puede facturar por ahora.",
    askBilling: "Pídelo a un Administrador, Gerente o Contador.",
    /** Viaje en falso con la factura de flete todavía vigente. */
    askManagerCancel: "Pídelo a un Administrador o Gerente.",
    reqCancelFreight: (folio: string | null) =>
      folio
        ? `cancelar la factura de flete ${folio}`
        : "cancelar la factura de flete",
    reqFreightCancelling:
      "esperar a que la factura de flete quede cancelada ante el SAT",
    ctaOpenFreight: "Abrir factura",
    reqCompleted: "completar el viaje",
    cta: "Facturar",
    ctaDraft: "Abrir borrador",
    ctaTracking: "Ir a Seguimiento",
  },

  preInvoice: {
    reqReserve: "confirmar la reserva en «Siguiente paso»",
    /** En Reserva solo se revisan las paradas; la Carta Porte, al programar. */
    reqRouteDraftDone: "Ruta con paradas",
    reqRouteDraft: "completar las paradas de la ruta",
    reqRouteDone: "Ruta con datos de Carta Porte",
    reqRoute: "completar la ruta con datos de Carta Porte",
    reqCargoDone: "Al menos una carga",
    reqCargo: "al menos una carga",
    /** Se agregan al motivo cuando el usuario no puede resolverlo. */
    routeClosed: `${tripChangeBlockedCopy.completedRoute} Escribe a soporte.`,
    askOperation: ASK_OPERATION,
    askCargoCompleted: "Pídelo a un Administrador, Gerente o Contador.",
    ctaRoute: "Ir a Ruta",
    ctaCargo: "Ir a Cargas",
  },

  correctInvoice: {
    title: "Corregir la factura",
    description: "Se emite una nueva y se cancela la anterior.",
    checking: "Ábrela para ver cómo corregirla.",
    none: "Este viaje todavía no tiene factura.",
    sinFactura: "Este viaje es «Sin factura».",
    draft: "Está en borrador: cámbiala antes de timbrarla.",
    stamping: "La factura se está timbrando.",
    cancelling: "La cancelación de la factura está en proceso.",
    split: "Cada cliente del reparto tiene su factura.",
    replacementOpen: "Ya tiene una factura que la sustituye. Revisa qué falta.",
    cancelInstead: "En este caso la factura se cancela, no se sustituye.",
    blocked: "Por ahora no se puede sustituir. Ábrela para ver el motivo.",
    askManager: "Pídelo a un Administrador o Gerente.",
    askBilling: "Pídelo a un Administrador, Gerente o Contador.",
    reqRoleDone: "Eres Administrador o Gerente",
    reqNoPayments: (amount: string) =>
      `que la factura no tenga cobros. Tiene ${amount} aplicados`,
    cta: "Abrir factura",
    ctaDraft: "Abrir borrador",
    ctaBilling: "Ir a Facturación",
    ctaPayments: "Ver pagos",
  },
} as const;
