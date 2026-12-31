/**
 * Copy — Monitoreo GPS / mapa de flota / historial.
 */

export const monitoringCopy = {
  /** Página de presentación (DC4 · X8) — ancla GPS-Admin / GPS-Equipo. */
  presentation: {
    badgeType: "Complemento",
    badgeNotIncluded: "No incluido en tu plan",
    title: "Monitoreo GPS",
    lead: "Ve dónde está cada unidad, revisa su recorrido y recibe alertas cuando algo sale de lo normal, sin salir de tlamx.",
    ctaRequest: "Solicitar activación",
    ctaSecondary: "Ver mis complementos",
    mailtoHint:
      "Se abre tu correo con un mensaje para billing@boeltech.com con el nombre de tu empresa y tu usuario. Boeltech te contacta para cotizar según tu flota.",
    askAdminTitle: "Pide a un administrador que lo active",
    askAdminBody:
      "Solo un administrador de tu empresa puede solicitar complementos a Boeltech. Compártele esta pantalla.",
    includesTitle: "Qué incluye",
    includes: {
      fleetMap: {
        title: "Mapa de flota",
        body: "Todas tus unidades en un mapa, con su estado: en movimiento, detenida o sin señal.",
      },
      history: {
        title: "Historial de recorrido",
        body: "Por dónde pasó cada unidad y cuándo, para aclarar retrasos con tu cliente.",
      },
      alerts: {
        title: "Alertas GPS",
        body: "Exceso de velocidad, parada prolongada y pérdida de señal, con umbrales por empresa.",
      },
    },
    howTitle: "Cómo se activa",
    how: {
      step1: {
        title: "Solicitas la activación",
        body: "Desde esta pantalla. Solo un administrador puede hacerlo.",
      },
      step2: {
        title: "Boeltech te da e instala el dispositivo",
        body: "Cotizamos según tu flota, te entregamos el GPS y lo instalamos. Un equipo tuyo solo se vincula si es compatible con nuestro servidor (sujeto a revisión de compatibilidad).",
      },
      step3: {
        title: "Vinculas cada unidad",
        body: "En la ficha de la unidad, con el IMEI del dispositivo.",
      },
    },
  },
  /** Kill-switch (DC7 · X9) — sin API/entorno. */
  unavailable: {
    title: "Monitoreo GPS no está disponible por ahora",
    body: "Tu información y la configuración de tus unidades se conservan. Si lo necesitas con urgencia, escribe a soporte.",
  },
  fleet: {
    title: "Mapa de flota",
    refresh: "Actualizar",
    context: {
      online: (n: number) => `${n} en línea`,
      stale: (n: number) => `${n} intermitente${n === 1 ? "" : "s"}`,
      offline: (n: number) => `${n} sin señal`,
      waiting: (n: number) => `${n} sin primera señal`,
      /** Hora de la consulta, no de los datos de las unidades. */
      fetched: (relative: string) => `Consultado ${relative}`,
      loading: "Cargando…",
      noConnection: "Sin conexión con el rastreo",
      sinceTime: (time: string) => `las ${time}`,
      sinceDate: (date: string) => `el ${date}`,
      noNewDataSince: (since: string) => `Sin datos nuevos desde ${since}`,
    },
    searchPlaceholder: "Buscar unidad o placa…",
    searchAria: "Buscar unidad por número o placa",
    collapsePanel: "Ocultar lista",
    expandPanel: "Mostrar lista",
    panelTitle: "Unidades",
    linked: (n: number) => (n === 1 ? "1 vinculada" : `${n} vinculadas`),
    shownOf: (shown: number, total: number) => `${shown} de ${total}`,
    filtersAria: "Filtrar unidades",
    filters: { all: "Todas", offline: "Sin señal" },
    groups: {
      attention: "Requieren atención",
      rest: "Resto de la flota",
      waiting: "Esperando la primera señal",
    },
    attentionSummary: (n: number) =>
      n === 1 ? "1 requiere atención" : `${n} requieren atención`,
    waitingHint:
      "La primera señal llega cuando el vehículo enciende en una zona con cobertura.",
    noData: "sin datos",
    unreadAlerts: (n: number) =>
      n === 1 ? "1 alerta sin leer" : `${n} alertas sin leer`,
    staleDetail: (time: string) => `Señal intermitente · última ${time}`,
    stoppedDetail: (time: string) => `Detenida · último reporte ${time}`,
    stoppedAt: (place: string) => `Detenida en ${place}`,
    /** Le sigue «desde…», que va aparte para no cortarse. */
    insidePlace: (place: string) => `En ${place}`,
    since: {
      atTime: (time: string) => `desde las ${time}`,
      onDate: (date: string, time: string) => `desde el ${date}, ${time}`,
      approximateTime: (time: string) => `desde ${time}`,
      approximate: (time: string) => `aprox.\u00a0${time}`,
    },
    lastPosition: (time: string) => `Última posición · ${time}`,
    lastReport: (time: string) => `Último reporte: ${time}`,
    maxSpeed: (kmh: number) => `máx. ${Math.round(kmh)} km/h`,
    duration: (minutes: number) => {
      if (minutes < 60) return `${minutes} min`;
      const rest = minutes % 60;
      return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ""}`;
    },
    /** Le sigue el término buscado. */
    noResultsTitle: "Ninguna unidad coincide con",
    noResultsHint: "Revisa el número o la placa.",
    clearSearch: "Limpiar",
    noOfflineTitle: "Ninguna unidad sin señal",
    showAll: "Ver todas",
    emptyTitle: "Aún no hay equipos GPS vinculados",
    emptyDescription:
      "Vincula un equipo desde la ficha de cada vehículo para verlo aquí.",
    emptyCta: "Ir a Vehículos",
    errorTitle: "No se pudo conectar al servicio de rastreo",
    errorBody: "No hay posiciones para mostrar.",
    trackingDownTitle: "El rastreo no responde",
    trackingDownBody: (since: string, relative: string) =>
      `Ves la última posición conocida. Sin datos nuevos desde ${since}, ${relative}.`,
    errorDisabled:
      "Monitoreo GPS no está disponible por ahora. Tu información y la configuración de tus unidades se conservan.",
    errorNotEntitled:
      "El complemento Monitoreo GPS no está contratado.",
    retry: "Reintentar",
    loadingAria: "Cargando posiciones de flota",
    speed: (kmh: number) => `${Math.round(kmh)} km/h`,
    viewVehicle: "Ver vehículo",
    viewHistory: "Ver historial",
    /** Ficha de la unidad elegida. */
    detail: {
      title: (unit: string) => `Detalle de ${unit}`,
      close: "Cerrar detalle",
      atTime: (time: string) => `de las ${time}`,
      onDate: (date: string) => `del ${date}`,
      currentData: (when: string, age: string) => `Datos ${when} · ${age}`,
      lastReport: (time: string, age: string) =>
        `Último reporte: ${time} · ${age}`,
      lastSignal: (time: string, age: string) =>
        `Última señal: ${time} · ${age}`,
      lastData: (time: string, age: string) => `Último dato: ${time} · ${age}`,
      notCurrent: "No son datos actuales.",
      trackingDown: "El rastreo no responde.",
      noLocation:
        "Sin ubicación por ahora. Aparecerá cuando el equipo envíe su primera posición.",
      address: "Dirección aproximada",
      lastAddress: "Última dirección aproximada",
      lastPlace: (place: string) => `Última posición en ${place}`,
      addressSearching: "Buscando dirección…",
      addressNotFound: "No se encontró la dirección. Usa las coordenadas.",
      coordinates: "Coordenadas",
      lastCoordinates: "Últimas coordenadas",
      copy: "Copiar",
      copied: "Coordenadas copiadas",
      copiedOld: (when: string, age: string) =>
        `Coordenadas copiadas. Son ${when}, ${age}.`,
      copyFailed: "No se pudieron copiar",
      battery: "Batería del GPS",
      odometer: "Odómetro GPS",
      odometerNote: "No es el del tablero",
      odometerHintLabel: "Por qué puede faltar el odómetro",
      odometerHint:
        "Si el equipo estuvo antes en otra unidad, sus kilómetros no se muestran.",
      unavailable: "No disponible",
      batteryAndOdometer: "Batería y odómetro",
      noSignalData: "Sin datos por falta de señal",
    },
    mapLoading: "Cargando el mapa…",
    mapUnavailableTitle: "No se pudo cargar el mapa",
    mapUnavailableBody: "La lista de unidades sigue al día.",
    zoomIn: "Acercar",
    zoomOut: "Alejar",
    center: "Centrar la flota",
    legendTitle: "Leyenda",
    legend: {
      alert: "Con alerta",
      group: "Grupo de unidades",
      place: "Lugar real",
    },
    groupTag: (n: number) => `${n} unidades`,
    groupLabel: (n: number, withAlert: number) =>
      `Grupo de ${n} unidades${withAlert > 0 ? `, ${withAlert} con alerta` : ""}. Acercar`,
    /** Estado de la unidad en mapa y lista (señal + movimiento). */
    signal: {
      moving: "En movimiento",
      stopped: "Detenida",
      online: "En línea",
      stale: "Señal intermitente",
      offline: "Sin señal",
      waiting: "Esperando la primera señal",
    },
    sheetSize: {
      peek: "Lista de unidades, mínima",
      half: "Lista de unidades, media",
      full: "Lista de unidades, completa",
    },
    sheetHint: "Cambiar tamaño",
    /** Usados también por las tarjetas GPS del viaje. */
    status: {
      online: "En línea",
      stale: "Señal intermitente",
      offline: "Sin señal",
    },
    movement: {
      moving: "En movimiento",
      stopped: "Detenido",
      empty: "—",
    },
    addressUnavailable: "Dirección no disponible",
  },
  /** Geocercas · lista y ficha. */
  geofences: {
    title: "Geocercas",
    context: (total: number, clients: number, yards: number) => {
      const types = [
        clients > 0 ? `${clients} cliente${clients === 1 ? "" : "s"}` : null,
        yards > 0 ? `${yards} patio${yards === 1 ? "" : "s"}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      const count = `${total} geocerca${total === 1 ? "" : "s"}`;
      return types ? `${count} · ${types}` : count;
    },
    searchPlaceholder: "Buscar geocerca…",
    searchAria: "Buscar geocerca",
    create: "Nueva geocerca",
    edit: "Editar",
    type: { yard: "Patio", client: "Cliente" },
    summary: (type: string, radius: string) => `${type} · ${radius} m`,
    emptyTitle: "Aún no tienes geocercas",
    emptyBody:
      "Marca tus patios y clientes para saber dónde está detenida cada unidad.",
    emptyReadOnlyTitle: "Aún no hay geocercas",
    emptyReadOnlyBody: "Las crea un administrador o gerente.",
    noVehicles:
      "Aún no hay unidades con GPS. Puedes preparar tus geocercas; funcionarán al vincular un equipo.",
    loadError: "No se pudieron cargar las geocercas",
    loadingAria: "Cargando geocercas",
    mapUnavailable: "No se pudo cargar el mapa.",
    mapUnavailableEdit:
      "No se pudo cargar el mapa. Para crear o cambiar una geocerca necesitas verlo.",
    missing: "Esta geocerca ya no existe. Alguien la eliminó.",
    backToList: "Volver a geocercas",
    /** Le sigue el término buscado, entre comillas. */
    noResults: "Ninguna geocerca coincide con",
    mobileReadOnly:
      "Para crear o cambiar geocercas usa una computadora o tableta.",
    detail: {
      hereNow: "Aquí ahora",
      hereNowLoading: "Consultando unidades",
      stopped: (n: number) =>
        n === 0
          ? "Ninguna unidad con señal está detenida aquí"
          : n === 1
            ? "1 unidad detenida"
            : `${n} unidades detenidas`,
      /** Sin señal actual: nunca se suma a la cifra de arriba. */
      lastKnown: (n: number, age: string, isExtra: boolean) => {
        const who = isExtra ? `${n} más` : n === 1 ? "1 unidad" : `${n} unidades`;
        return n === 1
          ? `${who} tiene aquí su última posición conocida, de ${age}. No sabemos si sigue.`
          : `${who} tienen aquí su última posición conocida. No sabemos si siguen.`;
      },
      trackingDown:
        "El rastreo no responde. No sabemos qué unidades están aquí ahora.",
      unknown: "No sabemos qué unidades están aquí ahora.",
      noLongStop: "Aquí no se avisa por parada prolongada.",
      createdBy: (person: string | null, date: string) =>
        person ? `Creada por ${person} el ${date}` : `Creada el ${date}`,
    },
    more: "Más",
    /** Oferta de encender «Parada prolongada», al inicio de la lista. */
    longStopOffer: {
      title: "Ya puedes encender “Parada prolongada”",
      body: (minutes: number) =>
        `Te avisa cuando una unidad lleva más de ${minutes} min detenida fuera de tus patios y clientes. Un cliente sin geocerca también avisará.`,
      turnOn: "Encender",
      notNow: "Ahora no",
      askAdmin: "Pídelo a un administrador.",
      turnedOn: "Parada prolongada encendida",
    },
    form: {
      editTitle: (name: string) => `Editar ${name}`,
      search: "Buscar lugar",
      searchHelp:
        "Busca un domicilio guardado o una dirección, o haz clic en el mapa.",
      searchClear: "Quitar lugar",
      searchResults: "Lugares encontrados",
      searching: "Buscando…",
      searchEmpty: "Sin resultados. Prueba otro término o haz clic en el mapa.",
      searchError: "No se pudo completar la búsqueda. Intenta de nuevo.",
      searchPartialError: "Parte de la búsqueda no respondió.",
      cityOnly: "Solo ciudad",
      coordinates: "Coordenadas",
      coordinatesPlaceholder: "Latitud, longitud",
      name: "Nombre",
      namePlaceholder: "Ej. Patio Norte",
      type: "Tipo",
      typeHint: {
        yard: "Tu base, pensión o taller.",
        client: "Donde cargas o descargas.",
      },
      radius: "Radio (m)",
      radiusHelp:
        "Entre 100 y 1,000 m. Revisa que el círculo no alcance la avenida ni al vecino.",
      radiusDown: "Bajar 50 m",
      radiusUp: "Subir 50 m",
      appliesToAll: "Aplica a todas tus unidades con GPS.",
      addressUntouched: (owner: string) =>
        `Mover el punto aquí no cambia el domicilio de ${owner}${owner.endsWith(".") ? "" : "."}`,
      save: "Guardar geocerca",
      saving: "Guardando…",
      cancel: "Cancelar",
      created: "Geocerca creada",
      updated: "Geocerca actualizada",
      reviewPoint: {
        lead: "Revisa el punto.",
        body: "Muévelo a la entrada o al patio de maniobras si no está ahí.",
      },
      addressWithoutPoint:
        "Este domicilio no tiene punto en el mapa. Haz clic en el mapa para ponerlo.",
      billingAddress:
        "Domicilio de facturación: confirma que ahí se carga o descarga.",
      addressTaken: (name: string) =>
        `Este domicilio ya tiene una geocerca: ${name}.`,
      seeGeofence: "Ver geocerca",
      addressInvalid: "No se puede usar este domicilio para una geocerca.",
      saveFailed:
        "No se pudo guardar la geocerca. Tus datos siguen aquí; intenta de nuevo.",
      limit: (limit: number) =>
        `Llegaste al máximo de ${limit} geocercas. Elimina una que ya no uses para crear otra.`,
      conflict: (person: string | null) =>
        `${person ?? "Alguien"} cambió esta geocerca mientras la editabas. Tus cambios no se guardaron.`,
      seeCurrent: "Ver la versión actual",
      crossing: (name: string, rule: string) =>
        `Se cruza con ${name}. Puedes guardarla; si una unidad está en las dos, se muestra ${rule}.`,
      crossingNearest: "la más cercana",
      crossingByType: (type: string) => `la de tipo ${type}`,
      errors: {
        radius: "El radio debe estar entre 100 y 1,000 m.",
        nameRequired: "Escribe un nombre.",
        nameLength: "El nombre debe tener entre 2 y 40 caracteres.",
        nameTaken: "Ya existe una geocerca con ese nombre.",
        type: "Elige un tipo.",
        pointMissing: "Pon el punto en el mapa.",
        coordinates: "Revisa las coordenadas. Ejemplo: 25.54000, -100.95000",
      },
    },
    remove: {
      action: "Eliminar",
      title: (name: string) => `¿Eliminar ${name}?`,
      inside: (n: number) =>
        n === 0
          ? "Ninguna unidad con señal está dentro ahora."
          : n === 1
            ? "1 unidad está dentro ahora."
            : `${n} unidades están dentro ahora.`,
      trackingDown:
        "No sabemos cuántas unidades están dentro porque el rastreo no responde.",
      unknown: "No sabemos cuántas unidades están dentro.",
      consequence:
        "El mapa dejará de mostrar este lugar y las paradas aquí volverán a contar desde este momento.",
      visitsKept: "Las entradas y salidas ya registradas se conservan.",
      cancel: "Cancelar",
      removed: "Geocerca eliminada",
      failed: "No se pudo eliminar la geocerca. Intenta de nuevo.",
    },
    previousCircle: "Antes",
    legendPin: "Punto en edición",
    pinLabel: (name: string) =>
      `${name ? `Punto de la geocerca ${name}` : "Punto de la geocerca"}. Arrástralo para moverlo`,
    legendGroup: "Grupo de lugares",
    markerLabel: (name: string, type: string, radius: string) =>
      `${name}, ${type.toLowerCase()}, ${radius} m`,
    groupTag: (n: number) => `${n} lugares`,
    groupLabel: (n: number) => `Grupo de ${n} lugares. Acercar`,
    centerAll: "Centrar las geocercas",
    centerSelected: "Centrar la geocerca",
    sheetSize: {
      peek: "Lista de geocercas, mínima",
      half: "Lista de geocercas, media",
      full: "Lista de geocercas, completa",
    },
  },
  /** Entradas y salidas (B2b). Nunca «llegó», «entregó» ni «terminó». */
  visits: {
    title: "Entradas y salidas",
    description: "Lo que detectó el GPS. No confirma entregas.",
    columns: {
      unit: "Unidad",
      place: "Lugar",
      entry: "Entró",
      exit: "Salió",
      duration: "Tiempo dentro",
      notes: "Notas",
    },
    deleted: "(eliminada)",
    inside: "Sigue dentro",
    noData: "Sin dato",
    approximate: (value: string) => `aprox.\u00a0${value}`,
    /** Si no cabe, se corta antes de la «y». */
    range: (from: string, to: string) => `entre\u00a0${from} y\u00a0${to}`,
    duration: {
      minutes: (n: number) => `${n}\u00a0min`,
      hours: (n: number) => `${n}\u00a0h`,
      days: (n: number) => `${n}\u00a0día${n === 1 ? "" : "s"}`,
      untilLastData: "al\u00a0último\u00a0dato",
    },
    notes: {
      noRecentData: (age: string) =>
        `Último dato dentro, ${age}. No sabemos si sigue.`,
      exitUnconfirmed:
        "El último dato fue fuera. Falta confirmar la salida.",
      gap: "Con hueco: hubo un tramo sin datos. Pudo salir y volver.",
      alreadyInside: "Ya estaba dentro cuando empezó el registro.",
      corrected: "Corregida con datos atrasados.",
      /** `when`: «a las 16:20» o, si cerró otro día que la entrada, «el 12 ene, 16:20». */
      closed: {
        unlinked: (when: string) =>
          `Equipo desvinculado ${when}. No es una salida.`,
        geofence_changed: (when: string) =>
          `La geocerca cambió ${when}. No es una salida.`,
        geofence_deleted: (when: string) =>
          `La geocerca se eliminó ${when}. No es una salida.`,
        service_ended: () => "Se canceló el servicio GPS. No es una salida.",
      },
      atTime: (time: string) => `a las ${time}`,
      onDate: (dateTime: string) => `el ${dateTime}`,
    },
    filters: {
      title: "Filtros",
      unit: "Unidad",
      place: "Lugar",
      type: "Tipo",
      period: "Periodo",
      allUnits: "Todas",
      allPlaces: "Todos",
      allTypes: "Todos",
      last7: "7 días",
      last30: "30 días",
      custom: "Personalizado",
      periodHelp: "Hasta 31 días por consulta.",
      from: "Desde",
      to: "Hasta",
      apply: "Aplicar",
      cancel: "Cancelar",
      clear: "Limpiar filtros",
      /** Renglón de filtros puestos, en celular. */
      noneActive: "Todos los lugares",
      typeActive: (type: string) => `Tipo: ${type}`,
      customRange: (from: string, to: string) => `${from} a ${to}`,
      unitUnavailable: "Unidad no disponible",
      placeUnavailable: "Lugar no disponible",
      loadError: "No se pudieron cargar todas las opciones de Unidad y Lugar.",
      errors: {
        missing: "Elige una fecha.",
        future: "La fecha no puede ser futura.",
        order: "La fecha final no puede ser anterior a la inicial.",
        max: "Elige 31 días o menos.",
      },
    },
    trackingDown: (since: string | null) =>
      since
        ? `El rastreo no responde. Ves lo guardado hasta ${since}.`
        : "El rastreo no responde. Ves lo guardado.",
    recordingOffTitle: "El registro de entradas y salidas no está activo",
    recordingOff: "El registro no está activo. Ves lo guardado.",
    emptyTitle: "Aún no hay entradas ni salidas",
    emptyBody:
      "Aparecen cuando una unidad pasa 5 min o más en un patio o cliente. No se calculan las anteriores.",
    noResults: "Sin entradas ni salidas en este periodo",
    goToGeofences: "Ir a geocercas",
    loadError: "No se pudieron cargar las entradas y salidas",
    retry: "Reintentar",
    loadingAria: "Cargando entradas y salidas",
    /** Ficha del lugar. */
    recent: {
      title: "Últimas entradas y salidas",
      entered: (time: string) => `entró ${time}`,
      exited: (time: string) => `salió ${time}`,
      inside: "sigue dentro",
      noData: "sin dato",
      gap: "con\u00a0hueco",
      seeAll: "Ver todas",
      seeAllAria: (place: string) =>
        `Ver todas las entradas y salidas de ${place}`,
    },
  },
  relativeTime: {
    justNow: "Hace un momento",
    minutes: (n: number) => (n === 1 ? "Hace 1 min" : `Hace ${n} min`),
    hours: (n: number) => (n === 1 ? "Hace 1 h" : `Hace ${n} h`),
    hoursMinutes: (h: number, min: number) => `Hace ${h} h ${min} min`,
    /** Junto al estado de una unidad detenida: su dato puede no ser reciente. */
    lastReport: "último reporte",
    days: (n: number) => (n === 1 ? "Hace 1 día" : `Hace ${n} días`),
    unknown: "—",
  },
  parity: {
    label: {
      timestamp: "Última señal",
      address: "Dirección",
      course: "Rumbo",
      sats: "#Sats",
      battery: "Batería",
      phone: "Teléfono",
      odometer: "Odómetro",
      movement: "Movimiento",
    },
    empty: "—",
    addressUnavailable: "Dirección no disponible",
    batteryPct: (pct: number) => `${Math.round(pct)}%`,
    odometerKm: (km: number) =>
      `${km.toLocaleString("es-MX", { maximumFractionDigits: 1 })} km`,
    movement: {
      moving: "En movimiento",
      stopped: "Detenido",
    },
  },
  history: {
    title: "Historial de ruta",
    backToFleet: "← Mapa de flota",
    periodLabel: "Periodo",
    presets: {
      last4h: "Últimas 4 h",
      today: "Hoy",
      yesterday: "Ayer",
      last24h: "Últimas 24 h",
      custom: "Personalizado",
    },
    customFrom: "Desde",
    customTo: "Hasta",
    applyCustom: "Consultar",
    rangeOrderError: "La fecha final debe ser posterior a la inicial.",
    rangeMaxError: "El rango máximo es de 7 días.",
    emptyTitle: "Sin posiciones en este periodo",
    emptyDescription:
      "No hay pings GPS en el rango seleccionado. Prueba otro periodo.",
    errorTitle: "No se pudo cargar el historial",
    errorTraccar:
      "El servicio de rastreo no respondió. Reintenta en unos segundos.",
    errorDisabled: "Monitoreo GPS no está disponible por ahora.",
    errorNotLinked: "Esta unidad no tiene dispositivo GPS vinculado.",
    errorNotEntitled:
      "El complemento Monitoreo GPS no está contratado.",
    retry: "Reintentar",
    loadingAria: "Cargando historial de ruta",
    mapUnavailable:
      "Configura VITE_MAPBOX_PUBLIC_TOKEN para ver la traza en el mapa.",
    sampledNote: (shown: number, raw: number) =>
      `Mostrando ${shown.toLocaleString("es-MX")} de ${raw.toLocaleString("es-MX")} puntos (muestreo).`,
    pointCount: (n: number) =>
      n === 1 ? "1 punto" : `${n.toLocaleString("es-MX")} puntos`,
    scrubberAria: "Recorrer la traza en el tiempo",
    tableTitle: "Detalle de recorrido",
    table: {
      seq: "#",
      time: "Fecha/hora",
      movement: "Estado",
      speed: "km/h",
      course: "Rumbo",
    },
    detail: {
      title: "Punto seleccionado",
      coords: "Coordenadas",
      speed: "Velocidad",
      course: "Rumbo",
      movement: "Estado",
      sats: "#Sats",
      battery: "Batería",
      odometer: "Odómetro",
      address: "Dirección",
      addressLoading: "Buscando dirección…",
    },
    unitFallback: "Unidad",
  },
  device: {
    title: "Dispositivo GPS",
    unlinkedTitle: "Sin dispositivo vinculado",
    unlinkedDescription:
      "Vincula un dispositivo para rastrear esta unidad en el mapa de flota.",
    linkCta: "Vincular dispositivo",
    unlinkMenu: "Desvincular dispositivo",
    viewOnMap: "Ver en mapa de flota",
    viewHistory: "Ver historial",
    viewVisits: "Ver entradas y salidas",
    waitingSignal: "Esperando primera señal",
    label: {
      imei: "IMEI",
      status: "Estado",
      lastPosition: "Última posición",
      speed: "Velocidad",
      signal: "Señal",
      linked: "Vinculado",
      address: "Dirección",
      course: "Rumbo",
      sats: "#Sats",
      battery: "Batería",
      phone: "Teléfono",
      odometer: "Odómetro",
      movement: "Movimiento",
    },
    status: {
      online: "En línea",
      stale: "Señal intermitente",
      offline: "Sin señal",
    },
    noReport: "Sin reportar",
    emptyValue: "—",
    linkedBy: (date: string, name: string | null) =>
      name ? `${date} por ${name}` : date,
    disabledMessage:
      "Monitoreo GPS no está disponible por ahora.",
    notEntitledMessage:
      "El complemento Monitoreo GPS no está contratado.",
    teaserTitle: "Monitoreo GPS",
    teaserBadge: "Complemento",
    teaserBody:
      "Ve dónde está esta unidad y su recorrido. No está incluido en tu plan.",
    teaserCta: "Conocer Monitoreo GPS",
    loadError: "No se pudo cargar el estado del GPS.",
    retry: "Reintentar",
  },
  linkSheet: {
    title: "Vincular dispositivo GPS",
    description: (unit: string) => `Vehículo: ${unit}`,
    imeiLabel: "IMEI",
    imeiHint: "15 dígitos del dispositivo",
    imeiRequired: "Ingresa el IMEI del dispositivo",
    imeiInvalid: "El IMEI debe tener exactamente 15 dígitos numéricos",
    modelLabel: "Modelo del dispositivo",
    modelPlaceholder: "Elige el modelo",
    modelHint:
      "Búscalo en la etiqueta del equipo. Si no lo encuentras, elige «Otro modelo o no lo sé».",
    modelRequired: "Elige el modelo del dispositivo",
    modelOptions: {
      FMC130: "Teltonika FMC130",
      other: "Otro modelo o no lo sé",
    },
    cancel: "Cancelar",
    submit: "Vincular",
    submitting: "Vinculando…",
    success: "Dispositivo GPS vinculado",
    successDescription:
      "Si el IMEI era nuevo, el servicio de rastreo lo registró automáticamente. La primera señal puede tardar unos minutos.",
    errorGeneric: "No se pudo vincular el dispositivo",
    errorAlreadyLinked: "Esta unidad ya tiene un dispositivo vinculado",
    errorImeiAssigned: "Este IMEI ya está asignado a otra unidad",
    errorImeiUnavailable:
      "No se puede vincular este IMEI. Revisa que esté bien escrito y, si es correcto, contacta a soporte.",
    errorNotInTraccar:
      "Este IMEI no está registrado en el servicio de rastreo",
    errorDisabled: "Monitoreo GPS no está disponible por ahora",
    errorNotEntitled:
      "El complemento Monitoreo GPS no está contratado",
  },
  unlinkDialog: {
    title: "Desvincular dispositivo",
    description: (unit: string) =>
      `¿Desvincular el dispositivo GPS de ${unit}?`,
    consequence: "La unidad dejará de aparecer en el mapa de flota.",
    cancel: "Cancelar",
    confirm: "Desvincular",
    confirming: "Desvinculando…",
    success: "Dispositivo GPS desvinculado",
    errorGeneric: "No se pudo desvincular el dispositivo",
  },
  overlay: {
    title: "Posición GPS",
    viewOnMap: "Ver en mapa de flota",
    viewHistory: "Ver historial",
    waitingSignal: "Esperando primera señal",
    mapUnavailable:
      "Configura VITE_MAPBOX_PUBLIC_TOKEN para ver el mini-mapa.",
    label: {
      speed: "Velocidad",
      address: "Dirección",
      lastSignal: "Última señal",
      course: "Rumbo",
      sats: "#Sats",
      battery: "Batería",
      phone: "Teléfono",
      odometer: "Odómetro",
      movement: "Movimiento",
      status: "Señal",
    },
    emptyValue: "—",
  },
  alerts: {
    title: "Alertas GPS",
    description: "Últimos 7 días de alertas de la flota.",
    emptyTitle: "Sin alertas en este periodo",
    emptyDescription:
      "No hay alertas registradas con los filtros actuales.",
    errorTitle: "No se pudieron cargar las alertas",
    errorNotEntitled:
      "El complemento Monitoreo GPS no está contratado",
    retry: "Reintentar",
    viewOnMap: "Ver en mapa",
    settingsLink: "Configuración de alertas",
    unread: "Sin leer",
    paused: {
      title: "Alertas en pausa",
      body: (since: string | null) =>
        `El servicio de rastreo no responde${since ? ` desde el ${since}` : ""}. Mientras tanto no se generan alertas nuevas; se reanudan solas cuando el servicio vuelva.`,
    },
    filters: {
      type: "Tipo",
      vehicle: "Vehículo",
      period: "Periodo",
      allTypes: "Todos los tipos",
      allVehicles: "Todas las unidades",
      last7d: "Últimos 7 días",
      unreadOnly: "Solo sin leer",
    },
    types: {
      overspeed: "Exceso de velocidad",
      long_stop: "Parada prolongada",
      signal_lost: "Pérdida de señal",
      low_battery: "Batería baja",
      geofence_exit: "Salida de geocerca",
      /** Tipo que esta versión no conoce: no se presenta como otro. */
      unknown: "Alerta GPS",
    },
  },
  alertSettings: {
    title: "Configuración de alertas GPS",
    description:
      "Límites de tu empresa. Aplican a todas las unidades con GPS.",
    save: "Guardar",
    saving: "Guardando…",
    saved: "Configuración de alertas actualizada",
    errorGeneric: "No se pudo guardar la configuración",
    loadError: "No se pudo cargar la configuración de alertas",
    errorNotEntitled:
      "El complemento Monitoreo GPS no está contratado",
    retry: "Reintentar",
    /** También en la oferta de Geocercas. */
    longStopDevices:
      "Esta alerta necesita que tus equipos GPS reporten cada 5 min cuando están detenidos. tlamx no puede comprobarlo. Si no están ajustados, una parada de casi 2 horas puede no avisar, o avisar hasta una hora tarde. Confírmalo con quien los instaló.",
    thresholdLabel: "Umbral",
    enabledLabel: "Activa",
    types: {
      overspeed: {
        title: "Exceso de velocidad",
        description: "Cuando la unidad supera el límite configurado.",
        unit: "km/h",
      },
      long_stop: {
        title: "Parada prolongada",
        description:
          "Cuando la unidad lleva detenida más del límite fuera de tus patios y clientes.",
        unit: "min",
      },
      signal_lost: {
        title: "Pérdida de señal",
        description:
          "Cuando el GPS deja de comunicarse o de enviar su ubicación por más tiempo del umbral. Si la unidad estaba detenida, espera al menos 2 h 30 min.",
        unit: "min",
      },
      low_battery: {
        title: "Batería baja del GPS",
        description: "Cuando la batería del dispositivo baja del umbral.",
        unit: "%",
      },
    },
  },
} as const;
