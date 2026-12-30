import { PAYMENT_FORM_SHORT_LABELS } from "@shared/cfdi/paymentFormLabels";

const exportCopy = {
  exportCsv: "Exportar CSV",
  toasts: {
    exportedTitle: "Archivo exportado",
    failedTitle: "No se pudo preparar el archivo",
    failedDescription: "Revisa tu conexión e intenta de nuevo.",
    profitability: "Muestra de viajes con su margen (CSV).",
    profitabilityTruncated: (exported: number, total: number) =>
      `Muestra de ${exported} de ${total} viajes (CSV).`,
    profitabilityGrouped: (groupLabel: string) =>
      `Rentabilidad por ${groupLabel.toLowerCase()} (CSV).`,
    performance: "Cifras mes a mes (CSV).",
    aging: "Antigüedad de saldos por cliente (CSV).",
    expenses: (groupLabel: string) =>
      `Gastos por ${groupLabel.toLowerCase()} (CSV).`,
  },
  files: {
    profitability: "finance-margen",
    /** Prefijo + slug de agrupación (cliente|ruta|unidad|operador). */
    profitabilityGroupedPrefix: "finance-rentabilidad",
    performance: "finance-mes-a-mes",
    aging: "finance-antiguedad",
    /** Prefijo + slug de agrupación (unidad|operador|cliente|ruta). */
    expensesPrefix: "finance-gastos",
  },
} as const;

const cobrosCopy = {
  receiverRfcLabel: "RFC del cliente",
  search: "Filtrar",
  retry: "Reintentar",
  loadErrorTitle: "No se pudo consultar",
  loadError: "No se pudieron cargar las facturas.",
  selectAllAria: "Seleccionar todas las facturas del mismo RFC en esta página",
  sameRfcOnlyHint:
    "Solo puedes registrar un cobro con facturas del mismo RFC. Filtra por RFC para reunir varias en esta página.",
  registerCta: (count: number, total: string) =>
    `Registrar cobro · ${count} factura${count === 1 ? "" : "s"} · ${total}`,
  selectedHint:
    "Ajustas el monto y el reparto en el siguiente paso",
  entityLabelPlural: "facturas",
  sheetTitle: "Confirmar cobro",
  sheetDescription:
    "Se registrará un cobro por el total de las facturas seleccionadas en esta página. Se aplica el por cobrar completo de cada una; no es un cobro parcial.",
  sheetTotal: "Total a cobrar",
  sheetClient: "Cliente",
  sheetPaymentDate: "Fecha del cobro",
  sheetPaymentDateRequired: "Indica la fecha del cobro.",
  sheetPaymentTime: "Hora",
  sheetPaymentTimeHint: "Si no indicas hora, se usa mediodía (12:00).",
  sheetPaymentLateRegistrationHint:
    "La fecha del cobro ya superó el 5.º día del mes siguiente. Puedes registrar el pago; sella el comprobante de pago cuanto antes.",
  sheetPaymentForm: "Forma de pago",
  sheetInvoicesTitle: "Facturas incluidas",
  sheetBalanceFull: "Saldo completo",
  sheetNoticeTitle: "Comprobante de pago",
  sheetNoticeDescription:
    "El comprobante de pago se genera en segundo plano. Si hay que actualizar comprobantes anteriores, el sistema te pedirá confirmarlo.",
  sheetReference: "Referencia (opcional)",
  sheetReferencePlaceholder: "Número de transferencia…",
  confirm: (total: string) => `Registrar cobro de ${total}`,
  cancel: "Cancelar",
  submitting: "Guardando…",
  toastSuccessTitle: "Cobro registrado",
  toastSuccessDescription: (total: string) =>
    `Cobro de ${total} registrado. El comprobante de pago (REP) se timbra en segundo plano.`,
  /**
   * CTA N=1 / N>1 hacia detalle de factura (#invoice-payments).
   * Shared by bandeja «Cobros de hoy» and excepciones REP (PRD opción E).
   */
  invoiceNav: {
    goToInvoice: "Ir a factura",
    viewInInvoice: "Ver en factura…",
    viewInInvoiceAria: "Ver el cobro en una factura del lote",
    pickerTitle: "Facturas de este cobro",
    pickerHint:
      "El comprobante de pago es uno; elige en qué factura abrirlo.",
    moreInvoices: (n: number) => `+${n} más`,
    openInvoice: (folio: string) => `Abrir factura ${folio}`,
  },
  todayTray: {
    title: "Cobros de hoy",
    description:
      "Progreso del comprobante de pago (REP) de cada cobro de esta sesión.",
    summary: (ready: number, inProgress: number, needsAction: number) =>
      `${ready} listo${ready === 1 ? "" : "s"} · ${inProgress} en proceso · ${needsAction} requieren atención`,
    stages: {
      queued: "Esperando turno",
      stamping: "Timbrando…",
      ready: "Comprobante timbrado",
      needs_action: "Requiere atención",
      /** Canal sin factura (C11) — sin REP. */
      registered: "Registrado",
    },
    waitReasons: {
      pac_clock: "Esperando ventana de reloj del PAC…",
      quota: "Esperando cuota de timbrado…",
      blocked_by_prior: "Esperando un comprobante anterior…",
      retry_scheduled: "Reintento programado…",
      /** Pago de hoy registrado antes de su hora. */
      payment_time: (time: string) => `Se timbra a partir de las ${time}`,
      queued: "En cola de timbrado…",
      manual_review: "Revisión manual requerida",
    },
    openInvoice: (folio: string) => `Abrir factura ${folio}`,
    goToInvoice: "Ir a factura",
    viewCobro: "Ver cobro",
    viewCobroAria: "Ver detalle del cobro",
    retryStamp: "Reintentar timbrado",
    retrying: "Reencolando…",
    manualReviewHint:
      "Revise en el PAC antes de reintentar; no reintente a ciegas.",
    permanentErrorHint:
      "El PAC rechazó el comprobante de forma permanente; no reintente a ciegas.",
    permanentConfigErrorHint:
      "Revise el RFC emisor y el sello en Configuración → Datos para facturar; no reintente a ciegas.",
    goToBillingSettings: "Ir a Datos para facturar",
    orphanHint:
      "Hay un UUID de comprobante; revise en el PAC antes de actuar.",
    dismissTray: "Cerrar",
    dismissTrayAriaLabel: "Cerrar bandeja de cobros de hoy",
    viewExceptions: "Ver excepciones",
    dismissRowAriaLabel: (amount: string) => `Quitar cobro de ${amount} de la bandeja`,
    toastReadyTitle: "Comprobante de pago timbrado",
    toastReadyDescription: (amount: string) =>
      `El cobro de ${amount} ya tiene comprobante de pago (REP).`,
    toastNeedsActionTitle: "Comprobante de pago requiere atención",
    toastNeedsActionDescription: (amount: string) =>
      `Revisa el cobro de ${amount} en la bandeja o en Comprobantes por atender.`,
    toastRetrySuccess: "Timbrado reencolado",
    toastRetryError: "No se pudo reencolar el timbrado",
    /** Atajo N=1 (PRD D2) — copy alineada a D12. */
    sendRep: "Enviar comprobante",
    resendRep: "Reenviar",
  },
  exceptions: {
    title: "Comprobantes por atender",
    description:
      "Pagos con comprobante de pago (REP) fallido, en reparación o con plazo por vencer. Revisa el motivo y la acción en cada fila.",
    emptyTitle: "Sin comprobantes por atender",
    empty: "No hay comprobantes de pago pendientes de timbrar para este alcance.",
    loadErrorTitle: "No se pudieron cargar los comprobantes",
    loadError: "Intenta de nuevo. Si persiste, abre el detalle de la factura.",
    retry: "Reintentar",
    retryStamp: "Reintentar timbrado",
    retrying: "Reencolando…",
    goToInvoice: "Ir a factura",
    reason: "Motivo",
    action: "Acción",
    manualReviewHint:
      "Revise en el PAC antes de reintentar; no reintente a ciegas.",
    permanentConfigErrorHint:
      "Revise el RFC emisor y el sello en Configuración → Datos para facturar; no reintente a ciegas.",
    goToBillingSettings: "Ir a Datos para facturar",
    orphanHint:
      "Hay un UUID de comprobante; revise en el PAC antes de actuar.",
    entityLabelPlural: "comprobantes",
    openInvoice: (folio: string) => `Abrir factura ${folio}`,
    amount: "Importe",
    client: "Cliente",
    date: "Fecha del cobro",
    status: "Estado",
    deadline: "Plazo",
    invoices: "Facturas",
    deadlineOk: "En plazo",
    deadlineApproaching: "Por vencer",
    deadlineOverdue: "Plazo vencido",
    daysUntil: (days: number) =>
      days === 1 ? "1 día" : `${days} días`,
    daysOverdue: (days: number) =>
      days === 1 ? "vencido hace 1 día" : `vencido hace ${days} días`,
    statusLabels: {
      pending: "En cola de timbrado",
      failed: "Timbrado fallido",
      restamp_pending: "Reparando comprobante",
      cancelling: "Cancelando comprobante",
    },
    toastRetrySuccess: "Timbrado reencolado",
    toastRetryError: "No se pudo reencolar el timbrado",
  },
  workbench: {
    title: "Facturas a crédito",
    description:
      "Facturas a crédito (PPD) con saldo. Al registrar un cobro se emite su comprobante de pago (REP).",
    bucketsAriaLabel: "Estado de cobranza",
    rfcFilterPlaceholder: "Filtrar por RFC…",
    rfcChipLabel: (rfc: string) => `RFC: ${rfc}`,
    crossLink: "Cobros de viajes sin factura:",
    crossLinkLabel: "Cobros sin factura",
    cobrosRegistrados: "Cobros registrados",
    buckets: {
      open: "Por cobrar",
      partial: "Pago parcial",
      rep_exceptions: "Comprobantes por atender",
    },
    bucketDescriptions: {
      open: "Facturas PPD abiertas con saldo pendiente",
      partial: "Con pagos registrados y saldo remanente",
      rep_exceptions: "REP sin timbrar",
    },
    emptyByBucket: {
      open: {
        title: "Nada por cobrar",
        description:
          "Es normal si aún no has emitido facturas a crédito (PPD) con saldo: no es un fallo de carga. Cuando timbres una factura PPD, aparecerá aquí. La cartera puede seguir con otros saldos: revísala en Cartera.",
      },
      partial: {
        title: "Sin pagos parciales",
        description:
          "No hay facturas con pagos registrados y saldo remanente.",
      },
      rep_exceptions: {
        title: "Sin excepciones REP",
        description:
          "No hay comprobantes de pago pendientes de sello en este alcance.",
      },
    },
    emptyWithFilters: {
      title: "Sin resultados para este RFC",
      description:
        "No hay facturas abiertas para el RFC filtrado. Quita el filtro para ver la cola completa.",
      clearFilters: "Quitar filtro RFC",
    },
    degradedMessage:
      "No se pudo cargar la cola de Facturas a crédito. Consulta Facturas o la Cartera mientras tanto.",
    degradedLinkLabel: "Ir a facturas",
    relatedConfig: {
      label: "Ver cartera",
      description:
        "Indicadores de cobro y estado de cuenta por cliente.",
    },
  },
  toastError: "No se pudo registrar el cobro",
  chainRepair: {
    title: "Actualizar comprobantes de pago anteriores",
    /** `count`: complementos a sustituir (`replacement_count`); null si el api no lo manda. */
    description: (count: number | null) =>
      `Hay comprobantes de pago ya timbrados que no cuadran entre sí. ${
        count == null
          ? "Los comprobantes de pago afectados se van a sustituir"
          : count === 1
            ? "Se va a sustituir 1 comprobante de pago"
            : `Se van a sustituir ${count} comprobantes de pago`
      }: primero se timbra el nuevo y después se pide cancelar el anterior. Quizá tu cliente tenga que aceptar ${
        count === 1
          ? "la cancelación del anterior"
          : "la cancelación de los anteriores"
      } en el SAT.`,
    affectedTitle: "Comprobantes afectados",
    confirm: "Confirmar y registrar",
    cancel: "Volver",
  },
  selectGroupAria: (clientName: string) =>
    `Seleccionar todas las facturas de ${clientName}`,
  groupRegisterCta: "Registrar cobro",
  groupRegisterAria: (clientName: string) =>
    `Registrar cobro de ${clientName}`,
  selectInvoice: (folio: string) => `Seleccionar factura ${folio}`,
  selectInvoiceDisabled: (folio: string) =>
    `No seleccionable: factura ${folio} es de otro RFC`,
  footerNote: "Un cobro es de un solo cliente: al marcar una fila, los demás clientes se atenúan.",
  columns: {
    invoice: "Factura",
    client: "Cliente",
    issuedAt: "Emisión",
    trips: "Viajes",
    total: "Total",
    cobrado: "Cobrado (MXN)",
    balance: "Por cobrar (MXN)",
  },
} as const;

/** «Solo 5 de 7 viajes cuentan por km.» / «Ningún viaje cuenta por km.» */
function excludedTripsLead(counted: number, total: number, basis: string): string {
  if (counted === 0) return `Ningún viaje cuenta ${basis}.`;
  return `Solo ${counted.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} viajes ${counted === 1 ? "cuenta" : "cuentan"} ${basis}.`;
}

function excludedTripsTail(counted: number, total: number): string {
  const excluded = total - counted;
  if (excluded === 1) {
    return `El ${counted === 0 ? "viaje" : "otro"} sí suma en el margen.`;
  }
  return `Los ${counted === 0 ? "" : "otros "}${excluded.toLocaleString("es-MX")} sí suman en el margen.`;
}

export const financeCopy = {
  page: {
    title: "Finanzas",
    subtitle: "Facturas a crédito, margen y gastos del negocio.",
    hub: {
      title: "Cartera",
      description: "Quién te debe hoy, desde cuándo, y cómo va el mes.",
      orientation:
        "Aquí ves lo que te deben (con y sin factura) y el mes en curso.",
      /** Contador: mes + saldos; viajes a facturar van a Por facturar (D13). */
      orientationAccountant:
        "Aquí ves los saldos con y sin factura. Viajes pendientes de factura: Por facturar o Atención fiscal.",
      /** Gerente: mes + saldos; SAT/altas no entran (D15). */
      orientationManager:
        "Aquí ves los saldos con y sin factura. El trámite SAT y las altas no entran por Cartera.",
      /** Panel del mes (Ingreso / Margen / Gasto) — base operativa sin IVA. */
      monthPanelTitle: (monthLabel: string) => monthLabel,
      monthPanelDescription: "Base operativa: sin IVA.",
      monthPanelCta: "Ver Análisis",
      monthPanelRevenue: "Ingreso",
      monthPanelRevenueHint: "Subtotal o tarifa de los viajes del mes",
      monthPanelMargin: "Margen operativo",
      monthPanelMarginHint: (pct: string) =>
        `Ingreso menos costo operativo · ${pct}`,
      monthPanelExpense: "Gasto de viaje",
      monthPanelExpenseHint: "Aprobado, sin comisión",
      /** Bases bajo KPI (K2). */
      basesLine:
        "Con factura: total de la factura con IVA. Sin factura: tarifa del viaje. Vencido: más de 30 días desde la factura o desde la salida del viaje.",
      cycle: {
        ariaLabel: "Colas del ciclo del dinero",
        invoiceable: {
          label: "Por facturar",
          hint: "Completados sin factura emitida",
          countLabel: (n: number) => (n === 1 ? "1 viaje" : `${n} viajes`),
        },
        dispatch: {
          label: "Envíos",
          hint: "Timbradas sin enviar al cliente",
          countLabel: (n: number) =>
            n === 1 ? "1 factura" : `${n} facturas`,
        },
        cobros: {
          label: "Facturas a crédito",
          hint: (balance: string, repExceptions: number) =>
            repExceptions > 0
              ? `${balance} · ${repExceptions === 1 ? "1 comprobante por atender" : `${repExceptions} comprobantes por atender`}`
              : balance,
          countLabel: (n: number) =>
            n === 1 ? "1 factura" : `${n} facturas`,
        },
        operational: {
          label: "Cobros sin factura",
          hint: (balance: string) => balance,
          countLabel: (n: number) => (n === 1 ? "1 viaje" : `${n} viajes`),
        },
      },
    },
    portal: {
      title: "Mis facturas",
      subtitle: "Facturas de tus envíos.",
      subtitleWithIssuer: (issuerName: string) =>
        `Facturas de tus envíos con ${issuerName}.`,
      invoicesTab: "Facturas",
      paymentsTab: "Pagos",
      paymentBucketsAriaLabel: "Estado de pago",
      paymentBucketLabels: {
        por_pagar: "Por pagar",
        pagadas: "Pagadas",
        canceladas: "Canceladas",
      },
      kpi: {
        porPagar: "Por pagar",
        vencido: "Vencido",
        nextDue: "Próximo vencimiento",
        noNextDue: "Sin vencimientos",
        invoices: (n: number) => (n === 1 ? "1 factura" : `${n} facturas`),
        nextDueDetail: (folio: string, amount: string) =>
          `${folio} · ${amount}`,
      },
      period: {
        label: "Periodo",
        months6: "Últimos 6 meses",
        months12: "Últimos 12 meses",
        all: "Todo",
        chip: (label: string) => `Periodo: ${label}`,
      },
      table: {
        due: "Vence",
        balance: "Por pagar (MXN)",
        total: "Total (MXN)",
        paidHint: (amount: string) => `Pagaste ${amount}`,
        overdueHint: (days: number) =>
          days === 1 ? "hace 1 día" : `hace ${days} días`,
        downloadPdf: "PDF",
        downloadXml: "XML",
      },
      footerNote:
        "Solo facturas timbradas. Los pagos que registra tu proveedor aparecen en «Pagadas» y en el detalle.",
      emptyTitle: "Aún no hay facturas de tus envíos",
      emptyBody:
        "Cuando tu proveedor timbre una factura de tus envíos, aparece aquí.",
      emptyTripsCta: "Ver mis envíos",
      unlinkedTitle: "Tu usuario no está vinculado a un cliente",
      unlinkedBody:
        "Pide a tu proveedor que te vincule para ver tus facturas.",
      paymentsEmptyTitle: "Sin pagos registrados",
      paymentsEmptyBody:
        "Cuando tu proveedor registre un pago de tus facturas, aparece aquí.",
      paymentsColumns: {
        date: "Fecha",
        invoice: "Factura",
        amount: "Monto (MXN)",
        form: "Forma",
        reference: "Referencia",
        rep: "Comprobante",
      },
      /** CP4 W4: forma de pago SAT como etiqueta corta (artboard «Transferencia»). */
      paymentFormLabels: PAYMENT_FORM_SHORT_LABELS,
      paymentRepPdf: "PDF",
      paymentRepXml: "XML",
      paymentRepPdfAria: (folio: string) => `Descargar PDF del comprobante de pago de ${folio}`,
      paymentRepXmlAria: (folio: string) => `Descargar XML del comprobante de pago de ${folio}`,
      paymentRepError: "No se pudo descargar el comprobante",
    },
    /**
     * @deprecated F7 / X22=A — portal sin borradores; ya no se muestra.
     * Conservado para tests legacy del componente.
     */
    clientOrientation: {
      title: "Borrador no es Facturado",
      body: "Solo Facturado es el documento fiscal. Si ves Borrador, pide a tu oficina que lo emita.",
      dismiss: "Entendido",
    },
    sections: {
      summary: {
        title: "Cartera",
        subtitle: "Indicadores de cobro, antigüedad de saldos y estado de cuenta por cliente.",
      },
      cobros: {
        title: "Facturas a crédito",
        subtitle:
          "Cola PPD a crédito y comprobantes pendientes. Vacía ≠ cartera en cero.",
      },
      analysis: {
        title: "Análisis",
        subtitle: "Tendencia, margen y gasto de viaje de tu operación.",
      },
      approvals: {
        title: "Aprobaciones",
        subtitle: "Bandeja centralizada de solicitudes pendientes de revisión.",
      },
    },
    analysisViews: {
      performance: "Tendencia",
      margin: "Margen",
      expenses: "Gasto de viaje",
      ariaLabel: "Tipo de análisis",
    },
    clearFilters: "Limpiar filtros",
  },
  cobros: cobrosCopy,
  /** Alias de compatibilidad para imports existentes. */
  cobranza: cobrosCopy,
  /**
   * Bandeja Cobros sin factura (ADR-0096). Ruta sin cambio.
   * El cobro con factura vive en Facturas a crédito.
   */
  efectivoPorCobrar: {
    title: "Cobros sin factura",
    description:
      "Viajes Sin factura con saldo. El cobro no genera factura ni comprobante de pago (REP).",
    entityLabelPlural: "viajes",
    channelHint:
      "Incluye programados, en curso y completados. El cobro con factura vive en Facturas a crédito.",
    totals: {
      pending: "Por cobrar",
      trips: "Viajes",
      clients: "Clientes",
    },
    /**
     * Conteo en la fila de grupo: tripCount = universo filtrado (meta.by_client).
     * Si la página corta al cliente, «k de n viajes».
     */
    groupTripCount: (tripCount: number, visibleTripCount?: number) => {
      if (
        visibleTripCount != null &&
        visibleTripCount > 0 &&
        visibleTripCount < tripCount
      ) {
        return `${visibleTripCount} de ${tripCount} viajes`;
      }
      return tripCount === 1 ? "1 viaje" : `${tripCount} viajes`;
    },
    groupBatchCta: "Registrar cobro",
    groupBatchAria: (clientName: string) =>
      `Registrar cobro de ${clientName}`,
    noReceipts: "Sin abonos",
    clientUnknown: "Sin cliente",
    clientChip: (name: string) => `Cliente: ${name}`,
    clearClientFilter: "Quitar filtro de cliente",
    clientFilterLabel: "Filtrar por cliente",
    clientFilterPlaceholder: "Cliente",
    clientFilterAll: "Todos los clientes",
    columns: {
      trip: "Viaje",
      departure: "Salida",
      status: "Estado",
      baseRate: "Tarifa",
      collected: "Cobrado",
      pending: "Por cobrar",
      action: "",
    },
    openCostsCta: "Abrir Costos",
    openCostsAria: (code: string) => `Abrir Costos del viaje ${code}`,
    empty: {
      title: "Sin cobros pendientes",
      description:
        "No hay viajes Sin factura con saldo pendiente (programados, en curso o completados). Cuando el viaje quede cobrado, sale de esta bandeja.",
    },
    emptyFiltered: {
      title: "Sin saldo para este cliente",
      description:
        "Este cliente no tiene viajes Sin factura con saldo pendiente en la cohorte. Quita el filtro para ver toda la bandeja.",
    },
    crossLink: "Cobros de facturas:",
    crossLinkLabel: "Facturas a crédito",
    relatedConfig: {
      label: "Facturas a crédito",
      description: "Cola fiscal PPD con saldo (cobro con factura).",
    },
    cobrosRegistrados: "Cobros registrados",
    loadErrorTitle: "No se pudo cargar",
    loadError:
      "No se pudieron consultar los cobros sin factura. Reintenta en un momento.",
    retry: "Reintentar",
  },
  /**
   * KPIs de cartera (K1): Por cobrar / Vencido / Cobrado / DSO — multi-canal.
   */
  pulse: {
    ariaLabel: "Quién te debe",
    withInvoice: "Con factura",
    withoutInvoice: "Sin factura",
    receivable: {
      title: "Por cobrar",
    },
    overdue: {
      title: "Vencido",
      caption: (clients: number) =>
        clients > 0
          ? `Más de 30 días · ${clients === 1 ? "1 cliente" : `${clients} clientes`}`
          : "Más de 30 días",
    },
    collected: {
      title: "Cobrado este mes",
      caption: (month: string, count?: number) =>
        count != null && count > 0
          ? `${month} · ${count === 1 ? "1 cobro" : `${count} cobros`}`
          : month,
    },
    dso: {
      title: "Días promedio de cobro",
      caption: "Desde la factura o la salida del viaje hasta el cobro",
      breakdown: (invoiced: string | null, operational: string | null) => {
        const parts: string[] = [];
        if (invoiced) parts.push(`Con factura ${invoiced}`);
        if (operational) parts.push(`Sin factura ${operational}`);
        return parts.join(" · ");
      },
    },
    daysSuffix: "días",
    /**
     * Leyenda de bases para Análisis (sticky). Cartera usa `hub.basesLine`.
     */
    basisLine:
      "Operativo = subtotal o tarifa · Cartera = total CFDI · no es P&L",
    ctaMonthOverMonth: "Ver mes a mes",
    periodNote: (month: string) => `Mes en curso · ${month}`,
    revenue: {
      title: "Ingreso",
      description: "Subtotal o tarifa del mes (sin IVA)",
    },
    operationalMargin: {
      title: "Margen operativo",
      description: "Ingreso menos costo operativo",
      shareOfRevenue: (pct: string) => `${pct} del ingreso`,
    },
    /** @deprecated Pulse mezclado retirado; se mantiene para FinancePulseCards legado. */
    receivableDescription: "Saldo a total CFDI (con IVA)",
    overdueDescription:
      "Saldo con más de 30 días desde emisión (proxy)",
    receivableLinkAria: "Por cobrar — abrir Cartera",
    overdueLinkAria: "Vencido — abrir Cartera",
  },
  summary: {
    sections: {
      indicators: "Indicadores",
      accountStatement: "Estado de cuenta por cliente",
    },
    accountStatement: {
      description: "Lo que debe cada cliente, con y sin factura.",
      searchPlaceholder: "Buscar cliente o RFC",
      searchAriaLabel: "Filtrar estado de cuenta por cliente o RFC",
      filters: {
        all: "Todos",
        overdue: "Con vencido",
        withInvoice: "Con factura",
        withoutInvoice: "Sin factura",
      },
      collectAction: "Registrar cobro",
      collectActionAria: (clientName: string) =>
        `Registrar cobro de ${clientName}`,
      viewClientAction: "Ver cliente",
      viewClientActionAria: (clientName: string) =>
        `Ver cliente ${clientName}`,
      downloadAction: "Estado de cuenta",
      downloadActionAria: (clientName: string) =>
        `Estado de cuenta de ${clientName}`,
      /** @deprecated Prefer downloadAction (copy #7). */
      downloadPdfAction: "Estado de cuenta",
      downloadPdfActionAria: (clientName: string) =>
        `Estado de cuenta de ${clientName}`,
      downloadPdfError: "No se pudo descargar el estado de cuenta",
      downloadCsvError: "No se pudo descargar el CSV del estado de cuenta",
      moreActionsAria: (clientName: string) =>
        `Más acciones de ${clientName}`,
      footerNote: (clients: number) =>
        `${clients === 1 ? "1 cliente con saldo" : `${clients} clientes con saldo`}`,
      lastCollectionChannel: {
        with_invoice: "Con factura",
        without_invoice: "Sin factura",
      },
      noRfcHint: "Sin RFC · solo sin factura",
      invoiceCountUnder: (n: number) =>
        n === 1 ? "1 factura" : `${n} facturas`,
      tripCountUnder: (n: number) => (n === 1 ? "1 viaje" : `${n} viajes`),
      sheet: {
        title: "Estado de cuenta",
        cutoff: (dateLabel: string) => `Al corte de hoy, ${dateLabel}`,
        includesTitle: "Qué incluye",
        includeInvoices: "Facturas con saldo",
        includeInvoicesHint:
          "Folio y UUID, emisión, método, viajes, total, cobrado y saldo",
        includeOperational: "Viajes sin factura con saldo",
        includeOperationalHint: "Viaje, salida, ruta, tarifa, cobrado y saldo",
        summaryTitle: "Resumen",
        totalReceivable: "Total por cobrar",
        overdue: "Vencido",
        formatLabel: "Formato",
        formatPdf: "PDF",
        formatCsv: "CSV",
        csvNote:
          "CSV: un renglón por factura y por viaje, con las mismas columnas del PDF.",
        legend:
          "Documento comercial de cobranza. No es un comprobante fiscal (CFDI). Los viajes sin factura aparecen con su tarifa, sin IVA.",
        unavailable:
          "Estas facturas usan un RFC genérico y no están ligadas a un viaje, así que no se sabe de qué cliente son. No se puede generar su estado de cuenta.",
        cancel: "Cancelar",
        download: "Descargar",
        successToast: "Se descargó el estado de cuenta.",
        empty:
          "No hay saldo para este cliente al corte de hoy. No se descarga archivo.",
      },
      /** Retirado de Operate (copy #8 / K8). API pending-relation intacta. */
      pendingRelation: {
        action: "Relación",
        actionAria: (clientName: string) =>
          `Relación de pendientes de ${clientName}`,
        sheetTitle: "Relación de facturas pendientes",
        objective:
          "Archivo con las facturas que siguen con saldo, listo para enviárselo.",
        legend: "Documento comercial de cobranza. No es CFDI.",
        formatLabel: "Formato",
        formatPdf: "PDF",
        formatCsv: "CSV",
        downloadAction: "Descargar",
        cutoffSummary: (dateLabel: string, count: number) =>
          `Al corte de hoy, ${dateLabel} · ${
            count === 1 ? "1 factura" : `${count} facturas`
          }`,
        empty:
          "No hay facturas de ingreso timbradas con saldo al corte de hoy. No se descarga archivo.",
        countError: "No se pudo consultar la relación de pendientes.",
        successToast: "Se descargó la relación de facturas pendientes.",
      },
      filterEmpty: {
        title: "Ningún cliente coincide",
        description: "Prueba con otro filtro, nombre o RFC.",
      },
    },
    /** DSO blended (Q19); no es DSO contable ni credit_days. */
    dsoTitle: "Días promedio de cobro",
    daysSuffix: "días",
    agingBuckets: {
      upcoming: "Por salir",
      "0-30": "0–30 días",
      "31-60": "31–60 días",
      "61-90": "61–90 días",
      "90+": "Más de 90 días",
    },
    exportAging: "Exportar (CSV)",
    errors: {
      summary: "Error al cargar resumen financiero",
      statement: "Error al cargar estado de cuenta",
      aging: "Error al cargar antigüedad de saldos",
      performance: "Error al cargar el mes en curso",
      retry: "Reintentar",
    },
    empty: {
      title: "Sin datos de cobro",
      description:
        "Aún no hay saldos con o sin factura para mostrar por cliente.",
    },
    table: {
      client: "Cliente",
      withInvoice: "Con factura (MXN)",
      withoutInvoice: "Sin factura (MXN)",
      balance: "Por cobrar (MXN)",
      overdue: "Vencido (MXN)",
      lastCollection: "Último cobro",
      actions: "Acciones",
      /** @deprecated Columnas retiradas en F5. */
      rfc: "RFC",
      invoiced: "Facturado",
      paid: "Pagado",
      invoices: "Abiertas",
    },
    charts: {
      agingBuckets: {
        title: "Antigüedad de saldos",
        description:
          "Días desde la factura (con factura) o desde la salida del viaje (sin factura).",
        balanceLabel: "Por cobrar",
        withInvoice: "Con factura",
        withoutInvoice: "Sin factura",
        figuresHint: "Cifras: con factura · sin factura",
        footer:
          "Tramos vencidos (más de 30 días) en ámbar. «Por salir» = viajes sin factura con salida ≥ hoy.",
      },
    },
  },
  invoices: {
    title: "Facturas",
    description:
      "Facturas timbradas y borradores. Para facturar un viaje, empieza en Por facturar.",
    /** F6 / RL5 — despachador (sin finance.read): solo consulta. */
    descriptionConsultation:
      "Consulta y descarga. Facturar, enviar y cobrar lo hace administración.",
    searchPlaceholder: "Cliente, RFC o serie-folio",
    searchPlaceholderClient: "Serie-folio",
    searchAriaLabel: "Buscar facturas por cliente, RFC o serie-folio",
    searchAriaLabelClient: "Buscar por serie-folio",
    filters: {
      statusPlaceholder: "Estado",
      all: "Todos los estados",
      chipLabel: (value: string) => `Estado: ${value}`,
    },
    toasts: {
      loadError: "Error al cargar facturas",
      refreshed: "Lista actualizada",
    },
    empty: {
      title: "No hay facturas",
      withFilters:
        "No hay resultados con los filtros actuales. Prueba otro criterio o limpia los filtros.",
      clearFilters: "Limpiar filtros",
      noDataClient: "Cuando haya facturas de tus envíos, aparecerán aquí.",
      /** Vacío sin bucket de tarea (vista «Todas»). Distinto del subtítulo de página. */
      allBuckets:
        "No hay facturas en este alcance. Elige una cola arriba o abre Por facturar.",
      /** Cola vacía con bucket activo y sin búsqueda/chips — distinto de empty de filtros. */
      byBucket: {
        requires_attention: {
          title: "Nada requiere atención",
          description:
            "Cuando falle un timbrado, falte respuesta del PAC o quede una PUE sin cobro, aparecerá aquí.",
        },
        drafts: {
          title: "Sin borradores",
          description:
            "No hay facturas pendientes de timbrar. Abre Por facturar para emitir una nueva.",
        },
        unsent: {
          title: "Todo enviado",
          description:
            "No hay facturas timbradas pendientes de correo al cliente.",
        },
        vigentes: {
          title: "Sin facturas vigentes",
          description:
            "Cuando timbres facturas, aparecerán en esta cola.",
        },
        cancellation_pending: {
          title: "Nada en cancelación",
          description:
            "No hay cancelaciones esperando respuesta del receptor.",
        },
        cancelled: {
          title: "Sin canceladas",
          description: "El historial de facturas canceladas aparecerá aquí.",
        },
      },
      /**
       * W17 (P1-N2) — cola vacía solo por el Mes (hay facturas en otros meses):
       * no es el vacío de «primera vez» ni manda a Por facturar.
       */
      byBucketInMonth: {
        /** W23 — Facturas sin bucket con el Mes del pipe. */
        all: (month: string) => `Sin facturas en ${month}`,
        vigentes: (month: string) => `Sin facturas vigentes en ${month}`,
        cancelled: (month: string) => `Sin canceladas en ${month}`,
      },
      inMonthDescription:
        "Hay facturas de otros meses. Quita el filtro de mes para verlas.",
      clearMonth: "Quitar filtro de mes",
    },
    /**
     * W23 — pie de la lista (artboard `Operate-Facturacion-Facturas`):
     * «48 facturas · noviembre»; sin mes, solo el conteo («3 facturas»).
     */
    listFooter: {
      count: (n: number) => (n === 1 ? "1 factura" : `${n} facturas`),
      inMonth: (n: number, month: string) =>
        `${n === 1 ? "1 factura" : `${n} facturas`} · ${month}`,
    },
    entityLabelPlural: "facturas",
    kpi: {
      stamped: { label: "Vigentes", description: "facturas" },
      draft: {
        label: "Borradores",
        description: "incluye en timbrado",
      },
      cancellationPending: {
        label: "En cancelación",
        description: "facturas",
      },
      cancelled: { label: "Canceladas", description: "facturas" },
    },
    /** Labels operativos staff (FA10 — Vigente). */
    statusLabels: {
      draft: "Borrador",
      stamping: "Timbrando…",
      stamped: "Vigente",
      cancellation_pending: "En cancelación",
      cancelled: "Cancelada",
    },
    /**
     * @deprecated F7 / X22=A — preferir portalPaymentStatusLabels.
     */
    statusLabelsClient: {
      draft: "Borrador",
      stamping: "En proceso",
      stamped: "Facturado",
      cancellation_pending: "Cancelación pedida",
      cancelled: "Cancelada",
    },
    /** F7 / CP2 — estados por pago. */
    portalPaymentStatusLabels: {
      por_pagar: "Por pagar",
      vencida: "Vencida",
      pagada: "Pagada",
      cancelada: "Cancelada",
    },
    table: {
      folio: "Factura",
      client: "Cliente",
      date: "Emisión",
      method: "Cómo se cobra",
      total: "Total (MXN)",
      balance: "Cobro (MXN)",
      settled: "Pagado",
      /** @deprecated X23 — no usar en listado staff. */
      settledPue: "Cobrada",
      trips: "Viajes",
      tripsClient: "Envíos",
      dispatch: "Envío",
      status: "Estado",
      paid: "Pagado",
      actions: "Acciones",
      due: "Vence",
      portalBalance: "Por pagar (MXN)",
    },
    /** Celda Envío (FA3): una línea, «Enviada · 23 nov». */
    dispatchCell: {
      failed: "Envío falló",
      failedTitle: "Envío automático falló",
      sentOn: (date: string) => `Enviada · ${date}`,
      unsent: "Sin enviar",
    },
    cobro: {
      methodPpd: "PPD",
      methodPue: "PUE",
      collected: "Cobrada",
      /** Cancelada: sin saldo por cobrar (E2). */
      noBalance: "—",
      dueAmount: (amount: string) => `Por cobrar ${amount}`,
      dueUntil: (amount: string, until: string) =>
        `Por cobrar ${amount} · hasta ${until}`,
      filterLabel: "Cómo se cobra",
      filterPueSinCobro: "PUE sin cobro",
      filterPue: "Contado (PUE)",
      filterPpd: "Crédito (PPD)",
      filterAll: "Todos",
      chipPueSinCobro: "Cómo se cobra: PUE sin cobro",
      chipPue: "Cómo se cobra: Contado (PUE)",
      chipPpd: "Cómo se cobra: Crédito (PPD)",
    },
    tipo: {
      filterLabel: "Tipo",
      filterAll: "Todos",
      filterPrimary: "Flete",
      filterAccessory: "Servicios adicionales",
      filterFalseTrip: "Viaje en falso",
      filterSplitShare: "Porción del flete",
      chip: (label: string) => `Tipo: ${label}`,
      primary: "Flete · Carta Porte",
      accessory: "Servicios adicionales",
      falseTrip: "Viaje en falso",
      splitShare: (percent: number | null | undefined) =>
        percent == null
          ? "Porción del flete"
          : // P2-27: sin espacio antes de % (evita «%» huérfano al partir).
            `Porción del flete · ${percent}%`,
      none: null,
    },
    month: {
      filterLabel: "Mes",
      filterAll: "Todos",
      chip: (label: string) => `Mes: ${label}`,
    },
    attention: {
      stampFailed: "No se timbró",
      stampingNoResponse: "El PAC no respondió",
      substitutionCancelPending: "Original sin cancelar",
      pueSinCobro: "PUE sin cobro",
      puePartial: "PUE con pago incompleto",
      pueCollectBy: (deadline: string) => `Cobra a más tardar el ${deadline}`,
      pueCollectMonth: (month: string) => `Cobro de ${month} sin registrar`,
      registerPayment: "Registrar cobro",
      viewInvoice: "Ver factura",
      fiscalAttention: "Atención fiscal",
      consultPac: "Consultar en el PAC",
      retryStamp: "Reintentar timbrado",
      correct: "Corregir",
      resumeCancel: "Reintentar cancelación",
      resumeCancelOwned: "Lo hace un gerente o administrador",
      substitutePpd: "Sustituir por PPD",
      substitute: "Sustituir",
      /** Q-5 — atención fiscal con cobros. */
      viewPayments: "Ver cobros",
      rowHint: "Cada fila dice qué pasó y trae su acción.",
      toasts: {
        consultPacOk: "Consulta al PAC lista",
        consultPacError: "No se pudo consultar en el PAC",
        retryStampOk: "Factura timbrada",
        retryStampError: "No se pudo reintentar el timbrado",
        resumeCancelOk: "Reintento de cancelación enviado",
        resumeCancelError: "No se pudo reintentar la cancelación",
      },
    },
    batchSend: {
      selected: (count: number) =>
        count === 1 ? "1 factura sin enviar" : `${count} facturas sin enviar`,
      hint: "Se envía PDF y XML a los correos de facturación del cliente",
      clear: "Quitar selección",
      send: "Enviar al cliente",
      selectInvoice: (folio: string) => `Seleccionar ${folio}`,
    },
    readiness: {
      askAdmin: "Pide a un administrador",
      viewPlan: "Ver Tu plan",
      viewUsage: "Ver consumo",
      goBillingSettings: "Ir a Datos para facturar",
      loadCertificate: "Cargar sello vigente",
      replaceCertificate: "Reemplazar sello",
      stampsRemaining: (remaining: number, included: number) =>
        `Te quedan ${remaining} de ${included} timbres este mes`,
      stampsRemainingBody:
        "Si se agotan, sigues timbrando y el excedente se suma al estimado del mes.",
      /** W18 — bolsa del mes en 0 (excedente). */
      stampsExhaustedTitle: (included: number) =>
        `Usaste los ${included} timbres de la bolsa de este mes`,
      /** W18 — FA11 «Modo de prueba → avisa». */
      testModeTitle: "Estás timbrando en modo de prueba",
      testModeBody:
        "Lo que timbres no tiene validez ante el SAT. Lo cambia Boeltech.",
      cannotStampTitle: "No puedes timbrar",
      cannotStampBody:
        "Resuelve el aviso en Datos para facturar. Tus borradores se conservan.",
      certificateExpiringTitle: (days: number) =>
        days > 0
          ? `Tu sello digital vence en ${days} días`
          : "Tu sello digital está por vencer",
      certificateExpiringBody:
        "Tramita la renovación ante el SAT con tiempo: cuando vence dejas de poder facturar.",
      /** 5b — CSD sin vigencia conocida: avisa, no bloquea. */
      certificateUnverifiedTitle: "Tu sello digital está sin verificar",
      certificateUnverifiedBody:
        "No pudimos leer su vigencia. Puedes timbrar; vuelve a cargar el .cer y .key en Datos para facturar para confirmarla.",
      reviewCertificate: "Revisar sello",
      certificateExpiredTitle: "No puedes timbrar: tu sello digital venció",
      certificateExpiredBody:
        "Carga un sello vigente en Datos para facturar. No puedes timbrar facturas ni comprobantes de pago. Tus borradores se conservan.",
      certificateMissingTitle: "No puedes timbrar: falta el sello digital",
      certificateMissingBody:
        "Carga el CSD (.cer y .key) en Datos para facturar.",
      identityPendingTitle: "No puedes timbrar: falta la identidad fiscal",
      identityPendingBody:
        "Completa RFC, razón social, régimen y CP en General.",
      numberingPendingTitle: "No puedes timbrar: falta la numeración",
      numberingPendingBody:
        "Define la serie y el folio en Datos para facturar.",
      finkokBlockedTitle:
        "No puedes timbrar: el RFC no está listo ante el timbrador",
      finkokBlockedBody:
        "Revisa el registro en Datos para facturar o pide a un administrador.",
      pacFailTitle: "No puedes timbrar: sin conexión con el timbrador",
      pacFailBody:
        "Comprueba la conexión en Datos para facturar. Si persiste, avisa a soporte.",
      stampsBlockedTitle: "No puedes timbrar: tu periodo de prueba terminó",
      stampsBlockedBody:
        "Usaste los timbres de la prueba o venció su fecha. Activa tu plan para seguir facturando.",
      /** HS-47: la causa exacta, con el código del API. */
      planBlocked: {
        STAMP_QUOTA_EXCEEDED: {
          title: "Se acabaron los timbres de tu prueba",
          body: "Activa tu plan para seguir facturando. Tus borradores se conservan.",
        },
        TRIAL_ENDED: {
          title: "Tu prueba llegó a su fecha de fin",
          body: "Activa tu plan para seguir facturando. Tus borradores se conservan.",
        },
        SUBSCRIPTION_INACTIVE: {
          title: "No puedes timbrar: tu empresa no tiene un plan activo",
          body: "Para volver a timbrar hay que activar el plan. Tus borradores se conservan.",
        },
      },
    },
    fromTripCta: {
      label: "Facturar desde viaje",
      tooltip:
        "Abre el listado de viajes para generar una factura desde un viaje con facturación disponible",
      emptyDescription:
        "Aún no hay facturas. Factura desde un viaje elegible en Viajes o abre Por facturar cuando tengas candidatos.",
    },
    newInvoiceCta: {
      label: "Nueva factura",
      tooltip: "Selecciona un viaje facturable para generar una nueva factura",
      emptyDescription:
        "Aún no hay facturas. Elige un viaje elegible con Nueva factura o abre Por facturar cuando tengas candidatos.",
    },
    workbench: {
      bucketsAriaLabel: "Tareas de facturas",
      /** X25 — trigger ListingFilterPanel (paridad Vehículos / DS P3). */
      showFilters: "Filtros",
      bucketLabels: {
        requires_attention: "Requieren atención",
        drafts: "Borradores",
        unsent: "Sin enviar",
        vigentes: "Vigentes",
        cancellation_pending: "En cancelación",
        cancelled: "Canceladas",
      },
      bucketDescriptions: {
        requires_attention:
          "no se timbró · sin respuesta · original sin cancelar",
        drafts: "Pendientes de timbrar",
        unsent: "Timbradas sin correo al cliente",
        vigentes: "Facturas vigentes",
        cancellation_pending: "esperan al receptor",
        cancelled: "historial",
      },
      /** Microcopy viva de meta (P1.3) — solo con señales reales del listado. */
      bucketMeta: {
        attentionParts: {
          stampFailed: "no se timbró",
          stamping: "sin respuesta",
          substitutionCancel: "original sin cancelar",
          pue: "PUE por cobrar",
          fiscalAttention: "atención fiscal",
        },
        unsentFailed: (failed: number) =>
          failed === 1 ? "1 envío falló" : `${failed} envíos fallaron`,
        unsentPending: (pending: number) =>
          pending === 1 ? "1 sin enviar" : `${pending} sin enviar`,
        /** W17 — Vigentes / Canceladas cuentan solo el mes del filtro. */
        inMonth: (month: string) => `en ${month}`,
      },
      relatedConfig: {
        label: "Por facturar",
        description: "Cola de candidatos fiscales sin factura emitida.",
      },
      goDispatch: "Envíos",
      goInvoiceableEmpty: "Ir a Por facturar",
      goInvoiceableWithCount: (n: number) => `Por facturar · ${n}`,
    },
  },
  invoiceable: {
    title: "Por facturar",
    description:
      "Viajes completados con facturas por emitir, agrupados por cliente. Cada fila es una factura: flete, porción o servicios adicionales.",
    /** Contador: mismo tono que el resto de roles (RL4 — cola fiscal en Facturas). */
    descriptionAccountant:
      "Esta cola es la primera factura del viaje: el aviso «Pendiente de facturar» de operación. Puedes facturar desde Programado cuando el viaje es elegible; no hace falta esperar a Completado. Si te pidieron revisar una factura ya emitida, ábrela en Facturas › Requieren atención.",
    searchPlaceholder: "Cliente o RFC",
    searchAriaLabel: "Buscar por cliente o RFC",
    entityLabelPlural: "facturas por emitir",
    invoiceAction: "Facturar",
    invoicePortionAction: "Facturar porción",
    askOperations: "Pide a operación",
    goToTripInvoicing: "Ir a facturación del viaje",
    noClient: "Sin cliente",
    groupMeta: (invoiceCount: number) =>
      invoiceCount === 1
        ? "1 factura por emitir"
        : `${invoiceCount} facturas por emitir`,
    table: {
      trip: "Viaje",
      client: "Cliente",
      route: "Ruta",
      departure: "Salida programada",
      baseRate: "Importe",
      invoiceType: "Tipo de factura",
      empty: "No hay viajes por facturar.",
      falseTripChip: "Viaje en falso",
      splitShareChip: "Flete prorrateado",
      splitLegsProgress: (invoiced: number, total: number) =>
        `${invoiced} de ${total} porciones facturadas`,
    },
    empty: {
      title: "Nada por facturar",
      description:
        "No hay candidatos pendientes. Si aún no tienes viajes, reserva uno en Viajes; si ya hay, completa ruta y datos SAT y volverán a aparecer aquí.",
      withFilters:
        "No hay resultados con la búsqueda actual. Prueba otro folio o cliente.",
      clearFilters: "Limpiar búsqueda",
      /** @deprecated RL4 — vacío contador = empty estándar; se retira en R2. */
      accountantTitle: "Nada por facturar",
      /** @deprecated RL4 — vacío contador = empty estándar; se retira en R2. */
      accountantDescription:
        "No hay candidatos pendientes. Si operación avisó una revisión de factura ya emitida, ábrela en Facturas › Requieren atención.",
      accountantRequiresAttentionCta: "Ir a Requieren atención",
      /** @deprecated RL4 — preferir accountantRequiresAttentionCta. */
      accountantFiscalAttentionCta: "Ir a Requieren atención",
    },
    loadError: "Error al cargar viajes por facturar",
    workbench: {
      bucketsAriaLabel: "Etapas de la cola de facturación",
      buckets: {
        ready: "Listas para facturar",
        proration_pending: "Prorrateo pendiente",
        blocked: "Faltan datos",
      },
      /** «Listas para facturar» no lleva texto fijo: su meta es el importe (P1-8). */
      bucketDescriptions: {
        proration_pending:
          "Porciones de prorrateo listas para facturar en el viaje",
        blocked: "domicilio, RFC o cargas",
        /** Contador: escala a operación, no «completa ruta» (D7). */
        blockedAccountant:
          "Pide a operación completar ruta, cargas o datos SAT. Tú no los completas desde aquí.",
      },
      emptyByBucket: {
        ready: {
          title: "Nada listo para facturar",
          description:
            "Nada listo por ahora: no es un error. Si aún no tienes viajes, reserva uno en Viajes; si ya hay, completa ruta y datos SAT para que aparezcan aquí.",
        },
        proration_pending: {
          title: "Sin prorrateos pendientes",
          description:
            "No hay viajes con flete prorrateado esperando porciones por facturar.",
        },
        blocked: {
          title: "Sin bloqueados",
          description:
            "No hay viajes bloqueados en la cola actual.",
        },
      },
      degradedMessage:
        "No se pudo cargar la cola de facturación. Consulta el registro de facturas mientras tanto.",
      degradedLinkLabel: "Ir a facturas",
      relatedConfig: {
        label: "Ver registro de facturas",
        description:
          "Historial completo de facturas emitidas y canceladas.",
        descriptionAccountant:
          "Después de timbrar: envía el XML/PDF y cobra. El historial de facturas emitidas está aquí.",
      },
    },
  },
  profitability: {
    /** Base de fecha de la vista (D6 / DOM C1). Va en el pie de la tabla. */
    dateBasis: "Viajes por fecha de salida programada",
    refreshedAt: (dateTime: string) => `Cifras actualizadas: ${dateTime}`,
    scope: {
      label: "Alcance",
      operational: "Operativo",
      with_in_progress: "Con viajes En Ruta",
      pipeline: "Estimado (viajes por iniciar)",
      cancelled: "Cancelados",
      all: "Todos",
    },
    context: {
      projectedHint: "Ingreso estimado de viajes en Reserva y Programados.",
      cancellationLossHint:
        "Gastos aprobados de viajes cancelados (no incluye facturas canceladas).",
    },
    buckets: {
      realized: "Realizado",
      in_progress: "En Ruta",
      pipeline: "Estimado",
      cancellation_loss: "Cancelación",
    },
    metrics: {
      ariaLabel: "Totales del periodo",
      totalRevenue: "Ingreso",
      projectedRevenue: "Ingreso estimado",
      cancellationLoss: "Pérdida por cancelación",
      tripCount: "Viajes",
      /** Legacy (flag off / sin operational_*). */
      totalActual: "Gasto de viaje",
      totalActualHint: "Gastos de viaje aprobados",
      blendedMargin: "Margen",
      /** ADR-0108 — base operativa. */
      operationalCost: "Costo operativo",
      operationalCostHint:
        "Gasto de viaje aprobado + comisión de liquidación autorizada",
      operationalMargin: "Margen operativo",
      unrealizedCostHint: (amount: string) =>
        `Incluye ${amount} de viajes sin completar, que no se restan del margen.`,
      missingCommissionHint:
        "Algunos viajes aún no tienen comisión liquidada; el margen puede bajar al autorizar la liquidación.",
      shareOfRevenue: (pct: string) => `${pct} del ingreso`,
    },
    missingCommissionChip: "Sin comisión liquidada aún",
    lossFilter: {
      label: "Con pérdida",
      labelWithCount: (loss: number, total: number) =>
        `Con pérdida · ${loss.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")}`,
      activeHint:
        "Al abrir una fila ves solo sus viajes con pérdida. Los totales no cambian.",
    },
    filters: {
      dimensionLabel: "Agrupar por",
      dimensions: {
        client: "Cliente",
        route: "Ruta",
        vehicle: "Unidad",
        driver: "Operador",
      },
    },
    table: {
      trip: "Viaje",
      client: "Cliente",
      revenue: "Ingreso",
      actualTotal: "Gasto de viaje",
      operationalCost: "Costo operativo",
      margin: "Margen",
      operationalMargin: "Margen operativo",
      marginPct: "Margen %",
      projected: "Estimado",
      bucket: "Etapa",
      status: "Estado",
      noClient: "Sin cliente",
      revenueSourceInvoice: "Facturado (subtotal)",
      revenueSourceBaseRate: "Tarifa base",
      cancelledInvoiceRevenue: (amount: string) =>
        `Factura cancelada: ${amount}`,
    },
    aggregateTable: {
      title: "¿Quién te deja margen?",
      description:
        "Totales por cliente, ruta, unidad u operador, de mayor a menor margen operativo. Abre una fila para ver sus viajes; el código de viaje abre su detalle.",
      trips: "Viajes",
      revenue: "Ingreso",
      actualTotal: "Gasto de viaje",
      operationalCost: "Costo operativo",
      margin: "Margen",
      operationalMargin: "Margen operativo",
      marginPct: "Margen %",
    },
    /** Agrupación por unidad con costo por km (ADR-0116). */
    vehicleTable: {
      title: "¿Qué unidad te deja margen?",
      costNote:
        "Costo operativo por km: Gasto de viaje aprobado + comisión autorizada. No incluye sueldo fijo, seguro, crédito ni taller.",
      basisNote:
        "Las cifras por km usan solo viajes completados con km y gasto aprobado; el margen los incluye todos.",
      columns: {
        unit: "Unidad",
        trips: "Viajes",
        km: "Km",
        revenuePerKm: "Ingreso por km",
        costPerKm: "Costo operativo por km",
        margin: "Margen operativo",
        marginPct: "Margen %",
      },
      total: "Total de la flota",
      expandRow: (unit: string) => `Ver el costo de ${unit}`,
      collapseRow: (unit: string) => `Ocultar el costo de ${unit}`,
      coverage: (counted: number, total: number) =>
        `${counted.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} ${total === 1 ? "viaje" : "viajes"}`,
      estimated: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "estimado" : "estimados"}`,
      toReview: (count: number) => `${count.toLocaleString("es-MX")} por revisar`,
      lowCoverage: "Cobertura baja",
      lowCoverageLast: "Las unidades con cobertura baja van al final",
      noCompletedTrips: "Sin viajes completados",
      provisional: "Provisional",
      provisionalNote: (withoutCommission: number, pendingExpenses: number) => {
        const trips = (count: number) =>
          `${count.toLocaleString("es-MX")} ${count === 1 ? "viaje" : "viajes"}`;
        const causes =
          withoutCommission > 0 && pendingExpenses > 0
            ? `${trips(withoutCommission)} sin comisión liquidada y ${trips(pendingExpenses)} con gastos por aprobar`
            : withoutCommission > 0
              ? `${trips(withoutCommission)} sin comisión liquidada`
              : `${trips(pendingExpenses)} con gastos por aprobar`;
        return `${causes}. El costo puede subir.`;
      },
    },
    /** Agrupación por ruta con costo por viaje (ADR-0116). */
    routeTable: {
      title: "¿Qué ruta te deja margen?",
      costNote:
        "Costo operativo por viaje: Gasto de viaje aprobado + comisión autorizada. No incluye sueldo fijo, seguro, crédito ni taller.",
      columns: {
        route: "Ruta",
        trips: "Viajes",
        revenuePerTrip: "Ingreso por viaje",
        costPerTrip: "Costo operativo por viaje",
        marginPerTrip: "Margen por viaje",
        margin: "Margen operativo",
        marginPct: "Margen %",
      },
      onlyFrequent: (minTrips: number) =>
        `Solo frecuentes (${minTrips} o más viajes)`,
      frequentTotal: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "ruta frecuente" : "rutas frecuentes"}`,
      hiddenRoutes: (
        routes: number,
        minTrips: number,
        trips: number,
        margin: string,
      ) =>
        `${routes.toLocaleString("es-MX")} ${routes === 1 ? "ruta" : "rutas"} con menos de ${minTrips} viajes ${routes === 1 ? "queda" : "quedan"} fuera: ${trips.toLocaleString("es-MX")} ${trips === 1 ? "viaje" : "viajes"}, ${margin} de margen.`,
      /** Si quedan fuera viajes locales o sin identificar, no siempre son «menos de 3». */
      hiddenGroups: (groups: number, trips: number, margin: string) =>
        `${groups === 1 ? "Queda fuera 1 grupo" : `Quedan fuera ${groups.toLocaleString("es-MX")} grupos`} (rutas con pocos viajes, viajes locales o sin ruta identificada): ${trips.toLocaleString("es-MX")} ${trips === 1 ? "viaje" : "viajes"}, ${margin} de margen.`,
      showAll: "Ver todas las rutas",
      empty: {
        titleThisMonth: (minTrips: number) =>
          `Ninguna ruta llega a ${minTrips} viajes este mes`,
        title: (minTrips: number) =>
          `Ninguna ruta llega a ${minTrips} viajes en el periodo`,
        found: (trips: number, routes: number) =>
          `Hay ${trips.toLocaleString("es-MX")} ${trips === 1 ? "viaje" : "viajes"} en ${routes.toLocaleString("es-MX")} ${routes === 1 ? "ruta" : "rutas"}.`,
        exits: "Amplía el periodo o ve todas las rutas.",
        exitWidest: "Ve todas las rutas.",
      },
    },
    /** Agrupación por cliente y operador con base operativa. */
    groupTable: {
      titles: {
        client: "¿Qué cliente te deja margen?",
        driver: "¿Qué operador te deja margen?",
        route: "¿Qué ruta te deja margen?",
        vehicle: "¿Qué unidad te deja margen?",
      },
      costNote:
        "Costo operativo: Gasto de viaje aprobado + comisión autorizada. No incluye sueldo fijo, seguro, crédito ni taller.",
      total: "Total",
    },
    groupCount: {
      client: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "cliente" : "clientes"}`,
      driver: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "operador" : "operadores"}`,
      route: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "ruta" : "rutas"}`,
      vehicle: (count: number) =>
        `${count.toLocaleString("es-MX")} ${count === 1 ? "unidad" : "unidades"}`,
    },
    /** Fila abierta de Margen. */
    groupPanel: {
      revenue: "Ingreso",
      cost: "Costo operativo",
      margin: "Margen operativo",
      revenuePerTrip: "Ingreso por viaje",
      costPerTrip: "Costo operativo por viaje",
      marginPerTrip: "Margen por viaje",
      perKm: (amount: string) => `${amount} por km`,
      averageOf: (count: number) =>
        `promedio de ${count.toLocaleString("es-MX")} ${count === 1 ? "viaje" : "viajes"}`,
      breakdown: {
        title: "En qué se va el costo",
        concept: "Concepto",
        perKm: "Por km",
        perTrip: "Por viaje",
        total: "Total",
        share: "% del costo",
        shareOfCost: (pct: string) => `${pct} del costo`,
        note: "Si registras un seguro o un taller como gasto de un viaje, sí cuenta aquí.",
        categories: {
          fuel: "Combustible",
          tolls: "Casetas",
          commission: "Comisión a operador",
          other: "Otros gastos de viaje",
        },
      },
      typical: {
        title: "Cuánto cuesta normalmente",
        typicalCost: "Costo típico",
        needsTrips: "Se necesitan 3 viajes con gasto aprobado",
        mixedRoutes: "Junta rutas distintas: no tiene un costo típico",
        mostExpensive: "Más caro",
        cheapest: "Más barato",
        costPerKm: "Costo operativo por km",
        avgKm: "Km promedio",
      },
      exclusions: {
        summaryKm: (counted: number, total: number) =>
          `${excludedTripsLead(counted, total, "por km")} ${excludedTripsTail(counted, total)}`,
        summaryTrip: (counted: number, total: number) =>
          `${excludedTripsLead(counted, total, "en el costo por viaje")} ${excludedTripsTail(counted, total)}`,
        countedKm: "Cuentan por km",
        countedTrip: "Cuentan por viaje",
        totalUnit: "Total de la unidad",
        totalRoute: "Total de la ruta",
        trips: "Viajes",
        km: "Km",
        more: (count: number) => `y ${count.toLocaleString("es-MX")} más`,
      },
      trips: {
        title: (group: string) => `Viajes de ${group}`,
        titleRoute: "Viajes de esta ruta",
        titleLoss: (group: string, loss: number, total: number) =>
          `Viajes con pérdida de ${group} · ${loss.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")}`,
        thisRoute: "esta ruta",
        route: "Ruta",
        unit: "Unidad",
        km: "Km",
        kmValue: (km: string) => `${km} km`,
        estimated: "estimado",
        toReview: "por revisar",
        falseTrip: "Viaje en falso",
        stops: (count: number) =>
          `${count.toLocaleString("es-MX")} ${count === 1 ? "parada intermedia" : "paradas intermedias"}`,
        revenueLine: (amount: string) => `Ingreso ${amount}`,
        costLine: (amount: string) => `Costo operativo ${amount}`,
        estimatedNote:
          "Estimado: el km coincide con la ruta planeada. Puede no ser lectura del tablero.",
        toReviewNote:
          "Por revisar: el km difiere más de 25 % de la ruta planeada.",
        falseTripNote: "Viajes en falso: no cuentan en el costo por viaje.",
      },
    },
    exclusionReasons: {
      vehicle_changed: "Cambio de unidad",
      missing_reading: "Falta una lectura de km",
      zero_km: "Km en 0",
      over_limit: "Más de 10,000 km en un viaje",
      no_approved_expense: "Sin gasto aprobado",
      false_trip: "Viaje en falso",
    },
    masterDetail: {
      expandRow: (group: string) => `Ver viajes de ${group}`,
      collapseRow: (group: string) => `Ocultar viajes de ${group}`,
      detailEmpty: "Sin viajes en este grupo para los filtros actuales.",
      detailEmptyLoss: "Este grupo no tiene viajes con pérdida en el periodo.",
      detailError: "No se pudieron cargar los viajes de este grupo.",
      truncated: (shown: number, total: number) =>
        `Mostramos ${shown.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} viajes, los de mayor margen %.`,
      /** Alcances sin margen (Estimado, Cancelados). */
      truncatedRecent: (shown: number, total: number) =>
        `Mostramos ${shown.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} viajes, los de salida más reciente.`,
      truncatedLoss: (shown: number, total: number) =>
        `Mostramos ${shown.toLocaleString("es-MX")} de ${total.toLocaleString("es-MX")} viajes, los de mayor pérdida %.`,
      viewTrip: (tripCode: string) => `Ver detalle del viaje ${tripCode}`,
    },
    empty: {
      periodTitle: (from: string, to: string) =>
        `Sin viajes completados entre ${from} y ${to}`,
      periodDescription:
        "Prueba con un periodo más amplio o revisa el mes a mes.",
      absoluteTitle: "Sin viajes completados en los últimos 12 meses",
      absoluteDescription:
        "Cuando completes viajes, aquí verás qué clientes, rutas, unidades y operadores te dejan margen.",
      currentMonthTitle: "Sin viajes completados con salida este mes",
      currentMonthDescription:
        "Al inicio del mes es normal: los viajes cuentan cuando se completan. Revisa el mes anterior o amplía el periodo.",
      viewPreviousMonth: "Ver mes anterior",
      pipelineTitle: "Sin viajes por iniciar en el periodo",
      pipelineDescription:
        "No hay viajes en Reserva ni Programados con salida en este periodo.",
      cancelledTitle: "Sin viajes cancelados en el periodo",
      cancelledDescription: "No hay viajes cancelados con salida en este periodo.",
      allTitle: "Sin viajes en el periodo",
      allDescription: "No hay viajes con salida en este periodo.",
      widenPeriod: "Ampliar a 12 meses",
      viewPerformance: "Ver mes a mes",
    },
    error: {
      title: "No se pudieron cargar las cifras",
      description: "Revisa tu conexión e intenta de nuevo.",
      retry: "Reintentar",
    },
    statuses: {
      high: "Alta",
      medium: "Media",
      low: "Baja",
      breakeven: "Equilibrio",
      loss: "Pérdida",
    },
    exportMenu: {
      trigger: "Exportar CSV",
      grouped: (groupLabel: string) =>
        `Tabla por ${groupLabel.toLowerCase()} del periodo`,
      trips: (limit: number) => `Muestra de viajes (máx. ${limit})`,
    },
  },
  /** Periodo único del hub Análisis (franja fija; gobierna las tres vistas). */
  analysisPeriod: {
    label: "Periodo",
    options: {
      this_month: "Este mes",
      last_3: "Últimos 3 meses",
      last_6: "Últimos 6 meses",
      last_12: "Últimos 12 meses",
      custom: "Personalizado",
    },
    customHeading: "Rango de fechas",
    customPlaceholder: "Elegir fechas",
    /** «Octubre 2026 · mes en curso · datos al 26 oct». */
    caption: (rangeLabel: string, detail?: string, asOf?: string) =>
      [rangeLabel, detail, asOf ? `datos al ${asOf}` : undefined]
        .filter(Boolean)
        .join(" · "),
    /**
     * Caption sticky always-on del hub Análisis (PD5 / F4):
     * periodo + leyenda de bases (misma que Pulse).
     */
    stickyLine: (periodCaption: string) =>
      `${periodCaption} · ${financeCopy.pulse.basisLine}`,
    stickyAriaLabel: "Alcance del análisis",
    completedMonths: (months: number) =>
      `${months} ${months === 1 ? "mes completo" : "meses completos"}`,
    currentMonth: "mes en curso",
    daysSuffix: "(días)",
    since: (from: string) => `desde ${from}`,
    until: (to: string) => `hasta ${to}`,
    viewPreviousMonth: "Ver mes anterior",
  },
  expenses: {
    alert: {
      summary:
        "Solo gasto de viaje aprobado. La comisión de liquidación está en el Resultado operativo, Margen y Tendencia.",
      includesShow: "¿Qué incluye esta vista?",
      includesHide: "Ocultar detalle",
      body: "Se incluyen conceptos de gasto del viaje ya aprobados. Los pendientes aparecen cuando un gerente o administrador los aprueba en el detalle del viaje. No incluye comisión de liquidación, sueldo ni anticipos.",
      bodyRoutePrefix: "Registra conceptos en",
      bodyRouteLink: "Viajes → detalle → Costos",
      bodyRouteSuffix:
        ". La tarifa base y los costos presupuestados no alimentan este análisis.",
      goToTrips: "Ir a Viajes",
      goToProfitability: "Ver margen",
    },
    error: {
      title: "No se pudieron cargar los gastos",
      description: "Revisa tu conexión e intenta de nuevo.",
      retry: "Reintentar",
    },
    /** Base de fecha de la vista (D6 / DOM C2). */
    dateBasis: "Gastos por fecha del gasto (no por salida del viaje).",
    metrics: {
      totalExpense: "Gasto de viaje",
      totalExpenseHint: "Gastos de viaje aprobados en el periodo",
      topConcentration: {
        title: "Mayor concentración",
        empty: "Sin agrupación con gasto",
        subtitle: (dimensionLabel: string) => `Por ${dimensionLabel}`,
      },
    },
    filters: {
      granularity: "Resolución del gráfico",
      granularityValues: {
        day: "Día",
        week: "Semana",
        month: "Mes",
      },
      chipGranularity: (value: string) =>
        `Resolución: ${financeCopy.expenses.filters.granularityValues[value as keyof typeof financeCopy.expenses.filters.granularityValues] ?? value}`,
      chipDimension: (value: string) =>
        `Agrupar por: ${financeCopy.expenses.filters.dimensionValues[value as keyof typeof financeCopy.expenses.filters.dimensionValues] ?? value}`,
      chipVehicle: (unit: string) => `Unidad: ${unit}`,
      /** Mientras carga el nombre, o si la unidad no tiene gasto. */
      chipVehicleUnknown: "Unidad seleccionada",
      dimension: "Agrupar por",
      dimensionValues: {
        vehicle: "Unidad",
        driver: "Operador",
        client: "Cliente",
        route: "Ruta",
      },
      exportFileSlug: {
        vehicle: "unidad",
        driver: "operador",
        client: "cliente",
        route: "ruta",
      },
    },
    table: {
      title: "¿Dónde se concentra el gasto de viaje?",
      description:
        "Totales y promedio por viaje según la agrupación (solo gastos de viaje aprobados).",
      total: "Total",
      totalFleet: "Total de la flota",
      category: "Concepto",
      amount: "Monto",
      dimensionTripCount: "Viajes",
      totalExpense: "Gasto por fecha del gasto",
      avgExpensePerTrip: "Promedio por viaje",
      viewVehicle: (label: string) => `Ver detalle de la unidad ${label}`,
      viewDriver: (label: string) => `Ver detalle del operador ${label}`,
      viewClient: (label: string) => `Ver detalle del cliente ${label}`,
      dimensionColumn: {
        vehicle: "Unidad",
        driver: "Operador",
        client: "Cliente",
        route: "Ruta",
      },
    },
    empty: {
      title: "Sin gasto de viaje en el periodo",
      description:
        "No hay gastos de viaje aprobados para los filtros actuales. Amplía el periodo o revisa la vista Tendencia.",
      widenPeriod: "Ampliar a 12 meses",
      viewPreviousMonth: "Ver mes anterior",
      viewPerformance: "Ver tendencia",
    },
    charts: {
      empty: {
        title: "Sin datos para graficar",
      },
      timeSeries: {
        title: "Cómo cambian los conceptos",
        description: "Evolución del gasto de viaje aprobado en el tiempo",
        ariaLabel:
          "Gráfico de barras apiladas: gastos por concepto en el tiempo",
        footer: (periodCount: number, categoryCount: number) => {
          const periods =
            periodCount === 1 ? "1 periodo" : `${periodCount} periodos`;
          const concepts =
            categoryCount === 1 ? "1 concepto" : `${categoryCount} conceptos`;
          return `${periods} · ${concepts}`;
        },
      },
      /** Composición del periodo completo (ranking; no «último bucket»). */
      composition: {
        title: "¿En qué conceptos se fue?",
        description:
          "Distribución del gasto de viaje aprobado en el periodo seleccionado",
        ariaLabel: "Ranking de gasto de viaje por concepto en el periodo",
        emptyDescription:
          "No hay gasto de viaje aprobado en el periodo.",
      },
    },
    exportCsv: "Exportar listado (CSV)",
  },
  /** Suma vertical ATF del hub Análisis (pedido 2026-10-26; glosario ADR-0108). */
  operatingResult: {
    title: "Resultado operativo",
    /** «Resultado operativo · octubre 2026 (en curso)». */
    titleWithPeriod: (periodLabel: string) => `Resultado operativo · ${periodLabel}`,
    inProgressSuffix: "(en curso)",
    description:
      "Viajes completados con salida programada en el periodo; personal por inicio de su periodo de liquidación.",
    ariaLabel: "Resultado operativo del periodo",
    rows: {
      revenue: "Ingreso",
      tripExpenses: "Gasto de viaje",
      tripCommission: "Comisión a operador",
      operationalCostGroup: "Conforman el costo operativo",
      operationalMargin: "Margen operativo",
      personnelCost: "Costo de personal",
      afterPersonnel: "Después de personal",
    },
    hints: {
      revenue:
        "Subtotal facturado o tarifa del viaje (sin IVA), por mes de salida.",
      tripExpenses:
        "Gastos del viaje Aprobados, por mes de salida del viaje; no incluye comisión ni sueldo.",
      tripCommission: "Comisión en liquidación autorizada; no es el SPEI.",
      operationalCostGroup: "Gasto de viaje + comisión autorizada.",
      operationalMargin: "Ingreso menos costo operativo. No resta personal.",
      personnelCost:
        "Sueldo, bonos y ajustes sin viaje, en el mes en que inicia su periodo de liquidación; no se reparte a viajes.",
      afterPersonnel: "Margen operativo menos costo de personal del periodo.",
    },
    hintAriaLabel: (row: string) => `Qué incluye: ${row}`,
    /** Alerta en línea junto al título (D4): el Resultado suma meses enteros. */
    partialMonthsAlert: (monthsLabel: string, months: number, periodLabel: string) =>
      `Suma meses completos: ${monthsLabel} ${months === 1 ? "entero" : "enteros"}, aunque el periodo es ${periodLabel}.`,
    truncatedNote: (months: number) =>
      `Se suman solo los últimos ${months} meses (incluido el mes en curso).`,
    /** DOM C3: provisional con dirección (el margen suele bajar). */
    provisionalNote: (asOf?: string) =>
      `${asOf ? `Provisional · datos al ${asOf}` : "Provisional"}: hay meses en curso, viajes sin terminar o gastos sin aprobar. El margen suele bajar cuando se completan viajes y se aprueban gastos.`,
    error: {
      title: "No se pudo cargar el resultado operativo",
      description: "Revisa tu conexión e intenta de nuevo.",
      retry: "Reintentar",
    },
  },
  performance: {
    controls: {
      monthsAriaLabel: "Meses de la gráfica",
      monthsOption: (months: number) => `Últimos ${months} meses completos`,
      compareLabel: "Comparar con año anterior",
      /** D5 / DOM C4: la ventana de Tendencia no sigue al periodo del hub. */
      windowNote: (completedRange: string, currentMonth: string) =>
        `Ventana de la gráfica: ${completedRange} + ${currentMonth} en curso. No cambia con el periodo de arriba.`,
    },
    scopeNote:
      "Solo viajes completados, contados en el mes de su salida programada.",
    /** Colapsable Tendencia: máx. 4 unidades de lectura (lista PRD). */
    scopeNoteDetail: [
      "Ingreso: lo facturado o, si aún no hay factura, la tarifa del viaje.",
      "Costo operativo: gasto de viaje aprobado más comisión de liquidación autorizada, en ese mismo mes.",
      "El costo de personal del periodo se muestra aparte; no se resta del costo de los viajes.",
      "En la vista Gasto de viaje, cada gasto se cuenta en la fecha en que se hizo (no en el mes de salida del viaje).",
    ],
    scopeIncludesShow: "¿Qué incluye?",
    scopeIncludesHide: "Ocultar",
    /** Glosario corto; no se renderiza suelto bajo KPIs (D2). Sigue en Tendencia («¿Qué incluye?»). */
    operationalCostLegend:
      "Costo operativo = gasto de viaje aprobado + comisión de liquidación autorizada.",
    noPreviousData: (rangeLabel: string) =>
      `Aún no hay datos de ${rangeLabel} para comparar.`,
    rangeLabel: (from: string, to: string) =>
      from === to ? from : `${from} a ${to}`,
    periodNote: {
      completed: (rangeLabel: string, months: number) =>
        `Totales de ${rangeLabel} · ${months} ${months === 1 ? "mes completo" : "meses completos"}.`,
      inProgress: (month: string) =>
        ` ${month} va en curso y se suma al terminar el mes.`,
      inProgressOnly: (month: string) =>
        `${month} (en curso) · aún no hay meses completos para sumar ni comparar.`,
    },
    operationalNote:
      "Cifras de la operación para decidir tarifas y flota. No son P&L contable, caja ni declaraciones.",
    kpis: {
      ariaLabel: "Totales del rango",
      revenue: "Ingreso",
      cost: "Costo operativo",
      /** Legacy cuando la base no es operativa. */
      costLegacy: "Gasto de viaje",
      margin: "Margen operativo",
      marginLegacy: "Margen",
      personnelCost: "Costo de personal",
      personnelCostHint:
        "Sueldo, bonos y ajustes de liquidación sin viaje; no entra al costo operativo",
      shareOfRevenue: (pct: string) => `${pct} del ingreso`,
      tripCount: (count: number) =>
        `${count.toLocaleString("es-MX")} viaje${count === 1 ? "" : "s"} completado${count === 1 ? "" : "s"}`,
      versusPrevious: (amount: string) => `vs ${amount} año anterior`,
      previousMarginPct: (pct: string) => `Margen del año anterior: ${pct}`,
      provisionalNote:
        "Hay meses provisionales en el total: el margen puede bajar cuando terminen viajes o se aprueben gastos.",
    },
    provisional: {
      chip: "Provisional",
      hint: "Puede bajar",
      chipTooltip: (month: string) =>
        `${month} todavía puede cambiar: hay viajes sin terminar o gastos sin aprobar.`,
      countsLine: (incompleteTripCount: number, tripsWithPendingExpenses: number) => {
        const parts: string[] = [];
        if (incompleteTripCount > 0) {
          parts.push(
            `${incompleteTripCount.toLocaleString("es-MX")} viaje${
              incompleteTripCount === 1 ? "" : "s"
            } sin terminar`,
          );
        }
        if (tripsWithPendingExpenses > 0) {
          parts.push(
            `${tripsWithPendingExpenses.toLocaleString("es-MX")} con gastos sin aprobar`,
          );
        }
        return parts.join(" · ");
      },
      chartFooter:
        "Hay meses cerrados aún provisionales: el margen de esos meses puede bajar.",
      ariaLabel: "Mes provisional: todavía puede cambiar",
    },
    variation: {
      new: "Nuevo",
      none: "—",
      upAria: "subió",
      downAria: "bajó",
      flatAria: "sin cambio",
    },
    chart: {
      title: "Ingreso, costo operativo y margen mes a mes",
      description:
        "Ingreso y costo operativo de cada mes; abajo, el margen operativo como % del ingreso.",
      descriptionCompare:
        "Barras sólidas: este periodo. Barras claras: el mismo mes del año anterior.",
      ariaLabel:
        "Gráficas mensuales: barras de ingreso y costo operativo, y línea de margen operativo como porcentaje del ingreso",
      amountsLegendAriaLabel: "Leyenda de ingreso y costo operativo",
      marginHeading: "Margen operativo % por mes",
      marginLegendAriaLabel: "Leyenda de margen operativo %",
      inProgressSuffix: "(en curso)",
      inProgressNote: (month: string) =>
        `${month} sigue en curso: sus cifras pueden subir mientras se completan viajes y se aprueban gastos. No se suma a los totales ni se compara con el año anterior hasta que termine.`,
      legend: {
        revenue: "Ingreso",
        cost: "Costo operativo",
        marginPct: "Margen operativo %",
        previousSuffix: "año anterior",
      },
    },
    tooltip: {
      metric: "Concepto",
      delta: "Diferencia",
      revenue: "Ingreso",
      cost: "Costo operativo",
      margin: "Margen operativo",
      marginPct: "Margen operativo %",
      personnelCost: "Costo de personal",
      inProgressNote: (previousMonth: string) =>
        `Se compara con ${previousMonth} cuando termine el mes.`,
      provisionalNote: (month: string) =>
        `${month} todavía puede cambiar: hay viajes sin terminar o gastos sin aprobar.`,
    },
    table: {
      title: "¿Cuánto gané cada mes?",
      description:
        "Montos exactos de cada mes. El último mes va en curso.",
      inProgressComparison: "Se compara cuando termine el mes",
      openMonthAria: (month: string) => `Ver rentabilidad de ${month}`,
      month: "Mes",
      revenue: "Ingreso",
      cost: "Costo operativo",
      margin: "Margen operativo",
      marginPct: "Margen %",
      personnelCost: "Costo de personal",
      trips: "Viajes",
      deltaRevenue: "Ingreso vs año ant.",
      deltaCost: "Costo vs año ant.",
      deltaMargin: "Margen vs año ant.",
    },
    empty: {
      title: "Sin viajes completados en el rango",
      description:
        "Cuando completes viajes, aquí verás ingreso, costo operativo y margen de cada mes.",
      widenPeriod: "Ampliar a 12 meses",
      goToTrips: "Ir a Viajes",
    },
    error: {
      title: "No se pudieron cargar las cifras",
      description: "Revisa tu conexión e intenta de nuevo.",
      retry: "Reintentar",
    },
    exportCsv: "Exportar CSV",
    csv: {
      month: "mes",
      status: "estado",
      statusCompleted: "completo",
      statusInProgress: "en_curso",
      revenue: "ingreso",
      cost: "costo_operativo",
      margin: "margen_operativo",
      marginPct: "margen_pct",
      personnelCost: "costo_personal",
      trips: "viajes",
      provisional: "provisional",
      incompleteTrips: "viajes_sin_terminar",
      tripsWithPendingExpenses: "viajes_con_gastos_pendientes",
      provisionalYes: "si",
      provisionalNo: "no",
      previousSuffix: "_anio_anterior",
      revenueVariationPct: "variacion_ingreso_pct",
      costVariationPct: "variacion_costo_pct",
      marginVariationPct: "variacion_margen_pct",
      newValue: "nuevo",
    },
  },
  exports: exportCopy,
  paymentMethods: {
    ppd: "A crédito",
    pue: "De contado",
  },
  kpis: {
    totalReceivable: {
      title: "Por cobrar",
      description:
        "Cartera a total CFDI (con IVA). Distinto del ingreso operativo (subtotal o tarifa).",
    },
    collectedThisMonth: {
      title: "Cobrado este mes",
      description: "Pagos registrados en el mes actual",
    },
    totalOverdue: {
      title: "Vencido",
      description:
        "Estimación: saldo con más de 30 días desde emisión (proxy; no usa el crédito pactado).",
    },
    expensesThisMonth: {
      title: "Gasto de viaje del mes",
      description:
        "Solo gasto de viaje aprobado (sin comisión). Detalle en Análisis → Gasto de viaje.",
    },
  },
} as const;
