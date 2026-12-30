import {
  GENERIC_RECEIVER_CFDI_USAGE,
  GENERIC_RECEIVER_TAX_REGIME,
  type GenericRfcKind,
} from "@boeltech/cfdi-domain";

const genericAudience = (kind: GenericRfcKind) =>
  kind === "foreign" ? "residentes en el extranjero" : "público en general";

/** HS-45: mensaje del API sin punto final, para seguir la frase; nunca vacío. */
const stampErrorSentence = (message: string) =>
  message.trim().replace(/[.\s]+$/, "") || "No se pudo completar el timbrado";

/**
 * Namespace: invoicing.copy.*
 */
export const invoicingCopy = {
  create: {
    /** A1-F2 / P2-16 — tipo en el título (viene de Por facturar). */
    title: "Nueva factura de flete",
    titleAccessory: "Nueva factura de servicios adicionales",
    titleFalseTrip: "Nueva factura de viaje en falso",
    titleSplitShare: "Nueva factura de flete prorrateado",
    crumbsCurrent: "Nueva factura",
    crumbsInvoiceable: "Por facturar",
    /** Artboard A1-F2 — enlace corto en la línea del viaje. */
    viewTrip: "Ver viaje",
    tripCompleted: (dayMonth: string) => `completado ${dayMonth}`,
    subtitleSplitShare: (
      receiverName: string,
      percent: number,
      invoiced: number,
      totalLegs: number,
    ) =>
      `${receiverName} · ${percent}% del flete · ${invoiced} de ${totalLegs} porciones facturadas`,
    /** Primaria FA5 / X4=A — create+stamp. */
    stampSubmit: "Timbrar factura",
    stampingSubmit: "Timbrando…",
    /** Secundaria FA5 — create sin stamp. */
    draftSubmit: "Guardar borrador",
    /** @deprecated FA5: usar draftSubmit / stampSubmit. */
    submit: "Guardar borrador",
    /** Hint del rail CTA (alta). Artboard Nueva: «Serie F · el folio…». */
    submitHint: (serie: string) =>
      `Serie ${serie.trim() || "—"} · el folio se asigna al guardar.`,
    stampHint:
      "Se envía al SAT. Si el PAC rechaza, el borrador queda para corregir.",
    draftSuccessToast: "Borrador guardado",
    stampSuccessToast: "Factura timbrada",
    stampErrorToast: "No se pudo timbrar",
    stampErrorDraftSaved:
      "El borrador quedó guardado. Corrige el rechazo y vuelve a timbrar.",
    successToast: "Borrador guardado",
    errorToast: "Error al crear factura",
    tripRequiredToast: "Viaje requerido",
    tripRequiredDescription:
      "Para crear una factura debes iniciar desde un viaje con facturación disponible.",
    prefillErrorToast: "No se pudo cargar el viaje",
    blockedSubtitle: "No se puede crear otra factura para este viaje",
    blockedSubtitleAccessory:
      "No se pueden facturar servicios adicionales para este viaje",
    blockedSubtitleFalseTrip:
      "No se puede emitir la factura de viaje en falso para este viaje",
    blockedSubtitleSplitShare:
      "Factura cada porción del reparto desde el detalle del viaje",
  },
  edit: {
    /** A1-F2 — «Editar borrador {serie-folio}». */
    title: "Editar borrador",
    titleWithFolio: (serie: string, folio: number) =>
      `Editar borrador ${serie}-${folio}`,
    draftBadge: "Borrador",
    submit: "Guardar cambios",
    discardChanges: "Descartar cambios",
    successToast: "Borrador actualizado",
    errorToast: "Error al actualizar factura",
    loadErrorToast: "No se pudo cargar el borrador",
    loadErrorTitle: "No se pudo cargar la factura",
    loadErrorBody:
      "Revisa tu conexión o permisos e inténtalo de nuevo. Si el problema continúa, vuelve a finanzas.",
    loadErrorForbiddenTitle: "Sin acceso a esta factura",
    loadErrorForbiddenBody:
      "No tienes permiso para ver o editar esta factura.",
    loadErrorRetry: "Reintentar",
    /** @deprecated A1-F2: el folio va en el título; se conserva por compat. */
    subtitleDraft: (serie: string, folio: number) => `Borrador ${serie}-${folio}`,
    notEditableTitle: "Edición no disponible",
    notEditableHint: "Solo borradores son editables",
    notEditableBody:
      "Solo las facturas en estado borrador pueden editarse.",
    backToFinance: "Volver a finanzas",
    /** PA5 / A1-F2 */
    deleteDraft: "Eliminar borrador",
    deleteTitle: (serie: string, folio: number) =>
      `¿Eliminar el borrador ${serie}-${folio}?`,
    deleteBody:
      "Se borra el borrador. No se envió nada al SAT y no gasta timbre.",
    deleteReturnsToInvoiceable: (tripCode: string) =>
      `${tripCode} vuelve a Por facturar.`,
    deleteCannotUndo: "No se puede deshacer.",
    /** HS-18: qué pasa con la tarifa del viaje al eliminar. */
    deleteRateRestored: (rate: string) => `La tarifa del viaje volverá a ${rate}.`,
    deleteRateChangedLater: (rate: string) =>
      `La tarifa del viaje se queda en ${rate} porque se cambió después de guardar este borrador.`,
    deleteRateTripCompleted: (rate: string) =>
      `La tarifa del viaje se queda en ${rate} porque el viaje ya está completado.`,
    deleteConfirm: "Eliminar borrador",
    deleteSuccessToast: "Borrador eliminado",
  },
  empty: {
    title: "Facturar desde un viaje",
    body:
      "La factura se genera desde un viaje con facturación disponible. Abre el viaje y usa «Facturar», o elige uno en la cola «Por facturar» de Facturación.",
    backToFinance: "Ir a Facturas",
    backToTrips: "Volver a viajes",
  },
  blocked: {
    title: "Este viaje ya está facturado",
    titleNotReady: "Faltan datos del viaje para poder facturar",
    titleAccessory: "Servicios adicionales no disponibles",
    titleFalseTrip: "Factura de viaje en falso no disponible",
    titleSplitShare: "Facturación por reparto del flete",
    bodySplitShare:
      "Este viaje reparte el flete entre varios clientes. Abre la facturación del viaje y emite una factura por cada porción acordada.",
    backToTrip: "Volver al viaje",
    goToRouteTab: "Ir a Ruta",
    goToCargoTab: "Ir a Carga",
    viewInvoice: (folio?: string | null) =>
      folio ? `Ver factura (${folio})` : "Ver factura",
    goFinance: "Ir a finanzas",
  },
  billingScope: {
    /** Glosario alineado a guías ADR-0068 / 0079 / 0081. */
    primary: "Flete",
    accessory: "Servicios adicionales",
    falseTrip: "Viaje en falso",
    splitShare: "Flete prorrateado",
  },
  /** Banner de alcance en /invoices/new — identidad del documento above-the-fold. */
  scopeBanner: {
    primary: {
      title: "Factura de flete",
      body: "Cobro del transporte de este viaje. Al timbrar incluirá Carta Porte.",
      notThis:
        "No es servicios adicionales ni viaje en falso ni una porción del reparto del flete.",
    },
    accessory: {
      title: "Factura de servicios adicionales",
      body: "Solo maniobras, estadías o resguardo (0 flete). El flete ya va en otra factura del viaje.",
      notThis:
        "No incluye flete ni Carta Porte. No uses esto como otra porción del reparto del flete.",
    },
    falseTrip: {
      title: "Factura de viaje en falso",
      body: "Cobro del desplazamiento cuando no hubo carga entregada.",
      notThis:
        "Sin flete de mercancía y sin Carta Porte. Incompatible con reparto del flete entre clientes.",
    },
    splitShare: {
      title: "Porción del flete de este viaje",
      body: "Cobro de la porción acordada para este receptor en el reparto del flete. Carta Porte solo si esta factura la porta.",
      notThis: "No es servicios adicionales (0 flete) ni viaje en falso.",
    },
  },
  checklist: {
    /** FA5 riel — «Antes de timbrar». */
    title: "Antes de timbrar",
    description: "Lo que el SAT revisa, validado aquí.",
    receiver: "Receptor",
    receiverDone: "RFC, nombre y CP listos",
    receiverPending: "Revisa o corrige los datos fiscales",
    concepts: "Conceptos",
    conceptsDone: "Hay conceptos de cobro",
    conceptsPending: "Agrega al menos un concepto",
    total: "Total",
    totalDone: "Total mayor a cero",
    totalPending: "El total debe ser mayor a cero",
    allReady: "Listo para timbrar",
    /** W6 (`Operate-Facturacion-Nueva`): Sello y Timbres desde `stamping-readiness`. */
    certificate: "Sello de tu empresa (CSD)",
    certificateReady: "Vigente",
    certificateExpiring: (days: number | null) =>
      days != null
        ? `Vence en ${days} ${days === 1 ? "día" : "días"}. Renuévalo en Datos para facturar.`
        : "Vence pronto. Renuévalo en Datos para facturar.",
    /** 5b — CSD sin vigencia conocida: ámbar, no bloquea. */
    certificateUnverified:
      "Sin verificar: no pudimos leer su vigencia. Revísalo en Datos para facturar.",
    certificateExpired: "Vencido. Sube uno vigente en Datos para facturar.",
    certificateMissing: "Falta subirlo en Datos para facturar.",
    stamps: "Timbres del mes",
    stampsRemaining: (remaining: number, included: number) =>
      `Quedan ${remaining} de ${included} en la bolsa.`,
    stampsOverage:
      "Si se agota, sigues timbrando y el excedente se suma al estimado del mes.",
    stampsBlocked: "La bolsa de timbres bloquea el timbrado. Revisa Tu plan.",
    stampsNoAccess: "Pide a un administrador que revise la bolsa.",
    /** A1-F1 — Carta Porte en «Antes de timbrar». */
    cartaPorte: "Carta Porte",
    cartaPorteSummary: (stops: number, cargos: number) =>
      `${stops} ${stops === 1 ? "parada" : "paradas"} con domicilio y ${cargos} ${
        cargos === 1 ? "carga" : "cargas"
      } con clave SAT`,
    cartaPorteMissing: (message: string) => `Falta: ${message}`,
    cartaPorteMore: (count: number) => `+${count} más`,
    cartaPorteFixInTrip: "Corregir en el viaje",
    /** A1-F1b — CTA cuando action === fix_stop_fiscal (sheet fiscal, no detalle RO). */
    cartaPorteFixStopFiscal: "Corregir RFC de la parada",
    /** A1-F2 H-3 — CTA cuando el issue es domicilio/CP de parada. */
    cartaPorteFixStopDomicilio: "Corregir domicilio de la parada",
    /** C2-3 — readiness form_* */
    cartaPorteFixCargoFiscalAdd: "Agregar carga",
    cartaPorteFixCargoFiscalEdit: "Corregir carga",
    cartaPorteFixAmountFiscal: "Corregir flete",
    cartaPorteFixFleetFiscal: "Refrescar datos",
    cartaPorteStampDisabled:
      "Timbrar inactivo: falta completar la Carta Porte del viaje",
  },
  /** FA5 riel — «Al timbrar» (informativo). */
  stampRail: {
    title: "Al timbrar",
    sentToSat: "Se envía al SAT por tu PAC y queda vigente con su folio fiscal.",
    tripInvoiced: (tripCode: string) =>
      tripCode
        ? `El viaje ${tripCode} pasa a Facturado.`
        : "El viaje vinculado pasa a Facturado.",
    noEmail:
      "No se envía al cliente: lo haces desde la factura o en lote.",
  },
  /** FA11 en alta/borrador — bloqueo de preparación/timbres. */
  createReadiness: {
    blockedTitle: "No se puede timbrar ahora",
    blockedBody:
      "Falta preparación de facturación o la bolsa de timbres bloquea el timbrado. Revisa Datos para facturar o Tu plan.",
    goBilling: "Ir a Datos para facturar",
  },
  section: {
    issuer: "Emisor",
    trip: "Viaje vinculado",
    receiver: "Datos del receptor",
    cfdi: "Datos CFDI",
    comprobante: "Comprobante fiscal",
    concepts: "Conceptos de cobro",
    amounts: "Importes",
    notes: "Notas de la factura",
  },
  createContext: {
    // Línea de contexto del alta: a quién · qué viaje · cuánto.
    receiverHeading: "Cliente a cobrar",
    tripLabel: "Viaje",
    totalHeading: "Total a facturar",
    currencyCode: "MXN",
    issuerLine: (name: string, rfc: string) =>
      `Emites como ${name}${rfc ? ` · RFC ${rfc}` : ""}`,
    // Banda de viajes vinculados (edición de borrador).
    issuerHeading: "Emisor",
    tripHeading: "Viaje vinculado",
    tripHeadingPlural: (count: number) => `Viajes vinculados (${count})`,
    tripBaseRate: "Tarifa base",
    receiverPrefilledHint: "Receptor precargado desde el cliente del viaje.",
    contextFooterEdit: "Viajes asociados a este borrador (no editables aquí).",
    splitSharePercent: (percent: number) => `Porción del flete: ${percent}%`,
    splitShareProgress: (invoiced: number, total: number) =>
      `${invoiced} de ${total} porciones facturadas en el viaje`,
    splitShareProgressLabel: "Progreso del reparto",
  },
  splitShare: {
    missingLegIdTitle: "Elige la porción a facturar",
    missingLegIdBody:
      "Esta factura corresponde a una porción del reparto del flete. Ábrela desde la facturación del viaje y elige el cliente.",
    alreadyInvoicedTitle: "Esta porción ya tiene factura",
    alreadyInvoicedBody:
      "El cliente de esta porción del reparto ya tiene una factura activa. Ábrela desde el viaje o elige otra porción pendiente.",
    attachCartaPorteLabel: "Adjuntar Carta Porte a esta factura",
    attachCartaPorteHint:
      "Según el reparto del flete. Para cambiarlo, edita el reparto en el viaje.",
    attachCartaPorteDisabledHint:
      "Carta Porte ya adjunta en otra factura de este viaje.",
    cartaPorteOnInvoice: "Carta Porte en esta factura: sí",
    cartaPorteOffInvoice: "Carta Porte en esta factura: no",
    viewTripInvoicing: "Ver facturación del viaje",
    viewExistingInvoice: "Ver factura de la porción",
    sharePercentShort: (percent: number) => `${percent}% del flete`,
  },
  comprobante: {
    title: "Datos de cobro",
    description:
      "Del cliente del viaje. Lo que cambies aplica solo a esta factura.",
    edit: "Revisar o corregir",
    collapsedReady: "Listos para guardar",
    collapsedPending: "Faltan datos de cobro",
    clientLabel: "Cliente",
    rfcLabel: "RFC",
    subsectionReceiver: "Receptor",
    subsectionPayment: "Condiciones de cobro",
    paymentSummary: (paymentMethod: string, paymentForm: string) =>
      `${paymentMethod} · ${paymentForm}`,
    sheet: {
      title: "Corregir datos fiscales",
      description:
        "Solo cambia lo que esté mal. Se aplica a esta factura, no a la ficha del cliente.",
      apply: "Aplicar cambios",
      close: "Cancelar",
      validationSummary: "Revisa los datos fiscales",
      /** X18 / PA1 — alta y borrador. */
      propagateLabel: "Actualizar también la ficha del cliente",
      propagateHint:
        "Para que las próximas facturas salgan así. Si no marcas, solo cambia esta factura.",
      validation: {
        taxRegimeRequired: "Selecciona el régimen del receptor",
        cfdiUsageRequired: "Selecciona para qué se usa la factura",
        paymentFormRequired: "Selecciona con qué medio se paga",
        paymentMethodRequired: "Selecciona cómo se cobra",
      },
    },
    rfcPlaceholder: "RFC del receptor (12 o 13 caracteres)",
    receiverNamePlaceholder: "Razón social o nombre completo",
    postalCodePlaceholder: "5 dígitos",
    selectPlaceholder: "Selecciona una opción",
  },
  /** Receptor con RFC genérico (XAXX / XEXX): régimen 616 y uso S01 los fija el SAT. */
  genericReceiver: {
    lockedHelp: (kind: GenericRfcKind) =>
      `Fijado por el SAT para ${genericAudience(kind)}.`,
    cardNote: (kind: GenericRfcKind) =>
      `Régimen y uso fijados por el SAT para ${genericAudience(kind)}.`,
    /** PC-4 / PA2 — CP = lugar de expedición. */
    postalCodeLockedHint: "El de tu lugar de expedición.",
    taxRegimeInvalid: (kind: GenericRfcKind) =>
      `Para ${genericAudience(kind)} el régimen debe ser ${GENERIC_RECEIVER_TAX_REGIME} · Sin obligaciones fiscales.`,
    cfdiUsageInvalid: (kind: GenericRfcKind) =>
      `Para ${genericAudience(kind)} el uso debe ser ${GENERIC_RECEIVER_CFDI_USAGE} · Sin efectos fiscales.`,
    changeTaxRegime: (from: string, to: string) => `Régimen ${from} → ${to}`,
    changeCfdiUsage: (from: string, to: string) => `Uso ${from} → ${to}`,
    editAdjusted: (kind: GenericRfcKind, changes: readonly string[]) =>
      `Ajustamos los datos para ${genericAudience(kind)}: ${changes.join(" · ")}. Guarda o timbra para aplicarlos.`,
    detailTitle: "Datos que el SAT rechazará",
    detailBody: (
      kind: GenericRfcKind,
      taxRegime: string,
      cfdiUsage: string,
    ) =>
      `Para ${genericAudience(kind)} el régimen debe ser ${GENERIC_RECEIVER_TAX_REGIME} y el uso ${GENERIC_RECEIVER_CFDI_USAGE}. Este borrador tiene régimen ${taxRegime || "—"} y uso ${cfdiUsage || "—"}.`,
    detailCta: "Corregir datos",
  },
  /** Labels operativos + ancla SAT (copy dual para contadores y no contadores). */
  labelDual: {
    taxRegime: "Régimen del receptor",
    taxRegimeSat: "Régimen fiscal",
    cfdiUsage: "Para qué se usa la factura",
    cfdiUsageSat: "Uso CFDI",
    paymentMethod: "Cómo se cobra",
    paymentMethodSat: "Método de pago",
    paymentForm: "Con qué medio se paga",
    paymentFormSat: "Forma de pago",
    postalCode: "Código postal fiscal",
    postalCodeSat: "Domicilio fiscal",
  },
  hint: {
    issuer:
      "Datos del emisor tomados de Configuración → General al crear el borrador.",
    tripEdit: "Viajes asociados a este borrador (no editables aquí).",
    // Sheet de sustitución (detalle fiscal).
    amountsAuto:
      "El subtotal se calcula desde los conceptos. IVA, retención y total se actualizan al cambiar conceptos o descuento.",
    retainedTax:
      "Art. 1-A LIVA — autotransporte terrestre de carga. Obligatoria para persona moral.",
  },
  label: {
    issuerRfc: "RFC emisor",
    issuerName: "Razón social",
    issuerRegime: "Régimen fiscal",
    issueLocation: "Lugar de expedición",
    tripClient: "Cliente del viaje",
    viewTrip: "Ver detalle del viaje",
    rfc: "RFC",
    postalCode: "Código postal fiscal",
    receiverName: "Nombre / razón social",
    taxRegime: "Régimen del receptor",
    cfdiUsage: "Para qué se usa la factura",
    paymentForm: "Con qué medio se paga",
    paymentMethod: "Cómo se cobra",
    currency: "Moneda",
    subtotal: "Subtotal",
    discount: "Descuento",
    total: "Total",
    iva: "IVA",
    retainedTax: "IVA retenido",
    retainedTaxApply: "Aplica retención IVA 4% (persona moral)",
    notesField: "Nota interna",
    notesDescription:
      "Solo tu equipo. No sale en el PDF, el correo ni el portal del cliente.",
    notesPlaceholder:
      "Referencia de cobranza, folio interno, seguimiento…",
    customerNotesField: "Nota para el cliente",
    customerNotesDescription:
      "Aparece en el PDF y la puede ver el cliente. No forma parte del XML timbrado.",
    customerNotesPlaceholder:
      "Condiciones acordadas, orden de compra, indicaciones al receptor…",
    notesSectionDescription:
      "Opcional. No sustituyen la descripción del concepto.",
    notesCounter: (current: number, max = 500) => `${current}/${max}`,
    cancel: "Cancelar",
    saving: "Guardando…",
  },
  validation: {
    formSummary: "Revisa los datos de la factura",
    fiscalSummary: "Revisa los requisitos fiscales antes de guardar",
  },
  action: {
    back: "Volver",
  },
  send: {
    cta: "Enviar",
    ctaResend: "Reenviar",
    badgeSent: "Enviada",
    badgeNotSent: "No enviada",
    badgeAutoFail: "Envío auto falló",
    badgeSentOn: (label: string) => `Enviada · ${label}`,
    listColumn: "Envío",
    listSentTitle: "Enviada por correo al cliente",
    listNotSentTitle: "Aún no enviada por correo",
    listAutoFailTitle:
      "Falló el envío automático; reintenta desde Correo del periodo",
    stampSuccessTitle: "Factura timbrada exitosamente",
    stampSuccessAction: "Enviar",
    disabledNotStamped:
      "Solo facturas timbradas se pueden enviar por correo.",
    dialog: {
      title: "Enviar factura por correo",
      titleResend: "Reenviar factura por correo",
      description:
        "Se enviará un correo con la lista de facturas y un enlace para descargar PDF y XML en un ZIP. No se vuelve a timbrar ni se regeneran los archivos. El envío se procesa en segundo plano.",
      resendWarning:
        "Esta factura ya se envió antes. Reenviar puede duplicar el correo en la bandeja del cliente y genera un enlace nuevo; el enlace anterior de esta misma factura deja de funcionar. No se regenera el PDF ni el XML y no se vuelve a timbrar.",
      recipientsHeading: "Destinatarios",
      recipientsHint:
        "Correo de facturación y contactos que reciben facturas. Por defecto van todos marcados.",
      submit: "Enviar",
      submitResend: "Reenviar",
      submitting: "Encolando…",
      cancel: "Cancelar",
      loading: "Cargando destinatarios…",
      retry: "Reintentar",
      loadError: "No se pudieron cargar los destinatarios.",
      noRecipients:
        "El cliente no tiene correo de facturación ni contactos que reciban facturas. Agrégalos en su ficha:",
      clientLink: "Ir a la ficha del cliente",
      zeroSelected: "Marca al menos un destinatario antes de enviar.",
      recipientsSelected: (selected: number) =>
        selected === 1
          ? "1 destinatario seleccionado"
          : `${selected} destinatarios seleccionados`,
      successToast: "Envío encolado · 1 factura",
      successToastResend: "Reenvío encolado · 1 factura",
      toastCompleted: "Factura enviada por correo",
      toastCompletedFail: "No se pudo completar el envío",
      errorToast: "No se pudo encolar el envío",
    },
    /** Cobros N=1 / fila Enviadas REP — POST send-batch con payment_ids. */
    repDialog: {
      cta: "Enviar comprobante",
      ctaResend: "Reenviar",
      documentLabel: "Comprobante de pago (REP)",
      title: "Enviar comprobante de pago (REP) por correo",
      titleResend: "Reenviar comprobante de pago (REP) por correo",
      description:
        "Se enviará un correo con el comprobante de pago (REP) y un enlace para descargar PDF y XML en un ZIP. No se vuelve a timbrar ni se regeneran los archivos. El envío se procesa en segundo plano.",
      resendWarning:
        "Este comprobante de pago (REP) ya se envió antes. Reenviar puede duplicar el correo en la bandeja del cliente y genera un enlace nuevo; el enlace anterior de este mismo comprobante deja de funcionar. No se regenera el PDF ni el XML y no se vuelve a timbrar.",
      recipientsHeading: "Destinatarios",
      recipientsHint:
        "Correo de facturación y contactos que reciben facturas. Por defecto van todos marcados.",
      submit: "Enviar",
      submitResend: "Reenviar",
      submitting: "Encolando…",
      cancel: "Cancelar",
      loading: "Cargando destinatarios…",
      retry: "Reintentar",
      loadError: "No se pudieron cargar los destinatarios.",
      noRecipients:
        "El cliente no tiene correo de facturación ni contactos que reciban facturas. Agrégalos en su ficha:",
      clientLink: "Ir a la ficha del cliente",
      zeroSelected: "Marca al menos un destinatario antes de enviar.",
      recipientsSelected: (selected: number) =>
        selected === 1
          ? "1 destinatario seleccionado"
          : `${selected} destinatarios seleccionados`,
      successToast: "Envío encolado · 1 comprobante de pago (REP)",
      successToastResend: "Reenvío encolado · 1 comprobante de pago (REP)",
      errorToast: "No se pudo encolar el envío",
      disabledNotStamped:
        "Solo comprobantes de pago (REP) timbrados se pueden enviar por correo.",
    },
    /** Toasts diferidos del poll GET send-batches (workbench multi-cliente tipado). */
    batchPoll: {
      toastCompleted: (documentCount: number, clientCount: number) => {
        const docs =
          documentCount === 1
            ? "1 documento"
            : `${documentCount} documentos`;
        const clientes =
          clientCount === 1 ? "1 cliente" : `${clientCount} clientes`;
        return `${docs} enviados · ${clientes}`;
      },
      toastJobPartial: (okClients: number, failClients: number) =>
        `Envío parcial: ${okClients} cliente${okClients === 1 ? "" : "s"} ok, ${failClients} con error.`,
      toastJobAllFailed: "No se pudo completar el envío a ningún cliente",
    },
    autoDispatchFailedTitle: "Falló el envío automático",
    autoDispatchFailedBody:
      "El envío automático no pudo entregar esta factura. Reintenta con «Enviar» / «Reenviar» o abre este lote para ver el detalle.",
    autoDispatchFailedLink: "Ver este lote",
  },
  detail: {
    section: {
      issuer: "Tu empresa",
      receiver: "Cliente facturado",
      cfdi: "Datos fiscales",
      comprobante: "Datos de la factura",
      paymentTerms: "Datos de la factura",
      stamping: "Factura timbrada",
      amounts: "Importes",
      billed: "Qué se cobró",
      fiscalDossier: "Datos del comprobante",
      fiscalDossierHint:
        "Lo que pide contabilidad. Copia cualquier dato.",
      fiscalDossierClient: "Datos del comprobante",
      fiscalDossierHintClient:
        "Folio y datos del comprobante (para tu contabilidad)",
      linkedTripHint: "Viaje de esta factura (no editable aquí).",
      linkedTrips: (count: number) =>
        count === 1 ? "Viaje vinculado" : `Viajes vinculados (${count})`,
      linkedTripsClient: (count: number) =>
        count === 1 ? "Envío vinculado" : `Envíos vinculados (${count})`,
      payments: (count: number) =>
        count === 1
          ? "Cobros de esta factura · 1"
          : `Cobros de esta factura · ${count}`,
      notes: "Notas de la factura",
      internalNotes: "Nota interna",
      customerNotes: "Nota para el cliente",
      portalNotes: "Nota",
      cancellation: "Cancelada ante el SAT",
      cancellationPending: "Esperando al receptor",
    },
    notes: {
      customerReadonlyHint:
        "Solo lectura · incluida en el PDF",
      customerLockedBody:
        "Esta nota quedó en el PDF al timbrar. Para cambiarla hace falta una factura nueva o sustitución.",
      internalEmpty: "Sin nota interna todavía.",
      editInternal: "Editar nota interna",
      addInternal: "Agregar nota interna",
      sheetTitle: "Nota interna",
      sheetDescription:
        "Solo tu equipo. No sale en el PDF, el correo ni el portal del cliente.",
      sheetPlaceholder:
        "Referencia de cobranza, folio interno, seguimiento…",
      sheetSave: "Guardar",
      sheetSaving: "Guardando…",
      sheetCancel: "Cancelar",
      sheetCounter: (current: number, max = 500) => `${current}/${max}`,
      sheetSuccess: "Nota interna actualizada",
      sheetError: "No se pudo guardar la nota interna",
      validationSummary: "Revisa la nota interna",
    },
    label: {
      issueDate: "Fecha de emisión",
      paymentForm: "Forma de pago",
      paymentMethod: "Cómo se cobra",
      currency: "Moneda",
      subtotal: "Subtotal",
      discount: "Descuento",
      ivaTrasladado: "IVA",
      ivaRetenido: "IVA retenido",
      total: "Total",
      paid: "Cobrado",
      balance: "Por cobrar",
      listSettled: "Pagado",
      listSettledPue: "Liquidada",
      tripBaseRate: "Tarifa base",
      viewTrip: "Ver detalle del viaje",
      satStatus: "Estado ante el SAT",
      date: "Fecha",
      satReason: "Motivo de cancelación",
      description: "Descripción",
      substitutionUuid: "Folio fiscal del sustituto",
      repUuid: "Folio del comprobante de pago",
      repParcialidad: "Parcialidad",
      repParcialidadEstimated: (n: number) => `Parcialidad ${n} (estimada)`,
      repSaldoAnt: "Saldo anterior",
      repSaldoInsoluto: "Saldo insoluto",
      repPagado: "Importe pagado",
      repRetry: "Reintentar sello del comprobante",
      ref: "Ref",
      repFiscalDeadline: "Plazo para timbrar el comprobante de pago",
      cfdiUuid: "Folio fiscal (UUID)",
      stampedAt: "Fecha de timbrado",
      pacProvider: "Proveedor de timbrado",
      exchangeRate: "Tipo de cambio",
      issuerShort: "Factura de",
    },
    overlayErrorSeeInline: "Revisa el mensaje detallado en el formulario.",
    paymentErrorTitle: "Error al registrar pago",
    cancelErrorTitle: "No se pudo cancelar",
    toast: {
      loadError: "Error al cargar factura",
      pdfError: "Error al generar PDF",
      repXmlError: "Error al descargar el XML del comprobante de pago",
      repPdfError: "Error al generar el PDF del comprobante de pago",
      copied: "Copiado al portapapeles",
      copyFailed: "No se pudo copiar",
      /** PUE u otro cobro sin REP (`rep_status: not_required`). */
      paymentRegistered: "Pago registrado",
      /** PPD: el job timbrará el complemento de recepción de pagos. */
      paymentRegisteredRepQueued:
        "Pago registrado. El comprobante de pago se timbrará en segundo plano.",
      repRetrySuccess: "Timbrado del comprobante de pago reencolado",
      repRetryError:
        "No se pudo reencolar el timbrado del comprobante de pago",
    },
    repStatus: {
      notRequired: "Sin comprobante de pago",
      pending: "Comprobante de pago pendiente",
      pendingHint: "El comprobante de este pago se está timbrando",
      stamped: "Comprobante de pago listo",
      failed: "No se pudo timbrar el comprobante",
      failedHint: "El timbrado del comprobante de pago no se completó",
      failedErrorFallback:
        "Error al timbrar el complemento de pago. Reintente o contacte a soporte.",
      restampPending: "Reparando comprobantes de pago",
      restampPendingHint: "Se están regenerando los comprobantes de parcialidades",
      cancelling: "Cancelando comprobante de pago",
      cancellingHint: "Cancelando el comprobante anterior ante el SAT",
      cancelled: "Comprobante de pago cancelado",
    },
    chainRepair: {
      title: "Actualizar comprobantes de pago anteriores",
      description:
        "Hay comprobantes de pago ya timbrados que no cuadran entre sí. Los comprobantes de pago afectados se van a sustituir: primero se timbra el nuevo y después se pide cancelar el anterior. Quizá tu cliente tenga que aceptar la cancelación de los anteriores en el SAT.",
      confirm: "Confirmar y registrar",
      cancel: "Volver",
      submitting: "Guardando...",
      previewInstallment: (n: number) => `Será el cobro parcial nº ${n}`,
    },
    cobrosSection: {
      title: (n: number) =>
        n === 1
          ? "Cobros de esta factura · 1"
          : `Cobros de esta factura · ${n}`,
      empty: "Aún no hay cobros registrados en esta factura.",
      registerCta: "Registrar cobro",
      registerCtaAria: "Registrar cobro de esta factura",
      total: "Total",
      collected: "Cobrado",
      balanceDue: "Por cobrar",
      columns: {
        date: "Fecha",
        form: "Forma de pago",
        reference: "Referencia",
        installment: "Parcialidad",
        amount: "Abono (MXN)",
        balanceAfter: "Saldo después (MXN)",
        comprobante: "Comprobante",
      },
      emDash: "—",
    },
    paymentForm: {
      title: "Registrar cobro",
      ppdHint:
        "Factura a crédito. Este cobro es una parcialidad de esta factura y genera un comprobante de pago (REP). Para cobrar varias facturas a la vez por el saldo completo, usa Facturas a crédito.",
      ppdHintLabel: "Más sobre factura a crédito",
      contextLine: (serie: string, folio: number, clientName: string) =>
        `${serie}-${folio} · ${clientName}`,
      balanceDue: "Por cobrar",
      total: "Total",
      paid: "Cobrado",
      settledMessage:
        "Esta factura ya está liquidada; no se pueden registrar más cobros.",
      /** PPD no-MXN: bloqueo UX (paridad API REP_CURRENCY_NOT_SUPPORTED). */
      nonMxnBlockedTitle: "Solo MXN para comprobante de pago",
      nonMxnBlockedDescription: (currency: string) =>
        `Esta factura está en ${currency}. En esta versión solo se admiten cobros y complementos de pago (REP) en MXN.`,
      currencyNotSupportedMessage:
        "Solo se admiten cobros y complementos de pago (REP) en MXN.",
      amount: "Monto",
      paymentDate: "Fecha del cobro",
      paymentTime: "Hora (opcional)",
      paymentForm: "Forma de pago",
      paymentFormPlaceholder: "Selecciona forma de pago",
      additionalData: "Datos adicionales",
      reference: "Referencia (opcional)",
      referencePlaceholder: "Número de transferencia, cheque…",
      notes: "Notas (opcional)",
      notesPlaceholder: "Notas adicionales",
      validationSummaryTitle: "Revisa los datos del cobro",
      cancel: "Cancelar",
      submit: "Registrar cobro",
      submitting: "Guardando...",
      noBalanceTitle: "Sin saldo por cobrar",
      noBalanceDescription: "Esta factura ya no tiene saldo por cobrar.",
      amountExceedsTitle: "Monto inválido",
      amountExceedsDescription:
        "El cobro no puede exceder el importe por cobrar.",
      validation: {
        amountRequired: "Monto requerido",
        amountPositive: "El monto debe ser mayor a 0",
        paymentDateFormat: "Formato requerido: YYYY-MM-DD",
        paymentTimeFormat: "Formato HH:mm o HH:mm:ss",
        paymentFormRequired: "Forma de pago requerida",
        /** Pedido 2026-12-07-cobro-fecha-emision · PPD: cobro ≥ día de emisión (CDMX). */
        paymentDateBeforeIssuance: (issuedDateLabel: string) =>
          `La fecha del cobro no puede ser anterior a la emisión de la factura (${issuedDateLabel}).`,
      },
    },
    /** FA6 — un «Qué sigue» (X5); copy alineado a Estados / Enmienda PUE. */
    whatNext: {
      stampErrorTitle: "Qué sigue · Corregir y timbrar",
      stampErrorBody: (code: string, message: string) => {
        // R-2: si el mensaje del PAC ya termina en punto, no duplicar.
        const detail = message?.trim() ?? "";
        const detailPart = detail
          ? ` · ${detail.replace(/\.+$/, "")}`
          : "";
        if (code) {
          return `${code}${detailPart}. Un rechazo no gasta timbre.`;
        }
        if (detail) {
          const cleaned = detail.replace(/\.+$/, "");
          return `${cleaned}. Un rechazo no gasta timbre.`;
        }
        return "El SAT rechazó el timbrado. Corrige y vuelve a intentar.";
      },
      stampErrorCta: "Corregir y timbrar",
      /** HS-45: el error no fue un rechazo del SAT. */
      stampErrorTripCta: "Corregir en el viaje",
      stampErrorRetryTitle: "Qué sigue · Volver a timbrar",
      stampErrorAppBody: (message: string) =>
        `${stampErrorSentence(message)}. No se envió al SAT ni se gastó un timbre.`,
      stampErrorServiceBody: (message: string) =>
        `${stampErrorSentence(message)}. No fue un rechazo del SAT.`,
      stampErrorUnknownBody: (message: string) =>
        `${stampErrorSentence(message)}.`,
      consultPacTitle: "Qué sigue · Consultar en el PAC",
      consultPacBody:
        "Sin respuesta del PAC. Consulta antes de volver a timbrar: si ya se timbró, se recupera su folio fiscal.",
      consultPacCta: "Consultar en el PAC",
      /** M2-0 — desenlace de «Consultar en el PAC» (`outcome`). */
      consultPacResult: {
        stamped: "La factura ya estaba timbrada. Se recuperó el timbre.",
        releasedToDraft:
          "El PAC confirmó que no se timbró. La factura volvió a borrador.",
        unresponsive: "El PAC todavía no confirma esta factura.",
        retryAfter: (minutes: number) =>
          `Vuelve a consultar en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
        supportHint:
          "Si sigue sin confirmarse, pide a soporte o a administración que la revise.",
      },
      stampTitle: "Qué sigue · Timbrar",
      stampBody: (total: string) =>
        `Pasó «Antes de timbrar». Total ${total}.`,
      /** HS-80 — el detalle hace la misma revisión de Carta Porte que la edición. */
      cartaPorteIncompleteTitle: "Qué sigue · Completar la Carta Porte",
      cartaPorteIncompleteBody: (reason: string, extra: number) =>
        `Falta: ${reason}.${extra > 0 ? ` +${extra} más.` : ""}`,
      cartaPorteIncompleteCta: "Completar datos",
      cartaPorteChecking: "Revisando si está lista para timbrar…",
      cartaPorteCheckFailed: (total: string | null) =>
        `No pudimos revisar la Carta Porte.${total ? ` Total ${total}.` : ""}`,
      stampCta: "Timbrar factura",
      stampBlockedTitle: "Qué sigue · No puedes timbrar",
      stampBlockedBody:
        "Resuelve el aviso de timbrado antes de continuar. Tus borradores se conservan.",
      stampBlockedCtaAdmin: "Ir a resolver",
      stampBlockedOwnerHint: "Pide a un administrador",
      stampDisabledReason: "No puedes timbrar hasta resolver el aviso",
      resumeCancelTitle: "Qué sigue · Reintentar cancelación",
      resumeCancelBody:
        "La sustituta ya está timbrada. No vuelvas a sustituir: reintenta solo la cancelación del original.",
      resumeCancelBodySubstitute:
        "Esta factura ya es la sustituta. Abre el original y reintenta solo la cancelación.",
      resumeCancelCta: "Reintentar cancelación",
      /** T-4 — original vigente con sustituta aún sin timbre confirmado. */
      stampUnconfirmedTitle: "Qué sigue · Consultar la factura sustituta",
      stampUnconfirmedBody:
        "La factura sustituta quedó sin confirmar. Ábrela y usa Consultar en el PAC. No sustituyas otra vez.",
      stampUnconfirmedCta: "Ver factura sustituta",
      /** m25 — PAC confirmó que no se timbró: la sustituta volvió a borrador. */
      stampReplacementDraftTitle: "Qué sigue · Timbrar o descartar la sustituta",
      stampReplacementDraftBody:
        "La factura sustituta está en borrador. Ábrela para timbrarla o descartarla. No sustituyas otra vez.",
      stampReplacementDraftCta: "Ver factura sustituta",
      consultSatTitle: "Qué sigue · Consultar en el SAT",
      consultSatBody: (code: string | null, _updatedAt: string | null) =>
        code
          ? `Solicitud enviada · motivo ${code}. Consulta el estado en el SAT; no reenvía la cancelación.`
          : "La solicitud de cancelación ya se envió. Consulta el estado en el SAT; no reenvía la cancelación.",
      consultSatCta: "Consultar en el SAT",
      /** Pedido 2026-12-09 D6 — `pending_receiver` por sub-estado SAT. `date` ya formateada (CDMX). */
      pendingInProcessTitle: "Esperando al receptor",
      pendingInProcessBody: (date: string | null) =>
        `Solicitud de cancelación enviada${date ? ` el ${date}` : ""}. El receptor debe aceptarla en el SAT. No reenvíes la cancelación; consulta el estado en el SAT.`,
      pendingUnconfirmedTitle: "Solicitud enviada; el SAT aún no la refleja",
      pendingUnconfirmedBody: (date: string | null) =>
        `La solicitud se envió${date ? ` el ${date}` : ""}, pero el SAT todavía no la muestra. Consulta el estado más tarde; no reenvía la cancelación.`,
      pendingRejectedTitle: "El receptor rechazó la cancelación",
      pendingRejectedBodySubstitution: (uuid: string | null) =>
        uuid
          ? `El original sigue vigente ante el SAT. Reintenta con el mismo folio sustituto (UUID ${uuid}). No emitas otra factura.`
          : "El original sigue vigente ante el SAT. Reintenta con el mismo folio sustituto. No emitas otra factura.",
      pendingRejectedBody: "La factura sigue vigente ante el SAT.",
      pendingRejectedSameFolioCta: "Reintentar con el mismo folio",
      pendingRejectedRetryCta: "Reintentar cancelación",
      /** Finkok 798 guardado: la solicitud anterior aún frena un envío nuevo. */
      pendingRejectedAlreadyRequestedNote:
        "El SAT todavía no permite un nuevo envío. Vuelve a consultar más tarde.",
      /** Sustitución con `requesting` sin envío vivo (sin 708). */
      requestingUnknownBody:
        "No sabemos si la última solicitud llegó al SAT. Consulta el estado antes de reintentar.",
      cancelOpTitle: "Qué sigue · Cancelar",
      cancelOpBody:
        "Cancela la factura de flete con el motivo de operación no realizada.",
      cancelOpCta: "Cancelar",
      cancelBlockedTitle: "Qué sigue · Revisar cobros",
      cancelBlockedBody:
        "Hay cobros registrados. En esta versión no se puede cancelar mientras tenga cobros.",
      pueOverdueTitle: "Qué sigue · Sustituir por PPD",
      /** `fromOriginal`: el plazo es el de la factura a la que sustituye, no el de su mes. */
      pueOverdueBody: (deadline: string, fromOriginal: boolean) =>
        `PUE sin cobro tras el ${deadline}${fromOriginal ? "" : " (fin del mes de emisión)"}. Sustituye por PPD · 99 y registra el cobro con REP. No registres cobro con fecha posterior al plazo.`,
      pueOverduePaidOnTime: (deadline: string) =>
        `¿El cliente pagó el total a más tardar el ${deadline}, y en la forma que dice la factura? No la sustituyas: registra el cobro con la fecha real del pago.`,
      pueOverduePartial:
        "Si solo pagó una parte, sustitúyela cuanto antes: el comprobante de pago se emite a más tardar el día 5 del mes siguiente al pago.",
      pueOverdueOwnerHint: "Sustituir lo hace un gerente o administrador.",
      pueOverdueCta: "Sustituir por PPD",
      /** PUE corregida que nació con el plazo vencido (D33). */
      pueCorrectedTitle: (month: string) =>
        `Qué sigue · Registrar cobro de ${month}`,
      pueCorrectedBody: (month: string, deadline: string) =>
        `Esta factura sustituye a una de ${month}. Registra el cobro solo si el cliente pagó el total a más tardar el ${deadline}. Si pagó después o solo una parte, sustitúyela por PPD.`,
      puePartialTitle: "Qué sigue · Revisar cobros",
      puePartialBody:
        "PUE con pago incompleto. Revisa los cobros registrados en esta factura.",
      puePartialCta: "Ver cobros",
      fiscalAttentionTitle: "Qué sigue · Sustituir",
      fiscalAttentionBody:
        "Hubo cambios en el viaje después de facturar. Sustituye para que la Carta Porte coincida.",
      /** F6 / RL2 — contador: mismo bloque sin CTA; quién actúa + qué sí puede. */
      fiscalAttentionBodyOwned:
        "Hubo cambios en el viaje después de facturar. Sustituir la factura lo hace un gerente o administrador. Tú puedes enviarla y registrar cobros.",
      fiscalAttentionCta: "Sustituir",
      /** Q-5 — atención fiscal con cobros: no ofrecer Sustituir. */
      fiscalAttentionBlockedTitle: "Qué sigue · Revisar cobros",
      fiscalAttentionBlockedBody:
        "No se puede sustituir con cobros. Ya tiene cobros o complementos de pago. No hay asistente para migrar REP.",
      fiscalAttentionBlockedCta: "Ir a Cobros y comprobantes",
      ownerHintAdminManager: "Lo hace un gerente o administrador",
      pueApproachingTitle: "Qué sigue · Registrar cobro",
      pueApproachingBody: (deadline: string, fromOriginal: boolean) =>
        `Contado: cóbrala a más tardar el ${deadline}${fromOriginal ? "" : " (fin del mes de emisión)"}. Sin comprobante de pago.`,
      pueApproachingCta: "Registrar cobro",
      sendTitle: "Qué sigue · Enviar al cliente",
      sendBody: "PDF y XML listos para enviar por correo.",
      sendCta: "Enviar al cliente",
      /** D2/D3 — cliente sin destinatarios (pedido enviar-cliente-sin-destinatarios). */
      noRecipientsTitle: "Qué sigue · Falta a quién enviar",
      noRecipientsBody:
        "El cliente no tiene correo de facturación ni contactos que reciban facturas. Agrégalo en su ficha para poder enviar la factura.",
      noRecipientsCta: "Agregar correo en la ficha",
      noRecipientsOwnerHint:
        "Lo agrega un gerente o administrador en la ficha del cliente.",
      noRecipientsViewClient: "Ver ficha del cliente",
      /** D9 — factura global a público en general sin destinatarios. */
      globalNoSendNote: "Sin envío por correo · factura a público en general",
      collectTitle: "Qué sigue · Registrar cobro",
      collectPpdBody: (amount: string) =>
        `Por cobrar ${amount}. Al registrarlo se timbra el comprobante de pago.`,
      collectPueBody: (deadline: string, fromOriginal: boolean) =>
        `Contado: cóbrala a más tardar el ${deadline}${fromOriginal ? "" : " (fin del mes de emisión)"}. Sin comprobante de pago.`,
      collectPueFallbackBody: (amount: string) =>
        `Por cobrar ${amount}. Contado (PUE): registra el cobro en el mes de emisión.`,
      collectCta: "Registrar cobro",
      cancelledTitle: "Cancelada ante el SAT",
      /**
       * A1-19 / P2-20 / Q-4 — fecha · motivo · desenlace del viaje.
       * Motivo 01 con sustituta: «la sustituye {folio}».
       * Motivo 02: «volvió a Por facturar».
       */
      cancelledBody: (parts: {
        dateLabel: string | null;
        code: string | null;
        tripCode: string | null;
        /** Motivo 02: el viaje volvió a Por facturar. */
        tripReturnedToPending: boolean;
        /** Motivo 01: folio serie-folio de la sustituta. */
        replacedByFolio: string | null;
      }) => {
        const chunks: string[] = [];
        if (parts.dateLabel) chunks.push(parts.dateLabel);
        if (parts.code) chunks.push(`motivo ${parts.code}`);
        if (parts.replacedByFolio) {
          chunks.push(`la sustituye ${parts.replacedByFolio}`);
        } else if (parts.tripReturnedToPending && parts.tripCode) {
          chunks.push(`${parts.tripCode} volvió a Por facturar`);
        } else if (parts.tripReturnedToPending) {
          chunks.push("El viaje volvió a Por facturar");
        }
        if (chunks.length === 0) {
          return "Puedes descargar el acuse de cancelación en el expediente.";
        }
        return `${chunks.join(" · ")}.`;
      },
      cancelledCta: "Descargar acuse",
      noneTitle: "Sin pendientes",
      noneBody: "Esta factura no tiene una acción pendiente ahora.",
    },
    stampError: {
      panelTitle: "Qué rechazó el SAT",
      panelSubtitle:
        "Mensaje del PAC traducido. El original queda abajo para soporte.",
      bannerTitle: "El SAT rechazó la factura",
      /** Q-12 — chip junto al folio en el encabezado. */
      notStampedChip: "No se timbró",
      attemptMeta: (who: string, attempt: number, total: number) =>
        `${who} · intento ${attempt} de ${total}`,
      ruleLabel: "Regla",
      explanationLabel: "Qué significa",
      dataLabel: "Dato",
      actionCorrectStop: "Corregir domicilio de la parada",
      actionViewStop: "Ver la parada en el viaje",
      actionCorrectReceptor: "Corregir receptor",
      actionCorrectGeneric: "Corregir y timbrar",
      pacOriginalTitle: "Texto original del PAC · para soporte",
      reviewTitle: "Revisión previa",
      reviewResult: "Resultado",
      reviewRejected: "Rechazado por el SAT",
      reviewOk: "Listo",
      reviewCorrect: "Corregir",
      reviewSectionReceptor: "Receptor",
      reviewSectionIssuer: "Emisor",
      reviewSectionStop: (n: number) => `Parada ${n}`,
      reviewSectionCargos: "Cargas",
      attemptsTitle: "Intentos de timbrado",
      attemptRejected: "Rechazado",
      attemptNoResponse: "Sin respuesta",
      attemptStamped: "Timbrado",
      noStampCost: "Un rechazo no gasta timbre.",
      /** HS-45: lo que no rechazó el SAT. */
      notSat: {
        panelTitle: "Por qué no se timbró",
        bannerTitle: "La factura no se timbró",
        subtitle: {
          plan: "La factura no se envió al SAT. Para timbrarla se necesita un plan activo.",
          app: "tlamx encontró un dato por corregir y no envió la factura al SAT.",
          service:
            "No fue un rechazo del SAT. Vuelve a intentar; si se repite, contacta a soporte.",
          unknown:
            "No se pudo completar el timbrado. Vuelve a intentar; si se repite, contacta a soporte.",
        },
        actionCorrectTrip: "Corregir en el viaje",
        supportTitle: "Detalle para soporte",
        attemptNotSent: "No se envió",
        attemptIncomplete: "No se completó",
        noStampCost: "No se gastó ningún timbre.",
      },
      emptyAttempts: "Sin intentos registrados todavía.",
    },
    timeline: {
      empty: "Todavía no hay eventos con fuente en esta factura.",
      draftCreated: "Borrador creado",
      stampAttemptRejected: "Intento de timbrado rechazado",
      stampAttemptNotSent: "Timbrado detenido antes de enviarse",
      stampAttemptIncomplete: "Intento de timbrado sin completar",
      stampAttemptNoResponse: "Intento de timbrado sin respuesta",
      stampAttemptStamped: "Intento de timbrado exitoso",
      stamped: "Timbrada",
      emailSent: "Enviada por correo",
      emailFailed: "Falló el envío por correo",
      paymentRegistered: "Cobro registrado",
      repStamped: "Comprobante de pago timbrado",
      cancellationRequested: "Cancelación solicitada",
      cancelled: "Cancelada",
      substitutedBy: "Sustituida por",
      substitutes: "Sustituye a",
      actorUnknown: "Sistema",
      whoWhen: (who: string, when: string) => `${who} · ${when}`,
    },
    tabs: {
      summary: "Resumen",
      cobros: "Cobros y comprobantes",
      /** F7 / CP4 — tab Pagos del portal. */
      pagos: "Pagos",
      expediente: "Expediente fiscal",
      /** F7 / CP4 — copy portal del expediente. */
      datosComprobante: "Datos del comprobante",
      historial: "Historial",
    },
    expediente: {
      satStatusHeading: "Estado ante el SAT",
      satStatusHint: "Consultado al PAC.",
      satStatusConsultNow: "Consultar ahora",
      satStatusConsulting: "Consultando…",
      satStatusVigente: "Vigente",
      canCancelLabel: "¿Se puede cancelar?",
      canCancelYes: "Sí",
      canCancelNo: "No",
      canCancelUnknown: "—",
      lastConsultLabel: "Última consulta",
      lastConsultNever: "Sin consulta",
      filesHeading: "Archivos",
      fileXml: "XML timbrado",
      filePdf: "PDF (representación impresa)",
      fileRep: (folio: string) => `Comprobante de pago ${folio}`,
      fileXmlPdf: "XML · PDF",
      fileOpen: "Abrir",
      fileDownload: "Descargar",
      receiptLabel: "Acuse de cancelación",
      receiptDownload: "Descargar",
      receiptDownloading: "Descargando…",
      receiptNa: "No aplica",
      receiptDownloadAria: (serieFolio: string) =>
        `Descargar acuse de cancelación de ${serieFolio}`,
      receiptError: "No hay acuse disponible",
      receiptErrorNotReady:
        "El acuse aún no está listo; intenta en unos minutos",
      receiptErrorMalformed: "El PAC devolvió un acuse inválido",
      receiptErrorPacUnavailable: "No se pudo contactar al PAC",
      satSyncedCancelled: "El SAT ya la marca cancelada; se actualizó el estado.",
      satStillPending: "Sigue pendiente ante el SAT.",
      /** Pedido 2026-12-09 — toast de `sat-status` por `outcome` / `sat_state`. */
      satOutcomeInProcess: "El SAT la muestra en proceso: esperando al receptor.",
      satOutcomeUnconfirmed: "El SAT aún no refleja la solicitud.",
      satOutcomeRejected: "El receptor rechazó la cancelación.",
      satOutcomeNoChange: "Sin cambios ante el SAT.",
      labelSerieFolio: "Serie y folio",
      labelVersion: "Versión",
      labelComplemento: "Complemento",
      labelIdCcp: "IdCCP",
      labelIssueLocation: "Lugar de expedición",
      labelIssuedAt: "Emitida",
      labelStampedAt: "Timbrada",
      labelPac: "PAC",
      labelCertSat: "Certificado SAT",
      labelCertEmisor: "Certificado de tu empresa",
      labelRelaciones: "Relaciones",
      relacionesNinguna: "Ninguna",
      versionIngreso: (version: string) => `CFDI ${version} · Ingreso`,
      versionPago: (version: string) => `CFDI ${version} · Pago`,
      complementoCp: (version: string) => `Carta Porte ${version}`,
      complementoNone: "Ninguno",
      relacionLine: (tipo: string, uuid: string) => `${tipo} · ${uuid}`,
    },
    /** HS-51 — cobro de una PUE: textos comunes al detalle y al panel de sustitución. */
    pueCollection: {
      registerCta: "Registrar cobro",
      registerMonthCta: (month: string) => `Registrar cobro de ${month}`,
      realFormCta: "Sustituir con la forma real",
      /** Factura «99»; `deadline` nulo si el API no lo manda. */
      realFormBody: (deadline: string | null, closed: boolean) =>
        `Esta factura dice “99 · Por definir”. Si el cliente ya pagó el total ${deadline ? `a más tardar el ${deadline}` : "a tiempo"}, sustitúyela por otra PUE con la forma real y registra ahí el cobro.${closed ? " Si no pagó el total a tiempo, sustitúyela por PPD." : ""}`,
      realFormOwnerHint: "Pide a un administrador o gerente que la sustituya.",
      chipUnpaid: "PUE sin cobro",
      chipMonthUnregistered: (month: string) =>
        `Cobro de ${month} sin registrar`,
    },
    /** Franja de montos FA6 / CP4 (sin iconos; artboards Detalle y Portal-Factura). */
    strip: {
      ariaLabel: "Montos de la factura",
      total: "Total",
      paid: "Cobrado",
      balance: "Por cobrar",
      dispatch: "Envío",
      portalPaid: "Pagado",
      portalBalance: "Por pagar",
      due: "Vence",
      issuedOn: (date: string) => `Emitida ${date}`,
      /** Staff: «Vence 9 dic · 21 días». */
      dueOn: (date: string, days: number) =>
        `Vence ${date} · ${days === 1 ? "1 día" : `${days} días`}`,
      /** Portal: «en 14 días». */
      dueInDays: (days: number) =>
        days === 1 ? "en 1 día" : `en ${days} días`,
      /** HS-51 — staff, PUE sin cobros con el mes cerrado. */
      pueDeadlineOverdue: (date: string, days: number) =>
        `Plazo SAT: ${date} · venció hace ${days === 1 ? "1 día" : `${days} días`}`,
      sentOn: (date: string) => `Enviada ${date}`,
      unsent: "Sin enviar",
      dispatchFailed: "Envío falló",
      /** D9 (pulido H-1): factura global sin destinatarios. */
      notRequired: "Sin envío por correo",
      notRequiredDetail: "Público en general",
      /** Cancelada sin saldo / sin vencimiento. */
      noValue: "—",
    },
    hint: {
      noLinkedTrips: "Esta factura no tiene viajes vinculados.",
      conceptsSummary: (count: number, subtotal: string) =>
        `${count} partida${count === 1 ? "" : "s"} · Subtotal: ${subtotal}`,
      /** @deprecated F7 / X22=A — portal ya no muestra borradores. */
      clientDraftTitle: "Esta factura aún no está emitida",
      /** @deprecated F7 / X22=A — portal ya no muestra borradores. */
      clientDraftBody:
        "Borrador no es Facturado. Pide a tu oficina que la emita. No puedes timbrar desde el portal.",
      /** F7 / CP5 — cancelación pedida explicada al cliente. */
      portalCancelRequestedTitle: "Cancelación pedida",
      portalCancelRequestedBody:
        "Tu proveedor pidió cancelar esta factura. Acepta o rechaza la solicitud en el buzón tributario del SAT. Mientras tanto sigue vigente.",
      portalCancelRequestedAction: "Sin acción en tlamx",
      portalOverdueTitle: "Vencida",
      portalOverdueBody: (dueLabel: string | null, balance: string) =>
        `${dueLabel ? `Venció el ${dueLabel}. ` : ""}Por pagar ${balance}. Si ya pagaste, tu proveedor lo verá al registrar el pago.`,
      portalPaidTitle: "Pagada",
      portalPaidBody: (count: number) =>
        count === 1
          ? "1 pago. Sus comprobantes están en el tab Pagos."
          : `${count} pagos. Sus comprobantes están en el tab Pagos.`,
      portalPaidAction: "Ver pagos",
      portalCancelledReplacedBody: (replacement: string) =>
        `La reemplaza ${replacement}. Usa esa para tu contabilidad.`,
      portalCancelledReplacedAction: (replacement: string) =>
        `Ver ${replacement}`,
      filesAlertTitle: "Archivos listos para descargar",
      filesAlertDescription:
        "Puedes descargar el PDF (representación impresa) y el XML (archivo fiscal). Si el viaje incluye Carta Porte, el PDF muestra un resumen de transporte.",
      filesAlertDismiss: "Entendido",
      xmlMissingTitle: "Archivo fiscal no disponible",
      xmlMissingDescription:
        "Actualiza la página para volver a cargar el archivo desde el servidor.",
      substitutionPrefix: "Esta factura sustituye a",
      substitutionLink: "la factura original",
      substitutionSuffix: ".",
      cancellationPendingSat:
        "Esperando aceptación del receptor; aún no está cancelada ante el SAT",
      /** Banner ATF cuando status = cancellation_pending. */
      cancellationPendingBannerTitle: "Esperando al receptor",
      cancellationPendingBannerBody:
        "La solicitud de cancelación ya se envió. Espera la aceptación del receptor. No asumas que la factura quedó cancelada ante el SAT. Consulta el estado en el SAT; no reenvía la cancelación.",
      cancellationPendingBannerCta: "Consultar en el SAT",
      /** X23 — nunca «Liquidada al emitir». */
      pueSettled:
        "PUE: registra el cobro a más tardar el fin del mes de emisión; si no, sustituye por PPD.",
      /** HS-51 — corregida: el plazo es el de la primera PUE de la cadena. */
      pueSettledFromOriginal: (deadline: string) =>
        `PUE: registra el cobro a más tardar el ${deadline}; si no, sustituye por PPD.`,
      pueSettledTitle: "PUE — cobro en el mes de emisión",
      repFiscalDeadlineApproaching: (deadline: string) =>
        `Uno o más pagos deben timbrar su comprobante de pago antes del ${deadline} (5.º día del mes siguiente).`,
      repFiscalDeadlineOverdue: (deadline: string) =>
        `Hay pagos con comprobante pendiente o fallido cuyo plazo (${deadline}) ya venció. Timbra cuanto antes; el sistema no bloquea el reintento.`,
      repFiscalDeadlineRowApproaching: (deadline: string) =>
        `Plazo para timbrar: ${deadline}`,
      repFiscalDeadlineRowOverdue: (deadline: string) =>
        `Plazo vencido (${deadline})`,
      paymentTimeHint:
        "Si no indicas hora, se usa mediodía (12:00).",
      paymentLateRegistrationHint:
        "La fecha del cobro ya superó el 5.º día del mes siguiente. Puedes registrar el pago; timbra el comprobante de pago cuanto antes.",
      /** Continuidad fiscal mid-trip (ADR-0093) — alinear con tripDetail shellCopy. */
      fiscalAttentionTitle: "Revisión de facturación pendiente",
      fiscalAttentionBody:
        "Hubo cambios operativos en el viaje después de facturar. Si la flota no es asignable (docs vencidos), reasigna en Operación del viaje; luego sustituye esta factura al cerrar o antes de cobrar el ajuste.",
      /** CTA en DetailAlertCard.action (abre Sustituir del header). */
      fiscalAttentionLink: "Sustituir",
      fiscalAttentionAskManagerBody:
        "Hubo cambios en el viaje después de facturar. Pide a un gerente cancelar o sustituir esta factura.",
      fiscalAttentionAskManagerLink: "Pide a un gerente",
      fiscalAttentionChip: "Atención fiscal",
      /**
       * Sustitución parcial: sustituta timbrada / original sin cancelar.
       * stamped → Reintentar; cancellation_pending → Actualizar estado (D1/D2).
       */
      substitutionCancelPendingTitle:
        "Sustituta timbrada; original sin cancelar",
      /** A-73 pending + parcial: mismo glosario que cancel genérica. */
      substitutionCancelPendingWaitingTitle: "Esperando al receptor",
      substitutionCancelPendingBodyOriginal: (uuid: string | null) =>
        uuid
          ? `La nueva factura ya tiene UUID ${uuid}. No vuelvas a Sustituir: reintenta la cancelación del original.`
          : "La nueva factura ya se timbró. No vuelvas a Sustituir: reintenta la cancelación del original.",
      substitutionCancelPendingBodyOriginalWaiting:
        "La solicitud de cancelación del original ya se envió. La sustituta ya está timbrada. Espera la aceptación del receptor. No asumas que el original quedó cancelado ante el SAT. Consulta el estado en el SAT; no reenvía la cancelación.",
      substitutionCancelPendingBodySubstitute:
        "Esta factura ya está timbrada como sustituta. Falta cancelar el original ante el SAT. Abre la factura original y reintenta la cancelación ahí.",
      substitutionCancelPendingBodyParentWaiting:
        "La cancelación del original ya se envió y espera al receptor. Abre la factura original para ver el estado; no asumas que quedó cancelada ante el SAT.",
      substitutionCancelPendingCta: "Reintentar cancelación",
      /** F3 X7 — consulta SAT (no reenvía). */
      substitutionCancelPendingCtaUpdate: "Consultar en el SAT",
      substitutionCancelPendingLinkOriginal: "Ir a la factura original",
      substitutionCancelPendingAskManagerBody:
        "La sustituta ya está timbrada y el original sigue sin cancelar. Pide a un gerente reintentar la cancelación del original.",
      /** satCancellationStatus === requesting (D5). */
      substitutionCancelPendingRequestingHelper:
        "Solicitud en curso. Espera unos minutos antes de volver a consultar.",
      satHoleTitle: "Trámite SAT: pide a un gerente",
      satHoleBody:
        "Cancelar o sustituir esta factura lo hace un gerente. Tú puedes enviar el XML/PDF y registrar el cobro.",
      followThroughTitle: "Siguiente paso",
      /** Tip de correo — CTA Enviar en action abre el Dialog del header; cobro solo en header. */
      followThroughSend:
        "Mándale la factura al cliente por correo (si así le entregas).",
      /** Dismiss persistente por factura (localStorage), espejo de filesAlertDismiss. */
      followThroughDismiss: "Entendido",
      /** Viaje en falso con flete vigente (ADR-0079 / web #34) — cancelar, no sustituir. */
      falseTripCancelCfdiTitle: "Cancela la factura de flete",
      falseTripCancelCfdiBody:
        "En la factura usa el motivo de operación no realizada. No conserves ni sustituyas esa factura.",
      /** CTA en DetailAlertCard.action (abre Cancelar del header). */
      falseTripCancelCfdiLink: "Cancelar",
      /** CA-06 / PD1: falso + cobros — copy de callejón, sin CTA de cancel viable. */
      falseTripCancelCfdiBlockedTitle: "No se puede cancelar con cobros",
      falseTripCancelCfdiBlockedBody:
        "Esta factura tiene pagos aplicados. En esta versión no se puede cancelar mientras haya cobros.",
      falseTripCancelCfdiBlockedLink: "Ver pagos",
      /**
       * Viaje cancelled + bandera (post-cancel) — cancelar CFDI, no sustituir.
       * Con cobros: limitación + Ver pagos (nunca Sustituir).
       */
      postCancelCancelCfdiTitle: "Cancela la factura",
      postCancelCancelCfdiBody:
        "El viaje quedó cancelado. Usa el motivo de operación no realizada. No sustituyas esta factura.",
      postCancelCancelCfdiLink: "Cancelar",
      postCancelCancelCfdiBlockedTitle: "No se puede cancelar con cobros",
      postCancelCancelCfdiBlockedBody:
        "Esta factura tiene pagos aplicados. En esta versión no se puede cancelar ni sustituir mientras haya cobros; desaplique o revierta los pagos y, si aplica, gestione los complementos de pago con contabilidad; después cancele el CFDI (motivo 03, operación no realizada).",
      postCancelCancelCfdiBlockedLink: "Ver pagos",
    },
    substitute: {
      title: "Sustituir factura",
      /** Q-8 — título del panel con folio + cliente. */
      titleWithContext: (serie: string, folio: number, clientName: string) =>
        `Sustituir ${serie}-${folio} · ${clientName}`,
      contextLine: (serie: string, folio: number, clientName: string) =>
        `${serie}-${folio} · ${clientName}`,
      satCodesHintLabel: "Detalle fiscal de la sustitución",
      satCodesHint:
        "Cancelación por errores con factura de reemplazo (motivo SAT 01). La nueva factura queda relacionada con la original (relación SAT 04).",
      /** HS-51 · D34 — antes de sustituir una PUE sin cobros. */
      pueWarningTitle: "Antes de sustituir",
      pueWarningPaid: (deadline: string | null) =>
        `Si el cliente ya pagó el total ${deadline ? `a más tardar el ${deadline}` : "a tiempo"}, y en la forma que dice la factura, no la sustituyas: registra el cobro.`,
      pueRealFormDeadlineWarning: (deadline: string) =>
        `Úsala solo si el cliente pagó el total a más tardar el ${deadline}. Si no, sustituye por PPD.`,
      /** HS-51 · P4 — sustituir por otra PUE con la forma real. */
      pueRealFormTitle: (serie: string, folio: number) =>
        `${serie}-${folio} por otra factura PUE`,
      pueRealFormIntro:
        "La nueva sigue siendo de contado (PUE), con la forma en que pagó el cliente. El cobro se registra en la nueva con su fecha real y no lleva comprobante de pago.",
      pueRealFormLabel: "Forma de pago de la nueva factura",
      pueRealFormPlaceholder: "Selecciona la forma",
      pueRealFormHint:
        "Elige cómo pagó el cliente. No puede ser «99 · Por definir».",
      pueRealFormConfirm: (serie: string, folio: number) =>
        `Timbrar PUE y cancelar ${serie}-${folio}`,
      /** HS-51 — panel de una PUE sin cobros: por PPD o por otra PUE. */
      pueSwap: {
        eyebrow: "Sustituir factura",
        ppdTitle: (folio: string) => `${folio} por una factura PPD`,
        ppdIntro: (folio: string, issuedOn: string, month: string) =>
          `Se emitió PUE el ${issuedOn} y ${month} cerró sin cobro. Lo que pide el SAT: emitir una PPD que la sustituya y cancelar ${folio}. El cobro se registra en la nueva y timbra su comprobante de pago.`,
        /** Corregida: se emitió después del cierre, así que no se dice que el mes cerró tras emitirla. */
        ppdIntroCorrected: (folio: string) =>
          `Lo que pide el SAT: emitir una PPD que la sustituya y cancelar ${folio}. El cobro se registra en la nueva y timbra su comprobante de pago.`,
        ppdConfirm: (folio: string) => `Timbrar PPD y cancelar ${folio}`,
        close: "Cancelar",
        diffTitle: "Qué cambia",
        diffField: "Dato",
        diffToday: (folio: string) => `${folio} (hoy)`,
        diffNew: "Nueva factura",
        method: "Cómo se cobra",
        methodValue: { PUE: "Contado · PUE", PPD: "Crédito · PPD" },
        form: "Forma de pago",
        formPending: "Por elegir",
        relation: "Relación",
        relationNone: "—",
        relationNew: (folio: string) => `04 · Sustituye a ${folio}`,
        issuedOn: "Fecha de emisión",
        issuedToday: (date: string) => `Hoy, ${date}`,
        rest: "Cliente, conceptos e importes",
        restUnchanged: (total: string) => `Sin cambio · ${total}`,
        restChanged: (changes: string, total: string) => `${changes} · ${total}`,
        correctMore: "Corregir algo más",
        stepsTitle: "Al confirmar",
        stampStep: (method: string) => `Timbrar la nueva factura ${method}`,
        stampStepPpd: (total: string) =>
          `Se gasta 1 timbre. Queda vigente con ${total} por cobrar y entra a Facturas a crédito.`,
        stampStepPue: (total: string) =>
          `Se gasta 1 timbre. Queda vigente con ${total} por cobrar.`,
        cancelStep: (folio: string) => `Cancelar ${folio} · motivo 01`,
        cancelStepDetail: (folio: string) =>
          `Relacionada con la nueva. Si el cliente debe aceptar la cancelación, ${folio} queda «En cancelación»; la nueva ya se puede cobrar.`,
        retryNote:
          "Si el paso 2 falla, solo se reintenta la cancelación. No se vuelve a timbrar.",
      },
      introTitle: "Qué va a pasar",
      /** A1-16 — layout artboard; precarga del drift → motor F1+ (Q-A1-6). */
      introRelationBadge: "Relación 04 · motivo 01",
      introStepEmit:
        "Se timbra la nueva factura. Mismo viaje y cliente, con tus correcciones. Queda relacionada con esta factura.",
      introStepCancel: (serie: string, folio: number) =>
        `Se cancela ${serie}-${folio}. Con el folio fiscal de la nueva, sin capturarlo a mano. Si este paso falla, la nueva queda vigente y aquí mismo reintentas solo la cancelación.`,
      introFootnote:
        "Si no cambias nada abajo, se repite el contenido actual.",
      optionalSectionHeading: "Qué corriges",
      optionalSectionHint: "Solo se envía lo que cambies",
      correctionsCount: (n: number) =>
        n === 1 ? "1 cambio" : `${n} cambios`,
      optionalBadge: "Opcional",
      confirmFooterHintYes: "Gasta 1 timbre (la nueva factura).",
      confirmFooterHintPart:
        "Si el SAT pide aceptación del receptor, la original queda «En cancelación»; la nueva ya es la vigente.",
      confirmFooterHintNo:
        "No se envía al cliente: lo haces desde la nueva factura.",
      sectionHintMoreLabel: "Más detalle",
      amounts: {
        sectionTitle: "Importes",
        sectionHint: "Parten de los importes de esta factura.",
        sectionHintDetail:
          "Si cambias el subtotal con un solo viaje vinculado, también se actualiza la tarifa base del viaje.",
        sectionHintWithTripCorrections:
          "Con corrección en paradas, los importes se heredan de esta factura.",
        sectionHintWithTripCorrectionsDetail:
          "Los cambios de importe aplican sobre la nueva factura.",
      },
      concepts: {
        sectionTitle: "Partidas de cobro",
        sectionHint:
          "Edita las partidas de flete y servicios de la nueva factura.",
        sectionHintDetail:
          "Los importes totales y la tarifa base del viaje se recalculan a partir de la línea de flete.",
      },
      trips: {
        sectionTitle: "Paradas del viaje",
        sectionHint:
          "Corrige RFC o domicilio de las paradas. Los cambios se reflejan en el complemento de transporte de la nueva factura.",
        sectionHintDetail:
          "Al corregir domicilio se recalculan distancias de los tramos afectados cuando hay coordenadas; no se modifican fechas de seguimiento.",
        noPermission:
          "Tu rol no permite corregir paradas del viaje. Solicita acceso a un administrador.",
        loadingTrip: (tripCode: string) => `Cargando paradas del viaje ${tripCode}…`,
        noStops: (tripCode: string) => `El viaje ${tripCode} no tiene paradas cargadas.`,
        tripHeading: (tripCode: string, origin: string, destination: string) =>
          `${tripCode}: ${origin} → ${destination}`,
        stopLabel: (sequence: number, stopType: string) =>
          `Parada ${sequence + 1} · ${stopType}`,
        correctStop: "Corregir RFC",
        correctAddress: "Corregir dirección",
        editAgain: "Editar de nuevo",
        saveStopCorrection: "Incluir en sustitución",
      },
      cargos: {
        sectionTitle: "Cargas",
        sectionHint:
          "Corrige o agrega cargas del viaje. Los cambios se reflejan en la Carta Porte de la nueva factura.",
        sectionHintDetail:
          "Solo en viajes completados. Corregir la misma carga reemplaza la entrada; cada alta es una entrada aparte.",
        noPermission:
          "Tu rol no permite corregir cargas del viaje. Solicita acceso a un administrador.",
        loadingTrip: (tripCode: string) => `Cargando cargas del viaje ${tripCode}…`,
        noCargos: (tripCode: string) =>
          `El viaje ${tripCode} no tiene cargas registradas.`,
        tripHeading: (tripCode: string, origin: string, destination: string) =>
          `${tripCode}: ${origin} → ${destination}`,
        cargoSummary: (description: string, units: string, weight: string) =>
          `${description}: ${units} · ${weight}`,
        cargoUnchanged: "sin cambio",
        correctCargo: "Corregir",
        addCargo: "Agregar carga",
        editAgain: "Editar de nuevo",
        removeEntry: "Quitar",
        changeBadge: (count: number) =>
          count === 1 ? "1 cambio" : `${count} cambios`,
        saveCargoCorrection: "Incluir en sustitución",
      },
      assignment: {
        sectionTitle: "Operador y unidad",
        sectionHint:
          "Cambia operador o unidad si el viaje lo hizo otra. Si es la misma unidad u operador con un dato mal capturado, corrige el catálogo y luego, en el detalle del viaje, usa Operación → Datos para Carta Porte → Refrescar desde el catálogo.",
        sectionHintDetail:
          "El permiso de documentación vencida solo está en Reasignar flota del viaje, no en este sheet. Completa datos faltantes en el catálogo y refréscalos en el viaje, o reasigna ahí; luego regresa a sustituir. Al cambiar la unidad en un viaje cerrado, el kilometraje recorrido (odómetro final − inicial) se transfiere a la nueva unidad.",
        expiredDocsPathHint:
          "Unidad u operador con documentación vencida: en el detalle del viaje usa Operación → Reasignar flota (activa el permiso ahí) y vuelve a este sheet.",
        noPermission:
          "Tu rol no permite cambiar operador o unidad. Solicita acceso a un administrador.",
        loadingTrip: (tripCode: string) => `Cargando viaje ${tripCode}…`,
        tripHeading: (tripCode: string, origin: string, destination: string) =>
          `${tripCode}: ${origin} → ${destination}`,
        driverLabel: "Operador",
        driverPlaceholder: "Selecciona operador",
        vehicleLabel: "Unidad",
        vehiclePlaceholder: "Selecciona unidad",
        reasonLabel: "Motivo del cambio",
        reasonTooShort: "El motivo debe tener al menos 5 caracteres",
        noAssignmentChange:
          "Selecciona un operador o una unidad distinta a la asignación actual del viaje",
        fleetIncomplete:
          "Completa los datos de flota en el catálogo o reasigna en Operación → Reasignar flota; luego vuelve a sustituir.",
        saveCorrection: "Incluir en sustitución",
        editAgain: "Actualizar corrección",
      },
      address: {
        swapLabel: "Buscar dirección existente",
        swapDescription:
          "Reutiliza un domicilio del catálogo (cliente o directorio del tenant). Al incluir la corrección se copia a la parada; no modifica la fuente.",
        inlineLabel: "Capturar domicilio corregido",
        locationNameLabel: "Nombre del lugar",
        locationNamePlaceholder:
          "Ej: Bodega Central, CEDIS Norte, Planta Monterrey…",
        pickerLabel: "Buscar dirección existente",
        pickerPlaceholder: "Nombre, calle o código postal…",
        tripClientRequired:
          "El viaje debe tener cliente asignado para reutilizar un domicilio del catálogo en la sustitución.",
        reasonLabel: "Motivo del cambio",
        reasonTooShort: "El motivo debe tener al menos 5 caracteres",
        pickerRequired: "Selecciona una dirección del catálogo",
        addressUnchanged:
          "La dirección elegida coincide con la registrada en la parada",
        saveCorrection: "Incluir en sustitución",
        cancel: "Cancelar",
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
          "La dirección elegida no tiene RFC remitente/destinatario. La sustitución fallará al timbrar; corrige el RFC de la parada o elige otra fuente.",
        preflightRfcInvalid:
          "El RFC de la dirección elegida no tiene formato SAT válido. Corrígelo antes de sustituir.",
      },
      preflight: {
        summaryTitle: "Revisa el RFC de las paradas antes de sustituir",
        reasonMissing: "RFC faltante",
        reasonInvalid: "RFC con formato inválido",
      },
      corrections: {
        sectionTitle: "Cliente / receptor",
        sectionHint:
          "RFC, nombre, régimen y forma de pago. Precargados desde esta factura.",
        rfc: "RFC del receptor",
        receiverName: "Nombre del receptor",
        postalCode: "Código postal",
        taxRegime: "Régimen fiscal",
        cfdiUsage: "Uso CFDI",
        paymentForm: "Forma de pago",
        paymentMethod: "Cómo se cobra",
        propagateLabel: "Actualizar también el cliente del viaje",
        propagateHint:
          "Guarda RFC, nombre y régimen en el catálogo del cliente para no repetir el error en futuras facturas.",
      },
      cancellationReasonLabel: "Motivo de la corrección",
      cancellationReasonDescription:
        "El SAT lo usa al cancelar la factura original. Debe relacionarse con la corrección que estás haciendo.",
      cancellationReasonPlaceholder:
        "Ej. Corrección del RFC del receptor",
      notesLabel: "Nota interna",
      notesDescription:
        "Solo tu equipo. No sale en el PDF, el correo ni el portal del cliente.",
      notesPlaceholder:
        "Referencia de cobranza, folio interno, seguimiento…",
      customerNotesLabel: "Nota para el cliente",
      customerNotesDescription:
        "Aparece en el PDF y la puede ver el cliente. No forma parte del XML timbrado.",
      customerNotesPlaceholder:
        "Condiciones acordadas, orden de compra, indicaciones al receptor…",
      notesCounter: (current: number, max = 500) => `${current}/${max}`,
      validationSummary: "Revisa los datos antes de confirmar",
      close: "Volver",
      confirm: "Sustituir factura",
      confirmWithFolio: (serie: string, folio: number) =>
        `Timbrar y cancelar ${serie}-${folio}`,
      processing: "Procesando…",
      confirmLoadingTrips: "Cargando viajes…",
      successTitle: "Sustitución completada",
      successDescription: (serie: string, folio: number) =>
        `Factura ${serie}-${folio} emitida. La original quedó cancelada; la atención fiscal del viaje se limpia al actualizar.`,
      errorTitle: "Error en sustitución",
      errorSeeInline: "Revisa el mensaje detallado en el formulario.",
      /** T-4 — 409 SUBSTITUTION_STAMP_UNCONFIRMED [asunción TEC]. */
      stampUnconfirmedTitle: "Sustituta sin confirmar",
      stampUnconfirmedBody:
        "La factura sustituta quedó sin confirmar. Ábrela y usa Consultar en el PAC. No sustituyas otra vez.",
      stampUnconfirmedCta: "Ver factura sustituta",
      alreadyHasReplacementTitle: "Ya hay una factura sustituta",
      alreadyHasReplacementBody:
        "Esta factura ya tiene una sustituta. Ábrela para continuar. No sustituyas otra vez.",
      substitutionInProgressTitle: "Sustitución en curso",
      substitutionInProgressBody:
        "La sustitución de esta factura quedó pendiente y todavía no hay factura sustituta. Reanúdala para continuar.",
      substitutionInProgressResume: "Reanudar sustitución",
      cancelFailedTitle: "Sustituta timbrada; original sin cancelar",
      cancelFailedDescription: (uuid: string | null) =>
        uuid
          ? `La nueva factura ya tiene UUID ${uuid}. No vuelvas a Sustituir: usa «Reintentar cancelación del original».`
          : "La nueva factura ya se timbró. No vuelvas a Sustituir: usa «Reintentar cancelación del original».",
      /** Sheet · `pac_code` 207 (folio de sustitución no aceptado). */
      cancelFailedFolioNotAccepted: (uuid: string | null) =>
        uuid
          ? `El SAT no aceptó el folio de la sustituta (UUID ${uuid}). Espera un momento y usa «Reintentar cancelación del original». No emitas otra factura.`
          : "El SAT no aceptó el folio de la sustituta. Espera un momento y usa «Reintentar cancelación del original». No emitas otra factura.",
      /** Sheet · `pac_code` 708 y «Qué sigue» cuando el intento terminó en 708. */
      cancelFailedNoSatConnection:
        "No hubo conexión con el SAT. La sustituta ya está timbrada. Reintenta la cancelación del original. No asumas que quedó cancelada y no emitas otra factura.",
      resumeCancel: "Reintentar cancelación del original",
      resumeCancelProcessing: "Reintentando cancelación…",
      resumeCancelProcessingUpdate: "Actualizando estado…",
      resumeCancelSuccessTitle: "Cancelación del original completada",
      resumeCancelSuccessDescription:
        "La factura sustituta queda vigente. El original quedó cancelado ante el SAT o está esperando al receptor.",
      resumeCancelDialogTitle: "Reintentar cancelación del original",
      resumeCancelDialogTitleUpdate: "Actualizar estado de la cancelación",
      resumeCancelDialogDescription:
        "Confirma el motivo de cancelación ante el SAT. No emite otra sustituta.",
      resumeCancelDialogDescriptionUpdate:
        "Consulta el estado ante el SAT. No emite otra sustituta.",
      resumeCancelReasonLabel: "Motivo de la cancelación",
      resumeCancelReasonPlaceholder:
        "Ej. Corrección del RFC del receptor (reintento)",
      resumeCancelConfirm: "Reintentar cancelación",
      resumeCancelConfirmUpdate: "Actualizar estado",
      resumeCancelDefaultReason:
        "Reintento de cancelación del original tras sustitución",
      tripsStopLoadErrorTitle: "No se pudieron cargar las paradas",
      tripsStopLoadErrorDescription:
        "Espera a que terminen de cargar los viajes vinculados o vuelve a intentar.",
    },
    notFound: {
      title: "Factura no encontrada",
      backLabel: "Regresar",
    },
    missingId: {
      title: "Factura no especificada",
      description: "La URL no incluye un identificador de factura válido.",
    },
    forbidden: {
      title: "Acceso denegado",
      description: "No tienes permiso para ver esta factura.",
      descriptionClient:
        "Esta factura no es tuya o tu usuario no está vinculado a un cliente. Pide el vínculo a administración.",
    },
    serverError: {
      title: "No se pudo cargar la factura",
      description: "Ocurrió un error en el servidor. Intenta de nuevo.",
      retry: "Reintentar",
    },
    actions: {
      stamp: "Timbrar",
      stamping: "Timbrando...",
      retryStamp: "Reintentar timbrado",
      editDraft: "Editar",
      deleteDraft: "Eliminar borrador",
      registerPayment: "Registrar cobro",
      viewCobro: "Ver cobro",
      substitute: "Sustituir factura",
      substituteBlockedTitle: "No se puede sustituir con cobros",
      substituteBlocked:
        "Ya tiene cobros o complementos de pago. No hay asistente para migrar REP.",
      cancel: "Cancelar",
      cancelBlockedTitle: "No se puede cancelar con cobros",
      cancelBlocked:
        "Esta factura tiene pagos aplicados. En esta versión no se puede cancelar mientras haya cobros.",
      cancelBlockedViewPayments: "Ver pagos",
      cancelBlockedGoToCobros: "Ir a Facturas a crédito",
      cancelBlockedDismiss: "Entendido",
      /** F6 / RL2 — Contador: Sustituir·Cancelar visibles pero inactivos. */
      substituteCancelOwned: "Sustituir · Cancelar",
      ownerHintAdminManager: "Lo hace un gerente o administrador",
      pdfError: "No se pudo abrir el PDF",
      xmlError: "No se pudo descargar el XML",
      sendByEmail: "Enviar",
      resendByEmail: "Reenviar",
      downloadMenu: "Descargar",
      downloadGenerating: "Generando…",
      moreActions: "Más",
      moreActionsSrOnly: "Más acciones de factura",
    },
    cancelDialog: {
      title: "Cancelar",
      description:
        "Abarrotes · sin cobros. Elige el motivo SAT. La cancelación se pide al PAC con el sello de tu empresa.",
      question: "¿Por qué la cancelas?",
      paymentsNoticeTitle: "Los cobros no se migran",
      paymentsNotice:
        "Los cobros y comprobantes de pago (REP) de esta factura no pasan a otra. Cancelar no abre un asistente para reasignarlos.",
      satMotive: "Motivo SAT",
      satMotivePlaceholder: "Selecciona motivo",
      motives: {
        "01": {
          label: "Tiene errores y vas a emitir otra",
          code: "01",
          hint: "Usa Sustituir: timbra la nueva y cancela esta en un solo paso, sin copiar folios.",
          cta: "Ir a Sustituir",
        },
        "02": {
          label: "Tiene errores y no la vas a reemplazar",
          code: "02",
          hint: "El viaje vuelve a Por facturar.",
        },
        "03": {
          label: "El servicio no se realizó",
          code: "03",
          hint: "Viaje en falso o cancelado. El viaje no vuelve a Por facturar.",
        },
        "04": {
          label: "Va en una factura global",
          code: "04",
          hint: "Operación nominativa relacionada en una factura global.",
        },
      },
      motiveHints: {
        "01": "Usa Sustituir: timbra la nueva y cancela esta en un solo paso, sin copiar folios.",
        "02": "El viaje vuelve a Por facturar.",
        "03": "Viaje en falso o cancelado. El viaje no vuelve a Por facturar.",
        "04": "Operación nominativa relacionada en una factura global.",
      },
      motive01PreferSubstituteTitle: "Motivo 01 · ve a Sustituir",
      motive01PreferSubstituteBody:
        "Para errores con reemplazo usa Sustituir: timbra la nueva y cancela esta en un solo paso, sin copiar folios.",
      onConfirmTitle: "Al confirmar",
      onConfirmItems: [
        "Se pide la cancelación al SAT por tu PAC con el sello de tu empresa.",
        "Si el SAT pide aceptación del receptor, la factura queda «En cancelación» hasta que el SAT resuelva la solicitud. Mientras tanto sigue vigente ante el SAT.",
        "El viaje vuelve a Por facturar (motivos 01 y 02).",
        "Se guarda el acuse del SAT en el expediente.",
      ],
      errorInProgressTitle: "Ya hay una solicitud en curso",
      errorInProgressBody:
        "Espera unos minutos y consulta el estado en el SAT. No asumas que quedó cancelada ante el SAT.",
      errorTransportTitle: "Solicitud no confirmada",
      errorTransportBody:
        "No se confirmó la cancelación por un problema de conexión. Consulta el estado en el SAT; no asumas que quedó cancelada. Si sigue vigente, puedes reintentar.",
      /** 409 `CANCELLATION_AWAITING_RECEIVER` (pedido 2026-12-09). */
      errorAwaitingReceiverTitle: "Ya está en trámite ante el SAT",
      errorAwaitingReceiverBody:
        "La cancelación ya está en trámite ante el SAT. Consulta el estado; no se reenvió.",
      /** 409 `CANCELLATION_MOTIVE_MISMATCH` — cuerpo = texto del API. */
      errorMotiveMismatchTitle: "Usa el mismo motivo y folio",
      errorMotiveMismatchFallback:
        "La cancelación ya se solicitó con otro motivo. Reintenta con el mismo motivo y el mismo folio sustituto.",
      /** 502 `SAT_STATUS_UNAVAILABLE` — cuerpo = texto del API. */
      errorSatUnavailableTitle: "No pudimos consultar el SAT",
      errorSatUnavailableFallback:
        "No pudimos consultar el SAT en este momento. Intenta más tarde.",
      toastCancelledTitle: "Cancelada ante el SAT",
      toastPendingTitle: "Esperando al receptor",
      toastPendingDescription:
        "La solicitud se envió. El receptor debe aceptarla; mientras tanto no está cancelada ante el SAT.",
      reason: "Nota interna · opcional",
      reasonPlaceholder: "Ej. RFC equivocado, el cliente pidió otra razón social",
      replacementUuid: "UUID de CFDI sustitución",
      validationSummary: "Revisa los datos de cancelación",
      back: "Volver",
      confirm: "Cancelar ante el SAT",
      submitting: "Cancelando…",
    },
    header: {
      title: "Factura",
      backLabel: "Volver",
      backToInvoiceable: "Volver a Por facturar",
      backToCobros: "Volver a Facturas a crédito",
      backToDispatch: "Volver a envíos",
      backToDispatchPeriod: "Volver a Correo del periodo",
      backToDispatchRun: "Volver al envío",
      backToClientInvoices: "Volver a Mis facturas",
      pdf: "Descargar PDF",
      pdfGenerating: "Generando...",
      xml: "Descargar XML",
      pdfTitle: "Abrir representación impresa",
      xmlTitle: "Descargar archivo fiscal (XML)",
      repXml: "XML del comprobante",
      repXmlTitle: "Descargar XML del comprobante de pago",
      repPdf: "PDF del comprobante",
      repPdfTitle: "Abrir PDF del comprobante de pago",
      repUuidCopyLabel: "Copiar folio del comprobante de pago",
      uuidLabel: "Folio fiscal",
      uuidCopyLabel: "Copiar folio fiscal",
      receiverSubtitle: (name: string, rfc: string) => `${name} · ${rfc}`,
      issuerLine: (issuerName: string) => `Factura de ${issuerName}`,
      /** CP4 portal: «De Transportes Ejemplo SA de CV · TEJ150312AB9» (RFC del emisor). */
      portalIssuerSubtitle: (issuerName: string, issuerRfc: string) =>
        issuerRfc ? `De ${issuerName} · ${issuerRfc}` : `De ${issuerName}`,
    },
    /**
     * @deprecated F7 / X22=A — preferir `portalPaymentStatusLabels`.
     * Se conserva solo como fallback si el API no envía portal_payment_status.
     */
    statusLabelsClient: {
      draft: "Borrador",
      stamping: "En proceso",
      stamped: "Facturado",
      cancellation_pending: "Cancelación pedida",
      cancelled: "Cancelada",
    },
    /** F7 / CP2 — estados por pago (X22=A). */
    portalPaymentStatusLabels: {
      por_pagar: "Por pagar",
      vencida: "Vencida",
      pagada: "Pagada",
      cancelada: "Cancelada",
    },
  },
  concepts: {
    sectionDescription:
      "El flete toma la tarifa del viaje. Agrega los servicios que apliquen: maniobras, estadías, resguardo.",
    sectionDescriptionAccessory:
      "Esta factura incluye solo servicios (maniobras, estadías, resguardo). No lleva flete.",
    sectionDescriptionFalseTrip:
      "Un servicio por el desplazamiento. Sin flete y sin Carta Porte. Confirma la clave SAT del catálogo.",
    sectionDescriptionSplitShare:
      "Solo la porción de flete acordada para este receptor. No captures el flete completo del viaje.",
    fleteHint: "Concepto principal, ligado a la tarifa del viaje.",
    serviceHint: "Concepto de servicio. Puedes tomarlo de tu catálogo o capturarlo.",
    fleteRowTitle: "Flete",
    emptyTitle: "Sin conceptos",
    conceptsCount: (count: number) =>
      `${count} concepto${count === 1 ? "" : "s"}`,
    addConcept: "Agregar concepto",
    removeConcept: "Quitar concepto",
    discountHint: "Se resta del subtotal de los conceptos.",
    catalogLabel: "Catálogo de servicios",
    catalogPlaceholder: "Selecciona un servicio guardado",
    catalogManual: "Captura manual",
    catalogEmpty: "No hay servicios en el catálogo.",
    catalogEmptyLink: "Configurar en ajustes",
    claveProdServ: "Clave producto/servicio",
    claveUnidad: "Clave unidad",
    satDetailsTrigger: "Detalle fiscal SAT",
    satDetailsHint:
      "Claves que van en el CFDI. Si elegiste del catálogo, casi nunca hace falta tocarlas.",
    description: "Descripción",
    quantity: "Cantidad",
    unitPrice: "Precio unitario",
    amount: "Importe",
    typeFlete: "Flete",
    typeService: "Servicio",
    tripRateWillUpdate: (currentRate: number, newRate: number) =>
      `Al guardar, la tarifa del viaje cambiará de ${currentRate.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} a ${newRate.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}.`,
    /** Solo reparto: ahí guardar no cambia la tarifa. */
    fleteBaseRateWarning: (baseRate: number, fleteAmount: number) =>
      `El importe de flete (${fleteAmount.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}) difiere de la tarifa base del viaje (${baseRate.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}).`,
    detailTable: {
      type: "Tipo",
      clave: "Clave",
      description: "Descripción",
      quantity: "Cant.",
      unitPrice: "P. unit.",
      amount: "Importe",
      iva: "IVA",
      flete: "Flete",
      service: "Servicio",
      actions: "Acciones",
      edit: "Editar",
      qtyUnitSummary: (quantity: number, unitPrice: string) =>
        `${quantity} × ${unitPrice}`,
    },
    table: {
      emptyDescription: "Agrega el flete del viaje y los servicios que apliquen.",
      emptyDescriptionAccessory:
        "Agrega al menos un servicio (maniobras, estadías) para esta factura.",
      emptyDescriptionFalseTrip:
        "Agrega el servicio del desplazamiento. Sin flete y sin Carta Porte.",
    },
    sheet: {
      createTitle: "Nuevo concepto",
      editFleteTitle: "Editar flete",
      editConceptTitle: "Editar concepto",
      apply: "Guardar concepto",
      close: "Cancelar",
      validationSummary: "Revisa los datos del concepto",
      taxesHeading: "Impuestos del concepto",
      taxesHint: "Define si este concepto lleva IVA y/o retención.",
      ivaAplica: "Aplica IVA",
      retencionAplica: "Aplica retención",
      retencionRequiredHint:
        "Retención IVA 4% obligatoria sobre el flete para persona moral (autotransporte de carga).",
      validation: {
        claveProdServRequired: "Selecciona o captura la clave producto/servicio SAT.",
        claveProdServMin:
          "La clave producto/servicio SAT debe tener al menos 5 caracteres.",
        claveUnidadRequired: "Selecciona o captura la clave de unidad SAT.",
        unidadRequired: "Indica la unidad de medida.",
        descriptionRequired: "Indica la descripción que aparecerá en el CFDI.",
        descriptionPipe: "La descripción no puede contener el carácter |.",
        descriptionHint:
          "Describe el servicio. No uses este campo para notas al cliente.",
        quantityPositive: "La cantidad debe ser mayor a cero.",
        unitPriceMin: "El precio unitario no puede ser negativo.",
        unitPriceRequired: "Indica el precio unitario del concepto.",
        fleteRetentionRequired:
          "El flete gravado debe incluir retención IVA del 4% para persona moral.",
      },
      unidadReadonlyLabel: "Unidad",
    },
  },
  amountsPanel: {
    title: "Importes",
    totalLabel: "Total a facturar",
    hint: "El IVA y la retención se calculan concepto por concepto.",
    ivaPerConceptHint: "según conceptos",
    retentionPerConceptHint: "por concepto",
    /** Retención 4% en lenguaje llano (Art. 1-A LIVA, autotransporte de carga). */
    retentionExplainer:
      "Se retiene el 4% de IVA porque el receptor es persona moral y el servicio es de transporte de carga.",
  },
} as const;

/** CTA compartido con Finanzas y empty states */
export const invoiceFromTripCta = {
  label: "Ver viajes por facturar",
  tooltip:
    "Abre la cola de viajes con facturación disponible en Finanzas",
  emptyDescription:
    "Elige un viaje de la cola «Por facturar» para generar su factura.",
  invoiceablePath: "/finance/invoiceable",
} as const;
