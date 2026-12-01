/**
 * Namespace: invoicing.copy.bulkDownload.*
 * F6 / DM1–DM5 — Descarga masiva (artboards Operate-Facturacion-DescargaMasiva*).
 */

export const invoiceBulkDownloadCopy = {
  /** DM1 — nombre único en botón y panel. */
  actionButton: "Descarga masiva",
  sheet: {
    title: "Descarga masiva",
    description: "XML y PDF timbrados en un ZIP. Disponible 7 días.",
  },
  period: {
    label: "Periodo de emisión",
    previous: "Mes anterior",
    current: "Mes actual",
    custom: "Personalizado",
    from: "Mes inicial",
    to: "Mes final",
    maxRange: "El periodo máximo es de 12 meses.",
    monthHint: (label: string) => `${label} · hasta 12 meses por descarga.`,
  },
  client: {
    label: "Cliente (opcional)",
    placeholder: "Todos los clientes",
    none: "Todos los clientes",
  },
  content: {
    label: "Contenido",
    xmlPdf: "XML y PDF",
    xmlOnly: "Solo XML (más rápido)",
  },
  /** DM1 — mismo verbo que Cobranza / Envíos. */
  includePayments: "Incluir comprobantes de pago",
  includePaymentsHint: "Los cancelados no se incluyen.",
  includeCancelled: "Incluir facturas canceladas",
  help: "Borradores y facturas en timbrado no van: aún no tienen XML.",
  preview: {
    loading: "Calculando…",
    heading: "Se incluirán",
    documents: (n: number) =>
      n === 1 ? "1 documento" : `${n.toLocaleString("es-MX")} documentos`,
    invoices: (n: number) => `Facturas: ${n.toLocaleString("es-MX")}`,
    payments: (n: number) =>
      `Comprobantes de pago: ${n.toLocaleString("es-MX")}`,
    limitXmlPdf: (n: number) =>
      `Tope con PDF: ${n.toLocaleString("es-MX")}`,
    limitXml: (n: number) =>
      `Tope solo XML: ${n.toLocaleString("es-MX")}`,
    emptyTitle: "No hay facturas timbradas en este periodo.",
    emptyHint: "Cambia el periodo o el cliente.",
    emptyBadge: "Vacío",
    emptyCta: "Cambiar periodo",
    exceedsBadge: "Antes de preparar",
    exceedsTitle: (n: number) =>
      `${n.toLocaleString("es-MX")} documentos con PDF`,
    exceedsBody:
      "El tope es 3,000 con PDF o 20,000 solo XML. Acorta el periodo o elige Solo XML.",
    switchToXml: "Cambiar a Solo XML",
    outsidePlanBadge: "Antes de preparar",
    outsidePlanTitle: (earliest: string) =>
      `Tu plan permite desde ${earliest}`,
    outsidePlanBody: "Ajusta el periodo para preparar la descarga.",
    adjustPeriod: "Ajustar periodo",
  },
  recent: {
    heading: "Descargas recientes",
    empty: "Aún no hay descargas en los últimos 7 días.",
    expired: "Vencida",
    downloadZip: "Descargar ZIP",
    /** Resumen de fila: «Septiembre 2026 · todos · XML y PDF». */
    rowLabel: (period: string, client: string, content: string) =>
      `${period} · ${client} · ${content}`,
    allClients: "todos",
    contentXmlPdf: "XML y PDF",
    contentXml: "Solo XML",
  },
  prepare: "Preparar descarga",
  cancel: "Cancelar",
  status: {
    queuedBadge: "En cola",
    queuedTitle: "Empezamos en unos segundos",
    queuedBody: "Puedes cerrar el panel; te avisamos en la campana.",
    preparingBadge: "Preparando",
    preparingTitle: (done: number, total: number) =>
      `${done} de ${total} archivos`,
    preparingBody: "Puedes cerrar el panel; te avisamos en la campana.",
    readyBadge: "Lista",
    readyTitle: "Tu descarga está lista",
    readyBody: (period: string, docs: number, expires: string) =>
      `${period} · ${docs.toLocaleString("es-MX")} documentos · vence el ${expires}.`,
    readyPartsTitle: (n: number) =>
      n === 1 ? "1 archivo" : `${n} archivos`,
    readyPartsBody: (expires: string) =>
      `El ZIP se partió por tamaño. Vence el ${expires}.`,
    readyPart: (n: number, total: number) => `Parte ${n} de ${total}`,
    observationsBadge: "Lista con observaciones",
    observationsBody: (ok: number, total: number, warnings: number) =>
      `${ok} de ${total} archivos. ${warnings} con observaciones: revisa indice.csv dentro del ZIP.`,
    failedBadge: "Falló",
    failedTitle: "No pudimos preparar la descarga",
    failedBody:
      "Intenta de nuevo; si persiste, contacta a soporte.",
    expiredBadge: "Vencida",
    expiredTitle: "Pasaron 7 días",
    expiredBody: "Prepárala de nuevo con los mismos filtros.",
    retryPrepare: "Preparar de nuevo",
    inProgressBadge: "Preparando",
    inProgressTitle: "Ya tienes una descarga en curso",
    inProgressBody: "Espera a que termine para iniciar otra.",
    viewInProgress: "Ver la que está en curso",
    disabledBadge: "No disponible",
    disabledTitle: "La descarga masiva no está disponible",
    disabledBody: "Inténtalo más tarde.",
  },
  downloadZip: "Descargar ZIP",
  downloadPart: (n: number, total: number) => `Parte ${n} de ${total}`,
  error: {
    generic:
      "No pudimos preparar la descarga. Intenta de nuevo; si persiste, contacta a soporte.",
    retry: "Reintentar",
    inProgress:
      "Ya tienes una descarga en preparación. Espera a que termine para iniciar otra.",
    outsidePlan: (earliest: string) =>
      `Tu plan permite descargar desde ${earliest}. Ajusta el periodo.`,
    tooMany:
      "Son demasiados documentos para una descarga. Acorta el periodo o elige Solo XML.",
    empty: "No hay facturas timbradas en este periodo.",
    expired: "Esta descarga venció. Prepárala de nuevo.",
    disabled: "La descarga masiva no está disponible en este momento.",
    notFound: "No encontramos esa descarga.",
    downloadFailed: "No se pudo descargar el archivo. Intenta de nuevo.",
  },
  newDownload: "Nueva descarga",
  toasts: {
    queued: "Descarga en preparación",
    downloadStarted: "Descarga iniciada",
  },
} as const;
