/**
 * Copy de /settings/billing — puesta a punto para facturar.
 *
 * Criterio de léxico: se conserva el término fiscal cuando nombra un objeto
 * que el usuario debe buscar o entregar (sello digital / CSD, .cer, .key,
 * serie, folio, uso de CFDI). Se elimina cuando nombra un mecanismo interno.
 * El léxico de TI no aparece.
 */

export const billingSettingsCopy = {
  page: {
    /** A1-13 · migas del grupo (Configuración › Facturación y plan). */
    sectionTitle: "Facturación y plan",
    title: "Datos para facturar",
    description:
      "Lo que necesita tu empresa para timbrar: sello, numeración y RFC ante el timbrador.",
  },
  state: {
    readOnlyTitle: "Modo solo lectura",
    readOnlyDescription:
      "Tu rol puede consultar estos datos, pero no editarlos.",
    loadErrorTitle: "No pudimos cargar tus datos de facturación",
    loadErrorDescription: "Revisa tu conexión y vuelve a intentarlo.",
    retry: "Reintentar",
  },
  action: {
    save: "Guardar cambios",
    saving: "Guardando…",
    cancel: "Cancelar",
  },
  validation: {
    summaryTitle: "Revisa estos campos",
  },

  // ── Franja de preparación (DF2) ───────────────────────────────────────────
  readiness: {
    sectionLabel: "Preparación para facturar",
    preparationLabel: "Preparación",
    titleReady: "Listo para facturar",
    titleReadyUnverified: "Tus datos están completos",
    titleAttention: "Requiere atención",
    titlePending: "Falta algo para facturar",
    descriptionReady: "Timbrador respondió correctamente",
    descriptionReadyUnverified: "Comprueba la conexión cuando quieras",
    descriptionAttention:
      "Renueva el sello ante el SAT antes de que venza",
    /** 5b — sello CSD sin vigencia conocida (no bloquea). */
    descriptionAttentionExpiryUnverified:
      "Puedes timbrar; vuelve a cargar el sello para leer su vigencia",
    descriptionPendingReadyCount: (ready: number, total: number) =>
      `${ready} de ${total} listos`,
    requirements: {
      identity: "Identidad",
      certificate: "Sello digital",
      numbering: "Numeración",
      finkokEmitter: "RFC ante el timbrador",
      connection: "Conexión",
    },
    identity: {
      missing: "Falta completar",
      ready: "Lista",
      readyDetail: "En General",
      unknown: "Cargando…",
    },
    certificate: {
      missing: "Falta cargarlo",
      expired: "Venció el {date}",
      expiring: "Por vencer",
      expiringDetail: "hasta {date}",
      valid: "Vigente",
      validDetail: "hasta {date}",
      validNoDate: "Vigente",
      notCsd: "No es CSD",
      unverified: "Sin verificar",
      /** 5b — CSD sin vigencia conocida: ámbar, no bloquea. */
      expiryUnverified: "Sin verificar",
      expiryUnverifiedDetail: "vigencia desconocida",
      adminOnly: "Lo carga un administrador",
    },
    numbering: {
      missing: "Falta definirla",
      ready: "Serie {serie}",
      nextFolio: "sigue {folio}",
      startsAt: "empieza en {folio}",
    },
    finkokEmitter: {
      ready: "Registrado",
      readyDetail: "Finkok",
      notRegistered: "Sin registrar",
      notRegisteredDetail: "se registra al cargar el sello",
      registering: "Registrando…",
      suspended: "Suspendido",
      suspendedDetail: "Contacta a soporte Boeltech",
      error: "No se registró",
      errorDetail: "Reintenta o avisa a soporte",
      adminOnly: "Lo hace un administrador",
    },
    check: {
      unknownConnection: "Sin comprobar",
      unknownDetail: "después del sello",
      running: "Comprobando…",
      ok: "Correcta",
      failed: "Sin conexión",
    },
    ctaIdentity: "Ir a General",
    ctaCertificate: "Cargar el sello digital",
    ctaNumbering: "Definir la numeración",
    ctaFinkokRegister: "Reintentar registro",
    ctaFinkokVerify: "Verificar registro",
    ctaFinkokVerifyStatus: "Verificar estado",
    ctaConnection: "Comprobar la conexión",
  },

  // ── Sello digital ─────────────────────────────────────────────────────────
  certificate: {
    title: "Sello digital (CSD)",
    description:
      "Los dos archivos que el SAT te entrega para firmar tus facturas (.cer y .key).",
    /** PRD §E-(b) — helper siempre visible. */
    uploadHelper:
      "Usa el CSD (.cer y .key) del RFC de tu empresa, no la e.firma / FIEL de trámites.",
    missingHint:
      "Los dos archivos que el SAT te entrega para firmar tus facturas (.cer y .key). Usa el CSD de tu empresa, no la e.firma (FIEL).",
    restrictedTitle: "Solo el administrador puede cargar el sello",
    restrictedDescription:
      "Pide a quien administra la cuenta que cargue o renueve los archivos del sello digital.",
    statusConfigured: "Vigente",
    statusExpired: "Vencido",
    statusExpiring: "Por vencer",
    statusMissing: "Falta cargarlo",
    statusNotCsd: "No es CSD",
    statusUnverified: "Sin verificar",
    rfcLabel: "RFC del sello",
    serialLabel: "Número de certificado",
    expiryLabel: "Vigencia",
    expiryValue: (date: string) => `Hasta el ${date}`,
    expiryMissing: "Sin cargar",
    /** A1-13 · artboard «Cargado · {fecha} · {quién}»; API solo trae fecha. */
    loadedLabel: "Cargado",
    loadedMissing: "Sin dato",
    loadedValue: (date: string) => date,
    /** 5b — CSD cargado sin vigencia conocida (ámbar, no bloquea). */
    statusExpiryUnverified: "Sin verificar",
    expiryUnverifiedValue: "Sin verificar",
    expiryUnverifiedWarning:
      "No pudimos leer la vigencia del sello. Puedes timbrar; vuelve a cargar el .cer y .key para confirmarla.",
    expiringWarning:
      "Tramita la renovación ante el SAT con tiempo: cuando vence dejas de poder facturar.",
    /** DOM PC-3: bloquea tipo I y tipo P. */
    expiredWarning:
      "No puedes timbrar facturas ni comprobantes de pago hasta cargar uno vigente.",
    notCsdWarning:
      "El archivo cargado parece la e.firma (FIEL), no el sello. Reemplázalo con el CSD (.cer y .key).",
    unverifiedWarning:
      "No confirmamos que sea un CSD. Vuelve a cargar el .cer y .key para verificarlo.",
    certificateFile: "Certificado (.cer)",
    privateKeyFile: "Llave privada (.key)",
    chooseFile: "Elegir archivo",
    password: "Contraseña del sello",
    passwordPlaceholder: "La que definiste al tramitarlo ante el SAT",
    upload: "Cargar sello",
    uploadValid: "Cargar y validar",
    replace: "Reemplazar sello",
    uploadExpired: "Cargar sello vigente",
    uploading: "Cargando…",
    sheetTitle: "Cargar sello digital",
    sheetDescription: (rfc: string) =>
      rfc
        ? `Certificado de Sello Digital (CSD) del RFC ${rfc}.`
        : "Certificado de Sello Digital (CSD) del RFC de tu empresa.",
    sheetNote:
      "No es la e.firma (FIEL). Si cargas la FIEL, te lo decimos al validar.",
    sheetEffectsTitle: "Al cargar",
    sheetEffects: [
      "Validamos que sea un CSD del RFC de tu empresa y leemos su vigencia.",
      "Registramos tu RFC ante Finkok y comprobamos la conexión.",
      "Se aplica al momento: no depende de «Guardar cambios».",
    ] as const,
    sheetCancel: "Cancelar",
    validation: {
      certificateRequired: "Selecciona el archivo .cer",
      privateKeyRequired: "Selecciona el archivo .key",
      passwordRequired: "Captura la contraseña del sello",
      extensionCer: "El certificado debe ser un archivo .cer",
      extensionKey: "La llave debe ser un archivo .key",
    },
  },

  // ── Numeración ────────────────────────────────────────────────────────────
  numbering: {
    title: "Numeración",
    description: "Serie y folio son tu control interno.",
    serie: "Serie",
    serieHint: "Hasta 5 caracteres.",
    firstFolio: "Primer folio",
    firstFolioHint:
      "Solo aplica antes de emitir tu primera factura. Úsalo para continuar la numeración de otro sistema.",
    firstFolioLockedHint:
      "Bloqueado: ya hay facturas con esta serie.",
    nextFolioLabel: "Siguiente factura",
    nextFolioValue: (serie: string, folio: number) => `${serie}-${folio}`,
    nextFolioUnknown: "No disponible",
  },

  // ── Valores que se precargan (DF4 · nombres duales) ───────────────────────
  defaults: {
    title: "Valores que se precargan",
    description:
      "Cada factura nueva arranca así; se cambian factura por factura.",
    usoCfdi: "Para qué se usa la factura · Uso CFDI",
    usoCfdiHint: "Para qué usará tu cliente la factura.",
    formaPago: "Con qué medio se paga · Forma de pago",
    formaPagoHint: "Cómo te paga: efectivo, transferencia, tarjeta.",
    metodoPago: "Cómo se cobra · Método de pago",
    metodoPagoHint: "Si se liquida de una vez o en parcialidades.",
    claveProductoServicio: "Clave de producto o servicio",
    claveProductoServicioHint:
      "Para transporte de carga por carretera, la clave habitual es 78101800.",
    claveUnidad: "Clave de unidad",
    claveUnidadHint: "Para servicios de transporte, la clave habitual es E48.",
    moneda: "Moneda",
    monedaPlaceholder: "Elige la moneda",
    monedaHint: "Por ahora solo peso mexicano.",
    monedaOptions: {
      mxn: "MXN · Peso mexicano",
      usd: "USD · Dólar estadounidense",
    },
    tasaIva: "Tasa de IVA",
    tasaIvaHint: "8 % zona fronteriza · 0 % tasa cero o exento.",
    tasaIvaPlaceholder: "Elige la tasa",
    tasaIvaOptions: {
      general: "16 % · general",
      border: "8 % · zona fronteriza",
      zero: "0 % · tasa cero o exento",
    },
    emptyValue: "Sin definir",
  },

  // ── Timbrado (DF5 · visible) ──────────────────────────────────────────────
  stamping: {
    title: "Timbrado",
    description: "Lo administra Boeltech. No capturas credenciales.",
    providerLabel: "Timbrador",
    environmentLabel: "Modo",
    environmentProduction: "Facturas reales",
    environmentSandbox: "Facturas de prueba",
    environmentUnknown: "Se muestra al comprobar la conexión",
    finkokLabel: "RFC ante el timbrador",
    finkokReady: "Registrado",
    finkokPending: "Sin registrar",
    finkokHint:
      "Al cargar el sello registramos tu RFC ante Finkok por ti.",
    finkokAdminOnly: "Lo hace un administrador",
    connectionLabel: "Conexión",
    connectionUnknown: "Sin comprobar",
    lastCheckLabel: "Última comprobación",
    lastCheckOk: "correcta",
    lastCheckFail: "falló",
    lastCheckUnknown: "Sin comprobar",
    lastCheckValue: (when: string, outcome: string) => `${when} · ${outcome}`,
    testConnection: "Comprobar conexión",
    testingConnection: "Comprobando…",
    connectionOkTitle: "La conexión funciona",
    connectionFailedTitle: "No se pudo conectar",
    testModeWarning:
      "Lo que timbres no tiene validez ante el SAT. Lo cambia Boeltech.",
  },

  // ── Más configuración ─────────────────────────────────────────────────────
  more: {
    title: "Más configuración",
    identityTitle: "Identidad fiscal en General",
    identityDescription: "RFC, razón social, régimen y CP",
    schemesTitle: "Frecuencias de envío",
    schemesDescription: "Ritmo del correo a cada cliente",
  },

  // ── Servicios de cobro ────────────────────────────────────────────────────
  serviceConcepts: {
    title: "Servicios de cobro",
    description:
      "Conceptos que reutilizas al facturar: maniobras, resguardo, estadía y similares.",
    count: (total: number) =>
      total === 1 ? "1 servicio registrado" : `${total} servicios registrados`,
    empty: "Todavía no registras servicios",
    manage: "Administrar servicios",
  },

  extrasHeading: "Más configuración",

  // ── Toasts (mutaciones) ───────────────────────────────────────────────────
  toast: {
    saved: "Datos de facturación actualizados",
    savedDescription: "Los cambios se guardaron correctamente.",
    saveError: "No se pudieron guardar los cambios",
    saveErrorDescription: "Vuelve a intentarlo en unos momentos.",
    certificateUploaded: "Sello digital cargado",
    certificateUploadedDescription: "Ya puedes firmar tus facturas con él.",
    certificateError: "No se pudo cargar el sello digital",
    certificateErrorDescription:
      "Revisa que los archivos y la contraseña sean correctos.",
    /** PRD §E-(a) — fallback si el API no manda message en CERTIFICATE_NOT_CSD. */
    certificateNotCsd:
      "Este archivo no es el CSD para facturar. La e.firma / FIEL no sirve para timbrar. Descarga el Certificado de Sello Digital (CSD) y su llave desde Certifica (SAT) e inténtalo de nuevo.",
    connectionOk: "La conexión con el timbrador funciona",
    connectionOkDescription: "Puedes emitir facturas.",
    connectionUnavailable: "Este timbrador todavía no está disponible",
    connectionFailed: "No se pudo conectar con el timbrador",
    connectionFailedDescription: "Vuelve a intentarlo en unos minutos.",
    connectionError: "No se pudo comprobar la conexión",
    finkokEmitterError: "No pudimos registrar el RFC ante el timbrador",
    finkokEmitterErrorDescription:
      "Revisa el paso en la ficha o vuelve a intentarlo.",
  },

} as const;
