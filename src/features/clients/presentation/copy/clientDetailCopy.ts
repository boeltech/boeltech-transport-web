/**
 * Copy — detalle de cliente (/clients/:id)
 *
 * Léxico operativo: identificación de negocio, crédito, contactos, direcciones y viajes.
 */

/** Cohorte operativa: excluye Reserva y Cancelado (alineado en stats e histórico). */
const operationalCohortHint =
  "Excluye viajes con estado Reserva y Cancelado" as const;

const operatingRevenue = {
  label: "Ingresos",
  singular: "Ingreso",
  summaryTooltip: `Ingreso por viaje facturado o tarifa acordada · ${operationalCohortHint} · Sin costos ni margen`,
  historyDescription:
    "Ingreso por viaje (factura emitida o tarifa base). Sin costos ni margen.",
  perTripHint:
    "Factura emitida cuando existe; si no, tarifa base del viaje.",
} as const;

export const clientDetailCopy = {
  operatingRevenue,
  title: {
    fallback: "Cliente",
  },
  state: {
    notFoundTitle: "Cliente no encontrado",
    notFoundDescription: "El cliente que buscas no existe o fue eliminado.",
    backToList: "Volver a clientes",
  },
  tabs: {
    client: "Datos",
    contacts: "Contactos",
    addresses: "Direcciones",
    trips: "Viajes",
  },
  header: {
    copyRfcAria: "Copiar RFC",
    rfcCopied: "RFC copiado",
    copyFailed: "No se pudo copiar",
  },
  alerts: {
    missingBillingCp: {
      title: "Falta código postal para facturar",
      text: "Agrega un domicilio para facturar con código postal. Se usa al emitir facturas, no como parada de viaje.",
      goToAddresses: "Ir a Direcciones",
    },
    noTripPlaces: {
      title: "No hay lugares para viajes",
      text: "Captura bodegas, puntos de entrega o recolección para reutilizarlos al armar la ruta.",
      goToAddresses: "Ir a Direcciones",
    },
    rfcSuspicious: {
      title: "RFC incompleto o inválido",
      text: "Revisa el RFC: empresa 12 caracteres · persona 13.",
    },
    creditNoLimit: {
      title: "Crédito sin límite definido",
      text: "El cliente está en crédito sin límite registrado. Define un monto para control de exposición.",
    },
  },
  identification: {
    title: "Identificación",
    description: "Nombre legal, RFC y datos para facturar.",
    legalName: "Razón social",
    tradeName: "Nombre comercial",
    billingProfile: "Perfil de facturación",
    sinFacturaExceptions: "Excepciones Sin factura",
    formatSinFacturaExceptions: (count: {
      total: number;
      approved: number;
      inProgress: number;
    }) =>
      `${count.total} en total · ${count.approved} aprobadas · ${count.inProgress} en curso`,
    taxId: "RFC",
    taxRegime: "Régimen",
    billingEmail: "Correo de facturación",
    /** Glosario PRD EN8–EN10: Frecuencia de envío. */
    billingScheme: "Frecuencia de envío",
    billingSchemeNone: "Sin frecuencia",
    billingSchemeEmptyNote:
      "No entra al correo del periodo. Cuando le asignes una frecuencia, aparece en Envíos → Correo del periodo.",
    billingSchemePlaceholder: "Seleccionar frecuencia",
    billingSchemeHint:
      "Opcional. Con frecuencia, el cliente entra al correo del periodo; sin ella, no.",
    billingSchemeCatalogLink: "Administrar",
    billingSchemeCatalogHref: "/settings/billing-schemes",
    nextCut: "Próximo corte",
    nextCutEmpty: "—",
    recipients: "Destinatarios",
    recipientsEmpty: "Sin destinatarios",
    /** EN10 — Sale solo / Lo confirmas tú. */
    invoiceAutoDispatch: "Facturas",
    invoiceAutoDispatchOn: "Sale solo",
    invoiceAutoDispatchOff: "Lo confirmas tú",
    invoiceAutoDispatchHint:
      "Si está activo y hay frecuencia, el sistema manda las facturas del periodo sin que confirmes. No enciende el de comprobantes de pago.",
    invoiceAutoDispatchNoSchemeTitle: "Sin frecuencia de envío",
    invoiceAutoDispatchNoSchemeText:
      "Sin frecuencia, Sale solo no tiene efecto: el cliente no entra al correo del periodo.",
    repAutoDispatch: "Comprobantes de pago",
    repAutoDispatchOn: "Sale solo",
    repAutoDispatchOff: "Lo confirmas tú",
    repAutoDispatchHint:
      "Independiente del de facturas. Si está activo y hay frecuencia, el correo del periodo puede incluir comprobantes de pago timbrados sin confirmación.",
    repAutoDispatchNoSchemeTitle: "Sin frecuencia de envío",
    repAutoDispatchNoSchemeText:
      "Sin frecuencia, Sale solo no tiene efecto: el cliente no entra al correo del periodo. En un correo del periodo armado a mano sí puedes incluir comprobantes de pago elegibles.",
  },
  /** EN10 — ritmo del cliente (una frecuencia + Sale solo / Lo confirmas tú). */
  invoiceDispatch: {
    title: "Cómo le mandamos el correo",
    description:
      "Una frecuencia para facturas y comprobantes de pago, y si cada tipo sale solo o lo confirmas tú.",
    edit: "Editar",
    frequenciesLink: "Frecuencias",
  },
  notes: {
    title: "Notas",
    description: "Observaciones internas sobre el cliente.",
    empty: "Sin notas",
  },
  commercial: {
    title: "Términos comerciales",
    description: "Forma de pago y condiciones de crédito.",
    paymentTerms: "Forma de pago",
    paymentTermsHint:
      "Contado o crédito. No define si el viaje se factura.",
    creditDays: "Días de crédito",
    creditDaysValue: (days: number) => `${days} días`,
  },
  /**
   * Card operativa (ADR-0096): Cobros sin factura ≠ Facturas a crédito.
   * Visible con finance.read u operational_cash.create; también con lotes.
   * Sin la sigla CFDI: el test de léxico del detalle la prohíbe en este archivo.
   */
  /**
   * Card «Por cobrar» (C13/C14 rediseño cobranza F4).
   * Total + renglones por canal → bandejas; CTA Registrar cobro; Último cobro.
   */
  collectable: {
    title: "Por cobrar",
    description: "Saldo del cliente, con y sin factura.",
    totalLabel: "Por cobrar",
    channelWithInvoice: "Facturas a crédito",
    channelWithoutInvoice: "Sin factura",
    channelSummary: (count: number, oldestDateLabel: string) =>
      count === 1
        ? `1 factura · la más antigua del ${oldestDateLabel}`
        : `${count} facturas · la más antigua del ${oldestDateLabel}`,
    channelSummaryTrips: (count: number, oldestDateLabel: string) =>
      count === 1
        ? `1 viaje · el más antiguo del ${oldestDateLabel}`
        : `${count} viajes · el más antiguo del ${oldestDateLabel}`,
    registerCta: "Registrar cobro",
    registerCtaAria: "Registrar cobro de este cliente",
    lastCollectionPrefix: "Último cobro:",
    lastCollectionSee: "Ver",
    lastCollectionSeeAria: "Ver último cobro de este cliente",
    /** «Qué cobras» when both channels have balance (C16). */
    whatDoYouCollect: "¿Qué cobras?",
  },
  /**
   * @deprecated F4: replaced by `collectable`. Kept for reference until tests migrate.
   */
  operationalCashPending: {
    title: "Cobros sin factura",
    description:
      "Saldo de viajes Sin factura. Registra un cobro por lote o el abono en Costos del viaje. El cobro con factura vive en Facturas a crédito, no aquí.",
    pendingLabel: "Por cobrar operativo",
    tripsSummary: (tripCount: number) =>
      tripCount === 1 ? "1 viaje con saldo" : `${tripCount} viajes con saldo`,
    viewCta: "Ver cobros sin factura",
    viewCtaAria: "Ver cobros sin factura de este cliente",
    openCostsAria: (code: string) => `Abrir Costos del viaje ${code}`,
    previewMore: (remaining: number) =>
      remaining === 1
        ? "1 viaje más en la bandeja"
        : `${remaining} viajes más en la bandeja`,
  },
  contacts: {
    title: "Contactos",
    emptyTitle: "No hay contactos registrados",
    emptyDescription:
      "Agrega personas de contacto con roles para viajes, facturas o pagos.",
    addFirst: "Agregar primer contacto",
    addNew: "Nuevo contacto",
    createTitle: "Nuevo contacto",
    editTitle: "Editar contacto",
    formHint: "Los cambios se guardan al confirmar.",
    createSubmit: "Crear contacto",
    updateSubmit: "Guardar cambios",
    deleteTitle: "¿Eliminar contacto?",
    deleteDescription: (name: string) =>
      `El contacto ${name} se desactivará y dejará de aparecer en la lista.`,
  },
  primaryContact: {
    title: "Contacto principal",
    description: "Acceso rápido al contacto marcado como principal.",
    empty: "No hay contacto principal registrado.",
    cta: "Ir a Contactos",
    viewInContacts: "Ver en Contactos",
    phone: "Teléfono",
    email: "Correo",
  },
  address: {
    groups: {
      fiscal: "Facturación",
      forTrips: "Para viajes",
      other: "Otros",
    },
    masterTitle: "Direcciones",
    newAddress: "Nueva dirección",
    createTitle: "Nueva dirección",
    createDescription: "Captura los datos. Se guardará al confirmar.",
    editTitle: "Editar dirección",
    editDescription: "Los cambios se guardan al confirmar.",
    emptyTitle: "No hay direcciones registradas",
    emptyDescriptionReadOnly:
      "Aún no hay direcciones. Se agregan desde esta pestaña cuando tienes permiso.",
    emptyDescription:
      "Agrega el domicilio para facturar y, si aplica, bodegas o puntos de viaje.",
    emptyCta: "Agregar primera dirección",
    listErrorTitle: "No se pudieron cargar las direcciones",
    listErrorDescription:
      "Revisa tu conexión e inténtalo de nuevo. Si el problema continúa, contacta a soporte.",
    listErrorRetry: "Reintentar",
    detailErrorTitle: "No se pudo cargar esta dirección",
    detailErrorDescription:
      "Revisa tu conexión e inténtalo de nuevo. Si el problema continúa, contacta a soporte.",
    detailErrorRetry: "Reintentar",
    emptyHints: {
      fiscal:
        "Registra al menos un domicilio para facturar con código postal.",
      trips: "Bodegas, entrega y recolección se reutilizan al armar viajes.",
      other: "Oficina u otros quedan en este tab; no salen en el picker de paradas.",
    },
    creatingHintTitle: "Nueva dirección",
    creatingHintBody: "Completa el formulario a la derecha para guardarla.",
    locationTitle: "Domicilio",
    locationSearchLabel: "Buscar ubicación",
    locationSearchPlaceholder: "Mapa o crear nueva…",
    street: "Calle y número",
    neighborhood: "Colonia",
    neighborhoodPostal: "Colonia / CP",
    municipalityState: "Municipio · Estado",
    postalCode: "Código postal",
    country: "País",
    state: "Estado",
    municipality: "Municipio",
    reference: "Referencia",
    coordinates: "Coordenadas",
    mapAriaLabel: "Punto en el mapa",
    mapPinCaption: "Punto fijado · se usa en paradas",
    mapNoPinCaption: (cp: string) => `Sin punto · centrado en el CP ${cp}`,
    mapNoPinNoCpCaption: "Sin punto en el mapa",
    tripPartyTitle: "Quién entrega aquí (Carta Porte)",
    tripPartyRfc: "RFC",
    tripPartyName: "Nombre",
    contactTitle: "Contacto y horario",
    contactCombined: "Contacto",
    contactName: "Nombre",
    contactPhone: "Teléfono",
    contactEmail: "Correo",
    businessHours: "Horario",
    specialInstructions: "Instrucciones especiales",
    notes: "Notas",
    readyForTrip: "Listo para viaje",
    missingTripData: "Faltan datos de ubicación",
    fiscalReady: "Con código postal",
    fiscalMissingCp: "Falta código postal",
    geoPending: "Ubicación en mapa pendiente",
    setPrimary: "Marcar principal",
    edit: "Editar",
    delete: "Eliminar",
    deleteTitle: "¿Eliminar dirección?",
    deleteDescription: (name: string) =>
      `La dirección ${name} se desactivará y dejará de aparecer en la lista.`,
    deleteConfirm: "Eliminar",
    deleting: "Eliminando…",
    primary: "Principal",
    inactive: "Inactiva",
    catalogLoading: "Cargando…",
    createSubmit: "Crear dirección",
    updateSubmit: "Guardar cambios",
    cancel: "Cancelar",
    selectPrompt: "Selecciona una dirección de la lista o crea una nueva.",
    mobileFormOpen: "Formulario abierto en panel inferior.",
    sheetDescription: "Los cambios se guardan al confirmar esta acción.",
    saving: "Guardando…",
    contactSectionTitle: "Contacto en esta ubicación",
    notesSectionTitle: "Notas e instrucciones",
  },
  history: {
    tab: "Viajes",
    title: "Viajes del cliente",
    description: operatingRevenue.historyDescription,
    includeExcludedLabel: "Incluir borradores y cancelados",
    table: {
      trip: "Viaje",
      route: "Ruta",
      date: "Salida programada",
      revenue: operatingRevenue.singular,
      source: "Fuente",
      status: "Estatus viaje",
      invoice: "Factura",
      empty: "Este cliente aún no tiene viajes registrados.",
    },
    revenueSource: {
      invoice_subtotal: "Factura emitida",
      trip_base_rate: "Tarifa base",
    } as Record<string, string>,
    invoiceStatus: {
      none: "Sin factura",
    } as Record<string, string>,
  },
  stats: {
    activeTrips: "Viajes activos",
    lastTrip: "Último viaje",
    lastTripEmpty: "Sin viajes operativos",
    totalTripsHint: (count: number) =>
      `${count} viaje${count === 1 ? "" : "s"} operativo${count === 1 ? "" : "s"}`,
    operationalHint: operationalCohortHint,
    revenue: operatingRevenue.label,
    revenueTooltip: operatingRevenue.summaryTooltip,
    avgPaymentDays: "Días prom. pago",
    avgPaymentHint: "Promedio real desde pagos registrados",
    noPayments: "Sin pagos",
  },
  actions: {
    edit: "Editar",
    editTitle: "Editar datos generales del cliente",
    activate: "Activar",
    deactivate: "Desactivar",
    delete: "Eliminar",
    more: "Más",
    moreAria: "Más acciones",
    cancel: "Cancelar",
    activateTitle: "¿Activar cliente?",
    activateDescription: (name: string) =>
      `El cliente ${name} volverá a estar disponible para nuevos viajes y operaciones.`,
    deactivateTitle: "¿Desactivar cliente?",
    deactivateDescription: (name: string) =>
      `El cliente ${name} seguirá en el catálogo, pero quedará inactivo (no podrá asignarse a nuevos viajes). Podrás reactivarlo cuando quieras. No elimina el registro del sistema.`,
    deleteTitle: "¿Eliminar cliente?",
    deleteDescription: (name: string) =>
      `Se dará de baja a ${name}. Dejará de mostrarse en el listado y no podrás seguir operando su ficha como hasta ahora.`,
    lifecycleErrorTitle: "No se pudo completar",
    deleteErrorTitle: "No se pudo eliminar",
  },
} as const;
