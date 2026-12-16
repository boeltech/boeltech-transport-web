import type { GenericRfcKind } from "@boeltech/cfdi-domain";

const genericAudience = (kind: GenericRfcKind) =>
  kind === "foreign" ? "residentes en el extranjero" : "público en general";

export const tripFiscalCopy = {
  overlayErrorSeeInline: "Revisa el mensaje detallado en el formulario.",
  /** D5: timbrar sin sheet — toast breve; detalle en panel de página. */
  stampPageErrorSeeInline: "Revisa el detalle del error en la alerta.",
  stampPageErrorDismiss: "Cerrar",
  correctionSheet: {
    title: "Corregir datos fiscales",
    subtitle: (stopOrder: number, stopTypeLabel: string, location: string) =>
      `Parada ${stopOrder} · ${stopTypeLabel} · ${location}`,
    description:
      "Actualiza RFC o domicilio de esta parada para Carta Porte. Los cambios aplican al viaje.",
    tabRfc: "RFC",
    tabRfcHint:
      "Corrige el RFC remitente o destinatario según el tipo de parada.",
    tabAddress: "Domicilio",
    tabAddressHint:
      "Reemplaza el domicilio SAT de la parada desde catálogo o captura manual.",
    contextTitle: "Valores actuales en la parada",
    contextStopLine: (stopOrder: number, stopTypeLabel: string, location: string) =>
      `Parada ${stopOrder} · ${stopTypeLabel} · ${location}`,
    contextRfc: "RFC en parada",
    contextAddress: "Domicilio registrado",
    contextEmpty: "Sin registrar",
    noPermissionRfc:
      "Tu rol no permite corregir el RFC de paradas. Solicita acceso a un administrador.",
    noPermissionAddress:
      "Tu rol no permite corregir domicilios de paradas. Solicita acceso a un administrador.",
    saving: "Guardando…",
    close: "Cerrar",
    action: "Corregir datos fiscales",
    readOnlyHint:
      "La ruta está en solo lectura. Si el viaje está completado y la factura aún no está timbrada, usa la corrección fiscal por parada.",
    substitutionHint:
      "La factura ya está timbrada. Usa sustitución para corregir datos fiscales.",
    address: {
      swapLabel: "Buscar ubicación",
      swapDescription:
        "Reutiliza un domicilio operativo del cliente (bodega, entrega o recolección) o del directorio. Se copia a la parada; no modifica el catálogo ni el domicilio fiscal de facturación.",
      inlineLabel: "Capturar domicilio corregido",
      locationNameLabel: "Nombre del lugar",
      locationNamePlaceholder:
        "Ej: Bodega Central, CEDIS Norte, Planta Monterrey…",
      pickerLabel: "Buscar ubicación",
      pickerPlaceholder: "Nombre, calle o código postal…",
      tripClientRequired:
        "El viaje debe tener cliente asignado para reutilizar un domicilio del catálogo.",
      reasonLabel: "Motivo del cambio",
      reasonTooShort: "El motivo debe tener al menos 5 caracteres",
      pickerRequired: "Selecciona una dirección del catálogo",
      addressUnchanged:
        "La dirección elegida coincide con la registrada en la parada",
      saveCorrection: "Guardar cambios",
      addressValidationFailed:
        "El domicilio no cumple los requisitos SAT para parada. Revisa el detalle abajo.",
      addressValidationSummaryTitle: "Revisa el domicilio corregido",
      coordinatesFarFromPostalCode: (distanceKm: number, postalCode: string) =>
        `Las coordenadas están a unos ${Math.round(distanceKm)} km del centro aproximado del CP ${postalCode}. Revisa latitud y longitud: no bloquea el timbrado, pero puede afectar distancias en Carta Porte.`,
      coordinatesFarFromPostalCodeReference: (input: {
        label: string;
        latitude: number;
        longitude: number;
        query: string;
        resolutionSource: string;
      }) =>
        `Referencia del sistema para el CP (consulta «${input.query}», fuente ${input.resolutionSource}): ${input.label} — lat ${input.latitude.toFixed(6)}, lng ${input.longitude.toFixed(6)}.`,
      preflightRfcMissing:
        "La dirección elegida no tiene RFC remitente/destinatario. Corrígelo en la pestaña RFC o elige otra fuente.",
      preflightRfcInvalid:
        "El RFC de la dirección elegida no tiene formato SAT válido.",
    },
  },
  fixSheet: {
    title: "Corregir RFC de parada",
    description: (order: number, stopTypeLabel: string, location: string) =>
      `Parada ${order + 1} · ${stopTypeLabel} · ${location}`,
    rfcLabel: "RFC remitente/destinatario",
    rfcInvalid: "Formato SAT inválido",
    nombreLabel: "Nombre (opcional)",
    reasonLabel: "Motivo del cambio",
    reasonPlaceholder: "Ej. RFC incorrecto capturado en el alta del viaje",
    reasonTooShort: "El motivo debe tener al menos 5 caracteres",
    counter: (current: number, max: number) => `${current}/${max}`,
    propagateLabel: "También actualizar el RFC en la dirección guardada del cliente",
    propagateHint: "Evita repetir este error en futuros viajes",
    cancel: "Cancelar",
    submitStamp: "Validar y volver a timbrar",
    submitSave: "Guardar cambios",
    noPermission: "No tienes permiso para corregir datos fiscales de paradas.",
    successTitle: "Datos fiscales actualizados",
    successClientUpdated:
      "También se actualizó la dirección guardada del cliente",
  },
  pickerSheet: {
    title: "Revisa el RFC de las paradas",
    description:
      "Hay un RFC de parada con formato inválido o faltante. Elige la parada a revisar. No uses el RFC del cliente facturado salvo que sea el mismo.",
    allStopsDescription:
      "No se pudo timbrar: el SAT rechazó el RFC de remitente o destinatario de una ubicación del viaje. El sistema no pudo señalar cuál. Revisa Origen y Destino (y escalas si hay): el RFC debe ser el del dueño real del punto, con homoclave correcta y vigente. No uses el RFC del cliente facturado salvo que sea el mismo.",
    /** Heurística Ops (v1); no es regla de negocio. */
    fallbackTip:
      "Si no sabes cuál falló, empieza por Destino; corrige uno, vuelve a timbrar y, si falla otra vez, prueba la otra.",
    fixAction: "Revisar RFC",
    empty: "No hay paradas disponibles en este contexto. Cierra y vuelve a abrir el detalle del viaje o de la factura.",
  },
  preflightSheet: {
    title: "Revisa el RFC de las paradas",
    description:
      "Hay paradas con RFC faltante o con formato inválido. Corrígelas antes de timbrar para evitar gastar un timbre.",
    fixAction: "Corregir RFC",
    reasonMissing: "RFC faltante",
    reasonInvalid: "RFC con formato inválido",
  },
  stamp: {
    errorTitle: "Error al timbrar",
    /** Toast CTA cuando INVALID_RFC_AT_STOP trae stopId. */
    fixAction: "Corregir esta parada",
    /** `displayOrder` ya es 1-based (usar `toFiscalStopDisplayOrder`). */
    invalidRfcDescription: (displayOrder: number | null) =>
      displayOrder != null
        ? `El RFC de la parada #${displayOrder} no está registrado o vigente ante el SAT. Corrígelo en la parada del viaje y vuelve a timbrar.`
        : "El RFC de una parada del viaje no está registrado o vigente ante el SAT. Corrígelo en la parada y vuelve a timbrar.",
    tripLoadFailed:
      "No se pudieron cargar los datos del viaje para validar el RFC. Reintenta timbrar.",
    /**
     * Pre-stamp CP3.1 por datos de Autotransporte / remolques / placas.
     * `detail` suele ser el mensaje de `details[]` del API.
     */
    vehicleIncompleteDescription: (detail?: string) => {
      const base =
        detail?.trim() ||
        "Datos del vehículo incompletos para Carta Porte 3.1.";
      return `${base} Abra Vehículos, edite la unidad asignada al viaje y complete los datos de Carta Porte; luego vuelva a timbrar.`;
    },
    /** Go-live: CSD password ausente → Datos para facturar (`CSD_PASSWORD_NOT_CONFIGURED`). */
    csdPasswordNotConfigured:
      "Falta la contraseña del sello (CSD) o no está configurada. Cárguela en Configuración → Datos para facturar y vuelva a timbrar.",
    /**
     * PAC 306 / `PAC_CERTIFICATE_NOT_CSD` — PRD §E-(c). Preferir `details.hint` /
     * `message` del API cuando existan; este texto es fallback.
     */
    pacCertificateNotCsd:
      "No se timbró: el certificado cargado no es un CSD. Reemplázalo en Configuración → Datos para facturar (CSD, no e.firma) y vuelve a timbrar.",
    /**
     * PAC cuenta / RFC emisor no listo (`PAC_CONFIG_ERROR` + mensaje stamp config / hint 702).
     * Si el detalle ya nombra Datos para facturar, no se duplica el next-step.
     */
    pacStampConfigDescription: (detail?: string) => {
      const base =
        detail?.trim() ||
        "No se pudo timbrar: la cuenta o el RFC emisor no están listos en el proveedor de timbrado.";
      if (/Datos para facturar/i.test(base)) return base;
      return `${base} Verifique el RFC emisor y el sello en Configuración → Datos para facturar; si el problema continúa, pida apoyo a soporte.`;
    },
  },
  genericReceiverStamp: {
    preflightTitle: (kind: GenericRfcKind) =>
      `Antes de timbrar: ajustar datos de ${genericAudience(kind)}`,
    errorTitle: (kind: GenericRfcKind) =>
      `No se timbró: datos de ${genericAudience(kind)}`,
    intro: (rfc: string) => `El SAT solo acepta estos valores para ${rfc}:`,
    taxRegimeChange: (from: string, to: string) =>
      `Régimen: ${from || "sin régimen"} → ${to}`,
    cfdiUsageChange: (from: string, to: string) =>
      `Uso: ${from || "sin uso"} → ${to}`,
    confirm: "Ajustar y timbrar",
    confirming: "Ajustando…",
    cancel: "Cancelar",
    updateFailedTitle: "No se pudieron ajustar los datos de la factura",
  },
  chip: {
    invalidRfc: "Domicilio inválido — Corregir",
    correctFiscal: "Completar domicilio",
  },
  invoiceActions: {
    menuLabel: "Facturación",
    generatePrimary: "Facturar",
    generateFalseTrip: "Facturar viaje en falso",
    /** Accesoria 0068 — 0 flete; no usar como 2.ª porción de flete. */
    generateAccessory: "Facturar servicios adicionales (sin flete)",
    generateSplitShare: (label: string) => `Facturar porción · ${label}`,
    viewSplitShare: (label: string) => `Ver factura · ${label}`,
    splitProgress: (invoiced: number, total: number) =>
      `Cobro por cliente: ${invoiced} de ${total} facturado`,
    splitMenuGroup: "Cobro por cliente",
    openRevenueSplit: "Repartir flete entre clientes…",
    continueRevenueSplit: "Continuar borrador del reparto",
    viewRevenueSplitMenu: "Ver reparto del flete",
    accessoryMenuGroup: "Servicios adicionales",
    collectionByReceiverHint: "Cobranza por receptor (cada CFDI)",
    viewPrimary: "Ver factura",
    viewAccessory: (folio: string) =>
      folio ? `Ver servicios adicionales (${folio})` : "Ver servicios adicionales",
    pendingAccountant: "Pendiente de facturar",
    pendingAccountantHint:
      "El viaje está listo. Lo timbra quien tenga permiso de facturar. No tienes que hacer nada más.",
    patioEscalateHint:
      "Pide a operación activar el reparto o declarar el viaje en falso. Tú no lo armas desde aquí.",
  },
  /** Decision sheet scopes (D2 / F3) — «¿Qué vas a facturar?» */
  scopeDecisionSheet: {
    title: "¿Qué vas a facturar?",
    description:
      "Elige el tipo de cobro. Cada opción abre el alta con el alcance correcto.",
    /** Solo split multi-porción (un scope, N destinos). */
    splitLegsTitle: "¿Qué porción vas a facturar?",
    splitLegsDescription:
      "Este viaje reparte el flete entre clientes. Elige la porción pendiente.",
    optionPrimary: "Flete (con Carta Porte)",
    optionPrimaryHint: "Cobro principal del viaje.",
    optionFalseTrip: "Viaje en falso",
    optionFalseTripHint:
      "Ingreso sin Carta Porte cuando el viaje no se realizó. No es lo mismo que cancelar el viaje.",
    optionAccessory: "Servicios adicionales (sin flete)",
    optionAccessoryHint: "Maniobras u otros cargos sin flete ni Carta Porte.",
    optionSplitShare: (label: string) => `Porción · ${label}`,
    optionSplitShareHint: "Parte del flete para este cliente del reparto.",
    cancelVsFalseHint:
      "Cancelar el viaje no factura. Si hubo un cobro por viaje no realizado, usa «Viaje en falso».",
    close: "Cerrar",
  },
  invoicesSection: {
    title: "Facturas del viaje",
    primaryLabel: "Flete",
    accessoryLabel: "Servicios adicionales",
    splitLabel: "Reparto del flete",
    folio: (folio: string) => `Folio ${folio}`,
    status: (status: string) => status,
    openInvoice: "Abrir",
    empty: "Aún no hay facturas vinculadas a este viaje.",
    compactTitle: "Facturación del viaje",
    /** F4: consola mid-flight colapsada sin ATF. */
    expand: "Mostrar",
    collapse: "Ocultar",
    openMenuHint: "También en el menú Facturación",
    collectionByReceiver: "Cobranza por receptor — un saldo por CFDI",
    goToRouteTab: "Ir a Ruta",
    goToCargoTab: "Ir a Cargas",
  },
  revenueSplit: {
    sheetTitle: "Reparto del flete entre clientes",
    sheetDescription:
      "Varios clientes pagan el flete de este viaje, cada uno con su porcentaje. No uses esto para servicios adicionales ni para viaje en falso.",
    title: "Reparto del flete entre clientes",
    startCta: "Definir reparto",
    startHint:
      "Aún no hay un reparto. Elige clientes y porcentajes; puedes guardar un borrador o confirmarlo de una vez.",
    cancelEditor: "Cancelar",
    close: "Cerrar",
    loading: "Cargando…",
    preset6040: "Usar 60 / 40",
    whoSectionTitle: "Quiénes comparten",
    whoSectionDescription:
      "Indica el cliente principal del viaje. Debe ser uno de los que aparecen en el reparto.",
    howSectionTitle: "Cómo se reparte",
    howSectionDescription:
      "Captura la base de flete y el porcentaje de cada cliente. Para guardar (borrador o confirmar), la suma debe ser 100 %.",
    cpSectionTitle: "Carta Porte",
    cpSectionDescription:
      "Como máximo un cliente lleva Carta Porte en su factura. El resto factura solo su parte del flete.",
    saveSectionTitle: "Al guardar",
    saveSectionDescription:
      "La suma debe ser 100 % tanto al guardar borrador como al confirmar. Sin confirmar, puedes seguir editando; al confirmar, el reparto queda activo para facturar por cliente.",
    basisLabel: "Base de flete",
    tripClientLabel: "Cliente principal del viaje",
    tripClientHint: "Debe ser uno de los clientes del reparto",
    tripClientPlaceholder: "Selecciona un cliente del reparto",
    tripClientRequired:
      "Elige el cliente principal del viaje para confirmar el reparto",
    tripClientNotInLegs:
      "El cliente principal debe ser uno de los clientes del reparto",
    /** Errores de validación del formulario (mapear por code del paquete, no por message). */
    errors: {
      minLegs: "Agrega al menos 2 clientes al reparto",
      maxLegs: (max: number) =>
        `El reparto admite como máximo ${max} clientes`,
      clientRequired: "Selecciona un cliente para esta fila",
      clientDuplicate: "Este cliente ya está en el reparto; elige otro",
      sharePercentInvalid:
        "Indica un porcentaje mayor que 0 y hasta 100",
      sharesInvalid: (sum: string) =>
        `La suma de porcentajes debe ser 100 % (ahora suma ${sum} %)`,
      multipleCartaPorte:
        "Solo un cliente puede llevar Carta Porte en este reparto",
      unknown: "Revisa los datos del reparto",
    },
    legClientLabel: (index: number) => `Cliente ${index + 1}`,
    legClientPlaceholder: (index: number) =>
      `Selecciona el cliente ${index + 1}`,
    shareLabel: (index: number) => `% cliente ${index + 1}`,
    shareAria: (index: number) => `Porcentaje del cliente ${index + 1}`,
    addLeg: "Agregar cliente",
    removeLegAria: (index: number) => `Quitar cliente ${index + 1}`,
    activateOnSave: "Confirmar reparto al guardar",
    activateOnSaveHint:
      "Si no marcas esta opción, se guarda un borrador (también con suma 100 %) y puedes volver a abrirlo desde Facturación.",
    shareSum: (sum: string) => `Suma: ${sum}%`,
    shareSumReady: "Listo para guardar (100 %)",
    shareSumPending: "Falta completar al 100 % para guardar",
    /** @deprecated Prefer saveDraft / saveAndConfirm según activateOnSave */
    save: "Guardar borrador",
    saveDraft: "Guardar borrador",
    saveAndConfirm: "Guardar y confirmar",
    cancelActive: "Cancelar reparto",
    /** Escape hatch C7: viaje cancelled + split aún active (race/bug). */
    escapeCancelActive: "Cerrar reparto",
    cancelConfirmTitle: "¿Cancelar el reparto?",
    cancelConfirmDescription:
      "Se elimina el acuerdo de este viaje. Si aún no hay facturas por porción, podrás definir uno nuevo después.",
    cancelConfirmAction: "Sí, cancelar reparto",
    cancelConfirmDismiss: "Seguir con el reparto",
    escapeCancelConfirmTitle: "¿Cerrar el reparto?",
    escapeCancelConfirmDescription:
      "El viaje está cancelado y el reparto debería haberse cerrado solo. Si sigue activo sin facturas vigentes, ciérralo aquí.",
    escapeCancelConfirmAction: "Sí, cerrar reparto",
    escapeCancelConfirmDismiss: "Dejarlo así",
    validationSummary: "Revisa el reparto",
    savedToast: "Reparto guardado",
    saveErrorTitle: "No se pudo guardar el reparto",
    cancelledToast: "Reparto cancelado",
    cancelErrorTitle: "No se pudo cancelar el reparto",
    confirmTitle: "Así quedará al confirmar",
    confirmTripClient: (name: string) => `Cliente principal del viaje: ${name}`,
    confirmCpNone: "Carta Porte: ninguno",
    confirmCpLeg: (label: string) => `Carta Porte con ${label}`,
    confirmShares: (summary: string) => `Porcentajes: ${summary}`,
    cpCarrierLabel: "Quién lleva Carta Porte",
    cpNone: "Ninguno (sin Carta Porte en este reparto)",
    cpLeg: (index: number, label: string) =>
      label || `Cliente ${index + 1}`,
    statusPending: "Pendiente de facturar",
    /** Post-cancel / viaje cancelled: no invitar a emitir. */
    statusNoInvoiceDoNotIssue: "Sin factura · no emitir",
    statusInvoiced: "Con factura",
    cpSuggested: "Carta Porte con este cliente",
    cpAttachedElsewhere: "Carta Porte ya en otra factura del viaje",
    viewInvoice: "Ver factura",
    draftChip: "Reparto sin confirmar",
    cancelledChip: "Cerrado",
    activeReadOnlyTitle: "Reparto activo",
    draftReadOnlyTitle: "Borrador del reparto",
    cancelledReadOnlyTitle: "Reparto cerrado",
    postCancelActiveTitle: "Reparto activo · cierre tras cancelar viaje",
    postCancelActiveHint:
      "Cancela cada factura de porción con motivo de operación no realizada. Al cancelar la última, el reparto se cierra solo.",
    viewRevenueSplitLink: "Ver reparto",
    summaryPending: (clients: number) =>
      `Reparto del flete · ${clients} clientes · pendiente de facturar`,
    summaryInProgress: (clients: number) =>
      `Reparto del flete · ${clients} clientes · facturación en curso`,
    summaryComplete: (clients: number) =>
      `Reparto del flete · ${clients} clientes · cobro completado`,
    summaryPostCancel: (clients: number) =>
      `Reparto del flete · ${clients} clientes · cancelar facturas de porción`,
    legRfcSubtitle: (rfc: string) => `RFC ${rfc}`,
  },
  detailBadge: {
    readyToBill: "Listo para facturar",
    pending: "Pendiente",
    /** ADR-0096 / D3′: no usar «Pendiente» en viajes Sin factura. */
    sinCfdi: "Sin factura",
    /** ADR-0081: remap de listado «Parcial». */
    splitPartial: "Facturación en curso",
  },
  /** C2-3 — Corregir carga / flete en viaje cerrado. */
  postClose: {
    addCargo: {
      title: "Agregar carga",
      context: (tripCode: string) => `Viaje completado · ${tripCode}`,
      description:
        "Completa la Carta Porte. No reabre el viaje ni avisa al cliente.",
      submit: "Agregar carga",
      submitAndAnother: "Guardar y agregar otra",
      successTitle: "Carga agregada",
    },
    correctCargo: {
      title: "Corregir carga",
      context: (tripCode: string, description: string) =>
        `Viaje completado · ${tripCode} · ${description}`,
      description:
        "Corrige la Carta Porte. No reabre el viaje ni avisa al cliente.",
      submit: "Guardar corrección",
      successTitle: "Carga corregida",
      whereReadonly:
        "No se corrige: el viaje ya terminó.",
      whereArrow: (pickup: string, delivery: string) =>
        `${pickup} → ${delivery}. No se corrige: el viaje ya terminó.`,
      /** M-3: a la carga le falta un movimiento; se nombra la parada que sí se conoce. */
      wherePickupOnly: (pickup: string) =>
        `Recogida: ${pickup}. No se corrige: el viaje ya terminó.`,
      whereDeliveryOnly: (delivery: string) =>
        `Entrega: ${delivery}. No se corrige: el viaje ya terminó.`,
    },
    correctAmount: {
      title: "Corregir flete",
      context: (tripCode: string) => `Viaje completado · ${tripCode}`,
      description:
        "Cambia la tarifa del viaje y la línea de flete de su borrador.",
      fieldLabel: "Flete del viaje",
      beforeHint: (amount: string) => `Antes ${amount} · sin impuestos`,
      draftTableTitle: (folio: string) => `Así queda el borrador ${folio}`,
      /** K-14: skeleton mientras carga el borrador. */
      draftLoadingTitle: "Así queda el borrador…",
      draftColConcept: "Concepto",
      draftColToday: "Hoy",
      draftColAfter: "Queda",
      draftRowFreight: "Flete",
      draftRowDiscount: "Descuento",
      /** @deprecated K-14: usar tasas reales del borrador en la tabla. */
      draftRowIva: "IVA 16%",
      /** @deprecated K-14: usar tasas reales del borrador en la tabla. */
      draftRowRetained: "IVA retenido 4%",
      draftRowTotal: "Total",
      ambiguousTitle: "El borrador no tiene una sola línea de flete",
      ambiguousBody:
        "Abre el borrador y deja una sola partida de flete; luego vuelve a corregir aquí.",
      openDraft: "Abrir borrador",
      submit: "Guardar corrección",
      successTitle: "Flete corregido",
      /** K-18: título de error de corrección (no «Error al timbrar»). */
      errorTitle: "No se pudo guardar la corrección",
      impactRate: (amount: string) => `La tarifa del viaje pasa a ${amount}`,
      impactRateHint: "El ingreso y la utilidad del viaje se recalculan.",
      impactDraft: (folio: string) => `El borrador ${folio} se actualiza`,
      impactDraftHint:
        "Solo la línea de flete; los demás conceptos se conservan.",
      impactNoOperatorPay: "No cambian los pagos a operadores",
      impactNoOperatorPayHint:
        "Su sueldo y sus comisiones salen de sus tarifas.",
      impactNoStamp: "No se timbra ni se envía nada.",
    },
    whereSection: {
      title: "Dónde fue",
      hint: "Se toma de la ruta ya recorrida.",
      pickupLabel: "Recogida",
      deliveryLabel: "Entrega",
      pickupRequired: "Elige la parada de recogida",
      deliveryRequired: "Elige la parada de entrega",
    },
    reason: {
      label: "Motivo de la corrección",
      hint: "Obligatorio. Queda en el historial del viaje con tu nombre y la fecha.",
      /** K-19: ejemplo de motivo (no RFC). */
      placeholder: "Ej. Cliente pidió ajustar el peso de la carga",
      tooShort: "El motivo debe tener al menos 5 caracteres",
    },
    /** K-18: error genérico de corrección de carga. */
    correctCargoErrorTitle: "No se pudo guardar la corrección",
    impact: {
      title: "Al guardar",
      cargoDelivered:
        "La carga queda como Entregada, con las horas reales del viaje.",
      cargoInCp: "La Carta Porte la incluirá al timbrar.",
      cargoNoOps: "No cambian paradas, fechas, costos ni pagos a operadores.",
      cargoEditInCp:
        "Al timbrar, la Carta Porte sale con estos datos. El borrador y su importe no cambian.",
    },
    defer: {
      stampedTitle: (folio: string) => `${folio} ya está timbrada`,
      stampedBody:
        "Para corregir cargas o el flete hay que sustituir la factura.",
      substituteCta: "Sustituir factura",
      askAdmin:
        "Pide a un administrador o gerente que la sustituya.",
      cannotSubstituteBody:
        "Esta factura no se puede sustituir ahora (por ejemplo, tiene cobros). Revisa la factura.",
      openInvoice: "Abrir factura",
      stampingTitle: (folio: string) => `${folio} se está timbrando`,
      stampingBody: "Espera a que termine el timbrado antes de corregir.",
      splitTitle: "Hay un reparto de flete activo",
      splitBody:
        "No se puede corregir el flete del viaje mientras el reparto esté activo.",
    },
    concurrent: {
      title: "Este viaje cambió mientras lo corregías",
      body: "Se conservó lo que capturaste. Revisa los datos actuales y vuelve a guardar.",
      reload: "Ver datos actuales",
    },
    emptyCompleted: {
      title: "Falta la carga",
      body: "Agrégala para poder timbrar la factura con Carta Porte.",
      cta: "Agregar carga",
    },
    cancel: "Cancelar",
    currencySuffix: "MXN",
  },
} as const;
