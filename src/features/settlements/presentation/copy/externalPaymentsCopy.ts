import type { PeriodBlockConcept } from "../../domain/externalPayments";

/** QA-43 · «Pagado fuera de Tlamx»: textos aprobados del diseño. */

export type PeriodNoun = "week" | "biweek" | "month" | "period";

const NOUN_BY_RHYTHM: Record<string, PeriodNoun> = {
  weekly: "week",
  biweekly: "biweek",
  monthly: "month",
};
export const periodNoun = (rhythm: string | null | undefined): PeriodNoun =>
  NOUN_BY_RHYTHM[rhythm ?? ""] ?? "period";

const NOUN: Record<PeriodNoun, { name: string; this: string; with: string }> = {
  week: { name: "semana", this: "esta semana", with: "la semana completa" },
  biweek: { name: "quincena", this: "esta quincena", with: "la quincena completa" },
  month: { name: "mes", this: "este mes", with: "el mes completo" },
  period: { name: "periodo", this: "este periodo", with: "el periodo completo" },
};
const ofNoun = (noun: PeriodNoun) =>
  noun === "month" || noun === "period" ? `del ${NOUN[noun].name}` : `de la ${NOUN[noun].name}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const trips = (count: number) => (count === 1 ? "1 viaje" : `${count} viajes`);

const CONCEPT_LABELS: Record<PeriodBlockConcept, string> = {
  base_salary: "Sueldo base",
  fixed_allowances: "Prestaciones fijas",
  template_deductions: "Deducciones de la tarifa",
};

export const externalPaymentsCopy = {
  concepts: CONCEPT_LABELS,
  conceptList: (concepts: readonly PeriodBlockConcept[]) => {
    const names = concepts.map((concept) => CONCEPT_LABELS[concept].toLowerCase());
    const last = names.pop() ?? "";
    return capitalize(names.length > 0 ? `${names.join(", ")} y ${last}` : last);
  },
  retry: "Reintentar",
  cancel: "Cancelar",
  saving: "Guardando…",
  connectionError: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.",
  onlyAuthorizers: "Solo puede marcarlos quien autoriza pagos.",
  onlyAuthorizersUndo: "Solo puede deshacerlo quien autoriza pagos.",

  question: {
    beforeStartDate: (noun: PeriodNoun, date: string) =>
      `${capitalize(NOUN[noun].this)} terminó antes del ${date}, desde cuando pagas en Tlamx. Dinos si ya pagaste el sueldo para no pagarlo dos veces.`,
    legend: (noun: PeriodNoun) => `¿Ya pagaste el sueldo de ${NOUN[noun].this} fuera de Tlamx?`,
    include: "No, falta pagarlo",
    includeHint: (noun: PeriodNoun) => `Paga el viaje, los gastos y el sueldo ${ofNoun(noun)}.`,
    tripOnly: "Sí, paga solo el viaje",
    tripOnlyHint: "Viaje y gastos aprobados, sin lo que ya pagaste.",
    tripOnlyNotAllowed:
      "Solo puede elegirlo quien arma pagos. Pídeselo a un contador o administrador.",
    tripOnlyNoTrips: (noun: PeriodNoun) =>
      `No hay viajes por pagar en ${NOUN[noun].this}. Si ya pagaste el sueldo, no crees este pago.`,
    conceptsHint:
      "Esto ya se hizo fuera y no va en este pago. Desmarca lo que falte incluir.",
    conceptIncluded: "entran en este pago",
    noConcepts: "Marca al menos una parte o elige «No, falta pagarlo».",
    alsoPaidTrip: "¿También pagaste el viaje?",
    alsoPaidTrips: "¿También pagaste los viajes?",
    doNotCreate: "No crees este pago.",
    markTrip: "Marcar el viaje como pagado fuera",
    markTrips: "Marcar los viajes como pagados fuera",
    answerFirst: "Contesta si ya pagaste el sueldo para continuar.",
    recalculating: "Calculando el pago…",
    notConfirmed:
      "Tlamx no confirmó este cálculo. Actualiza la página antes de crear el pago.",
  },
  summary: {
    title: "Ya pagado fuera de Tlamx",
    subtitle: "No va en este pago.",
    fullPeriod: (noun: PeriodNoun, amount: string) =>
      `Con ${NOUN[noun].with} serían ${amount}.`,
  },
  declared: {
    title: "Ya pagado fuera de Tlamx",
    by: (name: string | null, when: string) => `Lo indicó ${name ?? "alguien de tu empresa"} el ${when.replace(/\.$/, "")}.`,
    notInPayment: (concepts: string) => `${concepts}: no va en este pago.`,
    reason: (reason: string) => `Motivo: ${reason}`,
    partialTitle: "El periodo se cruza con uno ya pagado fuera",
    partialBody: (period: string) =>
      `El sueldo del ${period} ya se pagó fuera de Tlamx. Elige otro periodo o deshaz esa marca en el detalle de su pago.`,
    partialBlocked: "Elige un periodo que no se cruce con el pagado fuera.",
    createErrorTitle: "No se creó el pago",
  },
  detail: {
    description: (concepts: string, period: string) =>
      `${concepts} del ${period}. No se vuelve a pagar en Tlamx.`,
    undo: "Deshacer",
    undoTitle: "¿Deshacer lo pagado fuera de Tlamx?",
    undoBody: (concepts: string, period: string) =>
      `Vuelve a quedar por pagar en Tlamx: ${concepts.charAt(0).toLowerCase()}${concepts.slice(1)} del ${period}. Hazlo solo si no se pagó fuera.`,
    undoKeepsPayment: "Este pago no cambia.",
    undoConfirm: "Deshacer marca",
    undoSuccess: "Se deshizo la marca. El sueldo vuelve a quedar por pagar.",
    offCycleTitle: "Falta pagar el sueldo fuera de ciclo",
    offCycleBody:
      "Este periodo ya tiene un pago sin sueldo, así que el corte no lo va a agregar.",
    offCycleAction: "Pagar fuera de ciclo",
    cancelNotice: (concepts: string) =>
      `Aunque canceles, esto sigue como pagado fuera de Tlamx: ${concepts.charAt(0).toLowerCase()}${concepts.slice(1)}. Si fue un error, deshazlo en el detalle del pago.`,
  },

  menu: {
    column: "Acciones",
    trigger: (name: string) => `Acciones de ${name}`,
    outOfCycle: "Pago fuera de ciclo",
    outOfCycleHint: (noun: PeriodNoun, several: boolean) =>
      several
        ? `Con ${noun === "month" ? "el mes más atrasado ya elegido" : `la ${NOUN[noun].name} más atrasada ya elegida`}`
        : `Con ${NOUN[noun].this} ya ${noun === "month" ? "elegido" : "elegida"}`,
    reimbursementsHint: "Solo sus gastos por pagar",
    mark: "Marcar viajes pagados fuera de Tlamx",
    markHint: "Ya se pagaron completos; salen de «Por armar»",
  },

  dialog: {
    title: "Marcar viajes pagados fuera de Tlamx",
    subtitle: (name: string, count: number) =>
      `${name} · ${count === 1 ? "1 viaje completado sin pagar" : `${count} viajes completados sin pagar`}`,
    help: "Elige solo los que ya pagaste completos. Si a un viaje le falta una parte, no lo marques.",
    tableLabel: "Viajes completados sin pagar",
    select: (code: string) => `Elegir ${code}`,
    trip: "Viaje",
    route: "Ruta",
    pay: "Pago del viaje",
    expenses: "Gastos aprobados",
    notCalculated: "sin calcular",
    departed: (day: string) => `Salió el ${day}`,
    paidOn: "Fecha en que se pagó",
    reason: "Motivo o referencia",
    expensesQuestion: "¿Y los gastos de estos viajes?",
    expensesPending: "Siguen por pagar",
    expensesPendingHint: (firstName: string) => `Entran al siguiente pago de ${firstName}.`,
    expensesPaid: "También los pagué fuera",
    expensesPaidHint: "No queda nada por pagar de estos viajes.",
    effectTitle: "Qué va a pasar",
    leaves: (count: number) =>
      `${trips(count)} ${count === 1 ? "sale" : "salen"} de «Por armar»`,
    expensesRemain: "Gastos que siguen por pagar",
    expensesClosed: "Gastos que ya no quedan por pagar",
    effectNote:
      "No se crea ningún pago ni se suma a «Pagados». Sus anticipos no cambian. Queda registrado que lo marcaste tú y lo puedes deshacer.",
    submit: (count: number) => (count === 0 ? "Marcar viajes" : `Marcar ${trips(count)}`),
    success: (count: number) =>
      count === 1
        ? "1 viaje marcado como pagado fuera de Tlamx."
        : `${count} viajes marcados como pagados fuera de Tlamx.`,
    emptyTitle: "No hay viajes por marcar",
    empty: (firstName: string) => `${firstName} no tiene viajes completados sin pagar.`,
    loadError: "No se pudieron cargar los viajes.",
    errors: {
      title: "No se marcó ningún viaje",
      noTrips: "Elige al menos un viaje.",
      tooMany: (max: number) => `Elige máximo ${max} viajes a la vez.`,
      dateRequired: "Elige la fecha en que se pagó.",
      dateFuture: "La fecha no puede ser futura.",
      reasonRequired: "Escribe cómo se pagó.",
      reasonShort: "Escribe al menos 5 caracteres.",
      inPayment: (items: readonly { tripCode: string; settlementNumber: string }[]) =>
        items.length === 1
          ? `${items[0]!.tripCode} ya está en el pago ${items[0]!.settlementNumber}. Quítalo de la selección y vuelve a intentarlo.`
          : `${items.map((item) => `${item.tripCode} ya está en el pago ${item.settlementNumber}`).join("; ")}. Quítalos de la selección y vuelve a intentarlo.`,
    },
  },

  bridge: {
    summary: (count: number) =>
      count === 1
        ? "1 viaje pagado fuera de Tlamx"
        : `${count} viajes pagados fuera de Tlamx`,
    view: "Ver viajes",
  },

  list: {
    title: "Viajes pagados fuera de Tlamx",
    description:
      "Ya se pagaron por otro medio. No están en «Por armar» ni se suman a «Pagados».",
    searchPlaceholder: "Buscar operador o viaje…",
    dateFilterLabel: "Fecha de pago",
    dateFilters: {
      any: "Cualquier fecha de pago",
      this_month: "Este mes",
      last_month: "Mes pasado",
      last_3_months: "Últimos 3 meses",
    },
    order: "Primero lo marcado más reciente",
    footer: "viajes · si uno se marcó por error, «Deshacer» lo regresa a «Por armar»",
    columns: {
      trip: "Viaje",
      operator: "Operador",
      paidOn: "Se pagó el",
      expenses: "Gastos del viaje",
      markedBy: "Lo marcó",
      action: "Acción",
    },
    contractor: "Contratista",
    period: (noun: PeriodNoun, range: string) => `${capitalize(NOUN[noun].name)} ${range}`,
    expenses: {
      pending: "Por pagar",
      paidOutside: "Pagados fuera",
      paidInTlamx: "Pagados en Tlamx",
      none: "Sin gastos",
    },
    undo: "Deshacer",
    undoAria: (code: string, name: string) => `Deshacer ${code} de ${name}`,
    emptyTitle: "No hay viajes pagados fuera de Tlamx",
    empty: "Para marcar uno, abre las acciones del operador en «Por armar».",
    noResultsTitle: "Sin resultados",
    noResults: "Cambia la búsqueda o la fecha de pago.",
    clearFilters: "Limpiar filtros",
    loadErrorTitle: "No se pudo cargar la lista",
    loadError: "Revisa tu conexión e inténtalo de nuevo.",
    unsupported: "Esta lista aún no está disponible en tu empresa.",
  },
  undoTrip: {
    title: (code: string) => `¿Deshacer la marca de ${code}?`,
    body: (name: string) =>
      `El viaje de ${name} vuelve a «Por armar» y se podrá pagar en Tlamx. Hazlo solo si no se pagó fuera.`,
    expensesPending: "Sus gastos ya estaban por pagar",
    expensesReturn: "Sus gastos vuelven a quedar por pagar",
    expensesInPayment: "Sus gastos ya están en un pago y no cambian",
    confirm: "Deshacer marca",
    success: (code: string) => `Se deshizo la marca de ${code}. Vuelve a «Por armar».`,
    error: "No se deshizo la marca",
  },
} as const;
