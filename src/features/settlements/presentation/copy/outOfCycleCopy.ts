/** Textos de «Pago fuera de ciclo»: qué se paga, aviso del periodo y complemento. */

import type { PeriodNoun } from "./externalPaymentsCopy";

const WORDS: Record<PeriodNoun, { name: string; this: string; that: string; other: string }> = {
  week: { name: "semana", this: "Esta semana", that: "esa semana", other: "otra semana? Cámbiala" },
  biweek: {
    name: "quincena",
    this: "Esta quincena",
    that: "esa quincena",
    other: "otra quincena? Cámbiala",
  },
  month: { name: "mes", this: "Este mes", that: "ese mes", other: "otro mes? Cámbialo" },
  period: {
    name: "periodo",
    this: "Este periodo",
    that: "ese periodo",
    other: "otro periodo? Cámbialo",
  },
};
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const IN_PROCESS_STATUS: Record<string, string> = {
  draft: "está en borrador",
  pending_approval: "está en autorización",
  approved: "está autorizado y falta pagarlo",
};

export const outOfCycleCopy = {
  chooser: {
    legend: "1. ¿Qué vas a pagar?",
    period: { title: "Un periodo", hint: "Sueldo, fijos y viajes de una semana" },
    complement: { title: "Un complemento", hint: "Solo los conceptos que escribas" },
    reimbursements: { title: "Reembolso de gastos", hint: "Solo gastos aprobados por pagar" },
    finiquito: { title: "Finiquito", hint: "Solo los importes que te dio tu contador" },
  },
  who: (noun: PeriodNoun) =>
    `2. ¿A quién y de qué ${WORDS[noun].name}?`,
  whoOnly: "2. ¿A quién?",

  notice: {
    paidTitle: (noun: PeriodNoun, trips: number) =>
      `${WORDS[noun].this} ya se pagó${
        trips === 0 ? "" : trips === 1 ? ", pero falta un viaje" : `, pero faltan ${trips} viajes`
      }`,
    inProcessTitle: (noun: PeriodNoun) => `${WORDS[noun].this} ya tiene un pago sin terminar`,
    paidWith: "Con",
    paidAmount: "por",
    paidOn: (date: string) => `, el ${date}`,
    inProcess: (status: string) => IN_PROCESS_STATUS[status] ?? "está en proceso",
    nothingLeft: (noun: PeriodNoun) => `No quedan viajes sin pagar de ${WORDS[noun].that}.`,
    onlyMissingTrips: (codes: string) =>
      `Aquí pagas solo lo que falta: ${codes}. El sueldo y los fijos no se repiten.`,
    onlyMissingExpenses:
      "Aquí pagas solo lo que falta: sus reembolsos. El sueldo y los fijos no se repiten.",
    moreTrips: (count: number) => ` y ${count} más`,
    viewPayment: "Ver el pago",
    openPayment: "Abrir ese pago",
    other: (noun: PeriodNoun) =>
      `¿Es ${WORDS[noun].other} arriba. ¿Es un bono o apoyo aparte? Elige «Un complemento».`,
    paidOutsideTitle: (noun: PeriodNoun) =>
      `El sueldo de ${lower(WORDS[noun].this)} ya se pagó fuera de Tlamx`,
  },
  nothingToPay: (noun: PeriodNoun) => `No hay nada por pagar en ${lower(WORDS[noun].this)}.`,

  complement: {
    employee: "Operador",
    employeePlaceholder: "Seleccionar chofer u operador...",
    belongsTo: (noun: PeriodNoun) =>
      noun === "month" || noun === "period"
        ? `Corresponde al ${WORDS[noun].name}`
        : `Corresponde a la ${WORDS[noun].name}`,
    needsEmployee: "Elige primero al operador.",
    corrects: {
      legend: "3. ¿Corrige un pago que ya hiciste?",
      no: "No, es aparte",
      noHint: "Un bono, un apoyo o una estadía.",
      yes: "Sí, corrige un pago",
      yesHint: "Se hace un ajuste del pago que elijas.",
      payment: "Pago que se corrige",
      placeholder: "Elige el pago",
      needsEmployee: "Elige arriba al operador para ver sus pagos.",
      loading: "Buscando sus pagos…",
      empty: (name: string) => `${name || "Este operador"} no tiene pagos registrados.`,
      error: "No se pudieron cargar sus pagos.",
      retry: "Reintentar",
      open: "Ajustar este pago",
      summary: "Escribe lo que debió pagarse y se paga o se descuenta solo la diferencia. El pago original no cambia.",
    },
    itemsTitle: (step: number) => `${step}. Qué se le paga`,
    notesTitle: (step: number) => `${step}. Observaciones`,
    notesPlaceholder: "Instrucciones para quien autoriza o paga",
    concept: "Concepto",
    trip: "Viaje (opcional)",
    noTrip: "Sin viaje",
    amount: "Importe",
    add: "Agregar concepto",
    remove: (index: number) => `Quitar concepto ${index}`,
    row: (index: number) => `Concepto ${index}`,
    errors: {
      employee: "Elige al operador",
      concept: "Escribe el concepto",
      conceptMax: "Máximo 255 caracteres",
      amount: "Escribe un importe mayor a 0",
      notesMax: "Máximo 1000 caracteres",
    },
    validationTitle: "Revisa estos datos",
    summary: {
      title: "Resumen a pagar",
      toPay: "A pagar",
      receives: (name: string) => (name ? `Lo que recibirá ${name}` : "Lo que recibirá el operador"),
      untitled: "Concepto sin nombre",
      notIncluded: "No incluye sueldo, fijos ni viajes.",
      notThePeriod: (noun: PeriodNoun) =>
        noun === "month" || noun === "period"
          ? `No cuenta como pago del ${WORDS[noun].name}.`
          : `No cuenta como pago de la ${WORDS[noun].name}.`,
      advancesInCut: "Sus anticipos se siguen descontando en el corte.",
      payPeriodApart: "Su último periodo se paga aparte, en «Un periodo».",
      openBalances: (amount: string) =>
        `Tiene ${amount} en anticipos por descontar. No se descuentan de este pago.`,
      noOpenBalances: "No tiene anticipos por descontar.",
      openBalancesError: "No se pudo revisar si tiene anticipos por descontar.",
      viewAdvances: "Ver anticipos",
      submit: "Enviar a autorización",
      submitting: "Enviando…",
      saveDraft: "Guardar borrador",
      cancel: "Cancelar",
    },
    /** Texto literal del dictamen de dominio (C3). */
    taxNotice: "Tlamx no calcula ISR ni IMSS de este pago. Avísale a quien lleva tu nómina.",
    /** Texto literal del dictamen de dominio (B4). */
    finiquitoTitle: "Tlamx no calcula el finiquito.",
    finiquitoBody:
      "Escribe los importes que te dio tu contador o abogado. Este recibo comprueba el pago; no es el convenio de terminación ni lo sustituye.",
    failed: "No se creó el pago",
    failedUnknown:
      "No sabemos si el pago se creó. Vuelve a enviarlo sin cambiar nada: no se duplicará.",
  },

  kinds: {
    complement: "Complemento",
    adjustment: "Ajuste",
    other: "Otro pago",
  },
  detail: {
    concepts: "Conceptos",
    conceptsSub: (count: number) => (count === 1 ? "1 concepto" : `${count} conceptos`),
    why: "Solo los conceptos escritos; no incluye sueldo, fijos ni viajes.",
    cancelledBody: "No se pagó nada con este folio.",
    rebuild: "Armar otro complemento",
    rebuildFiniquito: "Armar otro finiquito",
    /** Hoja de corrección: aquí no hay nada calculado por el sistema. */
    dataTitle: "Datos del pago",
    kindLabel: "Tipo",
    itemsTitle: "Conceptos",
    itemsHint: "Lo que se le paga. Cada concepto suma.",
  },
} as const;
