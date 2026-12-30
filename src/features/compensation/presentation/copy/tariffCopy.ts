/**
 * Texto visible de la ficha de tarifa, «Cambiar de tarifa» y borrar o desactivar
 * (addendum ADR-0085 F8). Vocabulario D17: tarifa, versión, desde / hasta.
 */

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Fecha ya con formato; `null` = sin pagos; `undefined` = no se sabe y no se dice nada. */
type PaidUntil = string | null | undefined;
const NO_PAYMENTS = "Todavía no tiene pagos en Tlamx.";

export const tariffCopy = {
  usage: {
    usedInPayments: (n: number) => plural(n, "Se usó en 1 pago", `Se usó en ${n} pagos`),
    notUsed: "Todavía no se usa en pagos",
    usedBy: (n: number) => plural(n, "La usa 1 operador", `La usan ${n} operadores`),
    noOperators: "Nadie la usa hoy",
    hasAssignments: (n: number) =>
      plural(
        n,
        "Tiene 1 asignación, aunque ya no esté en uso",
        `Tiene ${n} asignaciones, aunque ya no estén en uso`,
      ),
    cannotDelete: "No se puede eliminar",
  },
  change: {
    title: "Cambiar tarifa",
    titleAssign: "Asignar tarifa",
    titleReassign: "Reasignar tarifa",
    titleWithName: (name: string) => `Cambiar tarifa · ${name}`,
    titleAssignWithName: (name: string) => `Asignar tarifa · ${name}`,
    titleReassignWithName: (name: string) => `Reasignar tarifa · ${name}`,
    titleMass: (n: number) => `Cambiar tarifa a ${n} operadores`,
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
    descriptionMass: "Cada uno se revisa por separado antes de guardar.",
    descriptionCurrent: (name: string, since: string, rhythm: string, paidUntil: PaidUntil) =>
      `Hoy usa ${name} desde el ${since}. Cobra ${rhythm}${
        paidUntil ? `; ya tiene pagos hasta el ${paidUntil}` : ""
      }.${paidUntil === null ? ` ${NO_PAYMENTS}` : ""}`,
    descriptionFirst: (trips: number, hire: string) =>
      `Nunca ha tenido tarifa. Alta el ${hire}. Tiene ${trips} viaje${trips === 1 ? "" : "s"} sin pagar.`,
    descriptionFirstOpen: (rhythm: string, firstUnpaid: string | null, paidUntil: PaidUntil) => {
      const facts = [
        paidUntil ? `ya tiene pagos hasta el ${paidUntil}` : null,
        firstUnpaid ? `tiene viajes sin pagar desde el ${firstUnpaid}` : null,
      ].filter(Boolean);
      return `Nunca ha tenido tarifa. Cobra ${rhythm}${
        facts.length > 0 ? `; ${facts.join(" y ")}` : ""
      }.${paidUntil === null ? ` ${NO_PAYMENTS}` : ""}`;
    },
    /** Sin vigente con historial (Reasignar): no usar «Nunca ha tenido tarifa». */
    descriptionReassign: (name: string, until: string | null, rhythm: string) =>
      until
        ? `Sin tarifa en uso; tuvo ${name} hasta el ${until}. Cobra ${rhythm}.`
        : `Sin tarifa en uso; tuvo ${name}. Cobra ${rhythm}.`,
    tariff: "Tarifa nueva",
    /** F3-P3-4 / refs: también «Tarifa nueva» al asignar. */
    tariffAssign: "Tarifa nueva",
    tariffPlaceholder: "Elige una tarifa activa",
    noTariffs: "No hay otras tarifas activas.",
    noTariffsAssign: "No hay tarifas activas. Activa una en Tarifas.",
    goToTariffs: "Ir a Tarifas",
    onlyActiveHint: "Solo aparecen las tarifas activas.",
    loadTariffsError: "No pudimos cargar las tarifas.",
    retry: "Reintentar",
    currentTariffHint: "Es la que ya tiene.",
    currentTariffDeactivated: "Es la que ya tiene. Está desactivada: no calcula pagos.",
    currentTariffSuperseded:
      "Es la que ya tiene. Hay una versión nueva; esta sigue pagando hasta que la cambies.",
    usedBy: (n: number) => plural(n, "1 la usa", `${n} la usan`),
    from: "Desde",
    fromUnpaidPeriod: (date: string) => `${date} · periodo sin pagar`,
    fromNextPeriod: (date: string) => `${date} · siguiente`,
    fromOther: "Otra fecha",
    fromOtherWithDate: (date: string) => `Otra fecha: ${date}`,
    fromFirstTrip: (date: string) => `${date} · su primer viaje`,
    fromPeriodStart: (date: string) => `Desde el inicio del periodo, ${date}`,
    fromCurrentPeriod: (date: string) => `${date} · periodo actual`,
    fromEachUnpaid: "Su periodo sin pagar",
    fromSameDate: "Una misma fecha",
    fromHint:
      "Los cambios empiezan al inicio de un periodo de pago. No puede ser antes del día mínimo: los días ya pagados no cambian.",
    fromHintMin: (date: string, paidUntil: PaidUntil) =>
      `Los cambios empiezan al inicio de un periodo de pago. No puede ser antes del ${date}${
        paidUntil ? `: ya tiene pagos hasta el ${paidUntil} y eso no cambia` : ""
      }.`,
    /** Sin pagos en Tlamx. */
    fromHintNoPayments: "Puede empezar en cualquier periodo desde su ingreso.",
    fromHintFirstTrip: "Sugerimos el del primer viaje sin pagar.",
    fromHintMid: "Elegiste una fecha que no es inicio de periodo.",
    fromHintMass: "Cada operador usa el inicio de su periodo sin pagar, salvo que elijas una misma fecha.",
    fromSuggested: (date: string) => `desde ${date}`,
    fromTyped: (date: string) => `Desde ${date}`,
    useSuggested: "Usar la sugerida de cada uno",
    /** ST-3: por qué el botón está apagado. */
    chooseTariff: "Elige una tarifa.",
    chooseFrom: (date: string) => `Elige una fecha desde el ${date}.`,
    inUseBlocks: (tariff: string, date: string) =>
      `${tariff} ya empieza el ${date}. La nueva debe empezar después de ese día.`,
    inUseBlocksHint: (tariff: string) =>
      `El periodo actual se paga con ${tariff}. Si esa tarifa todavía no se ha usado en ningún pago, también puedes editarla en Tarifas; el cambio aplica a todos los que la tienen.`,
    startOn: (date: string) => `Empezar el ${date}`,
    /** ST-21: la misma causa en la fila de un lote. */
    inUseRow: (tariff: string, date: string) =>
      `Ya usa ${tariff} desde el ${date}. Elige una fecha posterior.`,
    nobodyChanges: (hasScheduled: boolean) =>
      hasScheduled
        ? "Nadie cambia con esta fecha. Elige otra fecha o reemplaza los cambios programados."
        : "Nadie cambia con esta fecha. Elige otra fecha.",
    previewFailed: "No se pudo revisar el cambio.",
    midPeriodTitle: (date: string, start: string, end: string) =>
      `El ${date} cae a mitad de su periodo (${start} al ${end})`,
    midPeriodBody:
      "Un periodo se paga completo con la tarifa que tenga al cerrar. ¿Desde cuándo quieres la tarifa nueva?",
    midPeriodNext: (date: string) => `Desde el ${date}, siguiente periodo`,
    midPeriodNextHint: (period: string, name: string) =>
      `El periodo ${period} se paga con ${name}.`,
    midPeriodStart: (date: string) => `Desde el ${date}, todo este periodo`,
    midPeriodStartHint: (period: string, name: string) =>
      `El periodo ${period} se paga con ${name}.`,
    whatHappens: "Qué va a pasar",
    impactClose: (name: string, date: string) =>
      `${name} termina el ${date}. Sus pagos hechos no cambian.`,
    impactCloseThroughPay: (name: string, date: string) =>
      `${name} termina el ${date}: el pago del periodo va completo con ella.`,
    impactStart: (name: string, date: string, period: string) =>
      `${name} empieza el ${date}, inicio de su periodo ${period}.`,
    impactStartFirst: (name: string, date: string) => `${name} empieza el ${date}.`,
    impactStartFirstPay: (name: string, date: string) =>
      `${name} empieza el ${date}; el primer pago del periodo se calcula con ella.`,
    impactBackward: (detail: string) => `Aplica hacia atrás: ${detail}.`,
    /** R2-6: sin conteo de viajes del API — no afirma «sus viajes». */
    impactBackwardDays: (days: number, from: string, to: string, tariff: string) =>
      `Aplica hacia atrás ${days} día${days === 1 ? "" : "s"}: lo que haya trabajado del ${from} al ${to}, aún sin pagar, se paga con ${tariff}.`,
    impactNextPay: (tariff: string) =>
      `Todo el periodo se calcula con ${tariff}.`,
    impactCoverTrips: (detail: string) => `Se cubren sus ${detail}.`,
    impactPendingPeriod: (
      period: string,
      opts: { hasSalary?: boolean; periodClosed?: boolean } = {},
    ) => {
      const closed = opts.periodClosed ? " que ya cerró" : "";
      const salary = opts.hasSalary ? ", con el sueldo que le corresponda" : "";
      return `El periodo ${period}${closed} aparece en Pagos como pendiente${salary}.`;
    },
    impactNote: "La nota queda en el historial de la asignación.",
    paidLabel: "ya pagado",
    noEnd: "sin fin",
    rhythm: {
      weekly: "semanal",
      biweekly: "quincenal",
      monthly: "mensual",
    },
    note: "Nota",
    noteOptional: "(opcional)",
    notePlaceholder: "Por qué cambia, para el historial",
    groupWillChange: "Se cambian",
    groupReview: "Se cambia, pero revisa",
    groupConflict: "Con conflicto",
    groupSkip: "No se cambian",
    firstTariffRow: (date: string) => `Primera tarifa: cubre sus viajes sin pagar desde el ${date}.`,
    massPartialNote: "Si uno falla al guardar, los demás se guardan igual.",
    replaceScheduled: "Reemplazar el programado",
    replaceScheduledHint: (name: string, date: string) =>
      `Ya tiene ${name} programada desde el ${date}.`,
    replaceScheduledDone: "Se cancela el programado y se aplica el cambio.",
    concurrentTitle: (name: string) => `La tarifa de ${name} cambió mientras revisabas`,
    concurrentBody:
      "Alguien más guardó un cambio para esta persona hace un momento. Revisa cómo quedó antes de guardar el tuyo.",
    concurrentRefresh: "Ver cómo quedó",
    periodMismatch: (rhythm: string) =>
      `Esta tarifa tiene conceptos de otro ritmo de pago. El operador cobra ${rhythm}.`,
    periodMismatchGeneric: "Esta tarifa tiene conceptos de otro ritmo de pago.",
    notPayable:
      "Esa tarifa no es pagable. Actívala en Tarifas o elige otra activa.",
    timeline: "Así queda",
    noTariff: "Sin tarifa en estas fechas",
    skipped: "No entra",
    cancel: "Cancelar",
    save: (n: number) => plural(n, "Cambiar tarifa", `Cambiar ${n} operadores`),
    saveFrom: (date: string) => `Cambiar tarifa desde el ${date}`,
    saveAssign: (n: number) => plural(n, "Asignar tarifa", `Asignar tarifa a ${n}`),
    saving: "Guardando…",
    saved: (n: number) => plural(n, "Tarifa cambiada a 1 operador", `Tarifa cambiada a ${n} operadores`),
    savedAssign: (n: number) =>
      plural(n, "Tarifa asignada a 1 operador", `Tarifa asignada a ${n} operadores`),
    partial: (n: number) => plural(n, "1 operador no cambió", `${n} operadores no cambiaron`),
    failed: "No se guardó la tarifa nueva",
    /** ST-6: el reemplazo es todo o nada por operador; se muestra ya confirmado con el servidor. */
    scheduledKept: (name: string) =>
      `El cambio programado de ${name} sigue como estaba. Vuelve a intentarlo.`,
    savedSome: (changed: number, total: number, names: string) =>
      `Se cambió a ${changed} de ${total} operadores. Faltan: ${names}. Vuelve a guardar para terminar.`,
    unconfirmedTitle: "No pudimos confirmar si se guardó",
    unconfirmed: "Revisa tu conexión y vuelve a intentarlo. Lo que ya se guardó no se repite.",
    /** R2-4: siempre mostrar versión en etiquetas de tarifa. */
    version: (name: string, version: number) => `${name} v${version}`,
    /** R2-5: etiqueta corta para tramos estrechos de timeline. */
    versionShort: (name: string, version: number) => {
      const parts = name.trim().split(/\s+/);
      const short =
        parts.length <= 1
          ? name
          : parts[0]!.length >= 4
            ? parts[0]!
            : parts.slice(0, 2).join(" ");
      return `${short} v${version}`;
    },
    versionLong: (name: string, version: number) => `${name} · versión ${version}`,
  },
  deactivate: {
    title: "Desactivar tarifa",
    titleNamed: (name: string) => `¿Desactivar ${name}?`,
    noImpact: "Nadie la usa hoy ni tiene asignaciones programadas. Deja de ofrecerse para asignar.",
    loading: "Revisando quién la usa…",
    impactError: "No pudimos revisar quién la usa. Si la desactivas, sus operadores se pueden quedar sin tarifa.",
    impact: (n: number, date: string) =>
      plural(n, `1 operador se queda sin tarifa desde ${date}.`, `${n} operadores se quedan sin tarifa desde ${date}.`),
    impactAlert: (active: number, scheduled: number) => {
      const parts: string[] = [];
      if (active > 0) parts.push(plural(active, "1 operador", `${active} operadores`));
      if (scheduled > 0) parts.push(plural(scheduled, "1 programado", `${scheduled} programados`));
      const who = parts.join(" y ");
      return `${who} se quedan sin tarifa desde hoy`;
    },
    impactAlertBody:
      "Una tarifa desactivada no calcula pagos, tampoco los periodos que aún no se pagan. Sus pagos quedarían en «Requieren atención» hasta que les cambies la tarifa.",
    scheduled: (n: number) =>
      plural(n, "Además, 1 asignación programada no empezará.", `Además, ${n} asignaciones programadas no empezarán.`),
    since: (date: string) => `desde ${date}`,
    recommended: "Cambiarles la tarifa primero",
    recommendedHint:
      "Eliges la tarifa nueva; la desactivas cuando ya nadie la use.",
    confirm: "Desactivar de todos modos",
    confirmHint: "Los pagos ya hechos no cambian. Puedes activarla de nuevo después.",
    confirmPlain: "Desactivar",
    chooseNew: "Elegir tarifa nueva",
    pending: "Desactivando…",
    cancel: "Cancelar",
    today: "hoy",
  },
  detail: {
    breadcrumbRoot: "Pagos a operadores",
    breadcrumbTariffs: "Tarifas",
    version: (n: number) => `Versión ${n}`,
    /** Subtítulo de cabecera Tar-Ficha (uso fuera de «Cómo paga»). */
    headerSubtitle: (version: number, operators: number, payments: number | undefined) => {
      const parts = [`Versión ${version}`];
      parts.push(
        operators > 0
          ? plural(operators, "la usa 1 operador", `la usan ${operators} operadores`)
          : "nadie la usa hoy",
      );
      if (payments !== undefined) {
        parts.push(
          payments > 0
            ? plural(payments, "se usó en 1 pago", `se usó en ${payments} pagos`)
            : "todavía no se usa en pagos",
        );
      }
      return parts.join(" · ");
    },
    status: {
      active: "Activa",
      draft: "Borrador",
      inactive: "Inactiva",
      superseded: "Reemplazada",
    },
    assign: "Asignar a operadores",
    activate: "Activar",
    edit: "Editar",
    view: "Ver configuración",
    viewFullConfig: "Ver configuración completa",
    formula: "Cómo paga",
    paysRhythm: {
      weekly: "Cobra semanal",
      biweekly: "Cobra quincenal",
      monthly: "Cobra mensual",
    },
    operators: "Operadores",
    operatorsEmpty: "Nadie la usa hoy.",
    operatorsCurrent: "Actuales",
    operatorsPrevious: "Anteriores",
    operatorsColName: "Nombre",
    operatorsColSince: "Con esta tarifa",
    operatorsColNextChange: "Próximo cambio",
    operatorsColNextPay: "Próximo pago",
    operatorsColStatus: "Estado",
    operatorsColAction: "Acción",
    operatorSince: (date: string) => `desde ${date}`,
    operatorUntil: (date: string) => `hasta ${date}`,
    nextChangeTo: (name: string, version: number, date: string) =>
      `pasa a ${name} v${version} · ${date}`,
    nextChangeUntil: (date: string) => `hasta el ${date}`,
    nextChangeStarts: (date: string) => `empieza el ${date}`,
    nextChangeEmpty: "—",
    nextPayEmpty: "—",
    viewScheduled: "Ver cambio",
    noAssignCandidates:
      "No hay operadores sin tarifa. Elige a quién asignar desde Operadores.",
    changeTariff: "Cambiar tarifa",
    changeTariffMany: "Cambiar tarifa a varios",
    versions: "Versiones",
    versionsHint:
      "Una versión usada en pagos no se edita: tus cambios se guardan como versión nueva y nadie se cambia solo.",
    versionsReviewActivate: "Revisar y activar",
    versionsView: "Ver",
    versionsYouAreHere: "estás viendo esta",
    versionsInUse: (n: number) => plural(n, "1 en uso", `${n} en uso`),
    versionsScheduled: (n: number) => plural(n, "1 programado", `${n} programados`),
    versionsStillOn: (n: number) =>
      plural(n, "1 sigue con ella", `${n} siguen con ella`),
    versionsUsedIn: (n: number) => plural(n, "se usó en 1 pago", `se usó en ${n} pagos`),
    versionsActiveSince: (date: string) => `Activa desde el ${date}`,
    versionsSupersededOn: (date: string) => `Reemplazada el ${date}`,
    versionsCreatedBy: (who: string, date: string) => `Creada por ${who} el ${date}`,
    versionsCreatedOn: (date: string) => `Creada el ${date}`,
    versionsStillPays: "sigue pagando a quien la tenga",
    activity: "Actividad",
    activityEmpty: "Sin actividad registrada.",
    activityViewAll: "Ver todo",
    supersededBannerTitle: (activeVersion: number, date: string | null) =>
      date
        ? `La v${activeVersion} reemplazó a esta versión el ${date}`
        : `La v${activeVersion} reemplazó a esta versión`,
    supersededMigrate: (n: number, version: number) =>
      plural(n, `Pasar al 1 a la v${version}`, `Pasar a los ${n} a la v${version}`),
    supersededMigrateBody: (n: number, version: number) =>
      plural(
        n,
        `1 operador sigue cobrando con esta versión. No se cambia solo: pásalo cuando quieras y empieza la v${version} en su periodo sin pagar.`,
        `${n} operadores siguen cobrando con esta versión. No se cambian solos: pásalos cuando quieras y cada uno empieza la v${version} en su periodo sin pagar.`,
      ),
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
  },
  /** TEC-A F3 · Operate-Asig-Programado */
  scheduled: {
    title: (name: string) => `Cambio programado · ${name}`,
    description: (fromName: string, toName: string) =>
      `Pasa de ${fromName} a ${toName}.`,
    descriptionToOnly: (toName: string) => `Empieza ${toName}.`,
    starts: "Empieza",
    keepCurrent: (date: string) => `${date}, como está`,
    nextPeriod: (date: string) => date,
    otherPeriod: (rhythm: string) =>
      rhythm === "biweekly"
        ? "Otra quincena"
        : rhythm === "monthly"
          ? "Otro mes"
          : "Otra semana",
    otherDateLabel: "Fecha (inicio de periodo)",
    periodHint: (kind: string, currentName: string) =>
      `Las opciones son inicios de ${kind}. Hasta que empiece, sigue con ${currentName}.`,
    periodKind: {
      weekly: "semana (lun–dom)",
      biweekly: "quincena",
      monthly: "mes",
    },
    periodPhrase: (kind: string, start: string, end: string) => {
      if (kind === "biweekly") return `Quincena del ${start} al ${end}`;
      if (kind === "monthly") return `Mes del ${start} al ${end}`;
      return `Semana del ${start} al ${end}`;
    },
    whatHappens: "Qué va a pasar",
    keepsUntil: (name: string, date: string) =>
      `${name} sigue hasta el ${date}.`,
    startsAlone: (name: string, date: string) =>
      `${name} empieza sola el ${date}.`,
    cancelTitle: "Cancelar el cambio",
    cancelHint: (name: string) =>
      `Sigue con ${name} sin fecha de fin. Queda en el historial que se canceló.`,
    cancelAction: "Cancelar cambio",
    cancelPending: "Cancelando…",
    close: "Cerrar",
    save: "Guardar fecha",
    saving: "Guardando…",
    saved: "Fecha del cambio actualizada",
    cancelled: "Cambio programado cancelado",
    failed: "No se pudo actualizar el cambio programado",
    cancelFailed: "No se pudo cancelar el cambio programado",
    noScheduled: "Ya no hay un cambio programado para este operador.",
  },
} as const;
