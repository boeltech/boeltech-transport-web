/**
 * Namespace: trips.copy.tripDetail.tracking.*
 * Léxico operativo (handoff Capa 1 — tab Seguimiento).
 */
export const trackingCopy = {
  section: {
    status: "Estado operativo",
    actions: "Acciones de seguimiento",
    objective: "Qué sigue",
    /**
     * Layout A (consola): zona Operate full-width.
     * @deprecated PD2 — no usar como cabecera de job; preferir `objective`.
     */
    now: "Ahora",
    /** Layout A: zona Operate (aria / landmark). */
    operate: "Operación",
    /** D8: mapa + bitácora en el mismo layout (sin sub-tabs). */
    consulta: "Consulta",
    contact: "Contacto",
    metrics: "Avance del viaje",
    itinerary: "Paradas",
    stopsAndCargos: "Paradas y cargas",
    /** Detalle del hub tracking (léxico operativo; no «mercancía»). */
    cargosAtStop: "Cargas en esta parada",
    /** Portal cliente: narrativa de estado, no «Qué sigue» operativo (D11). */
    statusClient: "Estado del envío",
    /** Card Consulta (artboard Seguimiento): título Bitácora. */
    bitacora: "Bitácora",
    /** Subtítulo / descripción del feed de eventos. */
    timeline: "Historial del viaje",
    map: "Mapa del viaje",
  },
  action: {
    /** Despacho operativo (no «Iniciar» genérico — CA5 / PD6). */
    start: "Despachar…",
    /** Conductor: mismo nombre que su aviso y su guía (HS-73). */
    startDriver: "Iniciar viaje",
    /** Footer sheet: ya en andén → batch dispatch+llegada (PD6). */
    dispatchAtDock: "Despachar en origen",
    /** Footer sheet: solo trip_dispatched (PD6 / T-START). */
    dispatchEnRoute: "Despachar (va en camino)",
    arrive: "Registrar llegada",
    depart: "Registrar salida",
    departOrigin: "Salida de origen",
    /** Cierre canónico en destino. */
    close: "Finalizar en destino",
    /** ADR-0088: atajo especial — demoted a ⋯ (PD5). */
    quickClose: "Cerrar sin bitácora completa",
    /**
     * Motivo típico de viaje en falso (placeholder / sheet).
     * El CTA del hub usa `declareFalseTrip`, no esta frase.
     */
    clientCancelledCargo: "El cliente canceló la carga",
    declareFalseTrip: "Declarar viaje en falso",
    /** F3b: CTA post-Devolver / Qué sigue con return_replan_required. */
    planReturn: "Planear retorno",
    /** F3b: cancelar viaje desde Qué sigue (mismo dialog del shell). */
    cancelTrip: "Cancelar viaje",
    note: "Nota",
    incident: "Incidente",
    /** Cierre operativo v1 (bandera + nota); no «Resolver». */
    closeIncident: "Cerrar incidente",
    refresh: "Actualizar",
    /** F3d-5: ícono ghost en encabezado Bitácora. */
    refreshBitacoraAria: "Actualizar bitácora",
    refreshBitacoraTitle: "Actualizar ahora",
    retry: "Reintentar",
    cancel: "Cancelar",
    now: "Ahora",
    /** Overflow Bitácora (F3d-3 / D41). */
    moreActions: "Más acciones",
    /** D35 / Q8 — franja incidente. */
    callOperator: "Llamar al operador",
    /**
     * F3 / D6: CTA Operate cuando hay N cargas pendientes (abre workbench o lista).
     * @deprecated Prefer `registerCargosAtStop` / `markPickup` — no usar «Ver…».
     */
    goToCargos: "Registrar cargas de la parada",
    /** Patio: N cargas en parada en curso (PRD copy table). */
    registerCargosAtStop: (stopLabel: string) =>
      `Registrar cargas en ${stopLabel}`,
    /** Patio: 1 carga pendiente de recogida (PRD). */
    markPickup: "Marcar recogida",
    /** Patio: 1 carga pendiente de entrega. */
    markDeliver: "Marcar entrega",
    /** CTA footer del sheet de parada (corto, sin «Parada N · …»). */
    confirmArrival: "Registrar llegada",
    confirmDeparture: "Registrar salida",
    timelineMore: "Ver más",
    /** F6: tel: del operador cuando hay teléfono en el viaje. */
    call: "Llamar",
  },
  label: {
    departureAt: "Fecha y hora de salida",
    /** Odómetro al despachar (≠ salida de origen / FechaHoraSalida CP). */
    startMileage: "Kilometraje al despachar",
    endMileage: "Kilometraje final",
    currentTarget: "Qué sigue",
    distancePlanned: "Km planeados",
    distanceActual: "Km recorridos",
    eta: "Llegada estimada",
    stopsProgress: (completed: number, total: number) =>
      `Parada ${Math.min(completed + 1, total)} de ${total}`,
    stopsProgressDone: (total: number) =>
      total === 1 ? "1 parada completada" : `${total} paradas completadas`,
    departedAt: (time: string) => `Salió ${time}`,
    arrivesAt: (time: string) => `Llega ~${time}`,
    /** Cabecera Z1: siguiente hito (no duplicar «Parada N de M» del riel). */
    nextStop: (label: string) => `Siguiente: ${label}`,
    /** Cabecera Z1 (F7): unidad ya en la parada (no «Siguiente:»). */
    onSite: "En sitio",
    /** Sheet despacho: hora del evento trip_dispatched (≠ salida de origen). */
    occurredAtDispatch: "¿A qué hora se despacha?",
    /** PD6: leyenda de la elección de ubicación. */
    dispatchLocationIntent: "¿Dónde está la unidad?",
    /**
     * Semáforo operativo derivado (F1-B / PRD). Sustituye el chip binario «Va tarde».
     * Códigos: on_time · at_risk · delayed · stopped · n/a.
     */
    trafficLightAria: "Semáforo operativo",
    trafficLight: {
      on_time: "A tiempo",
      at_risk: "En riesgo",
      delayed: "Retrasado",
      stopped: "Detenido",
      "n/a": "No aplica",
    },
    /** Resumen Z6 bajo fold (1 línea). */
    cargoSummary: (count: number, facts: string | null) =>
      facts
        ? count === 1
          ? `1 carga · ${facts}`
          : `${count} cargas · ${facts}`
        : count === 1
          ? "1 carga"
          : `${count} cargas`,
    /**
     * Estados canónicos de parada en el riel (F2 / PRD).
     * Códigos: pending | in_progress | completed | skipped — no inventar otros.
     */
    stopStatus: {
      pending: "Pendiente",
      in_progress: "En sitio",
      completed: "Completada",
      skipped: "Omitida",
    },
    /**
     * Fase derivada (T6): andén / at_stop — llegada real sin salida.
     * No es status de BD.
     */
    waitingPhase: "En espera",
    planVsRealArrival: (plan: string, real: string) =>
      `Llegada plan ${plan} · real ${real}`,
    planVsRealDeparture: (plan: string, real: string) =>
      `Salida plan ${plan} · real ${real}`,
    cargoCount: (count: number) =>
      count === 1 ? "1 carga" : `${count} cargas`,
    evidenceAtStop: "Nota o incidente",
    hazardous: "Peligroso",
    locationSaved: "Ubicación guardada",
    locationFromStop: "Ubicación de la parada",
    locationFromDevice: "Mi ubicación",
    occurredAtArrival: "¿A qué hora llegó?",
    occurredAtDeparture: "¿A qué hora salió?",
    occurredAtDeclare: "¿A qué hora ocurrió?",
    /** F6 contacto flota. */
    operator: "Operador",
    mobile: "Celular",
    /** Vacío de celular en Contacto (PRD F8 — muted, no warning). */
    mobileNotCaptured: "No capturado",
    unit: "Unidad",
  },
  sheet: {
    /** F6: Sheet workbench de la parada en curso. */
    stopWorkbenchTitle: "Parada en curso",
    stopWorkbenchDescription:
      "Opera las cargas de esta parada. Las demás paradas son solo lectura en el mapa.",
    /**
     * Sheet despacho (PD6): despacho ≠ salida de origen.
     * La elección de ubicación va en el body.
     */
    startDescription:
      "Despachar pone el viaje en ruta. La salida de origen es otro paso, después de las cargas.",
    startDescriptionDriver:
      "Al iniciar, el viaje pasa a En ruta. La salida de origen es otro paso, después de las cargas.",
    /** PD6 — opción batch (intención explícita). */
    dispatchIntentAtDock: "Ya está en el andén de carga",
    dispatchIntentAtDockHint:
      "Registra despacho y llegada a origen en un solo paso. La salida sigue aparte.",
    /** PD6 — solo dispatch. */
    dispatchIntentEnRoute: "Va en camino al origen",
    dispatchIntentEnRouteHint:
      "Solo despacha. Después registra la llegada a origen.",
    /** Sugerencia default cuando origen≈sucursal. */
    dispatchIntentSuggested: "Sugerido",
    /** D36 / Q9 — bloque de consecuencias antes del pie. */
    confirmEffectsTitle: "Al confirmar",
    confirmEffectsDispatchAtDock: [
      "El viaje pasa a En ruta.",
      "Se registra la llegada al origen.",
      "La salida de origen se registra después, al terminar la carga.",
    ] as const,
    confirmEffectsDispatchEnRoute: [
      "El viaje pasa a En ruta.",
      "Después registra la llegada al origen.",
    ] as const,
    confirmEffectsArrive: [
      "La parada queda en curso.",
    ] as const,
    confirmEffectsDepart: [
      "La parada queda completada.",
    ] as const,
    confirmEffectsDepartOrigin: [
      "La unidad sale del origen.",
      "El tránsito hacia la siguiente parada queda registrado.",
    ] as const,
    confirmEffectsClose: [
      "El viaje queda completado.",
      "Ya se puede facturar y registrar gastos tardíos.",
    ] as const,
    /** Conductor: no se le habla de facturar ni de gastos. */
    confirmEffectsCloseDriver: ["El viaje queda completado."] as const,
    confirmEffectsCloseWithDistance: (kmFormatted: string) =>
      [
        "El viaje queda completado.",
        `Recorrido real: ${kmFormatted} km.`,
        "Ya se puede facturar y registrar gastos tardíos.",
      ] as const,
    confirmEffectsNextStop: (label: string) => `Siguiente: ${label}.`,
    startMileagePlaceholder: "Ej: 150000",
    loadingVehicleMileage: "Cargando kilometraje…",
    /** Un solo hint operativo cuando hay sugerencia. */
    suggestedMileageHint: (km: string) => `Sugerido: ${km} km`,
    /**
     * Cierre de viaje: desglose km inicial + distancia planificada = final.
     * `fmt` ya viene con locale (p. ej. "3,200").
     */
    suggestedEndMileageHint: (args: {
      startKm: string;
      distanceKm: string;
      endKm: string;
    }) =>
      `Sugerido: ${args.startKm} km (inicial) + ${args.distanceKm} km (distancia planificada) = ${args.endKm} km (final)`,
    vehicleLabel: "Unidad",
    driverLabel: "Conductor",
    loadingResource: "Cargando…",
    resourceBlockedVehicle: (status: string) =>
      `La unidad no puede iniciar el viaje (${status}).`,
    resourceBlockedDriver: (status: string) =>
      `El conductor no puede iniciar el viaje (${status}).`,
    departOriginDescription:
      "Confirma la hora de salida del origen. El tránsito hacia el destino queda registrado.",
    civilTimeHint: "Hora de México",
    arrivalDescription: "Confirma la hora de llegada. La parada quedará en curso.",
    departureDescription:
      "Confirma la hora de salida. La parada quedará completada.",
    closeDescription:
      "Confirma hora y kilometraje final. El viaje quedará completado.",
    quickCloseDescription:
      "Completa el viaje sin registrar cada parada. Confirma hora y kilometraje final.",
    noteTitle: "Registrar nota",
    noteDescription: "Queda en el historial del viaje.",
    notePlaceholder: "Detalle operativo, instrucciones, contexto…",
    noteRegistered: "Nota registrada",
    noteFailed: "No se pudo registrar la nota",
    /** PD10 — preasociación a parada en curso. */
    willAssociateToStop: (parada: string) => `Se asociará a ${parada}`,
    incidentTitle: "Registrar incidente",
    incidentDescription:
      "Queda en el historial. Marca si requiere asistencia inmediata.",
    incidentSeverityPlaceholder: "Selecciona severidad",
    incidentPlaceholder: "Qué ocurrió, dónde y acciones tomadas…",
    incidentRegistered: "Incidente registrado",
    incidentFailed: "No se pudo registrar el incidente",
    /** Popup del mapa: última posición conocida de la unidad en este viaje. */
    lastKnownPosition: "Última posición reportada",
    mapFallbackLastKnown: "Última posición conocida",
    mapFallbackNoCoords: "Aún no hay eventos con coordenadas registradas.",
    mapFallbackStopsTitle: "Coordenadas por parada",
    mapFallbackNoStopCoords: "Sin paradas con coordenadas para trazar.",
    mapLegendStop: "Parada",
    mapLegendEvent: "Evento con GPS",
    mapLegendRoute: "Ruta planificada",
    mapLoading: "Cargando mapa",
    /** D36 / Q9: mismo título de bloque que el resto de Seg-*. */
    quickCloseWarningTitle: "Al confirmar",
    quickCloseWarningStops:
      "Paradas no visitadas: se registrará una hora de llegada estimada.",
    quickCloseWarningCargos:
      "Cargas no operadas: se marcarán como entregadas.",
    quickCloseFiscalAttention:
      "Hay atención fiscal pendiente. Puedes cerrar el viaje; sustituye la factura al cobrar el ajuste.",
    /** Soft-warn al finalizar/completar con incidente en bitácora (solo aviso; no bloquea). */
    closeOpenIncidentWarning:
      "Este viaje tiene un incidente en bitácora. Puedes cerrarlo con una nota en Seguimiento; al finalizar, la marca también se limpia. El incidente permanece en la bitácora.",
    closeIncidentTitle: "Cerrar incidente",
    closeIncidentDescription:
      "Apaga la marca de incidente abierto y deja una nota en la bitácora. El incidente registrado no se borra.",
    closeIncidentNotesLabel: "Nota de cierre",
    closeIncidentNotesPlaceholder:
      "Qué se hizo o por qué se cierra la marca del incidente…",
    closeIncidentNotesHint:
      "Obligatoria. Queda como nota en la bitácora; el incidente no se elimina.",
    closeIncidentNotesRequired: "Indica una nota de cierre.",
    closeIncidentNotesMax: "La nota no puede superar 1000 caracteres.",
    /** Soft guard al cerrar: Alert cuando km final === km de salida (oficina). */
    closeZeroKmTitle: "Kilometraje sin recorrido",
    closeZeroKmBody:
      "El km final es igual al de salida (0 km). Si la unidad se movió, captura el odómetro real; si no, la liquidación pagará solo el mínimo garantizado de la tarifa (o $0 si no tiene).",
    /** Soft guard al cerrar (conductor). */
    closeZeroKmTitleDriver: "Mismo kilometraje de salida",
    closeZeroKmBodyDriver:
      "Quedará sin kilómetros recorridos. Si la unidad sí se movió, corrige el km final antes de cerrar.",
    quickCloseOccurredAtLabel: "¿A qué hora terminó el viaje?",
    quickCloseNotesLabel: "Motivo (recomendado)",
    quickCloseNotesPlaceholder:
      "Ej. La unidad ya regresó; no se registró escala por escala.",
    quickCloseNotesHint: "Ayuda a auditar por qué se usó este cierre.",
    declareFalseTripTitle: "Declarar viaje en falso",
    declareFalseTripDescription:
      "El viaje queda completado y se puede facturar el desplazamiento.",
    /** Conductor: declara, no factura (D12). */
    declareFalseTripDescriptionDriver:
      "El viaje queda completado. Tu parte termina al declarar.",
    declareFalseTripCauseLabel: "¿Por qué se cancela la carga?",
    declareFalseTripCausePlaceholder:
      "Ej. El cliente canceló en sitio al llegar la unidad.",
    declareFalseTripCauseRequired:
      "Describe la causa (al menos 10 caracteres).",
    declareFalseTripEffectsTitle: "Al declarar",
    declareFalseTripEffectCompleted: "El viaje queda completado.",
    declareFalseTripEffectDestination:
      "El destino no visitado se omite. No se registra llegada a destino.",
    declareFalseTripEffectCargos:
      "Las cargas pendientes se cancelan. No hace falta cancelarlas antes.",
    declareFalseTripEffectInvoice:
      "Después puedes facturar el desplazamiento.",
    declareFalseTripExpensesTitle: "Conviene capturar los gastos ahora",
    declareFalseTripExpensesBody:
      "Tras cerrar aún puedes registrarlos unos días; si faltan casetas o combustible, hazlo ya desde Costos.",
    declareFalseTripExpensesCta: "Ir a Costos",
    /** Soft guard: hint permanente bajo km final (oficina). */
    declareFalseTripMileagePaymentHint:
      "Este kilometraje alimenta el pago por km en la liquidación. Si la unidad sí se movió, ajusta el km final al odómetro real.",
    /** Soft guard: hint permanente (conductor). */
    declareFalseTripMileagePaymentHintDriver:
      "Captura el odómetro al cerrar. Si la unidad sí se movió, no dejes el mismo kilometraje del inicio.",
    /** Soft guard: Alert cuando end === start (oficina). */
    declareFalseTripZeroKmTitle: "Kilometraje sin recorrido",
    declareFalseTripZeroKmBody:
      "El km final es igual al de salida (0 km). Si la unidad se movió, captura el odómetro real; si no, la liquidación pagará solo el mínimo garantizado de la tarifa (o $0 si no tiene).",
    /** Soft guard: Alert cuando end === start (conductor). */
    declareFalseTripZeroKmTitleDriver: "Mismo kilometraje de salida",
    declareFalseTripZeroKmBodyDriver:
      "Quedará registrado sin kilómetros recorridos. Si la unidad sí se movió, corrige el km final antes de declarar.",
    notesOptional: "Notas (opcional)",
    notesPlaceholder: "Observaciones operativas…",
    closeNotesPlaceholder: "Observaciones al finalizar…",
    loadingVehicle: "Cargando kilometraje…",
    locationOptional: "¿Dónde ocurrió? (opcional)",
    /** Variante quiet del sheet Iniciar: sin párrafo largo. */
    locationOptionalQuiet: "Ubicación (opcional)",
    locationHint:
      "Opcional. Puedes usar la ubicación del dispositivo o la de la parada.",
    useMyLocation: "Usar mi ubicación",
    useStopLocation: "Usar ubicación de la parada",
    clearLocation: "Quitar",
  },
  toast: {
    tripStarted: "Viaje despachado",
    tripStartedDescription: (tripCode: string) =>
      `${tripCode} listo para seguimiento`,
    tripDispatchedAtDock: "Despachado en origen",
    tripDispatchedAtDockDescription: (tripCode: string) =>
      `${tripCode}: despacho y llegada a origen registrados`,
    originDeparted: "Salida de origen registrada",
    originDepartFailed: "Error al registrar salida de origen",
    startFailed: "Error al despachar",
    startMileageRequired: "Kilometraje requerido",
    startMileageRequiredDescription:
      "Indica el kilometraje al despachar. Si hay sugerencia, puedes confirmarla o ajustarla.",
    arrivalRegistered: (stopLabel: string) =>
      `Llegada registrada · ${stopLabel}`,
    departureRegistered: (stopLabel: string) =>
      `Salida registrada · ${stopLabel}`,
    registerFailed: "No se pudo registrar",
    incidentClosed: "Incidente cerrado",
    incidentCloseFailed: "No se pudo cerrar el incidente",
    tripClosed: "Viaje finalizado",
    tripClosedDescription: (tripCode: string) =>
      `${tripCode} quedó completado`,
    tripCloseFailed: "No se pudo finalizar el viaje",
    quickCloseFailed: "No se pudo cerrar el viaje",
    falseTripDeclared: "Viaje en falso declarado",
    falseTripDeclaredDescription: (tripCode: string) =>
      `${tripCode} quedó completado. Se puede facturar el desplazamiento.`,
    falseTripDeclaredDescriptionDriver: (tripCode: string) =>
      `${tripCode} quedó completado.`,
    falseTripDeclareFailed: "No se pudo declarar el viaje en falso",
    endMileageRequired: "Kilometraje final requerido",
    endMileageRequiredDescription:
      "Indica el kilometraje al llegar. Si hay sugerencia, puedes confirmarla o ajustarla.",
    endMileageBelowStart: (km: string) =>
      `Debe ser mayor o igual al kilometraje al salir (${km} km).`,
    endMileageInvalid: "Kilometraje inválido",
  },
  validation: {
    departureRequired: "Indica la fecha y hora de despacho.",
    occurredAtRequired: "Indica la fecha y hora.",
    dispatchIntentRequired: "Indica si la unidad ya está en el andén o va en camino.",
    dispatchOriginStopRequired:
      "Falta la parada origen para registrar la llegada. Elige «Va en camino» o revisa la ruta.",
    arrivalAtDestinationRequired: "Indica la fecha y hora de llegada al destino.",
    quickCloseOccurredAtRequired:
      "Indica la fecha y hora de cierre del viaje.",
    closureInFuture:
      "La hora no puede ser futura. Escribe la hora en que ocurrió.",
    closureBeforeDeparture: (when: string) =>
      `La hora de cierre no puede ser anterior a la salida real del viaje (${when}).`,
    closureBeforeLastStop: (when: string) =>
      `La hora de cierre no puede ser anterior a lo último registrado en una parada (${when}).`,
    closureBeforeDispatch: (when: string) =>
      `La hora de cierre no puede ser anterior al despacho del viaje (${when}).`,
    closureTooCloseToDeparture: (when: string) =>
      `La hora de cierre debe ser al menos un minuto después de la salida real del viaje (${when}).`,
    closureTooCloseToDispatch: (when: string) =>
      `La hora de cierre debe ser al menos un minuto después del despacho del viaje (${when}).`,
    closureTooCloseToOriginArrival: (when: string) =>
      `La hora de cierre debe ser al menos un minuto después de la llegada al origen (${when}).`,
    civilTimeHint: "Hora de México",
  },
  state: {
    /** Polling de timeline; no implica GPS de unidad. PD4: «En vivo» (no «Al día»). */
    live: "En vivo",
    syncing: "Sincronizando…",
    readOnly: "Solo lectura",
    skippedNotVisited: "Omitido — no se visitó",
    noEvents: "Sin eventos operativos registrados.",
    timelineEmpty: "Todavía no hay eventos para este viaje.",
    loadError: "No se pudo cargar la información de seguimiento.",
    noStops: "Sin paradas en la ruta.",
    noEta: "Sin llegada estimada",
    locationSaved: "Ubicación guardada",
  },
  /** Los mismos textos de la hoja de iniciar, para el Conductor. */
  startDriver: {
    occurredAt: "¿A qué hora se inicia?",
    mileage: "Kilometraje al iniciar",
    atDockHint:
      "Registra el inicio y la llegada a origen en un solo paso. La salida sigue aparte.",
    enRouteHint: "Solo inicia el viaje. Después registra la llegada a origen.",
    originAlreadyArrived:
      "La llegada a origen ya está registrada (app u oficina). No se vuelve a enviar; solo se inicia el viaje.",
    mileageRequired:
      "Indica el kilometraje al iniciar. Si hay sugerencia, puedes confirmarla o ajustarla.",
    occurredAtRequired: "Indica la fecha y hora de inicio.",
    started: "Viaje iniciado",
    startedAtDock: "Viaje iniciado en origen",
    startedAtDockDescription: (tripCode: string) =>
      `${tripCode}: inicio y llegada a origen registrados`,
    failed: "Error al iniciar",
  },
  hint: {
    map: "Paradas y eventos de este viaje.",
    itinerary: "Progreso por parada con plan y hora real.",
    /** Riel: parada seleccionada que no es la operable. */
    railMapOnly:
      "Esta parada es solo consulta. Opera la parada en curso arriba.",
    /** PD12: mid-trip — deep-link a tab Ruta (sin tab nuevo). */
    midTripRouteChanges: "Cambios de ruta → tab Ruta",
    /** F3b CA-02…05 — banner / título Qué sigue tras cancelar todas en origen. */
    originNoCargoOutcomeTitle: "Sin mercancía en origen",
    originNoCargoOutcomeBody:
      "Elige: cobrar el desplazamiento (viaje en falso) o cancelar el viaje.",
    originNoCargoOutcomeBodySinCfdi:
      "Cancelar deja el viaje como pérdida. Si vas a cobrar el vacío, pasa a Con factura y luego declara viaje en falso.",
    /** Sin factura + `!canRegularize`: no mencionar Con factura / regularizar. */
    originNoCargoOutcomeBodySinCfdiNoRegularize:
      "Cancelar deja el viaje como pérdida. En este viaje no hay forma de cobrar el vacío desde aquí.",
    /** F3b CA-08 — blocker de cierre con retorno pendiente. */
    planReturnBlockedClose: "Planea el retorno antes de cerrar",
    objectiveGuide: "La siguiente operación y el botón para registrarla.",
    readOnlyGuide:
      "Este viaje ya no admite operaciones de seguimiento. Consulta paradas, historial y mapa abajo.",
    idleGuide:
      "No hay una acción de parada pendiente. Puedes revisar cargas o registrar una nota o incidente si aplica.",
    evidenceAtStop:
      "La nota o incidente usará esta parada como referencia de ubicación cuando tenga coordenadas.",
    evidenceNow: "Nota o incidente del viaje.",
    distancePlanned: "Calculada desde las paradas del viaje.",
    distanceActual: "Distancia real proyectada por el seguimiento.",
    eta: "Basado en la programación del viaje.",
    stopsAndCargos: "Elige una parada para operar cargas o registrar evidencia.",
    selectStop: "Selecciona una parada de la lista.",
    mobileDetailSheet: "Parada",
    actionsScope: "Registra la operación de la parada siguiente.",
    nextStepFallback: "Sin acciones pendientes",
    /** Portal cliente: lectura de estado (D11). Sin Iniciar/Registrar/Completar/falso. */
    clientScheduledTitle: "Programado",
    clientScheduledBody: "Tu envío está programado. Aún no sale.",
    clientInProgressTitle: "En camino",
    clientInProgressBody: "Tu envío está en camino.",
    clientCompletedTitle: "Completado",
    clientCompletedBody: "Tu envío ya llegó.",
    clientCancelledTitle: "Cancelado",
    clientCancelledBody: "Este envío fue cancelado.",
    clientDraftTitle: "En preparación",
    clientDraftBody: "Este envío aún no está programado. Consulta a tu oficina.",
    /** Título Z3a (F5/F7): no «Estado operativo» genérico. */
    openIncidentTitle: "Incidente abierto",
    openIncident:
      "Hay un incidente en bitácora. Ciérralo con una nota o revísalo antes de finalizar el viaje.",
    /**
     * F7.6: cuerpo de la franja; usa detalle del último incidente en timeline
     * cuando existe (sin endpoint nuevo).
     */
    openIncidentSummary: (detail?: string | null) => {
      const trimmed = detail?.trim();
      return trimmed && trimmed.length > 0
        ? trimmed
        : "Hay un incidente en bitácora. Ciérralo con una nota o revísalo antes de finalizar el viaje.";
    },
    incidentLabel: "Incidente",
    /** Chip de proyección T5 en eventos incident cuando ya no hay marca abierta. */
    incidentClosedChip: "Cerrado",
    /** F3d-5 / artboard: descripción del encabezado Bitácora. */
    timelineHasEvents: "Historial del viaje. Se actualiza en vivo.",
    stopRoleOrigin: "Llegada, cargas y salida de origen",
    stopRoleWaypoint: "Llegada y salida",
    stopRoleDestination: "Llegada y cierre en destino",
    cargoBlockedTitle: (stopLabel: string) =>
      `Completa las cargas en ${stopLabel}`,
    cargoBlockedBody: (count: number) =>
      count === 1
        ? "1 carga pendiente en esta parada antes de continuar."
        : `${count} cargas pendientes en esta parada antes de continuar.`,
    /** Conductor / sin trips.update: operación registra la carga (D11). */
    cargoBlockedTitleDriver: (stopLabel: string) =>
      `Operación registra la carga en ${stopLabel}`,
    cargoBlockedBodyDriver:
      "Operación registra la carga. Avísales para continuar.",
    cargoActionRequiresArrival:
      "Registra la llegada a esta parada para operar las cargas.",
    cargoBlockedBeforeDeparture:
      "Completa las cargas de esta parada antes de registrar salida o cierre.",
    cargoBlockedBeforeDepartureDriver:
      "Operación registra las cargas. Avísales para continuar.",
    /** Iniciar bloqueado: copy de dominio + escala (D10). Sin asignar/Confirmar. */
    startBlockedEscalatePatio: "Avisa a operación.",
    /**
     * PD7: no re-llegar si app/office ya registró stop_arrived en origen.
     */
    dispatchOriginAlreadyArrived:
      "La llegada a origen ya está registrada (app u oficina). No se vuelve a enviar; solo se despacha.",
    legendHelp: "¿Qué significan los estados?",
    timelineLocationSaved: "Ubicación registrada",
    timelineCause: (cause: string) => `Causa: ${cause}`,
    timelineMileage: (km: string) => `Km final: ${km}`,
    timelineActor: (actor: string) => `Registró: ${actor}`,
    updatedAgo: (ago: string) => `Actualizado ${ago}`,
    quickCloseTransition:
      "Completa sin registrar cada parada. Las no visitadas se completan automáticamente.",
    /** T4-043: mutex false_trip vs split activo (API 409 SPLIT_INCOMPATIBLE_WITH_FALSE_TRIP). */
    declareFalseTripBlockedBySplit:
      "Cancela el prorrateo activo antes de declarar viaje en falso.",
  },
  format: {
    cargoWeight: (kg: number) => `${kg.toLocaleString("es-MX")} kg`,
    cargoUnits: (count: number) => `${count} uds`,
    cargoFacts: (
      kg: number | null | undefined,
      units: number | null | undefined,
    ) => {
      const parts: string[] = [];
      if (kg != null && Number.isFinite(kg)) {
        parts.push(`${kg.toLocaleString("es-MX")} kg`);
      }
      if (units != null && Number.isFinite(units)) {
        parts.push(`${units} uds`);
      }
      return parts.length > 0 ? parts.join(" · ") : null;
    },
  },
  /**
   * F4b — Sheet «Planear retorno» + badges/candado/Qué sigue (PRD V3).
   * Retirados: planReturnRouteBanner / planReturnMultiCargoHint (banner Ruta F3b).
   */
  planReturn: {
    nextTitle: (cargo: string) => `Planear el retorno de ${cargo}`,
    nextBody: (stop: string) =>
      `El cliente la rechazó en ${stop} y va a bordo. Indica a dónde regresa: sin retorno no se puede finalizar el viaje.`,
    lockDestination: (cargo: string) =>
      `Para finalizar el viaje, planea el retorno de ${cargo}.`,
    badgeOnBoard: "Devuelta · a bordo",
    badgeGoesTo: (lugar: string) => `Devuelta · regresa a ${lugar}`,
    bitacora: (lugar: string, when: string) =>
      `Retorno planeado · ${lugar} ${when}`,
    bitacoraWhenAtEnd: "al final del recorrido",
    bitacoraWhenBefore: "antes de seguir",
    bitacoraMeta: (km: string, user: string) => `+${km} km · ${user}`,
    afterSaveNextHint: (lugar: string, when: string, next: string) =>
      `Retorno planeado a ${lugar} ${when}. Sigue a ${next}.`,
    toastSaved: "Retorno planeado",
    /** Replan OK pero POST Bitácora falló (no revertir replan). */
    toastBitacoraPending: "Retorno guardado; bitácora pendiente",
    toastBitacoraPendingDescription:
      "El replan se guardó. No se pudo registrar en Bitácora; revisa Seguimiento.",
  },
  planReturnSheet: {
    title: "Planear retorno",
    cargoLine: (nombre: string, cantidad: string, peso: string) => {
      const parts = [nombre, cantidad, peso].filter((p) => p.trim().length > 0);
      return parts.join(" · ");
    },
    rejectedSubtitle: (parada: string, hora: string, unidad: string) =>
      `Rechazada en ${parada} a las ${hora}. Va a bordo de ${unidad}.`,
    whereSection: "¿A dónde regresa?",
    wherePickedUpBadge: "Donde se recogió",
    whereOther: "Otro lugar",
    whereOtherHint: "Busca en el catálogo o crea una ubicación.",
    whenSection: "¿Cuándo?",
    whenAtEnd: "Al final del recorrido",
    whenAtEndEffect: (
      cargaPendiente: string,
      siguienteParada: string,
      lugarRetorno: string,
    ) =>
      `Primero entrega ${cargaPendiente} en ${siguienteParada}. ${lugarRetorno} pasa a ser el destino.`,
    whenBeforeNext: (siguienteParada: string) =>
      `Antes de seguir a ${siguienteParada}`,
    whenBeforeNextEffect: (lugarRetorno: string, siguienteParada: string) =>
      `Regresa ahora a ${lugarRetorno} y después continúa a ${siguienteParada}.`,
    noPendingTitle: "Ya no quedan entregas",
    noPendingEffectDestination: (lugar: string) =>
      `${lugar} pasa a ser el destino del viaje.`,
    noPendingEffectRejected: (paradaRechazo: string) =>
      `${paradaRechazo} queda como escala visitada.`,
    noPendingEffectClose: (lugar: string) =>
      `Al llegar a ${lugar}, el viaje se cierra con normalidad.`,
    /** F5d-c / PRD: empty mentiroso cuando hay gap multi-unload. */
    missingDeliveryTitle: "Hay cargas sin entrega planificada",
    missingDeliveryBody:
      "Indica la entrega de cada carga activa en Cargas antes de planear el retorno.",
    goToCargos: "Ir a Cargas",
    impactDistance: "Recorrido",
    impactArrival: (lugar: string) => `Llega a ${lugar}`,
    impactStops: "Paradas",
    impactStopsBefore: (n: number) => `antes ${n}`,
    impactEstimatedHint: "Estimado",
    routePreviewTitle: "Así queda la ruta",
    routePreviewEstimatedLabel: "Llegada estimada",
    routePreviewArrived: "Llegó",
    routePreviewDeparted: "Salió",
    stopReturnLabel: "Retorno",
    stopReceives: (carga: string, cantidad: string) =>
      `Recibe de vuelta ${carga}${cantidad ? ` · ${cantidad}` : ""}`,
    stopReceivesShort: (carga: string) => `recibe ${carga}`,
    adjustRate: "Ajustar la tarifa del viaje",
    adjustRateHint: "Solo si el retorno cambia lo acordado con el cliente.",
    adjustRateCurrent: (monto: string) => `Actual ${monto}`,
    rateField: "Tarifa del viaje",
    rateBefore: (monto: string) =>
      `Antes ${monto}. Es la que usará la factura sustituta.`,
    fiscalStamped: (folio: string) =>
      `La factura ${folio} ya está timbrada. Al guardar, el viaje queda en atención fiscal y la factura se sustituye después. No detiene el retorno.`,
    footerEditRoute: "Editar en Ruta",
    footerCancel: "Cancelar",
    footerSave: "Guardar retorno",
    missingDestination: "Elige a dónde regresa la carga.",
    missingPickup: "No se encontró el lugar de recogida de esta carga.",
    saveError: "No se pudo guardar el retorno. Intenta de nuevo.",
    /** M2 — motivo en la hoja (sin segundo diálogo). */
    reasonRequired: "Indica el motivo del cambio (mínimo 5 caracteres).",
    /** M2 — replan ok, patch de tarifa falló. */
    rateFailedRouteSaved:
      "El retorno ya quedó en la ruta. No se pudo actualizar la tarifa; ajústala en Costos.",
  },
  error: {
    startRequiresScheduled: "Requiere estado Programado.",
    arriveRequiresInProgress: "Requiere viaje En Ruta y parada pendiente.",
    departRequiresEscala: "Requiere escala con llegada registrada.",
    closeRequiresDestination: "Requiere llegada en destino.",
    registerRequiresInProgress: "Requiere viaje En Ruta.",
  },
} as const;
