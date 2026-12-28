/**
 * Texto visible de la corrida del día de pago (F6). Vocabulario D17: tarifa, versión,
 * desde / hasta. Sin códigos de aviso visibles (VP-4).
 */
export const payRunCopy = {
  breadcrumbRoot: "Pagos a operadores",
  breadcrumbPagos: "Armar corte",
  home: {
    title: "Pagos",
    description: "Próximos días de pago por ritmo.",
    emptyTitle: "No hay pagos por armar",
    emptyBody: "Cuando un operador tenga tarifa y ritmo de sueldo, su próximo día de pago aparece aquí.",
    error: "No pudimos cargar los días de pago.",
    allPayments: "Todos los pagos",
    open: "Abrir",
  },
  summary: {
    payDay: "Día de pago",
    operators: "Operadores",
    total: "Total",
    payments: (n: number) => (n === 1 ? "1 pago" : `${n} pagos`),
    gross: "Viajes, sueldo y fijos",
    reimbursements: "Reembolsos",
    deductions: "Anticipos y descuentos",
    toPay: "A pagar",
    alreadyPaid: (amount: string) => `Ya pagado: ${amount}`,
    inProgress: (amount: string) => `En camino: ${amount}`,
    toReview: (amount: string) => `Por revisar: ${amount}`,
    spei: "SPEI",
    cash: "efectivo",
    toResolve: (n: number) => (n === 1 ? "1 por resolver" : `${n} por resolver`),
    noneToResolve: "todos listos",
    uncalculated: (n: number) => (n === 1 ? "más 1 sin calcular" : `más ${n} sin calcular`),
    periodEndDefault: "Fin del periodo (sin día de pago configurado)",
    steps: "Pasos del pago",
  },
  steps: {
    review: "Revisar",
    pay: "Pagar",
    authorize: "Autorizar",
    register: "Registrar",
  },
  groups: {
    attention: "Revisa",
    attentionHint: "entran al corte; confirma o corrige",
    resolveFirst: "Revisar el primero",
    ready: "Entran",
    readyHint: "sin avisos",
    readyEmpty: "Nadie entra todavía: resuelve los avisos de arriba.",
    excluded: "Quedan fuera",
    excludedHint: "no se les crea pago en este corte",
    show: "Ver",
    hide: "Ocultar",
    byMethod: (transfer: string, cash: string) => `Transferencia ${transfer} · Efectivo ${cash}`,
  },
  columns: {
    operator: "Operador",
    outcome: "Qué pasa",
    action: "Acción",
    periodsByRhythm: { weekly: "Semanas", biweekly: "Quincenas", monthly: "Meses" },
    method: "Cómo se paga",
    amount: "A pagar",
  },
  method: {
    bank_transfer: "Transferencia",
    cash: "Efectivo · sin CLABE",
  },
  uncalculated: "Sin calcular",
  /** Lo que el operador ya tiene creado, aparte de lo que falta crear (ST-2). */
  created: {
    paid: (amount: string) => `ya pagado ${amount}`,
    inProgress: (amount: string) => `en camino ${amount}`,
  },
  advanceDeducted: (amount: string) => `Anticipo ${amount}`,
  /** QA-16 / QA-12: el anticipo anunciado es el que se descuenta. */
  advance: {
    calculatingNotice: "Calculando anticipo…",
    calculating: "Calculando…",
    unavailable: "Anticipo sin cargar",
    unavailableHint: "no se envía hasta saber cuánto descontar",
    retry: "Reintentar",
    split: "Repartir",
    wouldLeaveZero: (period: string) => `su pago ${period} quedaría en $0.00`,
    leavesZero: (period: string) => `su pago ${period} queda en $0.00`,
    inPayments: (payments: string, amount: string) => `${payments} · anticipo ${amount}`,
    toSplit: (n: number) => `${n} por repartir`,
    notLoaded: (n: number) => (n === 1 ? "1 anticipo sin cargar" : `${n} anticipos sin cargar`),
    willRemain: (period: string, amount: string) => `Su pago ${period} quedará en ${amount}.`,
  },
  /** Atrasos uno por uno: sumar, restar o sacar una semana del corte. */
  adjust: {
    action: "Ajustar",
    actionSr: (period: string, name: string) => `Ajustar ${period} de ${name}`,
    title: (the: string, period: string) => `Ajustar ${the} ${period}`,
    position: (name: string, index: number, total: number) =>
      `${name} · pago ${index} de ${total} en este corte · todavía no se paga`,
    include: (period: string) => `Pagar ${period} en este corte`,
    includeHint: (thisOne: string, arrears: boolean, others: string | null, name: string) =>
      `Si ${thisOne} quitas, sigue en «Por armar»${arrears ? " como atraso" : ""}. ${
        others ?? `Es el único pago de ${name}: sin él, no entra a este corte.`
      }`,
    otherWeek: "El otro pago sigue en el corte.",
    otherWeeks: (n: number) => `Los otros ${n} pagos siguen en el corte.`,
    calculated: "Calculado por la tarifa",
    concepts: {
      baseSalary: "Sueldo base",
      trips: (n: number | null) => (n ? `Pago por viajes (${n})` : "Pago por viajes"),
      fixed: "Pagos fijos",
      reimbursements: "Reembolsos",
      deductions: "Descuentos de la tarifa",
      total: (n: number | null) => {
        if (n === null) return "Sueldo, viajes y fijos";
        return n > 0 ? `Sueldo, viajes y fijos (${n === 1 ? "1 viaje" : `${n} viajes`})` : "Sueldo y fijos";
      },
      loading: "Cargando el detalle…",
    },
    itemsTitle: (period: string) => `Ajuste solo a ${period}`,
    type: "Tipo",
    add: "Suma",
    subtract: "Resta",
    concept: "Concepto",
    amount: "Importe",
    addFirst: "Agregar un concepto",
    addAnother: "Agregar otro",
    remove: (n: number) => `Quitar concepto ${n}`,
    conceptRequired: "Escribe el concepto",
    conceptMax: "Máximo 255 caracteres",
    amountRequired: "Pon un importe mayor a $0.00",
    toPay: (period: string) => `A pagar por ${period}`,
    notPaid: (period: string) => `No se paga ${period} en este corte`,
    before: "Antes",
    totalOf: (name: string) => `El total de ${name}`,
    totalUp: "sube a",
    totalDown: "baja a",
    totalSame: "queda en",
    operatorOut: (name: string) => `${name} no entra a este corte.`,
    calculating: "Calculando…",
    incomplete: "Completa el concepto y el importe para ver el total.",
    alsoChanges: "También cambia, por el anticipo o los reembolsos:",
    from: "de",
    to: "a",
    advanceIncluded: (amount: string) => `Incluye el descuento de ${amount} de su anticipo.`,
    advanceDoesNotFit: (amount: string, period: string) =>
      `Su anticipo de ${amount} no cabe en el pago ${period}. Después de guardar, repártelo para que entre al corte.`,
    advanceUnavailable: "No pudimos cargar su anticipo. El importe final se ve en el corte.",
    previewFailed: "No se pudo calcular el ajuste",
    exceedsTitle: "La resta no cabe",
    exceedsGross: (period: string) =>
      `Lo que restas es más de lo que se le paga por ${period}. Baja el importe, o quita el pago de este corte.`,
    changed: "El corte cambió desde que lo abriste. Actualízalo para seguir.",
    refreshCut: "Actualizar el corte",
    retry: "Reintentar",
    cancel: "Cancelar",
    save: "Guardar en el corte",
    clear: "Quitar el ajuste",
    adjustedBadge: "Ajustado",
    removed: "Fuera de este corte · sigue en «Por armar»",
    allRemoved: "Quitaste todos sus pagos de este corte; siguen en «Por armar»",
    restore: "Volver a incluir",
    rowCalculating: "Calculando ajuste…",
    rowFailed: "Ajuste sin calcular",
    rowFailedHint: "no se envía hasta calcularlo",
    counts: (adjusted: number, removed: number) =>
      [
        adjusted > 0 ? (adjusted === 1 ? "1 pago ajustado" : `${adjusted} pagos ajustados`) : null,
        removed > 0 ? (removed === 1 ? "1 fuera del corte" : `${removed} fuera del corte`) : null,
      ]
        .filter(Boolean)
        .join(" · "),
    pending: (counts: string) =>
      `Sin enviar: ${counts}. Se aplican al enviar el corte; si sales antes, se pierden.`,
    kept: "Tus ajustes se conservan con los importes nuevos.",
    dropped: (n: number) =>
      n === 1
        ? "Quitamos 1 ajuste: ese pago ya se creó o ya no está en el corte."
        : `Quitamos ${n} ajustes: esos pagos ya se crearon o ya no están en el corte.`,
    dialogAdjusted: (n: number) =>
      n === 1 ? "1 pago lleva un ajuste escrito por ti." : `${n} pagos llevan ajustes escritos por ti.`,
    dialogRemoved: (n: number) =>
      n === 1
        ? "1 pago queda fuera y sigue en «Por armar»."
        : `${n} pagos quedan fuera y siguen en «Por armar».`,
    leave: {
      title: "¿Salir sin enviar los ajustes?",
      description: (counts: string) =>
        `${counts}. Solo están en esta página: si sales, se pierden y hay que capturarlos otra vez.`,
      confirm: "Salir sin enviar",
      keep: "Seguir en el corte",
    },
  },
  primary: {
    reviewAndPay: (n: number) =>
      n === 1 ? "Armar y pagar 1 pago" : `Armar y pagar ${n} pagos`,
    submit: (n: number) =>
      n === 1
        ? "Enviar 1 pago a autorización"
        : `Enviar ${n} pagos a autorización`,
    approve: "Autorizar",
    approveN: (n: number) => (n === 1 ? "Autorizar 1 pago" : `Autorizar ${n} pagos`),
    register: "Registrar pago",
    registerTotal: (total: string) => `Registrar pago · ${total}`,
    working: "Enviando…",
    nothingReady: "Sin operadores listos",
    saveDrafts: "Guardar como borradores",
  },
  toast: {
    reviewed: "Listos para registrar el pago",
    submitted: "Enviados a autorizar",
    drafted: "Guardados como borradores",
    partial: (n: number) => (n === 1 ? "1 operador no entró: revisa el motivo" : `${n} operadores no entraron: revisa el motivo`),
    replay: "Ya se habían creado: no se duplicó nada",
    approved: (n: number) => (n === 1 ? "1 pago autorizado" : `${n} pagos autorizados`),
    approveOmitted: (n: number) => (n === 1 ? "1 pago no se autorizó" : `${n} pagos no se autorizaron`),
  },
  header: {
    schedule: "Configurar días de pago",
    /** F9 (PRD D8): finiquito, ajuste o pago que no entra en la corrida. */
    outOfCycle: "Pago fuera de ciclo",
    /** A1-4: «Configurar días de pago» va en «Más» para que el encabezado quepa en un renglón. */
    more: "Más",
    moreSr: "Más acciones de la corrida",
    subtitle: (payDay: string, rhythm: "weekly" | "biweekly" | "monthly") => {
      const { operators, arrears } = {
        weekly: { operators: "semanales", arrears: "semanas atrasadas" },
        biweekly: { operators: "quincenales", arrears: "quincenas atrasadas" },
        monthly: { operators: "mensuales", arrears: "meses atrasados" },
      }[rhythm];
      return `Se pagaba el ${payDay}. Tlamx calculó a todos los ${operators}, con sus ${arrears}; revisa solo lo que tiene aviso.`;
    },
  },
  toolbar: {
    weekly: "Semanal",
    biweekly: "Quincenal",
    monthly: "Mensual",
    all: "Todos",
    attention: "Revisa",
    arrears: "Atrasados",
    excluded: "Quedan fuera",
  },
  table: {
    remaining: (n: number) => `Ver los ${n} restantes`,
    hideRemaining: "Ver menos",
    noWarnings: "Sin avisos",
    paymentPerPeriod: (n: number, period: string) =>
      n === 1 ? `1 pago, uno por ${period}` : `${n} pagos, uno por ${period}`,
    noClabe: "Sin CLABE: se paga en efectivo",
    outOfCycle: "Pago fuera de ciclo",
    review: "Revisar",
    confirmKm: "Confirmar km",
    confirm: "Confirmar",
    changeAmount: "Cambiar monto",
    assignTariff: "Asignar tarifa",
  },
  note: {
    approval: (n: number, period: string) =>
      `Se crea un pago por operador y ${period}. Según tus reglas de autorización, ${n === 1 ? "va" : `los ${n} van`} a «En autorización». Nada se paga todavía.`,
    singleStep: (period: string) =>
      `Se crea un pago por operador y ${period}. Quedan autorizados por ti; después registras transferencias y efectivo. Nada se paga todavía.`,
  },
  /** El corte ya se envió y queda algo por armar: puede ser una semana sacada a propósito. */
  leftOutDialog: {
    title: (n: number) =>
      n === 1 ? "¿Enviar el pago que se quedó fuera?" : `¿Enviar los ${n} pagos que se quedaron fuera?`,
    titleDrafts: (n: number) =>
      n === 1 ? "¿Guardar el pago que se quedó fuera?" : `¿Guardar los ${n} pagos que se quedaron fuera?`,
    description: (n: number) =>
      n === 1
        ? "Este corte ya se envió sin este pago. Si lo sacaste a propósito, cancela: sigue en «Por armar»."
        : "Este corte ya se envió sin estos pagos. Si los sacaste a propósito, cancela: siguen en «Por armar».",
    more: (n: number) => `y ${n} más`,
    inPayDialog: (n: number) =>
      n === 1
        ? "Este corte ya se envió sin este pago. Si lo sacaste a propósito, cancela."
        : "Este corte ya se envió sin estos pagos. Si los sacaste a propósito, cancela.",
    cancel: "Cancelar",
  },
  reviewAndPayDialog: {
    title: "Armar y pagar el corte",
    creates: (n: number) => (n === 1 ? "Se crea 1 pago." : `Se crean ${n} pagos.`),
    deducts: (amount: string, operators: number) =>
      `Se descuentan ${amount} de anticipos a ${operators === 1 ? "1 operador" : `${operators} operadores`}.`,
    zeroPayments: (n: number) =>
      n === 1
        ? "1 pago queda en $0.00 por el anticipo."
        : `${n} pagos quedan en $0.00 por el anticipo.`,
    olderPeriods: (n: number) =>
      `${n === 1 ? "1 operador tiene" : `${n} operadores tienen`} periodos más antiguos que no caben en este corte. Aparecen cuando pagues estos.`,
    authorized:
      "Quedan autorizados por ti; en cada uno se anota «autoaprobado, un solo responsable».",
    later:
      "Después registras lo que ya pagaste: transferencias y efectivo por separado.",
    note:
      "Si alguien más puede autorizar, este botón no aparece: el corte va a «En autorización».",
    cancel: "Cancelar",
    confirm: "Armar y pasar a registrar",
    failed: "No se pudo armar y pagar el corte",
  },
  directTariff: {
    contextTitle: "En este corte",
    context: (period: string, trips: number | null, estimate: string | null) => {
      const facts = [
        trips ? (trips === 1 ? "1 viaje" : `${trips} viajes`) : null,
        estimate ? `un estimado de ${estimate}` : null,
      ].filter(Boolean);
      return `Al guardar, entra al corte con el periodo ${period}${facts.length ? `: ${facts.join(" y ")}` : ""}.`;
    },
    submit: "Asignar y volver al corte",
  },
  scheduleNotice: {
    text: "Sin día de pago configurado: se usa el último día del periodo.",
    action: "Configurar",
  },
  /** QA-37: hay atrasos por crear y falta «Pagos en el sistema desde». */
  startDateNotice: {
    text: (n: number, amount: string | null) =>
      `Este corte trae ${n === 1 ? "1 pago atrasado" : `${n} pagos atrasados`}${amount ? ` por ${amount}` : ""}. Antes de ${n === 1 ? "crearlo" : "crearlos"}, indica desde qué fecha pagas en Tlamx, para no pagar dos veces.`,
    askPermission: "Pide a un administrador o contador que la ponga.",
    action: "Poner la fecha",
    disabledReason: "Falta la fecha desde la que pagas en Tlamx.",
  },
  /** QA-41: el API iba a crear un pago que no se revisó. */
  cutChanged: {
    text: "El corte cambió desde que lo abriste. Revísalo y vuelve a enviarlo.",
    review: "Revisar el corte",
  },
  /** QA-43: viajes que ya no entran a ningún corte por la fecha. */
  tripsBeforeStartDate: {
    text: (n: number, date: string) =>
      n === 1
        ? `Hay 1 viaje completado sin pagar de un periodo anterior al ${date}, desde cuando pagas en Tlamx. No entra a este corte.`
        : `Hay ${n} viajes completados sin pagar de periodos anteriores al ${date}, desde cuando pagas en Tlamx. No entran a este corte.`,
    seeInPayments: "Ver en Pagos:",
    remaining: (n: number) => (n === 1 ? "Ver 1 restante" : `Ver los ${n} restantes`),
  },
  /** QA-38: el corte tiene un tope de periodos por operador. */
  olderPeriods: "hay periodos más antiguos que no caben en este corte",
  register: {
    title: "Registrar pago",
    description: "Anota la referencia y la fecha real de cada forma de pago. Un operador con varias semanas se registra una vez.",
    transfer: "Transferencia",
    cash: "Efectivo",
    transferReference: "Clave de rastreo SPEI",
    cashReference: "Folio del recibo",
    paidOn: "Fecha de pago",
    total: "Total",
    operators: (n: number) => (n === 1 ? "1 operador" : `${n} operadores`),
    referenceRequired: "Falta la referencia",
    cashReferenceRequired: "Falta el folio del recibo",
    futureDate: "La fecha no puede ser futura",
    confirm: (total: string) => `Registrar ${total}`,
    working: "Registrando…",
    cancel: "Cancelar",
    done: (n: number) => (n === 1 ? "1 pago registrado" : `${n} pagos registrados`),
    omitted: (n: number) => (n === 1 ? "1 pago no se registró" : `${n} pagos no se registraron`),
    missingRevision: "Uno de los pagos cambió. Vuelve a abrir la corrida.",
    failed: "No se pudo registrar el pago",
  },
  schedule: {
    title: "Configurar días de pago",
    description: "Desde cuándo pagas en Tlamx y qué día se paga cada ritmo.",
    startDate: "Pagos en el sistema desde",
    startDateHint:
      "Los periodos que terminaron antes de esta fecha no aparecen como atrasados. Si ya pagas en Tlamx, pon el primer día del primer periodo que pagaste aquí.",
    startDateSuggestion: "Si este es tu primer corte en Tlamx:",
    startDateUse: (date: string) => `Usar ${date}`,
    startDateEffect: (n: number, amount: string | null) =>
      n === 0
        ? "Con esta fecha no entran pagos atrasados a este corte."
        : `Con esta fecha ${n === 1 ? "entra 1 pago atrasado" : `entran ${n} pagos atrasados`}${amount ? ` por ${amount}` : ""} a este corte.`,
    startDateAfterPeriod: (period: string) =>
      `El periodo de este corte (${period}) termina antes de esa fecha: no se paga aquí.`,
    startDateChanged: "Los pagos ya creados no cambian.",
    loading: "Cargando los días de pago…",
    loadFailed: "No pudimos cargar los días de pago.",
    retry: "Reintentar",
    weekly: "Semanal",
    weeklyHint: "Día de la semana siguiente al cierre",
    biweekly: "Quincenal",
    monthly: "Mensual",
    offsetHint: (max: number) => `Días después del cierre (0 a ${max})`,
    periodEnd: "Último día del periodo",
    custom: "Días después del cierre",
    weekdays: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
    save: "Guardar",
    saving: "Guardando…",
    cancel: "Cancelar",
    saved: "Días de pago guardados",
    failed: "No se guardaron los días de pago",
  },
  history: {
    title: "Historial de pagos",
    description: "Cada día de pago: cuándo se pagó y si fue a tiempo.",
    /** Operate-Pag-Pagados: toggle del bucket Pagados. */
    viewLabel: "Ver",
    byCut: "Por corte",
    byPayment: "Por pago",
    cut: "Corte",
    paidOnCol: "Se pagó",
    onTimeCol: "A tiempo",
    operators: "Operadores",
    paidTotal: "Pagado",
    action: "Acción",
    payDay: "Día de pago",
    rhythm: "Ritmo",
    total: "Total",
    paidOn: "Pagado el",
    result: "Resultado",
    onTime: "A tiempo",
    early: (n: number) => (n === 1 ? "1 día antes" : `${n} días antes`),
    late: (n: number) => (n === 1 ? "1 día tarde" : `${n} días tarde`),
    partial: "Pagado en parte",
    pending: "Falta registrar",
    operatorsCell: (operators: number, payments: number) =>
      `${operators === 1 ? "1 operador" : `${operators} operadores`} · ${
        payments === 1 ? "1 pago" : `${payments} pagos`
      }`,
    /** Pagado en parte: los conteos son de lo pagado, como el total en pesos. */
    operatorsPartialCell: (paidOperators: number, paid: number, payments: number) =>
      `${paidOperators === 1 ? "1 operador" : `${paidOperators} operadores`} · ${paid} de ${
        payments === 1 ? "1 pago" : `${payments} pagos`
      }`,
    footerOnTime:
      "«A tiempo» compara la fecha real del registro con el día de pago configurado del ritmo.",
    /** TB4-P3-6: pie ListingResultsFrame en Por corte. */
    entityLabelPluralCuts: "cortes",
    /** TB4-P3-4: filtro cliente sobre history (limit≤100). */
    lastThreeMonths: "Últimos 3 meses",
    allCuts: "Todos",
    periodFilterAria: "Periodo del historial",
    export: "Exportar",
    exportWorking: "Preparando…",
    exportOptions: {
      pdf: {
        label: "Corte en PDF",
        hint: "Pagos por operador, totales y espacio para firmas",
        failed: "No se pudo descargar el corte en PDF",
      },
      xlsx: {
        label: "Excel del corte",
        hint: "Resumen, pagos y cada concepto en hojas aparte",
        failed: "No se pudo descargar el Excel del corte",
      },
      receipts: {
        label: "Recibos para firma",
        hint: "Uno por operador, con todos sus periodos. Para cualquier forma de pago.",
        failed: "No se pudieron descargar los recibos",
      },
    },
    empty: "Todavía no hay días de pago registrados desde la corrida.",
    error: "No pudimos cargar el historial.",
    retry: "Reintentar",
    rhythms: { weekly: "Semanal", biweekly: "Quincenal", monthly: "Mensual" },
  },
  run: {
    error: "No pudimos cargar la corrida.",
    retry: "Reintentar",
    empty: "No hay nadie que cobre en esta corrida.",
    paid: "Corrida pagada.",
  },
  panel: {
    whyAmount: "Por qué este monto",
    periodsPaid: {
      weekly: "Semanas que se le pagan",
      biweekly: "Quincenas que se le pagan",
      monthly: "Meses que se le pagan",
    },
    trips: (n: number) => (n === 1 ? "1 viaje" : `${n} viajes`),
    advanceLine: (amount: string) => `Anticipo −${amount}`,
    advanceDeducted: (amount: string, folio: string, period: string) =>
      `Se descontarán ${amount} de su anticipo ${folio} en el pago ${period}.`,
    advanceExceeds: (amount: string, period: string, capacity: string) =>
      `Su anticipo de ${amount} supera su pago ${period}, que es de ${capacity}. Elige cuánto descontar.`,
    advanceLeavesZero: "Ese pago queda en $0.00.",
    advanceCapped: (balance: string) => `Es el tope por corte; su saldo es de ${balance}.`,
    advanceOthers: (n: number, total: string) =>
      n === 1
        ? `Tiene otro anticipo de ${total} que no se descuenta en este corte; conserva su saldo.`
        : `Tiene otros ${n} anticipos por ${total} que no se descuentan en este corte; conservan su saldo.`,
    advanceNotDeducted: "En los pagos que se crean aquí no se descuenta su anticipo abierto.",
    advanceUnavailable:
      "No pudimos cargar su anticipo. No se envía hasta saber cuánto descontar.",
    advanceAskSplit: "Pide a un administrador o contador que reparta el anticipo.",
    toPay: "A pagar",
    tariff: "Tarifa",
    noTariff: "Sin tarifa asignada en estas fechas.",
    tariffUntil: (date: string) => `hasta ${date}`,
    tariffFrom: (date: string) => `desde ${date}`,
    seeDetail: "Ver detalle del pago",
    seePayments: "Ver sus pagos",
    seeEmployee: "Abrir en Empleados",
    problem: "Qué falta",
    confirmTrips: "Confirmar viajes",
    confirmTripsHint: "Confirmas que estos viajes se pagan así. La confirmación se guarda con el pago.",
    confirmed: "Viajes confirmados: entra al corte.",
    confirmedNeedsSplit: "Viajes confirmados. Falta repartir el anticipo.",
    changeTariff: "Cambiar de tarifa",
  },
  changeTariff: {
    title: "Cambiar de tarifa",
    tariff: "Tarifa",
    tariffPlaceholder: "Elige una tarifa activa",
    from: "Desde",
    suggested: (date: string) => `Sugerido: ${date}, el primer día que se puede cambiar.`,
    timeline: "Así queda",
    cancel: "Cancelar",
    save: "Guardar tarifa",
    saving: "Guardando…",
    saved: "Tarifa guardada: la corrida se recalcula.",
    skipped: "No se pudo cambiar la tarifa",
    noTariffs: "No hay tarifas activas.",
  },
} as const;
