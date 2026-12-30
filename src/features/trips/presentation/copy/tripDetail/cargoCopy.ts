/**
 * Namespace: trips.copy.tripDetail.cargo.*
 * Léxico operativo (handoff Capa 1 D10) — superficie de lectura: carga / recogida / entrega.
 * Sin TI («vincular», «pickup») ni ruido SAT en lectura del tab.
 */
export const cargoCopy = {
  section: {
    list: "Cargas del viaje",
    detail: "Detalle de la carga",
    route: "Dónde va",
    pickup: "Recogida",
    delivery: "Entrega",
    quantities: "Cantidades",
    insurance: "Seguro",
    notes: "Notas",
    /** Usado en Seguimiento (cargas en parada). */
    atStop: "Cargas en esta parada",
    cargoTimeline: "Hitos de carga",
    /** Franja 3 cells Operate (artboard Cargas). */
    summary: "Resumen de cargas",
  },
  hint: {
    /** Una sola línea above-the-fold (planeación vs Seguimiento). */
    list: "Planeación de cargas. Recogida y entrega se registran en Seguimiento.",
    /** K-19: viaje completado — solo corrección Carta Porte. */
    listCompleted:
      "El viaje está completado: aquí solo corriges lo que lleva la Carta Porte.",
    selectCargo: "Selecciona una carga de la lista.",
    /**
     * Pie del panel solo mid-trip / cuando se puede operar.
     * Evita duplicar `hint.list` en draft/scheduled.
     */
    manageInTracking:
      "El estado en patio se actualiza en Seguimiento al registrar recogida o entrega.",
    trackingManageCargo:
      "Registra recogida, tránsito, entrega o incidencias de cada carga.",
    trackingViewCargo: "Estado actual de las cargas del viaje.",
    reviewPlanning: "Revisa la planeación de cargas.",
    cargoTimeline: "Estado y hitos de las cargas del viaje.",
    pendingBeforeDeparture:
      "Opera las cargas pendientes en esta parada antes de registrar salida o cierre del viaje.",
    mobileDetailSheet: "Detalle de planeación",
    /** Mid-trip: append permitido, edición estructural no. */
    appendOnlyBanner:
      "En ruta solo puedes agregar cargas. Para corregir o eliminar, el viaje debe estar en reserva o programado.",
    /**
     * Q6 / DOM: solo con CFDI de flete stamped|cancellation_pending.
     * Sin factura o sin flete timbrado → no usar este hint.
     */
    appendFiscalAttentionHint:
      "Al agregar la carga se marcará Atención fiscal (hay CFDI de flete vigente). La operación puede continuar; sustituye la factura después.",
    statusInTracking: "Estado en patio",
  },
  /** Cards resumen Operate (F4b artboard). */
  summary: {
    cargosTitle: "Cargas",
    noVehicleValue: "Sin unidad asignada",
    noVehicleDetail: "Asigna flota para ver la capacidad.",
    /** Conductor: la unidad la asigna la oficina. */
    noVehicleDetailDriver: "Avisa a operación.",
    /** Cliente: la unidad del viaje, sin capacidad ni acciones de oficina. */
    clientUnit: (unitNumber: string) => `Unidad ${unitNumber}`,
    clientUnitPending: "Unidad por asignar",
    clientNoWeight: "Peso sin registrar",
    percentOfCapacity: (percentage: number, unitNumber: string) =>
      `${percentage.toFixed(0)}% de la capacidad de ${unitNumber}`,
    loadedOfCapacityKg: (loaded: string, capacity: string) =>
      `${loaded} de ${capacity} kg`,
    loadedOnlyKg: (loaded: string) => `${loaded} kg`,
    cargosLine: (count: number, units: number) => {
      const countPart = `${count} ${count === 1 ? "carga" : "cargas"}`;
      if (units <= 0) return countPart;
      return `${countPart} · ${units.toLocaleString("es-MX")} uds`;
    },
    pickedUpAt: (stopLabel: string) => `Recogidas en ${stopLabel}`,
    totalWeightDetail: (weightKg: number) =>
      `${weightKg.toLocaleString("es-MX")} kg en total`,
    emptyCargosDetail: "No bloquea confirmar ni iniciar",
    yardLine: (inTransit: number, delivered: number) =>
      `${inTransit.toLocaleString("es-MX")} en tránsito · ${delivered.toLocaleString("es-MX")} entregadas`,
    yardEmpty: "—",
    yardHint:
      "Se actualiza al registrar recogida o entrega en Seguimiento",
  },
  /** Columnas EntityListTable (Est-Cargas*). */
  table: {
    cargo: "Carga",
    weightKg: "Peso (kg)",
    route: "Dónde va",
    status: "Estado",
    ariaLabel: "Cargas del viaje",
  },
  alert: {
    noPickupTitle: "Falta parada de recogida",
    noPickupBody: (count: number) =>
      count === 1
        ? "1 carga no tiene parada de recogida."
        : `${count} cargas no tienen parada de recogida.`,
    noDeliveryTitle: "Falta entrega planificada",
    /** F5d-c / PRD: banner con ≥2 unloads. */
    noDeliveryTitleMultiUnload: "Falta indicar la entrega",
    noDeliveryBody: (count: number) =>
      count === 1
        ? "1 carga no tiene entrega planificada."
        : `${count} cargas no tienen entrega planificada.`,
    /**
     * Residual con 1 unload (ensure API no sanó: p. ej. descarga no operable).
     * No vender «agregar y asignar» — el servidor defaulta delivery cuando puede.
     */
    noDeliveryBodySingleUnload: (count: number) =>
      count === 1
        ? "1 carga no tiene entrega planificada. Con una sola descarga el sistema la registra en destino cuando esa parada es operable; si falta, revisa la Ruta o agrega otra descarga."
        : `${count} cargas no tienen entrega planificada. Con una sola descarga el sistema las registra en destino cuando esa parada es operable; si faltan, revisa la Ruta o agrega otra descarga.`,
    unresolvedTitle: "Carga sin parada de la ruta",
    unresolvedMovementBody: (count: number) =>
      count === 1
        ? "1 carga no coincide con una parada de la ruta."
        : `${count} cargas no coinciden con una parada de la ruta.`,
    /** @deprecated Preferir títulos específicos; se mantiene por compat. */
    reviewTitle: "Falta entrega planificada",
    /**
     * F7 / QC-ENT-1: hay ≥1 delivery y la suma no cubre el total.
     * Soft — no apaga el chip Cargas ni bloquea Guardar.
     * Draft/scheduled: CTA «Corregir carga» + «completar después».
     */
    underAllocatedTitle: "Falta asignar el resto de la carga",
    underAllocatedBody: (count: number, remainderLine: string) =>
      count === 1
        ? `Faltan ${remainderLine} por asignar a una entrega. Puedes guardar y completar después.`
        : `${count} cargas tienen entregas parciales: faltan ${remainderLine} por asignar. Puedes guardar y completar después.`,
    /**
     * F7c / ACEPTO CEO A: mid-trip solo lectura — sin «completar después»,
     * sin CTA Corregir; explica que solo se pueden agregar cargas nuevas.
     */
    underAllocatedBodyMidTrip: (count: number, remainderLine: string) =>
      count === 1
        ? `Faltan ${remainderLine} por asignar a una entrega. En ruta no se puede corregir la carga existente; solo puedes agregar cargas nuevas.`
        : `${count} cargas tienen entregas parciales: faltan ${remainderLine} por asignar. En ruta no se puede corregir la carga existente; solo puedes agregar cargas nuevas.`,
  },
  action: {
    addCargo: "Agregar carga",
    editCargo: "Editar carga",
    removeCargo: "Eliminar carga",
    confirmRemoveTitle: "¿Eliminar esta carga?",
    confirmRemoveBody:
      "Se quitará de la planeación del viaje. Esta acción no se puede deshacer.",
    confirmRemove: "Eliminar",
    keepCargo: "Conservar",
    goToRoute: "Ir a Ruta",
    fixFirstCargo: "Corregir carga",
    /** F5d-c / PRD: CTA del banner multi-unload. */
    indicateDelivery: "Indicar entrega",
    retry: "Reintentar",
    actionDisabledNotAtStop: "Registra llegada en esta parada para operar",
    deliver: "Entregar",
    pickup: "Recoger",
    return: "Devolver",
    cancel: "Cancelar",
    completePickupHere: "Recoger aquí",
    completeDeliveryHere: "Entregar aquí",
    /**
     * Confirmaciones Operate (Seguimiento) — opción B ampliada:
     * Entregar + Devolver + Cancelar + Recoger. Cuerpos citan descripción (P2).
     */
    confirmPickupTitle: "¿Registrar la recogida de esta carga?",
    confirmPickupBody: (description?: string | null) =>
      description
        ? `«${description}» se marcará en tránsito en esta parada. Esta acción no se puede deshacer desde Seguimiento.`
        : "Se marcará en tránsito en esta parada. Esta acción no se puede deshacer desde Seguimiento.",
    confirmPickup: "Recoger",
    confirmDeliverTitle: "¿Registrar la entrega de esta carga?",
    confirmDeliverBody: (description?: string | null) =>
      description
        ? `«${description}» se marcará como entregada en esta parada. Esta acción no se puede deshacer desde Seguimiento.`
        : "Se marcará como entregada en esta parada. Esta acción no se puede deshacer desde Seguimiento.",
    confirmDeliver: "Entregar",
    confirmReturnTitle: "¿Marcar esta carga como devuelta?",
    confirmReturnBody: (description?: string | null) =>
      description
        ? `«${description}» quedará a bordo. Después debes planear el retorno al origen. Esta acción no se puede deshacer desde Seguimiento.`
        : "La carga quedará a bordo. Después debes planear el retorno al origen. Esta acción no se puede deshacer desde Seguimiento.",
    confirmReturn: "Devolver",
    confirmCancelTitle: "¿Cancelar esta carga?",
    confirmCancelBody: (description?: string | null) =>
      description
        ? `«${description}» quedará cancelada y no se entregará en este viaje. Esta acción no se puede deshacer desde Seguimiento.`
        : "La carga quedará cancelada y no se entregará en este viaje. Esta acción no se puede deshacer desde Seguimiento.",
    confirmCancel: "Cancelar carga",
    /** Descartar confirmación Operate (misma idea que Conservar en Eliminar carga). */
    keepOperateState: "Conservar estado",
  },
  state: {
    emptyTitle: "Sin cargas registradas",
    emptyDescription:
      "Agrega la carga que saldrá de la parada de recogida. No bloquea confirmar ni iniciar.",
    emptyNoPickupTitle: "Falta una parada de recogida",
    emptyNoPickupDescription:
      "Agrega una parada de recogida en Ruta antes de registrar cargas.",
    loadError: "No se pudieron cargar las cargas del viaje.",
    noPickupStops: "No hay paradas con operación de recogida en este viaje.",
    emptyAtStopTitle: "Sin cargas en esta parada",
    emptyAtStopHint:
      "Agrega cargas desde el tab Cargas cuando haya una parada de recogida.",
    emptyDeliveryAtStopTitle: "Sin cargas pendientes de entrega",
    emptyDeliveryAtStopHint:
      "Las cargas en tránsito aparecerán aquí para registrar entrega.",
    missingPickup: "Sin recogida",
    missingDelivery: "Sin entrega",
    /** Lectura histórica cuando ya entregó/cerró sin parada planificada. */
    missingDeliveryHistorical: "Sin parada de entrega planificada",
    /**
     * Alias UI de `pending` en draft/scheduled (Q9e / D51).
     * No es enum API — el dominio sigue siendo `pending`.
     */
    planned: "Planeada",
  },
  label: {
    totalWeight: "Peso",
    insuranceValue: "Valor del seguro",
    insurer: "Aseguradora",
    policy: "Póliza",
    origin: "Origen",
    destination: "Destino",
    waypoint: "Escala",
    pickupStop: "Parada de recogida",
    deliveryStop: "Parada de entrega",
    noMerchandise: "Sin cargas",
    hazardous: "Peligroso",
    hazardousCode: "Clave material",
    packagingType: "Embalaje",
    packagingDescription: "Descripción embalaje",
    defaultUnits: "uds",
    pickupCompleted: "Recogida registrada",
    deliveryCompleted: "Entrega registrada",
    pickedUpAt: "Recogida",
    deliveredAt: "Entregada",
    weight: "Peso",
    units: "Unidades",
    volume: "Volumen",
    notes: "Notas",
    specialInstructions: "Instrucciones",
    status: "Estado",
  },
  toast: {
    delivered: "Carga marcada como entregada",
    deliverError: "Error",
    pickup: "Carga marcada en tránsito",
    pickupError: "No se pudo registrar la recogida",
    returned: "Carga marcada como devuelta",
    returnError: "No se pudo registrar la devolución",
    cancelled: "Carga cancelada",
    cancelError: "No se pudo cancelar la carga",
    cargoAdded: "Carga agregada",
    cargoAddError: "No se pudo agregar la carga",
    cargoStopUnresolved:
      "No se pudo asociar la carga a una parada del viaje. Revisa la ruta e intenta de nuevo.",
    cargoUpdated: "Carga actualizada",
    cargoUpdateError: "No se pudo actualizar la carga",
    cargoPickupReassignError: "No se pudo cambiar la parada de carga",
    cargoPickupMovementMissing:
      "No se encontró el movimiento de carga para reasignar la parada.",
    cargoDeliveryReassignError: "No se pudo cambiar la parada de entrega",
    cargoDeliveryMovementMissing:
      "No se encontró el movimiento de entrega para reasignar la parada.",
    cargoRemoved: "Carga eliminada",
    cargoRemoveError: "No se pudo eliminar la carga",
    cargoRemoveForbidden:
      "No tienes permiso para eliminar cargas. Pídeselo a un administrador o gerente.",
    cargoRemoveNetworkError:
      "No se pudo eliminar la carga. Revisa tu conexión e intenta de nuevo.",
    cargoDeliveryAdded: "Entrega agregada",
    cargoDeliveryAddError: "No se pudo agregar la entrega",
    /**
     * API `CARGO_STOP_NOT_OPERABLE` (400): parada completed/skipped o no operable.
     */
    cargoStopNotOperable:
      "Esa parada ya no admite esta operación. Elige una parada pendiente o en visita activa.",
    saveErrorSeeInline: "Revisa el mensaje detallado en el formulario.",
    movementCompleted: "Operación registrada en parada",
    movementError: "No se pudo completar la operación",
  },
  /** Franja capacidad vs cargado (advisory; sin gate duro). */
  capacity: {
    title: "Peso cargado",
    unknownTitle: "Sin capacidad registrada para esta unidad",
    unknownBody:
      "No podemos avisarte si el peso de las mercancías supera lo que admite la unidad.",
    /** Viaje aún mutable (draft / scheduled / in_progress). */
    overCapacityHint:
      "Baja el peso de las mercancías o cambia la unidad en Operación.",
    /** Viaje cerrado (completed / cancelled): solo lectura histórica. */
    overCapacityHintReadonly:
      "El peso cargado superó la capacidad registrada de la unidad.",
    usage: (percentage: number) => `${percentage.toFixed(0)} % ocupado`,
    loadedOfCapacity: (loaded: string, capacity: string) =>
      `${loaded} de ${capacity}`,
    available: (formatted: string) => `Quedan ${formatted}`,
    excess: (formatted: string) => `Se pasa por ${formatted}`,
    vehicleSubtitle: (unitNumber: string, brand: string, model: string) =>
      `${unitNumber} · ${brand} ${model}`,
    /** Capacidad en toneladas → kg para comparar con mercancías. */
    formatWeight: (weightKg: number) => {
      if (weightKg >= 1000) {
        return `${(weightKg / 1000).toLocaleString("es-MX", { maximumFractionDigits: 2 })} t`;
      }
      return `${weightKg.toLocaleString("es-MX")} kg`;
    },
  },
  format: {
    cargoCount: (count: number) =>
      `${count} ${count === 1 ? "carga" : "cargas"}`,
    metaLine: (count: number, weightKg: number) => {
      const countPart = `${count} ${count === 1 ? "carga" : "cargas"}`;
      if (count > 0 && weightKg <= 0) {
        return `${countPart} · sin peso capturado`;
      }
      if (weightKg <= 0) return countPart;
      return `${countPart} · ${weightKg.toLocaleString("es-MX")} kg`;
    },
    /** Pie de tabla artboard (columna Carga): N cargas · M uds o meta sin peso. */
    tableFooterPrimary: (count: number, units: number, weightKg: number) => {
      const countPart = `${count} ${count === 1 ? "carga" : "cargas"}`;
      if (units > 0) {
        return `${countPart} · ${units.toLocaleString("es-MX")} uds`;
      }
      if (count > 0 && weightKg <= 0) {
        return `${countPart} · sin peso capturado`;
      }
      return countPart;
    },
    stopNumber: (displayOrder: number) => `Parada #${displayOrder}`,
    stopLabelFallback: (stopIndex: number) => `Parada #${stopIndex + 1}`,
    volume: (volume: string | number) => `${volume} m³`,
    routeSummary: (pickupLabel: string, deliveryLabel: string) =>
      `${pickupLabel} → ${deliveryLabel}`,
    pickupAtStop: (stopLabel: string) => `Recoge: ${stopLabel}`,
    deliveryAtStop: (stopLabel: string) => `Entrega: ${stopLabel}`,
    weightKg: (kg: number) => `${kg.toLocaleString("es-MX")} kg`,
    kgNumber: (kg: number) => kg.toLocaleString("es-MX"),
    unitsCount: (units: number) => `${units} uds`,
    quantitiesLine: (parts: readonly string[]) => parts.join(" · "),
    movementCompletedAt: (actionLabel: string, time: string) =>
      `${actionLabel} ${time}`,
    movementPending: "Pendiente",
  },
} as const;
