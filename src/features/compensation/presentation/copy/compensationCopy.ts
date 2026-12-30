export const compensationCopy = {
  hub: {
    title: "Tarifas de pago",
    description:
      "Define pago por viaje, rutas fijas y prestaciones. El sueldo base no se captura aquí: va en Empleados.",
    settlementsBridge: "Al armar el pago se usa la tarifa asignada al operador.",
    settlementsLink: "Ir a Pagos a operadores",
    guideTitle: "Cómo dejar listo el pago a operadores",
    tabs: {
      templates: "Tarifas",
      corridors: "Rutas con tarifa fija",
    },
    steps: [
      "Crea una tarifa (sin sueldo: ese va en Empleados)",
      "Define cómo se paga (reglas o rutas fijas)",
      "Asigna operadores",
    ],
    readiness: {
      ariaLabel: "Estado de configuración del módulo",
      templatesActiveLabel: "tarifas activas",
      templatesIncompleteLabel: "sin pago definido",
      corridorsActiveLabel: "rutas con tarifa fija",
      assignmentsActiveLabel: "operadores con tarifa",
    },
    employeeAssignBanner: {
      title: "Este operador aún no tiene tarifa de pago",
      description:
        "Llegó desde Pagos a operadores sin una tarifa en uso. Elige abajo una tarifa lista para armar el pago y asígnala, o crea una nueva.",
      descriptionNamed:
        "{{name}} no tiene una tarifa de pago en uso. Elige abajo una tarifa lista para armar el pago y asígnala, o crea una nueva.",
      assignAction: "Asignar a esta tarifa",
      createAction: "Crear tarifa primero",
      dismissAction: "Cerrar aviso",
      periodContextHint: (periodStart: string, periodEnd: string) =>
        `Período del pago a cubrir: ${periodStart} – ${periodEnd}. Al asignar, el «desde» debe ser el inicio de ese período o antes.`,
    },
  },
  templates: {
    title: "Tarifas de pago",
    description:
      "Reglas de pago por viaje, rutas fijas y prestaciones reutilizables. El sueldo base se captura en Empleados, no en la tarifa.",
    create: "Nueva tarifa",
    emptyTitle: "Aún no hay tarifas de pago",
    emptyDescription:
      "Crea la primera (cubre viajes y prestaciones; el sueldo va en Empleados), define cómo se paga y asígnala.",
    loadErrorTitle: "No se pudieron cargar las tarifas",
    loadError: "Intenta de nuevo. Si persiste, vuelve más tarde.",
    retry: "Reintentar",
    searchPlaceholder: "Buscar por nombre…",
    filters: {
      statusPlaceholder: "Estado",
      statusGroupAria: "Filtrar tarifas por estado",
      current: "En uso",
      active: "Activas",
      draft: "Borradores",
      withoutOperators: "Sin operadores",
      superseded: "Reemplazadas",
      deactivated: "Desactivadas",
      all: "Todas",
      inactive: "Reemplazadas o desactivadas",
      chipLabel: (value: string) => `Estado: ${value}`,
      /** Pie Tar-Lista. */
      enUsoHint:
        "«En uso» = tiene operadores hoy, sea activa o reemplazada. La fila abre la ficha.",
    },
    /** ST-19: hay tarifas, pero ninguna con el filtro o la búsqueda. */
    filteredEmpty: {
      title: "No hay tarifas con estos filtros",
      description: "Cambia la búsqueda o el estado, o míralas todas.",
      viewAll: "Ver todas",
    },
    currentEmpty: {
      title: "No hay tarifas en uso",
      description:
        "Las tarifas desactivadas y las reemplazadas sin operadores están en «Todas».",
      viewAll: "Ver todas",
    },
    family: {
      otherVersions: (count: number) => `Otras versiones (${count})`,
      hideOtherVersions: "Ocultar otras versiones",
      otherVersionsAria: (name: string, count: number) =>
        `Ver otras versiones de ${name} (${count})`,
      hideOtherVersionsAria: (name: string) => `Ocultar otras versiones de ${name}`,
      supersededOperators: (count: number) =>
        count === 1
          ? "1 operador sigue con una versión reemplazada"
          : `${count} operadores siguen con una versión reemplazada`,
      supersededOperatorsTooltip: (current: number, scheduled: number) =>
        `${current} cobran hoy${scheduled > 0 ? ` y ${scheduled} empiezan después` : ""} con una versión reemplazada. Para que cobren con esta versión, asígnalos aquí indicando desde qué fecha.`,
      loadError: "No se pudieron cargar las versiones.",
      retry: "Reintentar",
      empty: "Sin otras versiones todavía.",
    },
    columns: {
      name: "Tarifa",
      status: "Estado",
      summary: "Cómo paga",
      operators: "La usan",
      payments: "Pagos",
      actions: "Acciones",
    },
    tabs: {
      tariffs: (n: number) => `Tarifas · ${n}`,
      routes: (n: number) => `Rutas con tarifa fija · ${n}`,
    },
    listTabTariffs: "Tarifas",
    listTabRoutes: "Rutas con tarifa fija",
    statusLine: {
      needsPayment: "Falta definir el pago",
      readyToActivate: "Lista para activar",
      supersededPaying: (count: number) =>
        count === 1
          ? "Paga a 1 operador hasta que lo reasignes"
          : `Paga a ${count} operadores hasta que los reasignes`,
      supersededNone: "Sin operadores asignados",
      supersededScheduled: (count: number) =>
        `${count} ${count === 1 ? "programado" : "programados"}`,
      deactivated: "No calcula pagos",
    },
    rowAriaLabel: (name: string, version: number) =>
      `Abrir la tarifa ${name} v${version}`,
    listSummary: {
      perKm: (routeType: string, amount: string) => `${routeType} ${amount}/km`,
      perTrip: (routeType: string, amount: string) => `${routeType} ${amount}/viaje`,
      percentage: (routeType: string, percent: string) => `${routeType} ${percent}% del flete`,
      noPay: (routeType: string) => `${routeType} sin pago por viaje`,
      oneCorridor: (amount: string) => `1 ruta fija ${amount}`,
      corridorRange: (count: number, min: string, max: string) =>
        `${count} rutas fijas ${min}–${max}`,
      corridorSame: (count: number, amount: string) => `${count} rutas fijas ${amount} c/u`,
      allowances: (count: number) =>
        `+${count} ${count === 1 ? "pago fijo" : "pagos fijos"}`,
      deductions: (count: number) =>
        `−${count} ${count === 1 ? "deducción" : "deducciones"}`,
      tooltipTitle: "Cómo se paga",
      tooltipMinimum: (amount: string) => `Mínimo garantizado ${amount}`,
      tooltipCorridor: (name: string, route: string, amount: string) =>
        `${name}: ${route} · ${amount}`,
      tooltipCorridorInactive: "(inactiva)",
      tooltipAllowance: (label: string, amount: string, period?: string) =>
        period ? `${label}: ${amount} · ${period}` : `${label}: ${amount}`,
      tooltipDeduction: (label: string, amount: string, period?: string) =>
        period ? `${label}: −${amount} · ${period}` : `${label}: −${amount}`,
      allowanceFallback: "Pago fijo",
      deductionFallback: "Deducción",
    },
    status: {
      draft: "Borrador",
      active: "Activa",
      inactive: "Inactiva",
      superseded: "Reemplazada",
      deactivated: "Desactivada",
    },
    statusTooltips: {
      superseded:
        "Ya hay otra versión activa de esta tarifa. Esta sigue calculando el pago de los operadores asignados a ella hasta que los reasignes.",
      deactivated:
        "No calcula pagos, ni siquiera de los operadores que sigan asignados a ella.",
    },
    versionLabel: (version: number) => `v${version}`,
    operatorsCount: (count: number) =>
      `${count} ${count === 1 ? "operador" : "operadores"}`,
    operatorsScheduled: (count: number) =>
      `+${count} ${count === 1 ? "programada" : "programadas"}`,
    operatorsTooltip: (current: number, scheduled: number) => {
      const today = `${current} ${current === 1 ? "operador cobra" : "operadores cobran"} con esta versión hoy.`;
      if (scheduled <= 0) return today;
      return `${today} ${scheduled} más ${scheduled === 1 ? "empieza" : "empiezan"} después.`;
    },
    summaryEmpty: "Sin configurar",
    /** Activo/inactivo de asignaciones y corredores (no el listado de tarifas). */
    active: "Activo",
    inactive: "Inactivo",
  },
  compositionCanvas: {
    blocks: {
      rules: "Reglas por ruta",
      allowances: "Prestaciones fijas (opcional)",
      corridors: "Rutas con tarifa fija",
    },
    emptyBlock: "Sin configurar",
    incompleteBadge: "Falta reglas o rutas",
    editingBadge: "Editando",
    incompleteTitle:
      "Para armar el pago, agrega reglas por ruta o vincula una ruta con tarifa fija",
    missingSteps: {
      rules: "Agrega al menos una regla por tipo de ruta (opción A)",
      corridors: "Vincula al menos una ruta con tarifa fija (opción B)",
    },
    assignHere: "Asignar operador aquí",
    corridorFallbackTitle: "Ruta vinculada",
    metrics: {
      rules: "reglas",
      allowances: "prestaciones",
      corridors: "rutas",
    },
    expandCard: "Expandir tarifa {{name}}",
    collapseCard: "Contraer tarifa {{name}}",
    panelRegionLabel: "Composición de la tarifa {{name}}",
    panel: {
      compositionTitle: "Composición",
      corridorsTitle: "Rutas vinculadas",
    },
    operatorsEditingWarning:
      "Hay cambios sin guardar en la composición. Las prestaciones de la tarifa pueden no reflejarse en overrides hasta guardar.",
    viewDetail: "Abrir detalle",
    viewDetailSr: "Abrir detalle de la tarifa {{name}}",
    viewOperators: "Gestionar operadores",
    actions: {
      edit: "Editar tarifa",
      duplicate: "Duplicar tarifa",
      save: "Guardar",
      savePending: "Guardando…",
      cancelEdit: "Cancelar",
      duplicateSuffix: "(copia)",
    },
  },
  builder: {
    backLabel: "Pagos a operadores / Tarifas",
    crumbsTariffs: "Tarifas",
    crumbsPayments: "Pagos a operadores",
    sectionsAriaLabel: "Secciones de la tarifa",
    formulaAriaLabel: "Cómo se calcula el pago (secciones de la tarifa)",
    inspectorTitle: "Así le pagas",
    canvasAriaLabel: "Área de trabajo de la tarifa",
    collapseInspectorLabel: "Ocultar resumen",
    pageDescription:
      "Define cuánto se paga a los operadores con esta tarifa.",
    /** TEC-B F6 · borrador vN>1 con versión activa en la familia. */
    replacesActiveSubtitle: (version: number, operatorsInUse: number) =>
      `Reemplazará a la v${version} (${operatorsInUse} en uso). Nadie se cambia solo.`,
    changeAgainstVersion: (version: number) => `Cambió contra la v${version}`,
    changesAgainstTitle: (version: number) => `Cambios contra la v${version}`,
    changesAgainstSubtitle: "la que está en uso",
    formulaChangeCount: (count: number) =>
      count === 1 ? "1 cambio" : `${count} cambios`,
    /** Diferencia de «Recibe el operador» contra la versión en uso. */
    formulaDelta: (amount: string, version: number) => `${amount} contra la v${version}`,
    /** Un texto por cambio en «Cambios contra la vN» (PRD F6 §E). */
    changes: {
      unitPerKm: "por km",
      unitFreight: "del flete",
      unitPerTrip: "por viaje",
      noAmount: "sin monto",
      valueChanged: (label: string, before: string, after: string) =>
        `${label}: ${before} → ${after}.`,
      ruleAdded: (label: string, pay: string) => `${label}: regla nueva, ${pay}.`,
      ruleRemoved: (label: string, pay: string) =>
        `${label}: ya no paga por viaje (pagaba ${pay}).`,
      minimumSame: (amount: string) => `El mínimo de ${amount} no cambia.`,
      minimumChanged: (before: string, after: string) =>
        `mínimo de ${before} → ${after} por viaje.`,
      minimumNew: (amount: string) => `mínimo nuevo de ${amount} por viaje.`,
      minimumRemoved: (amount: string) => `se quita el mínimo de ${amount}.`,
      corridorAdded: (name: string, amount: string) => `Ruta agregada: ${name}, ${amount}.`,
      corridorRemoved: (name: string, amount: string) => `Ruta quitada: ${name}, ${amount}.`,
      corridorChanged: (name: string, before: string, after: string) =>
        `Ruta ${name}: ${before} → ${after}.`,
      corridorUnknownAdded: "Una ruta con tarifa fija agregada.",
      corridorUnknownRemoved: "Una ruta con tarifa fija quitada.",
      midTrip: (before: string, after: string) =>
        `Si cambia de operador a medio viaje: ${before} → ${after}.`,
      salaryOnlyOn: "Solo sueldo: ya no paga por viaje.",
      salaryOnlyOff: "Ya no es solo sueldo.",
      allowance: {
        changed: (label: string, before: string, after: string) =>
          `${label}: ${before} → ${after}.`,
        added: (label: string, amount: string | null) =>
          amount
            ? `${label}: pago fijo nuevo de ${amount}.`
            : `${label}: pago fijo nuevo, sin monto.`,
        removed: (label: string, amount: string | null) =>
          `${label}: ya no se paga (${amount ? `era ${amount}` : "sin monto"}).`,
      },
      deduction: {
        changed: (label: string, before: string, after: string) =>
          `${label}: descuento de ${before} → ${after}.`,
        added: (label: string, amount: string | null) =>
          amount
            ? `${label}: descuento nuevo de ${amount}.`
            : `${label}: descuento nuevo, sin monto.`,
        removed: (label: string, amount: string | null) =>
          `${label}: ya no se descuenta (${amount ? `era ${amount}` : "sin monto"}).`,
      },
      renamed: (before: string, after: string, amounts: [string, string] | null) =>
        `«${before}» ahora se llama «${after}»${
          amounts ? `: ${amounts[0]} → ${amounts[1]}` : ""
        }.`,
      period: (before: string, after: string) => `periodo ${before} → ${after}.`,
      paymentPeriod: (before: string, after: string) =>
        `Ritmo de pago: ${before} → ${after}.`,
      name: (before: string, after: string) => `Nombre: «${before}» → «${after}».`,
    },
    editDraftVersion: (version: number) => `Editar el borrador v${version}`,
    lockedUsedTitle: (version: number, settlements: number) =>
      settlements === 0
        ? `La v${version} ya se usó en pagos: no se edita`
        : settlements === 1
          ? `La v${version} ya se usó en 1 pago: no se edita`
          : `La v${version} ya se usó en ${settlements} pagos: no se edita`,
    lockedUsedDescriptionWithDraft: (draftVersion: number) =>
      `Para no cambiar pagos ya hechos, los cambios van en una versión nueva. Ya hay un borrador v${draftVersion}.`,
    lockedUsedDescriptionCreate:
      "Para no cambiar pagos ya hechos, los cambios van en una versión nueva.",
    backToFicha: "Volver a la ficha",
    weekCompareColumn: (version: number) => `v${version}`,
    weekCompare: {
      onlyIn: (version: number) => `Solo en la v${version}`,
      formerly: (label: string) => `Antes «${label}»`,
      whyBoth: (
        activeVersion: number,
        activeWhy: string,
        draftVersion: number,
        draftWhy: string,
      ) => `v${activeVersion}: ${activeWhy} · v${draftVersion}: ${draftWhy}`,
      deductionsOverflow: (version: number) =>
        `Los descuentos de la v${version} no caben completos: el pago queda en $0.00.`,
    },
    tryOperatorSheet: {
      title: "Probar con un operador real",
      description: (version: number) =>
        `Recalcula su último periodo con la v${version}, sin guardar nada.`,
      operatorLabel: "Operador",
      periodLabel: "Periodo",
      columnCurrent: (version: number) => `Con la v${version}`,
      columnCandidate: (version: number) => `Con la v${version}`,
      columnCurrentNoTariff: "Sin tarifa en uso",
      noCurrentTariffHint:
        "Este operador no tiene tarifa en uso en ese periodo. Solo se muestra el cálculo con el borrador.",
      emptyOperators: "No hay operadores con esta tarifa para probar.",
      conceptLabel: "Concepto",
      netLabel: "Recibe",
      tripsLabel: "Viajes",
      allowancesLabel: "Fijos",
      reimbursementsLabel: "Reembolsos",
      deductionsLabel: "Descuentos",
      advancesLabel: "Anticipos",
      salaryLabel: "Sueldo",
      operatorsNote: "Solo muestra operadores que cobran con esta tarifa.",
      zeroPaid: (period: string) =>
        `El periodo ${period} ya se le pagó, por eso el cálculo sale en ceros.`,
      zeroUnregistered: (period: string) =>
        `El periodo ${period} ya tiene un pago creado sin registrar, por eso el cálculo sale en ceros.`,
      zeroBeforeHire: (hireDate: string, period: string) =>
        `Ingresó el ${hireDate}, después del periodo ${period}, por eso el cálculo sale en ceros.`,
      deltaHint: (amount: string) => `${amount} en el periodo.`,
      tryAnother: "Probar con otro",
      done: "Listo",
      loading: "Calculando…",
      errorTitle: "No se pudo calcular la vista previa",
      pickOperator: "Elige un operador",
    },
    statusLabels: {
      complete: "completo",
      partial: "parcial",
      empty: "vacío",
    },
    discard: "Descartar",
    save: "Guardar",
    activate: "Activar tarifa",
    activateWaitsForSave: "«Activar» espera a que guardes.",
    /** F5 R3 — Contador guarda; Activar solo Admin/Gerente (Roles.dc.html). */
    activateNeedsRole: (version: number) =>
      `Un administrador o gerente activa la v${version} desde la ficha.`,
    notFoundTitle: "Tarifa no encontrada",
    notFoundDescription: "La tarifa no existe o no tienes acceso.",
    loadingLabel: "Cargando tarifa…",
    noPermissionTitle: "Sin permiso para editar",
    noPermissionDescription: "Necesitas permiso de actualización en pagos a operadores.",
    sections: {
      trips: "Por cada viaje",
      allowances: "Fijos por pago",
      deductions: "Descuentos",
      /** @deprecated F1: unificado en trips */
      payment: "Por cada viaje",
      corridors: "Rutas con tarifa fija",
    },
    formulaTerms: {
      tripsLabel: "1 · Por cada viaje",
      tripsValueEmpty: "Sin configurar",
      tripsValueConfigured: "Ruta fija o clase de ruta",
      tripsSummary: (corridors: number, classes: number) => {
        const parts: string[] = [];
        if (corridors > 0) {
          parts.push(
            corridors === 1 ? "1 ruta fija" : `${corridors} rutas fijas`,
          );
        }
        if (classes > 0) {
          parts.push(classes === 1 ? "1 clase" : `${classes} clases`);
        }
        return parts.length > 0 ? parts.join(" · ") : "vacío";
      },
      tripsSalaryOnly: "Solo sueldo (sin pago por viaje)",
      allowancesLabel: "2 · Fijos por pago",
      allowancesValueEmpty: "Sin configurar",
      perPeriod: { weekly: "por semana", biweekly: "por quincena", monthly: "por mes" },
      allowancesValue: (amount: string, period: string) => `${amount} ${period}`,
      allowancesSummary: (count: number) =>
        count === 0 ? "vacío" : count === 1 ? "1 concepto" : `${count} conceptos`,
      deductionsLabel: "3 · Descuentos",
      deductionsValueEmpty: "Sin configurar",
      deductionsValue: (amount: string, period: string) => `${amount} ${period}`,
      deductionsSummary: (count: number) =>
        count === 0 ? "opcional" : count === 1 ? "1 concepto" : `${count} conceptos`,
      resultLabel: "Recibe el operador",
      resultEmpty: "—",
      resultSummary: {
        weekly: "en la semana de ejemplo",
        biweekly: "en la quincena de ejemplo",
        monthly: "en el mes de ejemplo",
      },
      resultSummaryEmpty: "completa la fórmula",
    },
    tripsDescription:
      "Cada viaje se paga una sola vez. Tlamx revisa en este orden y usa la primera regla que coincide.",
    tripStep1Title: "¿Es una ruta con tarifa fija?",
    tripStep1Description:
      "Si el origen y el destino coinciden, se paga el importe de la ruta y no se revisa la clase.",
    tripStep1Add: "Agregar ruta",
    tripStep1Columns: {
      route: "Ruta",
      matchBy: "Coincide por",
      pays: "Paga",
    },
    tripStep1Empty: "Sin rutas asignadas. Agrega una del tabulador.",
    tripStep1LockedEmpty: "Esta versión no tiene rutas con tarifa fija.",
    tripStep1LockedUnresolved:
      "Las rutas con tarifa fija de esta versión no se pueden mostrar ahora.",
    tripStep1Remove: "Quitar",
    tripStep1SheetTitle: "Agregar ruta",
    tripStep1SheetDescription:
      "Busca y marca las rutas fijas que aplican a esta tarifa.",
    tripStep1SheetDone: "Listo",
    tripConnector: "Si no coincide con ninguna ruta",
    tripStep2Title: "Paga según la clase de ruta del viaje",
    tripStep2Description:
      "La clase se elige al despachar el viaje. Una regla por clase.",
    tripStep3Title: "Si cambia de operador a medio viaje",
    emptyRuleCopy: "Sin regla: estos viajes pagan $0 por viaje.",
    addRule: "Agregar regla",
    editRule: "Editar",
    doneRule: "Listo",
    ruleFormaLabel: "Forma de pago",
    ruleTarifaLabel: "Tarifa",
    ruleMinimumLabel: "Mínimo garantizado",
    ruleMinimumHint: "Se paga si el cálculo queda abajo.",
    rateSuffixKm: "MXN / km",
    rateSuffixPct: "%",
    rateSuffixFixed: "MXN",
    frequentPairSuggest: (route: string, count: number) =>
      `${route} tuvo ${count} viajes en los últimos 90 días y no tiene tarifa fija.`,
    frequentPairAdd: "Agregar",
    minimumChart: {
      title: "Cómo se comporta según la distancia",
    },
    paysHowTitle: "Así le pagas",
    paysHowSubtitle: "Lo que esta tarifa dice, en palabras.",
    weekExampleTitle: {
      weekly: "Semana de ejemplo",
      biweekly: "Quincena de ejemplo",
      monthly: "Mes de ejemplo",
    },
    weekExampleSubtitle: "Viajes de muestra · se recalcula al editar",
    weekExampleSubtitleLocked: "Viajes de muestra",
    /** Toggle de la semana de ejemplo: lista corta ↔ lista completa (no edita viajes reales). */
    weekShowFewerTrips: "Mostrar menos viajes",
    weekShowMoreTrips: "Mostrar más viajes",
    /** @deprecated Usar weekShowFewerTrips / weekShowMoreTrips */
    weekChangeTrips: "Mostrar menos viajes",
    weekTryOperator: "Probar con un operador real",
    weekTrySaveFirst:
      "Guarda los cambios para probarlos: el cálculo usa la versión guardada.",
    weekFooter: (n: number) =>
      `Ejemplo con ${n} viajes de muestra. El pago real sale de la liquidación del periodo.`,
    weekGroupTrips: "Viajes",
    weekGroupAllowances: "Fijos por pago",
    weekGroupDeductions: "Descuentos",
    weekTotalLabel: "Recibe el operador",
    salaryNoteFooter:
      "¿Y el sueldo base? El sueldo y su ritmo viven en la ficha de cada operador (Operadores) y se suman al armar el pago.",
    periodMismatchField: (rhythm: string) => `No coincide con el ritmo ${rhythm}`,
    periodMismatchAlert: (count: number, rhythm: string) =>
      count === 1
        ? `1 operador asignado tiene ritmo ${rhythm}. Usa ese ritmo con el monto equivalente o crea una tarifa aparte.`
        : `${count} operadores asignados tienen ritmo ${rhythm}. Usa ese ritmo con el monto equivalente o crea una tarifa aparte.`,
    paymentDescription:
      "Cada clase de ruta puede tener su propia regla de pago. Debe coincidir con la clase elegida al despachar el viaje. Ejemplo: Foráneo a $3.00 por km. Solo una regla por clase.",
    duplicateRouteType:
      "Ya hay una regla para esta clase de ruta. Solo se permite una por clase (Local, Foráneo o Transfer / Patio).",
    addRuleDisabledAllTypes: "Ya hay una regla para cada clase de ruta.",
    midTripPolicyLabel: "Si cambia de operador a medio viaje",
    midTripPolicyHint:
      "Cada participante cobra el viaje completo.",
    midTripPolicyHints: {
      pay_full_to_each:
        "Cada participante cobra el viaje completo.",
      split_by_assigned_km:
        "El pago se divide según los kilómetros que hizo cada operador.",
      equal_parts:
        "El pago se divide en partes iguales entre los operadores del viaje.",
      pay_only_closer:
        "Solo cobra quien cierra el viaje.",
      pay_only_dispatcher:
        "Solo cobra quien despacha el viaje.",
    } as const,
    /** @deprecated F2 cableó el motor; no mostrar nota de “aún no parte”. */
    midTripPolicyRuntimeNote: "",
    allowancesDescription:
      "Montos fijos que se suman al pago del operador en cada pago: comidas, viáticos, casetas u otros.",
    deductionsDescription:
      "Montos que se descuentan del pago del operador: fondo de ahorro, retenciones u otros.",
    advancedSectionTitle: "Descuentos",
    advancedSectionHint:
      "Montos que se descuentan del pago del operador: fondo de ahorro, retenciones u otros.",
    corridorsDescription:
      "Si el viaje coincide con una de estas rutas, se paga su tarifa fija en lugar del pago configurado arriba (regla por clase de ruta). Las prestaciones fijas y los descuentos siguen aplicando.",
    reviewIncomplete:
      "Para usar esta tarifa, agrega al menos una regla de pago por viaje, una ruta con tarifa fija, o márcala como solo sueldo.",
    reviewEmpty: "Sin configuración todavía.",
    inspectorLiveLabel: "Resumen en tiempo real",
    inspectorAllowancesHint:
      "Cada extra fijo se suma una vez por pago. El periodo indica cada cuánto aplica en la tarifa, no divide el monto.",
    inspectorDeductionsHint:
      "Los descuentos se restan del total antes de pagar al operador.",
    inspectorPrecedenceHint:
      "Si el viaje coincide con una ruta con tarifa fija, se paga esa tarifa. Si no, aplica el pago por clase de ruta.",
    completenessOk: "Tarifa lista para usar",
    statusDraft: "Borrador",
    statusActive: "Activa",
    statusInactive: "Inactiva",
    versionBadge: (version: number) => `v${version}`,
    toggleActiveLabel: "Tarifa activa",
    saveErrorTitle: "No se pudo guardar",
    lockedBannerTitle: "Esta tarifa ya fue utilizada en pagos",
    lockedBannerDescription:
      "La configuración está bloqueada. Crea una nueva versión para cambiar el pago.",
    lockedBannerAction: "Crear nueva versión",
    supersededBanner: {
      title: "Esta versión ya fue reemplazada",
      assignments: (count: number) =>
        count === 0
          ? "Hoy no tiene operadores asignados y su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión."
          : count === 1
            ? "Sigue calculando el pago de 1 operador asignado a esta versión hasta que lo reasignes, pero su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión."
            : `Sigue calculando el pago de ${count} operadores asignados a esta versión hasta que los reasignes, pero su configuración ya no se puede cambiar. Para cambiarla, crea una nueva versión.`,
      activeVersionSameName: (version: number) =>
        `La versión activa hoy es la ${version}.`,
      activeVersionRenamed: (name: string, version: number) =>
        `La versión activa hoy es ${name} versión ${version}.`,
      noActiveVersion: "Ninguna versión de esta tarifa está activa hoy.",
      openActiveVersion: (version: number) => `Abrir versión ${version}`,
    },
    deactivatedOperatorsBanner: {
      title: "Versión desactivada con operadores asignados",
      description: (count: number) =>
        count === 1
          ? "1 operador sigue asignado a esta versión y no puede cobrar con ella. Reasígnalo a otra versión para que pueda cobrar."
          : `${count} operadores siguen asignados a esta versión y no pueden cobrar con ella. Reasígnalos a otra versión para que puedan cobrar.`,
      viewOperators: "Ver operadores",
    },
    reviewSaveFirst: "Guarda los cambios antes de activar.",
    reviewNotActivatable:
      "Agrega al menos una regla de pago o una ruta con tarifa fija para poder activar.",
    activateReassignWarning:
      "Los operadores siguen en la versión anterior hasta que los reasignes a esta.",
    historyTabLabel: "Historial",
    historyVersionsTitle: "Versiones",
    historyActivityTitle: "Actividad",
    historyEmptyVersions: "Sin otras versiones todavía.",
    historyEmptyActivity: "Sin actividad registrada.",
    historyOpenVersion: "Abrir",
    historyCurrentBadge: "Actual",
    historySupersededOn: (date: string) => `Reemplazada el ${date}`,
    historyDeactivatedOn: (date: string) => `Desactivada el ${date}`,
    trySchemeTitle: "Vista previa del pago",
    trySchemeWithOperator: "Vista previa con {{name}}",
    trySchemeAssignFirst: "Asigna un operador a esta tarifa para ver la vista previa.",
    trySchemeAssignLink: "Asignar operadores",
    addDescription: "Agregar nota",
    hideDescription: "Ocultar nota",
    identityBlockAriaLabel: "Datos de la tarifa",
    /** Label del campo route_type (no confundir con Facturación del viaje / CFDI). */
    routeTypeLabel: "Clase de ruta",
    /** Labels operativos para selects del builder (no tocan enums de settlements). */
    routeTypeLabels: {
      local: "Local",
      long_haul: "Foráneo",
      transfer: "Transfer / Patio",
    },
    commissionTypeLabels: {
      rate_per_km: "Pago por kilómetro recorrido",
      percentage_of_freight: "Porcentaje del flete",
      fixed_per_trip: "Importe fijo por viaje",
      none: "Sin pago por viaje",
    },
    allowanceTypeLabels: {
      meals: "Comidas",
      transport: "Transporte",
      per_diem: "Viáticos",
      lodging: "Hospedaje",
      fuel_allowance: "Combustible",
      tolls_allowance: "Casetas",
      employer_contribution: "Aportación patronal",
      other: "Otro pago fijo",
    },
    deductionTypeLabels: {
      savings_fund: "Fondo de ahorro",
      tax_withholding: "Retención de impuestos",
      union_dues: "Cuota sindical",
      equipment_rental: "Renta de equipo",
      other_deduction: "Otra deducción",
    },
    ruleRateLabels: {
      rate_per_km: "Pago por km",
      percentage_of_freight: "Porcentaje",
      fixed_per_trip: "Importe fijo",
      none: "Monto",
    },
    localNoExtraPayNote:
      "Esta clase de ruta no tiene pago por viaje (el sueldo y los pagos fijos se calculan aparte).",
    paymentSectionTitle: "Pago por viaje",
    allowancesSectionTitle: "Extras fijos",
    deductionsSectionTitle: "Descuentos",
    corridorsSectionTitle: "Rutas con tarifa fija",
    noPaymentRules: "Sin pagos por clase de ruta",
    noAllowances: "Sin pagos fijos",
    noDeductions: "Sin deducciones",
    noCorridors: "Sin rutas con tarifa fija",
  },
  operatorsSheet: {
    title: (name: string, version: number) => `Operadores — ${name} versión ${version}`,
    description:
      "Operadores asignados a esta versión, con su desde y hasta. Desde aquí puedes asignar varios a la vez.",
    supersededNotice: {
      stillPaying:
        "Esta versión ya fue reemplazada, pero hay operadores que todavía cobran o cobrarán con ella. Para que cobren con la versión activa, asígnalos desde esa versión indicando desde qué fecha.",
      nonePaying: "Esta versión ya fue reemplazada y ningún operador cobra con ella.",
      history: "Las asignaciones de abajo se conservan como historial.",
    },
    deactivatedNotice:
      "Esta versión está desactivada y no calcula pagos, ni siquiera de los operadores asignados aquí. Asígnalos a otra versión para que puedan cobrar.",
    focusNotice: {
      title: (name: string) => `Asignación de ${name}`,
      untitled: "Asignación del operador",
      description: (origin: string, effectiveFrom: string | null) =>
        `Para que cobre con ${origin}${effectiveFrom ? ` desde el ${effectiveFrom}` : ""}, desactiva esta asignación desde el menú ··· de su fila. Si tiene días ya liquidados, el sistema te dirá desde qué fecha puedes cerrarla.`,
      originFallback: "la otra versión",
      done: "Listo: su asignación en esta versión quedó desactivada. Vuelve para asignarlo.",
      notFound:
        "No encontramos esa asignación en esta versión; pudo haber cambiado. Revisa la lista.",
      returnTo: (origin: string) => `Volver a ${origin}`,
      returnFallback: "Volver a la asignación masiva",
      dismiss: "Listo",
    },
  },
  templateDetail: {
    tabs: {
      configuration: "Configuración",
      operators: "Operadores",
    },
    editInHub: "Editar en tarifas",
    editConfiguration: "Editar configuración",
    batchAssign: "Asignar operadores",
    rulesTitle: "Pago por clase de ruta",
    allowancesTitle: "Pagos fijos adicionales",
    deductionsTitle: "Deducciones",
    corridorsTitle: "Rutas con tarifa fija",
    noRules: "Sin pagos por clase de ruta",
    noAllowances: "Sin pagos fijos",
    noDeductions: "Sin deducciones",
    noCorridors: "Sin rutas con tarifa fija",
    backLabel: "Tarifas de pago",
    notFoundTitle: "Tarifa no encontrada",
    notFoundDescription: "La tarifa solicitada no existe o fue eliminada.",
    configureEmptyTitle: "Configura la tarifa de pago",
    configureEmptyDescription:
      "Agrega un pago por clase de ruta o vincula rutas con tarifa fija; los pagos fijos adicionales son opcionales.",
    configureEmptyCta: "Configurar tarifa",
    readOnlyTitle: "Modo solo lectura",
    readOnlyDescription:
      "Puedes consultar la configuración; para editar necesitas permiso de actualización en pagos a operadores.",
  },
  corridors: {
    title: "Rutas con tarifa fija",
    description:
      "Catálogo de tarifas por origen y destino. Vincúlalas al editar una tarifa.",
    create: "Nueva ruta con tarifa fija",
    emptyTitle: "Sin rutas con tarifa fija",
    emptyDescription:
      "Registra trayectos origen–destino cuando no usan comisión por kilómetro.",
    searchPlaceholder: "Buscar ruta…",
    filters: {
      statusPlaceholder: "Estado",
      all: "Todos los estados",
      active: "Activas",
      inactive: "Inactivas",
      chipLabel: (value: string) => `Estado: ${value}`,
    },
    columns: {
      name: "Nombre",
      route: "Origen → destino",
      amount: "Tarifa fija",
      status: "Estado",
      actions: "Acciones",
    },
    duplicateBadge: "Duplicado",
    duplicateBannerTitle: "Rutas duplicadas",
    duplicateBanner:
      "Hay rutas con el mismo origen y destino. Solo una se aplicará en el pago (la más reciente).",
    loadErrorTitle: "No se pudieron cargar las rutas",
    loadError: "Intenta de nuevo. Si persiste, vuelve más tarde.",
    retry: "Reintentar",
    clearFilters: "Limpiar filtros",
  },
  corridorActions: {
    openMenuSr: "Abrir menú de acciones de ruta",
    edit: "Editar ruta",
    delete: "Eliminar ruta",
    deleteDialog: {
      title: "¿Eliminar ruta con tarifa fija?",
      description:
        "Solo elimina rutas que no estén vinculadas a tarifas de pago. Si está en uso, quítala de la tarifa primero.",
      confirm: "Eliminar",
      pending: "Eliminando…",
      cancel: "Cancelar",
    },
    toasts: {
      deleteSuccess: "Ruta eliminada",
      deleteError: "No se pudo eliminar la ruta",
    },
  },
  templateActions: {
    openMenuSr: "Abrir menú de acciones de la tarifa",
    viewOperators: "Ver operadores",
    editConfiguration: "Editar configuración",
    viewConfiguration: "Ver configuración",
    completePayment: "Completar pago",
    continueDraft: (version: number) => `Continuar borrador v${version}`,
    activateShort: "Activar",
    activate: "Activar tarifa",
    reactivateSuperseded: "Volver a activar esta versión",
    deactivate: "Desactivar tarifa",
    createVersion: "Crear nueva versión",
    delete: "Eliminar tarifa",
    activateDialog: {
      title: "¿Activar esta tarifa?",
      titleNamed: (name: string, version: number) =>
        `Activar ${name} v${version}`,
      description:
        "Pasará a usarse en pagos. Si hay otra versión activa, quedará reemplazada.",
      reassignWarning:
        "Los operadores en versiones anteriores siguen cobrando con esa versión hasta que los reasignes.",
      reactivateSupersededTitle: (version: number) => `¿Volver a activar v${version}?`,
      reactivateSupersededDescription:
        "Esta versión vuelve a usarse en pagos y la versión activa quedará reemplazada. Los operadores no cambian de versión.",
      /** Con la versión activa de la familia conocida (listado agrupado). */
      descriptionKnownFamily: "Pasará a usarse en pagos.",
      reactivateSupersededDescriptionKnownFamily:
        "Esta versión vuelve a usarse en pagos. Los operadores no cambian de versión.",
      replacesActiveVersion: (version: number) =>
        `La v${version}, que hoy está activa, quedará reemplazada.`,
      /** TEC-B F5 · Operate-Tar-ActivarVersion */
      operatorsQuestion: (n: number, prevVersion: number) =>
        n === 1
          ? `¿Qué pasa con el 1 operador de la v${prevVersion}?`
          : `¿Qué pasa con los ${n} operadores de la v${prevVersion}?`,
      migrateOption: (version: number) =>
        `Pasarlos a la v${version} desde su periodo sin pagar`,
      migrateOptionHint:
        "Antes de guardar ves a cada uno. Empiezan en su periodo sin pagar.",
      activateOnlyOption: "Solo activar",
      activateOnlyHint:
        "Siguen con la versión anterior hasta que los pases. Las asignaciones nuevas ya usan esta.",
      confirm: "Activar",
      confirmAndReview: (n: number) =>
        n === 1 ? "Activar y revisar al 1" : `Activar y revisar a los ${n}`,
      pending: "Activando…",
      cancel: "Cancelar",
    },
    deactivateDialog: {
      title: "¿Desactivar esta tarifa?",
      description:
        "Dejará de usarse para calcular pagos, incluidos los períodos pendientes de quien siga asignado a ella. No afecta pagos ya registrados.",
      confirm: "Desactivar",
      pending: "Desactivando…",
      cancel: "Cancelar",
    },
    createVersionDialog: {
      title: "¿Crear una nueva versión?",
      description:
        "Se crea un borrador con la misma configuración. Los operadores siguen en la versión actual hasta que los reasignes.",
      confirm: "Crear versión",
      pending: "Creando…",
      cancel: "Cancelar",
    },
    deleteDialog: {
      title: "¿Eliminar tarifa de pago?",
      description:
        "Solo elimina tarifas sin operadores asignados ni pagos que la referencien. Si está en uso, cierra o quita las asignaciones primero.",
      confirm: "Eliminar",
      pending: "Eliminando…",
      cancel: "Cancelar",
    },
    toasts: {
      activateSuccess: "Tarifa activada",
      activateError: "No se pudo activar la tarifa",
      deactivateSuccess: "Tarifa desactivada",
      deactivateError: "No se pudo desactivar la tarifa",
      createVersionSuccess: "Nueva versión creada",
      reusedDraftSuccess: (version: number) => `Abriste el borrador v${version}`,
      createVersionError: "No se pudo crear la versión",
      deleteSuccess: "Tarifa eliminada",
      deleteError: "No se pudo eliminar la tarifa",
      configLocked:
        "Esta tarifa ya fue utilizada en pagos. Crea una nueva versión para editarla.",
      notActivatable:
        "Define el pago (reglas o rutas fijas) antes de activar la tarifa.",
      invalidTransition: "Esa transición de estado no está permitida.",
    },
    errors: {
      TEMPLATE_CONFIG_LOCKED:
        "Esta tarifa ya fue utilizada en pagos. Crea una nueva versión para editarla.",
      TEMPLATE_CONFIG_LOCKED_SUPERSEDED:
        "Esta versión ya fue reemplazada y tus cambios no se guardaron. Crea una nueva versión y vuelve a capturarlos.",
      TEMPLATE_NOT_ACTIVATABLE:
        "Define el pago (reglas o rutas fijas) antes de activar la tarifa.",
      TEMPLATE_INVALID_STATUS_TRANSITION:
        "Esa transición de estado no está permitida.",
    },
  },
  sheet: {
    templateCreateTitle: "Nueva tarifa",
    templateCreateHelp:
      "Borrador de cómo se paga por viaje, rutas fijas y prestaciones. El sueldo base no se captura aquí: edítalo en Empleados.",
    templateEditTitle: "Editar configuración",
    templateEditHelp:
      "Define reglas por clase de ruta, prestaciones fijas y rutas vinculadas. El sueldo se toma de la ficha del operador (Empleados); crea rutas con tarifa fija en la pestaña Rutas con tarifa fija.",
    schemaDataTitle: "Datos de la tarifa",
    corridorsSectionHelp:
      "Selecciona rutas del tabulador. Si el viaje coincide, se paga la tarifa fija en lugar del pago por viaje (la regla genérica no se aplica).",
    localNoCommissionNote:
      "Esta clase de ruta no tiene pago por viaje (el sueldo y las prestaciones se calculan aparte).",
    addRule: "Regla",
    addAllowance: "Prestación",
    addFixedPayment: "Pago fijo",
    addDeduction: "Deducción",
    allowanceType: "Tipo",
    allowanceLabel: "Etiqueta",
    allowanceAmount: "Monto",
    allowancePeriod: "Periodo",
    allowancePeriodHint:
      "Periodo = ritmo de la tarifa (cada cuánto aplica). El monto entra 1× por pago; no se divide por días.",
    deductionType: "Tipo",
    deductionLabel: "Etiqueta",
    deductionAmount: "Monto",
    deductionPeriod: "Periodo",
    deductionPeriodHint:
      "Periodo = ritmo de la tarifa. El monto se resta 1× del neto por corte.",
    deductionMandatory: "Obligatoria",
    remove: "Quitar",
    minimumGuaranteed: "Mínimo garantizado",
    corridorCreateTitle: "Nueva ruta con tarifa fija",
    corridorEditTitle: "Editar ruta con tarifa fija",
    corridorHelp:
      "Si el viaje coincide por ciudad de origen y destino, el operador cobra este monto fijo en lugar del pago genérico por viaje.",
    corridorSearchPlaceholder: "Buscar ruta…",
    trayectoSection: "Trayecto",
    frequentBlock: {
      title: "Elegir del historial",
      hint: "Rellena origen y destino. El monto lo defines tú.",
      triggerPlaceholder: "Buscar trayecto frecuente…",
      triggerAria: "Seleccionar trayecto frecuente",
      searchPlaceholder: "Buscar ciudad o trayecto…",
      empty: "Sin historial. Escribe origen y destino abajo.",
      loading: "Cargando trayectos frecuentes…",
      applyAria: (originCity: string, destinationCity: string) =>
        `Usar trayecto ${originCity} a ${destinationCity}`,
      tripCount: (count: number) =>
        `${count} viaje${count === 1 ? "" : "s"}`,
    },
    batchTitle: "Asignación masiva",
    batchDescription:
      "Selecciona operadores y revisa conflictos de fechas antes de confirmar.",
    fields: {
      name: "Nombre",
      description: "Descripción",
      templateActive: "Tarifa activa",
      corridorActive: "Ruta activa",
      originCity: "Ciudad de origen",
      destinationCity: "Ciudad de destino",
      cityPlaceholder: "Ej. Monterrey",
      cityMatchHint:
        "Debe coincidir con la ciudad del viaje (mayúsculas no importan).",
      refValueByType: {
        branch: "Sucursal",
        city_label: "Ciudad",
        postal_code: "Código postal",
      },
      legacyMatchDefinition: "Definición de coincidencia",
      legacyOriginLabel: "Origen",
      legacyDestinationLabel: "Destino",
      legacyAlertOriginBranch:
        "Definida por sucursal de origen; sigue pudiendo coincidir en el pago. En v1 solo editamos rutas por ciudad — convierte o ajusta monto/nombre/notas.",
      legacyAlertDeadMatch:
        "Esta definición no coincide en el pago hoy. Puedes convertirla a ciudad o solo ajustar monto, nombre y notas.",
      convertToCity: "Convertir a ciudad",
      convertToCityConfirmTitle: "¿Convertir a coincidencia por ciudad?",
      convertToCityConfirmDescription:
        "Indicarás ciudad de origen y destino. Al guardar, esta ruta dejará de usar la definición anterior.",
      convertToCityConfirmAction: "Convertir",
      fixedAmount: "Tarifa fija",
      notes: "Notas (opcional)",
      corridorActiveHint:
        "Si la desactivas, esta ruta no se aplicará en pagos futuros. Puedes reactivarla después.",
      effectiveFrom: "En uso desde",
      effectiveTo: "En uso hasta (opcional)",
      closePrevious: "Cerrar asignación anterior al iniciar la nueva",
      reason: "Motivo (opcional)",
      operators: "Operadores",
    },
    ruleRateLabels: {
      rate_per_km: "Tarifa por km",
      percentage_of_freight: "Porcentaje del flete",
      fixed_per_trip: "Importe fijo por viaje",
      none: "Monto",
    },
    save: "Guardar",
    savePending: "Guardando…",
    cancel: "Cancelar",
    validationSummary: "Revisa los campos marcados",
    confirmBatch: "Confirmar asignación",
    coverageHint: (periodStart: string, periodEnd: string) =>
      `Para cubrir el pago del ${periodStart} al ${periodEnd}, el «desde» debe ser el ${periodStart} o antes.`,
    coverageWarningTitle: "Estas fechas no cubren el período del pago",
    coverageWarningDescription: (periodStart: string, periodEnd: string) =>
      `El pago va del ${periodStart} al ${periodEnd}. Si empieza después del ${periodEnd}, al armar el pago no se encontrará tarifa para ese rango.`,
    createCorridorLink: "Crear ruta con tarifa fija",
    manageCorridorsLink: "Ver catálogo de rutas",
    duplicateConfirmTitle: "¿Guardar ruta duplicada?",
    duplicateConfirmDescription:
      "Ya existe otra ruta con el mismo origen y destino. en el pago solo se aplicará una (la más reciente).",
    duplicateConfirmAction: "Guardar de todos modos",
    saveForbidden: "No tienes permiso para guardar rutas con tarifa fija.",
  },
  batchAssignment: {
    templateVersion: (name: string, version: number) => `${name} versión ${version}`,
    unnamedOperator: "Operador sin nombre",
    closedPeriod: (from: string, to: string) => `del ${from} al ${to}`,
    openPeriod: (from: string) => `desde el ${from}, sin fecha de fin`,
    conflicts: {
      previousStartsCause: (template: string, period: string) =>
        `Ya tiene una asignación en ${template} ${period}. Esa asignación empieza el mismo día o después que la nueva, así que no se puede cerrar antes de que empiece.`,
      previousClosedAction: (nextFrom: string, newFrom: string, template: string) =>
        `Para que cobre con esta versión al terminar esa asignación, vuelve a asignar desde el ${nextFrom}. Si esta versión debe aplicar desde el ${newFrom}, primero desactiva su asignación en ${template}.`,
      previousOpenAction: (existingFrom: string, newFrom: string, template: string) =>
        `Elige un inicio posterior al ${existingFrom}: su asignación en ${template} se cerrará el día anterior. Si esta versión debe aplicar desde el ${newFrom}, primero desactiva esa asignación.`,
      sameTemplateCause: (period: string) => `Ya tiene una asignación en esta versión ${period}.`,
      sameTemplateAction:
        "No hace falta asignarlo otra vez. Si quieres cambiar sus fechas, usa el menú ··· de su fila.",
      overlapCause: (template: string, period: string) =>
        `Ya tiene una asignación en ${template} ${period}, y esas fechas se cruzan con la nueva asignación.`,
      overlapCloseAction: (closeOn: string) =>
        `Marca “Cerrar asignación anterior al iniciar la nueva” para que se cierre el ${closeOn}, o cambia las fechas para que no se crucen.`,
      settledCause: "Tiene días ya liquidados.",
      unknownMessage: "No se pudo asignar por un conflicto con otra asignación.",
      /** api#60 — ritmo de prestaciones/deducciones ≠ salary_type. */
      periodMismatchCause: (salaryLabel: string, mismatchLabels: string) =>
        `El ritmo de pago del operador (${salaryLabel}) no coincide con el periodo de ${mismatchLabels}.`,
      periodMismatchCauseUnknownSalary:
        "El ritmo de pago del operador no coincide con el periodo de sus prestaciones o deducciones fijas.",
      periodMismatchAction:
        "Usa una tarifa del mismo ritmo o corrige el sueldo del operador en su ficha.",
      goToEmployee: "Ver ficha del operador",
      assignFrom: (name: string, date: string) => `Asignar a ${name} desde el ${date}`,
      markClosePrevious: "Marcar cierre de la anterior",
      goToAssignment: (template: string) => `Ir a su asignación en ${template}`,
      goToAssignmentHelp:
        "Se cerrará esta asignación masiva. Podrás volver con los mismos operadores y fecha.",
      viewOwnAssignment: "Ver su asignación",
    },
    preview: {
      title: "Revisa antes de confirmar",
      closures: (count: number, closeOn: string) =>
        `Se cerrará la asignación anterior de ${count} ${count === 1 ? "operador" : "operadores"} el ${closeOn}.`,
      showDetail: "Ver detalle",
      hideDetail: "Ocultar detalle",
      closureItem: (name: string, template: string, from: string) =>
        `${name} — ${template}, desde el ${from}`,
      unavailable: "No se pudo verificar; puedes confirmar igual",
    },
    result: {
      partialTitle: (created: number, total: number) =>
        `Se asignaron ${created} de ${total} operadores`,
      noneTitle: "No se asignó ningún operador",
      description:
        "Corrige lo siguiente y vuelve a confirmar; solo se intentará con estos operadores.",
      dismiss: "Descartar aviso",
    },
  },
  assignments: {
    columns: {
      operator: "Operador",
      name: "Nombre",
      validity: "Desde / hasta",
      since: "Con esta tarifa",
      nextChange: "Próximo cambio",
      nextPay: "Próximo pago",
      effectiveFrom: "Desde",
      effectiveTo: "Hasta",
      status: "Estado",
      action: "Acción",
    },
    active: "Activa",
    inactive: "Inactiva",
    empty:
      "Ningún operador asignado a esta tarifa. Usa asignación masiva para vincular operadores.",
    emptyTitle: "Sin operadores asignados",
    expandRow: "Expandir fila de prestaciones",
    collapseRow: "Contraer fila de prestaciones",
    showDeactivated: (count: number) => `Mostrar desactivadas (${count})`,
    hideDeactivated: "Ocultar desactivadas",
    displayStatus: {
      current: "En uso",
      scheduled: "Programada",
      concluded: "Terminada",
      deactivated: "Desactivada",
    },
    displayStatusTooltip: {
      current: "Cobra con esta versión hoy.",
      scheduled: (from: string) => `Empieza a cobrar con esta versión el ${from}.`,
      concluded: (to: string) => `Cobró con esta versión hasta el ${to}.`,
      deactivated: "No se usa para calcular pagos. Los pagos ya registrados no cambian.",
      deactivatedInUse:
        "No se usa para calcular pagos. Formó parte de una liquidación (aunque esté cancelada), así que se conserva como historial y no se puede eliminar.",
    },
    summaryCurrent: (count: number) => `${count} en uso`,
    summaryScheduled: (count: number) =>
      `${count} ${count === 1 ? "programada" : "programadas"}`,
  },
  assignmentActions: {
    openMenuSr: "Abrir menú de acciones de asignación",
    deactivate: "Desactivar asignación",
    closeValidity: "Poner fecha de fin…",
    changeEndDate: "Cambiar fecha de fin…",
    delete: "Eliminar asignación",
    settledTitle: "Hay días ya liquidados",
    inUseError: {
      title: "No se puede eliminar",
      deactivated:
        "Esta asignación formó parte de una liquidación (aunque esté cancelada) y se conserva como historial. Como está desactivada, no cobra ni afecta a otras asignaciones.",
      notDeactivated:
        "Esta asignación formó parte de una liquidación (aunque esté cancelada) y se conserva como historial. Para que deje de cobrar, desactívala o ponle fecha de fin.",
    },
    deactivateDialog: {
      title: "¿Desactivar asignación?",
      description: (name: string) =>
        `${name} dejará de cobrar con esta versión en los días que aún no estén en una liquidación. Si debe cobrar con otra, asígnalo ahí. Los pagos ya registrados no cambian.`,
      unnamedOperator: "El operador",
      confirm: "Desactivar",
      pending: "Desactivando…",
      cancel: "Cancelar",
      closeOn: (date: string) => `Termina el ${date}`,
    },
    closeValidityDialog: {
      title: "Poner fecha de fin a la asignación",
      changeTitle: "Cambiar fecha de fin",
      currentDescription: (name: string) =>
        `Indica el último día en que ${name} cobra con esta versión.`,
      scheduledDescription: (from: string) =>
        `Empieza el ${from}. Indica el último día en que cobrará con esta versión.`,
      concludedDescription: (to: string) =>
        `Concluyó el ${to}. Cambia la fecha solo si se capturó mal.`,
      unnamedOperator: "el operador",
      dateLabel: "En uso hasta",
      confirm: "Poner fecha de fin",
      changeConfirm: "Guardar fecha",
      pending: "Guardando…",
      cancel: "Cancelar",
      useDate: (date: string) => `Usar ${date}`,
    },
    deleteDialog: {
      title: "¿Eliminar asignación?",
      description:
        "La asignación se borrará de forma permanente. Solo se puede eliminar si nunca formó parte de una liquidación, sin importar su estado (incluso cancelada). Si ya formó parte de una, desactívala o ponle fecha de fin: deja de cobrar y se conserva como historial.",
      confirm: "Eliminar",
      pending: "Eliminando…",
      cancel: "Cancelar",
      close: "Cerrar",
    },
    toasts: {
      deactivateSuccess: "Asignación desactivada",
      closeValiditySuccess: "Fecha de fin guardada",
      deleteSuccess: "Asignación eliminada",
    },
  },
  allowanceOverrides: {
    title: "Suspensión de prestaciones por período",
    description:
      "Omite una prestación fija de este operador en el corte indicado. Solo aplica si el período coincide exactamente con el del pago.",
    periodLabel: "Período de pago",
    periodStart: "Inicio del período",
    periodEnd: "Fin del período",
    includeLabel: "Se incluye en el pago",
    omitLabel: "Omitida en este período",
    exactMatchHint: "Debe coincidir con el período del corte.",
    noAllowancesOnTemplate: "Esta tarifa no define prestaciones fijas.",
    missingAllowanceId: "No se pudo identificar la prestación. Recarga la tarifa.",
    toasts: {
      suspended: "Prestación suspendida para el período",
      resumed: "Prestación reactivada para el período",
      error: "Error al actualizar suspensión",
    },
  },
  simulation: {
    tabLabel: "Simulación",
    summaryTabLabel: "Resumen",
    title: "Simulador de pago",
    routeTypeLabel: "Clase de ruta",
    distanceLabel: "Distancia",
    distanceSuffix: "km",
    freightRevenueLabel: "Ingreso del viaje",
    resultTitle: "Pago estimado",
    grossLabel: "Subtotal",
    deductionsLabel: "Descuentos",
    totalLabel: "PAGO NETO",
    emptyResult: "Configura al menos una regla de pago para ver la estimación.",
    noRuleForRouteType:
      "No hay regla para esta clase de ruta. Agrega una para ver el resultado.",
    disclaimer:
      "Esta es una estimación. El pago real depende de los viajes del operador y de cómo se configure su asignación.",
    corridorOverrideNote:
      "Si el viaje coincide con una ruta fija, se usa su tarifa en lugar del pago por viaje (se ignora la regla genérica para esa ruta).",
    corridorLabel: "Usar tarifa de ruta fija",
    corridorAmountLabel: "Monto fijo",
    routeTypes: {
      local: "Local",
      long_haul: "Foráneo",
      transfer: "Transfer / Patio",
    },
  },
  presets: {
    title: "Tarifa nueva",
    subtitle: "¿Cómo les pagas hoy a tus operadores?",
    subtitleDescription:
      "Elige el punto de partida más parecido. La tarifa cubre pago por viaje, rutas fijas y prestaciones; el sueldo base no se captura aquí: va en Empleados. Nada se aplica hasta que actives la tarifa.",
    blankName: "Empezar en blanco",
    blankDescription:
      "Para tarifas combinadas: arma cada parte de la fórmula a mano.",
    salaryOnlyName: "Solo sueldo fijo",
    salaryOnlyDescription:
      "No se paga por viaje: el operador recibe un monto fijo cada periodo.",
    salaryOnlyFormula: "sueldo del periodo − descuentos",
    step2Title: "Nombre de la tarifa",
    step2Back: "Cambiar plantilla",
    prefilledHint: "Se creará como borrador con:",
    customizeHint:
      "Después configurarás el pago (no el sueldo) y la activarás cuando esté lista.",
    nameLabel: "Nombre de la tarifa",
    namePlaceholder: "Ej. Foráneo estándar",
    nameHint: "Así la verás al asignarla a un operador.",
    paymentPeriodLabel: "Ritmo de pago",
    paymentPeriodHint: "Debe coincidir con el de los operadores.",
    descriptionLabel: "Nota (opcional)",
    descriptionPlaceholder: "Descripción o propósito de esta tarifa",
    cancel: "Cancelar",
    create: "Crear borrador",
    creating: "Creando…",
    formulaMini: {
      long_haul: "km × tarifa (mín. por viaje) + fijos − descuentos",
      percentage: "% del flete + fijos − descuentos",
      local: "importe del viaje o de la ruta + fijos",
      salary_only: "sueldo del periodo − descuentos",
      blank: "arma cada parte a mano",
    },
  },
  toasts: {
    templateCreated: "Borrador de tarifa creado",
    templateCreateError: "No se pudo crear la tarifa",
    templateUpdated: "Tarifa actualizada",
    templateActivated: "Tarifa activada",
    templateDeactivated: "Tarifa desactivada",
    templateVersionCreated: "Nueva versión creada",
    templateVersionReused: (version: number) => `Abriste el borrador v${version}`,
    templateDeleted: "Tarifa eliminada",
    corridorCreated: "Ruta creada",
    corridorUpdated: "Ruta actualizada",
    corridorSaveError: "No se pudo guardar la ruta",
    corridorDeleted: "Ruta eliminada",
    batchSuccess: "Asignación completada",
    /** Estado en uso|programada + cierre de job (F3 piloto). */
    batchSuccessCurrent: (count: number) =>
      count === 1
        ? "Quedó en uso. Ya puedes armar el pago de este operador."
        : `${count} asignaciones quedaron en uso. Ya puedes armar el pago.`,
    batchSuccessScheduled: (count: number) =>
      count === 1
        ? "Quedó programada (empieza después de hoy). Puedes previsualizar el pago desde la fecha de inicio."
        : `${count} asignaciones quedaron programadas (empiezan después de hoy).`,
    batchSuccessMixed: (count: number) =>
      `${count} operadores asignados (en uso y programadas). Revisa el estado en la lista.`,
    batchSuccessArmarPago: "Armar pago",
    batchPartial: (created: number, total: number) =>
      `Se asignaron ${created} de ${total} operadores`,
    batchPartialDescription: "Revisa en el panel por qué se omitieron los demás.",
    batchPartialArmarPago: "Armar pago del asignado",
    batchNone: "No se asignó ningún operador",
    batchNoneDescription: "Revisa el motivo en el panel.",
    batchError: "No se pudo completar la asignación",
    dataRefreshed: "Datos actualizados",
  },
} as const;

