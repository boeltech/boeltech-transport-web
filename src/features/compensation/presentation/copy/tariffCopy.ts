/**
 * Texto visible de la ficha de tarifa, «Cambiar de tarifa» y borrar o desactivar
 * (addendum ADR-0085 F8). Vocabulario D17: tarifa, versión, desde / hasta.
 */

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const tariffCopy = {
  usage: {
    usedInPayments: (n: number) => plural(n, "Se usó en 1 pago", `Se usó en ${n} pagos`),
    notUsed: "Todavía no se usa en pagos",
    usedBy: (n: number) => plural(n, "La usa 1 operador", `La usan ${n} operadores`),
    noOperators: "Nadie la usa hoy",
    hasAssignments: (n: number) =>
      plural(n, "Tiene 1 asignación, aunque ya no esté vigente", `Tiene ${n} asignaciones, aunque ya no estén vigentes`),
    cannotDelete: "No se puede eliminar",
  },
  change: {
    title: "Cambiar de tarifa",
    titleAssign: "Asignar tarifa",
    description: (n: number) =>
      plural(
        n,
        "Elige la tarifa nueva. La anterior se cierra sola el día previo.",
        `Elige la tarifa nueva para ${n} operadores. La anterior de cada uno se cierra sola el día previo.`,
      ),
    descriptionAssign: (n: number) =>
      plural(
        n,
        "Elige la tarifa y desde cuándo aplica.",
        `Elige la tarifa para ${n} operadores y desde cuándo aplica.`,
      ),
    descriptionFirst: (trips: number, hire: string) =>
      `Nunca ha tenido tarifa. Alta el ${hire}. Tiene ${trips} viaje${trips === 1 ? "" : "s"} sin pagar.`,
    tariff: "Tarifa nueva",
    tariffAssign: "Tarifa",
    tariffPlaceholder: "Elige una tarifa activa",
    noTariffs: "No hay otras tarifas activas.",
    noTariffsAssign: "No hay tarifas activas. Activa una en Tarifas.",
    goToTariffs: "Ir a Tarifas",
    inactiveTariff: "Desactivada: se puede consultar, no asignar.",
    supersededTariff: "Reemplazada: se puede consultar, no asignar.",
    from: "Desde",
    fromUnpaidPeriod: (date: string) => `${date} · periodo sin pagar`,
    fromNextPeriod: (date: string) => `${date} · siguiente`,
    fromOther: "Otra fecha",
    fromOtherWithDate: (date: string) => `Otra fecha: ${date}`,
    fromFirstTrip: (date: string) => `${date} · su primer viaje`,
    fromCurrentPeriod: (date: string) => `${date} · periodo actual`,
    fromEachUnpaid: "Su periodo sin pagar",
    fromSameDate: "Una misma fecha",
    fromHint:
      "Los cambios empiezan al inicio de un periodo de pago. No puede ser antes del día mínimo: los días ya pagados no cambian.",
    fromHintMin: (date: string) =>
      `Los cambios empiezan al inicio de un periodo de pago. No puede ser antes del ${date}: hasta el día previo ya se le pagó y eso no cambia.`,
    fromHintFirst:
      "Como nunca ha cobrado, puede empezar en cualquier periodo desde su alta. Sugerimos el del primer viaje sin pagar.",
    fromHintMid: "Elegiste una fecha que no es inicio de periodo.",
    fromHintMass: "Cada operador usa el inicio de su periodo sin pagar, salvo que elijas una misma fecha.",
    fromSuggested: (date: string) => `Desde ${date}`,
    fromTyped: (date: string) => `Desde ${date}`,
    useSuggested: "Usar la sugerida de cada uno",
    tooEarly: "Esa fecha cae en días ya pagados de algún operador.",
    midPeriodTitle: (date: string, start: string, end: string) =>
      `El ${date} cae a mitad de su periodo (${start} al ${end})`,
    midPeriodBody:
      "Un periodo se paga completo con la tarifa que tenga al cerrar. ¿Desde cuándo quieres la tarifa nueva?",
    midPeriodNext: (date: string) => `Desde el ${date}, siguiente periodo`,
    midPeriodNextHint: (name: string) => `El periodo actual se paga con ${name}.`,
    midPeriodStart: (date: string) => `Desde el ${date}, todo este periodo`,
    midPeriodStartHint: (name: string) => `El periodo actual se paga con ${name}.`,
    whatHappens: "Qué va a pasar",
    impactClose: (name: string, date: string) =>
      `${name} termina el ${date}. Sus pagos hechos no cambian.`,
    impactStart: (name: string, date: string, period: string) =>
      `${name} empieza el ${date}, inicio de su periodo ${period}.`,
    impactStartFirst: (name: string, date: string) => `${name} empieza el ${date}.`,
    impactBackward: (detail: string) => `Aplica hacia atrás: ${detail}.`,
    impactNote: "La nota queda en el historial de la asignación.",
    note: "Nota",
    noteOptional: "(opcional)",
    notePlaceholder: "Por qué cambia, para el historial",
    groupWillChange: "Se cambian",
    groupReview: "Se cambia, pero revisa",
    groupConflict: "Con conflicto",
    groupSkip: "No se cambian",
    replaceScheduled: "Reemplazar el programado",
    replaceScheduledHint: (name: string, date: string) =>
      `Ya tiene ${name} programada desde el ${date}. Se deja como está.`,
    replacingScheduled: "Reemplazando…",
    concurrentTitle: (name: string) => `La tarifa de ${name} cambió mientras revisabas`,
    concurrentBody:
      "Alguien más guardó un cambio para ella hace un momento. Revisa cómo quedó antes de guardar el tuyo.",
    concurrentRefresh: "Ver cómo quedó",
    periodMismatch: (rhythm: string) =>
      `No coincide con el ritmo ${rhythm}. Elige otra tarifa o ajusta el ritmo en Empleados.`,
    periodMismatchGeneric: "No coincide con el ritmo del operador.",
    notPayable:
      "Esa tarifa no es pagable. Actívala en Tarifas o elige otra activa.",
    timeline: "Así queda",
    noTariff: "Sin tarifa en estas fechas",
    skipped: "No entra",
    cancel: "Cancelar",
    save: (n: number) => plural(n, "Cambiar tarifa", `Cambiar tarifa a ${n}`),
    saveAssign: (n: number) => plural(n, "Asignar tarifa", `Asignar tarifa a ${n}`),
    saving: "Guardando…",
    saved: (n: number) => plural(n, "Tarifa cambiada a 1 operador", `Tarifa cambiada a ${n} operadores`),
    savedAssign: (n: number) =>
      plural(n, "Tarifa asignada a 1 operador", `Tarifa asignada a ${n} operadores`),
    partial: (n: number) => plural(n, "1 operador no cambió", `${n} operadores no cambiaron`),
    failed: "No se pudo cambiar la tarifa",
    version: (name: string, version: number) => `${name} · versión ${version}`,
  },
  deactivate: {
    title: "Desactivar tarifa",
    noImpact: "Nadie la usa hoy ni tiene asignaciones programadas. Deja de ofrecerse para asignar.",
    loading: "Revisando quién la usa…",
    impactError: "No pudimos revisar quién la usa. Si la desactivas, sus operadores se pueden quedar sin tarifa.",
    impact: (n: number, date: string) =>
      plural(n, `1 operador se queda sin tarifa desde ${date}.`, `${n} operadores se quedan sin tarifa desde ${date}.`),
    scheduled: (n: number) =>
      plural(n, "Además, 1 asignación programada no empezará.", `Además, ${n} asignaciones programadas no empezarán.`),
    since: (date: string) => `desde ${date}`,
    recommended: "Cambiarles la tarifa primero",
    confirm: "Desactivar de todos modos",
    confirmPlain: "Desactivar",
    pending: "Desactivando…",
    cancel: "Cancelar",
    today: "hoy",
  },
  detail: {
    breadcrumbRoot: "Pagos a operadores",
    breadcrumbTariffs: "Tarifas",
    version: (n: number) => `Versión ${n}`,
    status: {
      active: "Activa",
      draft: "Borrador",
      inactive: "Inactiva",
      superseded: "Reemplazada",
    },
    assign: "Asignar operadores",
    activate: "Activar",
    edit: "Editar",
    view: "Ver configuración",
    formula: "Cómo paga",
    operators: "Operadores que la usan",
    operatorsEmpty: "Nadie la usa hoy.",
    operatorSince: (date: string) => `desde ${date}`,
    operatorUntil: (date: string) => `hasta ${date}`,
    changeTariff: "Cambiar de tarifa",
    versions: "Versiones",
    timeline: {
      title: "Tarifas en el tiempo",
      empty: "Sin tarifas en estas semanas",
      from: (date: string) => `desde ${date}`,
      until: (date: string) => `hasta ${date}`,
      unnamed: "Operador sin nombre",
      unnamedTariff: "Tarifa",
      more: (n: number) => plural(n, "Y 1 operador más en la tabla de abajo.", `Y ${n} operadores más en la tabla de abajo.`),
    },
    loadError: "No pudimos cargar la tarifa.",
    notFound: "Esta tarifa no existe o se eliminó.",
    retry: "Reintentar",
  },
  builder: {
    usedBy: (n: number) => plural(n, "La usa 1 operador", `La usan ${n} operadores`),
    lockedUsage: (n: number) =>
      plural(
        n,
        "Se usó en 1 pago. Para cambiarla se crea una versión nueva, que aplica desde que la actives; los pagos hechos no cambian.",
        `Se usó en ${n} pagos. Para cambiarla se crea una versión nueva, que aplica desde que la actives; los pagos hechos no cambian.`,
      ),
  },
} as const;
