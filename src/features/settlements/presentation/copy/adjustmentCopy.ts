/** Textos de «Ajustar un pago ya hecho». Los avisos legales son literales del dictamen de dominio. */

import type { AdjustmentResolution } from "../../domain/settlementAdjustments";

export const adjustmentCopy = {
  action: "Ajustar este pago",
  agreementDocument: "Acuerdo de descuento",
  /** Lo que faltó y no se entrega aparte: explica el ajuste, no comprueba un pago. */
  noticeDocument: "Documento del ajuste",
  title: "Ajustar un pago ya hecho",
  editTitle: (folio: string) => `Corregir el ajuste ${folio}`,
  paid: "se pagó",
  today: "hoy va en",
  loading: "Cargando el pago…",
  loadError: "No se pudo cargar el pago",
  retry: "Reintentar",

  lines: {
    title: "1. Escribe lo que debió pagarse",
    concept: "Concepto",
    paid: "Se pagó",
    current: "Va en",
    shouldBe: "Debió ser",
    difference: "Diferencia",
    trip: (code: string) => `Viaje ${code}`,
    deduction: "Descuento",
    shouldBeOf: (concept: string) => `Debió ser: ${concept}`,
    locked: {
      advance: "Anticipo: se corrige en Anticipos",
      reimbursement: "Reembolso: se corrige en los gastos del viaje",
      credit: "Ajuste de otro pago: se corrige en ese pago",
    },
    lockedOther: "No se cambia aquí",
    missing: "Concepto que faltó",
    missingAmount: "Importe del concepto que faltó",
    missingDeduction: "Descuento que faltó",
    missingTrip: "Viaje (opcional)",
    noTrip: "Sin viaje",
    remove: "Quitar",
    removeSr: (index: number) => `Quitar el concepto que faltó ${index}`,
    add: "Agregar un concepto que faltó",
    lateTrip: "¿Faltó un viaje completo? Págalo en «Pago fuera de ciclo», con su tarifa.",
  },

  result: {
    owed: (amount: string, name: string) => `Le faltaron ${amount} a ${name}`,
    overpaid: (amount: string, name: string) => `Se le pagaron ${amount} de más a ${name}`,
    owedTotal: "La semana queda en",
    overpaidTotal: "La semana debió quedar en",
    owedTotalOther: "El pago queda en",
    overpaidTotalOther: "El pago debió quedar en",
    calculating: "Calculando…",
    incomplete: "Completa los conceptos y los importes para ver la diferencia.",
    same: "Sin diferencia. Cambia un importe o agrega un concepto que faltó.",
    offsetAll: (amount: string) =>
      `Todavía debe ${amount} de un pago de más. Esto baja ese saldo; no se le entrega dinero.`,
    offsetPart: (offset: string, rest: string) =>
      `${offset} bajan un pago de más que todavía debe. Se le pagan ${rest}.`,
    failed: "No se pudo calcular el ajuste",
  },

  pay: {
    legend: "2. ¿Cuándo se lo pagas?",
    now: "Ahora, en un pago aparte",
    nowHint: (folio: string) => `Se crea un pago con su propio folio, ligado a ${folio}.`,
    nextCut: "En su siguiente corte",
    nextCutHint: (folio: string) => `Se suma a ese pago como «Ajuste de ${folio}».`,
    nextCutUnavailable: {
      contractor: "Ningún corte paga a contratistas.",
      no_pay_period: "No disponible: no tiene ritmo de pago.",
      inactive: "No disponible: está dado de baja o inactivo.",
      other: "No disponible: ningún corte le paga.",
    },
  },
  deduct: {
    legend: "2. ¿Cómo se lo descuentas?",
    parts: "En partes",
    partsHint: "Se descuenta automáticamente en cada corte, igual que un anticipo.",
    full: (period: string | null) =>
      period ? `Todo en su siguiente corte, ${period}` : "Todo en su siguiente corte",
    fullLater: (period: string | null) =>
      period ? `Todo en un corte posterior, ${period}` : "Todo en un corte posterior",
    fullHint: (before: string, after: string) => `Ese pago estimado baja de ${before} a ${after}.`,
    fullSplit: (count: number) =>
      `No cabe en un solo pago: se descuenta lo que alcance en ${count} cortes.`,
    fullUnknown: "Todavía no hay un corte estimado. Se descuenta cuando lo haya.",
    cap: "Por pago",
    capHint: "Escribe cuánto se le descuenta en cada pago.",
    plan: (count: number, periods: string) =>
      count === 1 ? `1 pago: ${periods}` : `${count} pagos: ${periods}`,
    rest: (amount: string) => `Quedan ${amount} para los siguientes.`,
    noPlan: "Todavía no hay cortes estimados. Queda por descontar.",
    singleBalance:
      "En cada corte se descuenta un solo saldo, el mayor. Ya tiene otro saldo por descontar, así que este descuento puede quedar para un corte posterior.",
    agreedOn: "Fecha del acuerdo (opcional)",
    noAgreement: "Sin fecha de acuerdo. Puedes enviarlo; quien autoriza lo verá así.",
  },

  /** HB-T6: siempre visible, al capturar y al autorizar. */
  notice: {
    employeeLead: (name: string) => `Acuerda este descuento con ${name}.`,
    employeeBody:
      "La Ley Federal del Trabajo (art. 110, fracción I) permite recuperar un pago de más con dos límites: el total no puede pasar de un mes de su salario, y cada descuento no puede pasar del 30 % de lo que su salario excede al salario mínimo. Tlamx no calcula estos límites. Puedes continuar; confírmalos con tu contador.",
    contractor: (name: string) =>
      `${name} está registrado como contratista. Revisa su contrato y acuerda con él este descuento antes de continuar.`,
    /** Mismo texto del complemento (dictamen C3). */
    tax: "Tlamx no calcula ISR ni IMSS de este pago. Avísale a quien lleva tu nómina.",
  },

  reason: {
    label: "3. Motivo",
    hint: "Lo ve quien autoriza y queda en el ajuste.",
  },
  footer: {
    owed: "El pago original no cambia. Nada se paga hasta que se autorice.",
    overpaid: "El pago original no cambia. Nada se descuenta hasta que se autorice.",
    cancel: "Cancelar",
    saveDraft: "Guardar borrador",
    submit: "Enviar a autorización",
    submitting: "Enviando…",
    saving: "Guardando…",
  },
  errors: {
    amount: "Escribe el importe; si no debió pagarse, pon 0",
    concept: "Escribe el concepto",
    conceptMin: "Escribe al menos 3 letras",
    conceptMax: "Máximo 255 caracteres",
    newAmount: "Escribe un importe mayor a 0",
    cap: "Escribe cuánto se descuenta por pago",
    reasonMin: "Escribe el motivo (mínimo 5 caracteres)",
    reasonMax: "Máximo 500 caracteres",
    failed: "No se guardó el ajuste",
    uncertain:
      "No sabemos si el ajuste se creó. Vuelve a enviarlo sin cambiar nada: no se duplicará.",
    changedTitle: "El total de este pago cambió",
    changed:
      "Alguien autorizó o canceló otro ajuste mientras escribías. Actualiza los importes y revisa la diferencia; lo que escribiste se conserva.",
    refresh: "Actualizar los importes",
    inProcessTitle: "Ya hay un ajuste en proceso",
    inProcess: (folio: string | null) =>
      `${folio ? `${folio} todavía` : "Todavía"} no termina. Ábrelo para seguir con él, o espera a que se pague, se rechace o se cancele para hacer otro.`,
    openInProcess: "Abrir el ajuste",
    notAdjustableTitle: "Este pago ya no se puede ajustar",
    close: "Cerrar",
  },
  toast: {
    submitted: (folio: string) => `Ajuste ${folio} enviado a autorización`,
    draft: (folio: string) => `Ajuste ${folio} guardado como borrador`,
  },

  resolution: {
    separate_payment: "Se paga aparte",
    next_cut: "Se suma a su siguiente corte",
    offset: "Baja un pago de más pendiente",
    deduct: "Se descuenta en sus siguientes cortes",
  } satisfies Record<AdjustmentResolution, string>,
  adjustmentOf: (folio: string) => `Ajuste de ${folio}`,

  card: {
    title: "Ajustes de este pago",
    description:
      "El pago original queda como se pagó. Cada ajuste tiene su propio folio y autorización.",
    folio: "Folio",
    what: "Qué se corrigió",
    status: "Estado",
    amount: "Importe",
    original: "Pago original",
    total: "Total de la semana con ajustes",
    totalOther: "Total del pago con ajustes",
    notCounted: "No cuenta en el total",
    noReason: "Ajuste",
    takenBy: "Se sumó en",
    balanceLeft: (amount: string) => `Faltan ${amount} por descontar`,
    balanceDone: "Ya se descontó completo",
    adjustedBy: "Ajustado por",
  },
  formula: { original: "Pago original" },

  detail: {
    corrects: "Corrige el pago",
    cardTitle: "Qué se corrige",
    fromTo: (from: string, to: string) => `De ${from} a ${to}`,
    missing: "Concepto que faltó",
    owed: "Le faltaron",
    overpaid: "Se le pagaron de más",
    how: "Cómo se resuelve",
    progress: "Cómo va",
    perPayment: (amount: string) => `${amount} por pago, en cada corte`,
    full: "Todo en su siguiente corte",
    reason: "Motivo",
    agreement: "Acuerdo con el operador",
    agreementOn: (date: string) => `Acordado el ${date}`,
    noAgreement: "Sin fecha de acuerdo",
    why: "Solo la diferencia de lo que ya se pagó; el pago original no cambia.",
    status: {
      next_cut: "Por sumar",
      deduct: "Por descontar",
      offset: "Aplicado al saldo pendiente",
      taken: "Sumado",
      done: "Descontado",
    },
    noPayment: "Este ajuste no se paga aparte.",
    cancel: {
      next_cut: "Ya no se sumará a su siguiente corte.",
      deduct: "Ya no se descontará el pago de más.",
      offset: "El pago de más vuelve a quedar por descontar.",
      warning: "Si ya se tomó en un corte, primero cancela ese pago.",
    },
  },

  approve: {
    title: "¿Autorizar ajuste?",
    confirm: "Sí, autorizar ajuste",
    after: {
      separate_payment: "y quedará listo para registrar su pago.",
      next_cut: "y se sumará a su siguiente corte.",
      offset: "y bajará el pago de más que todavía debe.",
      deduct: "y se descontará en sus siguientes cortes.",
    } satisfies Record<AdjustmentResolution, string>,
    loading: "Cargando el aviso del descuento…",
    error: "No se pudo cargar el aviso del descuento. Sin verlo no se puede autorizar.",
    noticeChanged: "El aviso del descuento cambió. Léelo de nuevo antes de autorizar.",
    openToApprove: "Ábrelo para autorizarlo",
  },

  advance: {
    label: (folio: string) => `Pago de más · ${folio}`,
    status: "Por descontar",
    noDelivery: "No se entregó",
    overpaidLabel: "De más",
    overpaidAmount: (amount: string) => `De más ${amount}`,
    viewSource: "Ver el ajuste",
  },
  payRunCreditGeneric: "Ajuste de un pago anterior",
} as const;
