/** Copy ACC — listado de viajes (`TripsListPage`). */
export const tripsListCopy = {
  page: {
    title: "Viajes",
    titleClient: "Mis envíos",
    titleDriver: "Mis viajes",
    description: "Consulta y administra los viajes de tu flota",
    /** Despachador: job del día (D7), no «administra tu flota». */
    descriptionDispatcher:
      "Reserva, completa ruta y cargas, confirma e inicia. Aquí está el trabajo del día.",
    /** Contador: lectura para facturar (D8). Por facturar incluye elegibles desde Programado (D1). */
    descriptionAccountant:
      "Lee el viaje para facturar. El primer CFDI está en Por facturar (puede incluir viajes Programados elegibles). Aquí, Atención fiscal es la cola de revisión de facturas ya emitidas.",
    /** Gerente: receptor del trámite SAT (D6). No flota, no 4 pasos. */
    descriptionManager:
      "Cuando facturación te pide cancelar o sustituir, entra por Atención fiscal. Tú ejecutas el trámite en la factura.",
    /** Operador: gastos en el detalle (D6). No flota, no patio, no fiscal. */
    descriptionOperator:
      "Los gastos del viaje se cargan en el detalle, en el tab Costos.",
    /** Portal cliente: consulta de envíos propios (sin chrome de flota). */
    descriptionClient:
      "Consulta el estado de tus envíos. Las facturas están en Mis facturas.",
    /** Portal conductor: ciclo operativo de *sus* viajes (D6). No flota. */
    descriptionDriver:
      "Inicia, registra las paradas y completa tus viajes asignados.",
  },

  actions: {
    create: "Reservar viaje",
    viewDrafts: "Ver reservas",
    viewMore: "Ver más",
    clearFilters: "Limpiar filtros",
  },

  card: {
    actionsAria: "Acciones",
  },

  reserve: {
    hintTitle: "Reservar viaje",
    hintBody:
      "Anota cliente, ruta, fecha, unidad y conductor. Queda pendiente de programar. Sustituye el apunte en papel o Excel.",
  },

  columns: {
    /** F11: código + cliente apilados. */
    code: "Viaje",
    client: "Cliente",
    route: "Ruta",
    /** F11: unidad + operador apilados. */
    fleet: "Unidad y operador",
    vehicle: "Unidad",
    driver: "Conductor",
    departure: "Salida y llegada",
    status: "Estado",
    invoice: "Facturación",
    income: "Ingreso",
    emptyCell: "—",
    noClient: "Sin cliente",
    /** `clientCount > 1` → «· +N» (N = extras). */
    moreClients: (extra: number) => `· +${extra}`,
  },

  routeType: {
    local: "Local",
    long_haul: "Foráneo",
    transfer: "Traslado",
  },

  routeMeta: {
    noCargos: "sin cargas",
    oneCargo: "1 carga",
    nCargos: (n: number) => `${n} cargas`,
  },

  schedule: {
    arrivalEmpty: "Llegada —",
    arrivalSameDay: (time: string) => `Llegada ${time}`,
    arrivalOtherDay: (dateTime: string) => `Llegada ${dateTime}`,
  },

  statusSecondary: {
    falseTrip: "Viaje en falso",
    missingVehicle: "Falta unidad",
    missingDriver: "Falta conductor",
    missingRoute: "Falta ruta",
    missingCargos: "Falta cargas",
  },

  invoicingSecondary: {
    portions: (invoiced: number, total: number) =>
      `${invoiced} de ${total} porciones`,
  },

  filter: {
    overdue: "Con retraso",
    panelTitle: "Filtros",
    showFilters: "Filtros",
    hideFilters: "Filtros",
    statusLabel: "Estado",
    statusAll: "Todos los estados",
    fiscalLabel: "Atención fiscal",
    fiscalAll: "Todas",
    fiscalPlaceholder: "Atención fiscal",
    fiscalAttention: "Atención fiscal",
    invoiceLabel: "Estado de factura",
    invoiceAll: "Todas las facturas",
    invoicePlaceholder: "Estado de factura",
    dateLabel: "Fecha de salida",
    searchPlaceholder: "Código, cliente o ruta",
    searchPlaceholderClient: "Código, origen o destino",
    searchPlaceholderDriver: "Código, origen o destino",
    dateHeading: "Filtrar por fecha de salida",
    datePlaceholder: "Filtrar por fecha",
    originBranchLabel: "Sucursal origen",
    originBranchAll: "Todas",
    originBranchUnassigned: "Sin sucursal",
    originBranchPlaceholder: "Sucursal origen",
  },

  chip: {
    overdue: "Con retraso",
    opsDay: "Viajes de hoy",
    fiscalAttention: "Atención fiscal",
    invoice: (label: string) => `Factura: ${label}`,
    date: (range: string) => `Fecha: ${range}`,
    originBranch: (label: string) => `Sucursal origen: ${label}`,
    originBranchUnassigned: "Sucursal origen: Sin sucursal",
    originBranchUnknown: "Sucursal origen",
  },

  invoiceStatus: {
    draft: "Borrador",
    stamping: "Timbrando",
    stamped: "Facturado",
    cancellation_pending: "Cancelación en proceso",
    cancelled: "Cancelada",
  },

  invoicingBadge: {
    draft: "Borrador",
    stamped: "Facturado",
    cancellationPending: "Cancelación en proceso",
    /** F11 / D-F11-2: vocabulario del detalle. */
    cancelled: "Factura cancelada",
    /** Remapeado en UI de lista/detalle a «Listo para facturar». */
    available: "Disponible",
    /** ADR-0081: remapeado a «Facturación en curso». */
    partial: "Parcial",
    /** Remapeado a «Pendiente». */
    unavailable: "No disponible",
    /** ADR-0096 / D3′: viaje Sin factura — no implica factura pendiente. */
    sinCfdi: "Sin factura",
  },

  refreshSuccess: "Lista actualizada",

  banner: {
    title: "Viajes con retraso",
    body: (count: number) =>
      `${count} viaje${count === 1 ? "" : "s"} En Ruta con la llegada programada vencida. Revísalos o márcalos como finalizados.`,
    action: "Ver con retraso",
  },

  badge: {
    /** Preferir `formatTripLateDelayChip` (D33) en listado F11. */
    overdue: (hours: number) => `${hours} h de retraso`,
    overdueShort: "Con retraso",
    fiscalAttention: "Atención fiscal",
  },

  invoiceablePicker: {
    title: "Seleccionar viaje facturable",
    description:
      "Elige un viaje elegible para generar la factura. Incluye flete y viajes en falso sin factura activa; puede haber candidatos desde Programado.",
    searchPlaceholder: "Código, origen o destino",
    searchAriaLabel: "Buscar por código, origen o destino",
    empty: "No hay viajes facturables en este momento.",
    loadError: "No se pudo cargar la lista de viajes.",
    selectAction: "Facturar",
    falseTripChip: "Viaje en falso",
    columns: {
      code: "Código",
      route: "Ruta",
      client: "Cliente",
      departure: "Salida",
      baseRate: "Tarifa base",
    },
  },

  /** Strip L1 — 4 pasos del job (D4). Visible solo dispatcher. */
  orientation: {
    title: "El trabajo del día",
    steps: [
      "Reservar el viaje",
      "Completar ruta y cargas en el detalle",
      "Confirmar la reserva",
      "Iniciar en Seguimiento",
    ],
    dismiss: "Entendido",
  },

  /**
   * Enlace relacionado del contador. RL4 (`Operate-Facturacion-Roles`): la alerta
   * «Dos colas distintas» se retiró; Atención fiscal vive en Facturas › Requieren atención.
   */
  accountantRelated: {
    invoiceableLink: "Ir a Por facturar",
    invoiceableDescription: "Cola de viajes listos para emitir el primer CFDI.",
  },

  /** Alert L1a — recepción SAT. Visible solo manager. No reutilizar accountant. */
  managerOrientation: {
    title: "Cuando te piden cancelar o sustituir",
    body: "Facturación te deja el viaje en Atención fiscal. Abre la factura: tú sustituyes o cancelas. No es Por facturar.",
    dismiss: "Entendido",
  },

  /** Alert L1 — 2 tiempos. Visible solo operator. Key propia, no reutilizar hermanos. */
  operatorOrientation: {
    title: "Dónde cargar los gastos",
    body: "Abre el viaje y entra a Costos. Ahí usa Agregar de ruta o Agregar del operador.",
    dismiss: "Entendido",
  },

  /** Alert L1 — 3 tiempos. Visible solo driver. Falso fuera del Alert (D4). */
  driverOrientation: {
    title: "Tus viajes, en tres tiempos",
    body: "Abre un viaje Programado. En Seguimiento: Iniciar, registrar paradas y Completar.",
    dismiss: "Entendido",
  },

  /** Alert L1a — 2 tiempos. Visible solo client. Key propia, no reutilizar hermanos. */
  clientOrientation: {
    title: "Tus envíos y tus facturas",
    body: "Aquí ves el estado de tus envíos. Las facturas emitidas están en Mis facturas.",
    /** Puente a `/finance/invoices` (léxico menú portal = Mis facturas). */
    invoicesLink: "Ir a Mis facturas",
    dismiss: "Entendido",
  },

  empty: {
    title: "No se encontraron viajes",
    titleClient: "No se encontraron envíos",
    titleDriver: "No se encontraron viajes",
    filteredDescription: "Prueba ajustando los filtros de búsqueda",
    noDataDescription: "Empieza reservando tu primer viaje",
    jobLead: "Así sale un viaje:",
    noDataDescriptionClient:
      "Cuando te asignen envíos, aparecerán aquí.",
    noDataDescriptionDriver:
      "Cuando te asignen viajes, aparecerán aquí.",
    noDataDescriptionOperator:
      "Aún no hay viajes. Cuando exista uno, ábrelo y entra a Costos.",
    overdueTitle: "No hay viajes con retraso",
    overdueDescription:
      "No hay viajes En Ruta con la llegada programada vencida en este momento.",
    fiscalAttentionManagerTitle: "Nada en Atención fiscal",
    fiscalAttentionManagerDescription:
      "No hay trámites pendientes. Si facturación no te pidió cancelar o sustituir, la cola vacía es correcta.",
    table: "No se encontraron viajes.",
    tableClient: "No se encontraron envíos.",
    tableDriver: "No se encontraron viajes asignados.",
  },

  toast: {
    deleted: "Viaje eliminado",
    deleteError: "No se pudo eliminar",
    cancelled: "Viaje cancelado",
    cancelError: "No se pudo cancelar",
  },

  dialog: {
    deleteTitle: "¿Eliminar viaje?",
    deleteDescription:
      "Esta acción no se puede deshacer. El viaje y todos sus datos asociados (paradas, cargas y gastos) se eliminarán de forma permanente.",
    deleteCancel: "Cancelar",
    deleteConfirm: "Eliminar",
    cancelTitle: "Cancelar viaje",
    cancelHint:
      "¿Seguro que deseas cancelar este viaje? El estado pasará a «Cancelado».",
    cancelReasonLabel: "Motivo de cancelación",
    cancelReasonOptional: "(opcional)",
    cancelReasonPlaceholder:
      "Ej.: el cliente pidió cancelarlo, clima adverso…",
    cancelBack: "Volver",
    cancelConfirm: "Cancelar viaje",
    falseTripInsteadTitle:
      "Si el cliente canceló en sitio y vas a cobrar el viaje, no canceles.",
    falseTripInsteadBody:
      "Declara viaje en falso en Seguimiento. Cancelar deja el viaje como pérdida y no se factura.",
    falseTripInsteadCta: "Ir a Seguimiento",
    /**
     * Sin factura (opción a): no hay falso en Seguimiento; cancelar = pérdida.
     * Si `canRegularize`: cobrar vacío → Con factura y luego falso.
     * Si `!canRegularize` (p. ej. comercial_only): solo cancelar = pérdida.
     */
    sinCfdiCancelLossTitle:
      "Cancelar deja el viaje como pérdida y no se factura.",
    sinCfdiCancelLossBody:
      "Si vas a cobrar el vacío, pasa a Con factura y luego declara viaje en falso. No uses Cancelar para cobrar.",
    /** Patio vacío Sin factura sin regularizar (comercial_only, etc.). */
    sinCfdiCancelLossBodyNoRegularize:
      "Cancelar registra el viaje como pérdida. En este viaje no hay forma de cobrar el vacío desde aquí.",
    sinCfdiCancelRegularizeCta: "Pasar a Con factura",
  },

  entityLabelPlural: "viajes",
  entityLabelPluralClient: "envíos",
  entityLabelPluralDriver: "viajes",

  // ── Workbench (ADR-0090) ─────────────────────────────────────────
  workbench: {
    buckets: {
      draft: "Reservas",
      scheduled: "Programados",
      in_progress: "En Ruta",
      completed: "Completados",
      cancelled: "Cancelados",
      fiscalAttention: "Atención fiscal",
    },
    bucketDescriptions: {
      /** Glosario Reserva: anotado; aún no Programado. */
      draft: "Reserva: pedido anotado; falta confirmar para programar.",
      /** Glosario Programado: listo para salir; facturación puede empezar aquí (D1). */
      scheduled:
        "Programado: listo para salir. Si es elegible, el flete ya puede ir a Por facturar.",
      in_progress: "Viajes actualmente en ruta",
      completed: "Viajes finalizados exitosamente",
      /** Conductor: sin la parte de facturación (HS-74). */
      scheduledDriver: "Programado: listo para salir.",
      /** Portal cliente: estados del envío, no patio (D7). */
      scheduledClient: "Envíos programados. Aún no salen.",
      inProgressClient: "Envíos en camino.",
      completedClient: "Envíos que ya llegaron.",
      cancelled: "Viajes cancelados",
      fiscalAttention:
        "Revisión o sustitución de factura. No es la cola Por facturar (primer CFDI).",
      /** Dispatcher: escala (D13), no sustituir. */
      fiscalAttentionEscalate:
        "Hay que avisar a facturación. No sustituyas tú la factura.",
      /** Contador: receptor de la escala, no patio (D8). */
      fiscalAttentionAccountant:
        "Ya hay CFDI. Abre la factura; no es Por facturar. El trámite SAT lo pide un gerente.",
      /** Gerente: tú ejecutas el trámite (D7). */
      fiscalAttentionManager:
        "Tú sustituyes o cancelas la factura. Abre el viaje y ejecuta el trámite. No es Por facturar.",
    },
    degradedMessage:
      "No se pudieron cargar los conteos del centro de trabajo. Puedes seguir usando la lista con filtros.",
    degradedLinkLabel: "Recargar",
    scorecardAriaLabel: "Etapas de viaje",
  },
} as const;
