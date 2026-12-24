export const settlementsCopy = {
  title: "Pagos a operadores",
  description:
    "Arma el pago, pide autorización cuando aplique y regístralo al operador. Es caja operativa, no un recibo de nómina.",
  hub: {
    title: "Pagos a operadores",
    description:
      "Arma el pago del periodo, pide autorización y registra lo que ya se pagó.",
    navAriaLabel: "Secciones de pagos a operadores",
    approvalPoliciesAction: "Reglas de autorización",
    /** Wayfinding F1: sueldo + frecuencia viven en Empleados (≤2 clics desde Por pagar). */
    employeesSalaryAction: "Sueldo en Empleados",
    registryRelated: {
      label: "Volver a por pagar",
      description: "Cola operativa de cortes y pagos pendientes",
    },
    createRelated: {
      label: "Volver a armar pago",
      description: "Continuar el alta con el mismo operador y período",
    },
    tabs: {
      porPagar: "Por pagar",
      adelantos: "Anticipos",
      comoTePago: "Tarifas",
      tablaRutas: "Rutas con tarifa fija",
    },
    createCut: "Armar corte",
    /**
     * F5 R1 — Gerente ve el CTA deshabilitado (Roles.dc.html): arma Contador/Admin
     * para que el Gerente siempre pueda autorizar. Cubre Armar corte / anticipos /
     * pago fuera de ciclo (misma permiso `settlements.create`).
     */
    createCutDisabledReason:
      "El Gerente no arma pagos ni anticipos: así siempre puede autorizar. Pídeselo a un contador o administrador.",
    /** TB3-P3-3: sin corrida no caemos al wizard `/cuts/new`. */
    createCutNoPayRunReason:
      "No hay un día de pago configurado para armar el corte. Configura el ritmo en Más › días de pago.",
    /** P5 — entry outline en Workbench Pagos → create 1:1 existente. */
    outOfCycle: "Pago fuera de ciclo",
    outOfCycleDisabledReason:
      "El Gerente no arma pagos fuera de ciclo: así siempre puede autorizar. Pídeselo a un contador o administrador.",
  },
  tabs: {
    settlements: "Por pagar",
    advances: "Anticipos pendientes",
    agreements: "Tarifas",
  },
  operatorsList: {
    title: "Operadores",
    description:
      "Qué tarifa tiene cada operador y ayudante, desde cuándo y qué cambio viene.",
    entityLabelPlural: "operadores",
    searchPlaceholder: "Buscar operador",
    assignBatch: "Cambiar tarifa a varios",
    assignSingle: "Asignar tarifa",
    reassign: "Reasignar",
    changeTariff: "Cambiar tarifa",
    viewScheduled: "Ver cambio",
    upgradeVersion: (version: number) => `Pasar a v${version}`,
    openCurrentTariff: "Abrir tarifa en uso",
    viewInEmployees: "Ver en Empleados",
    showInactive: "Mostrar inactivos",
    filterTariffAll: "Tarifa: todas",
    filterRoleAll: "Puesto: todos",
    selectedCount: (n: number) =>
      n === 1 ? "1 seleccionado" : `${n} seleccionados`,
    chips: {
      ariaLabel: "Filtro de operadores",
      all: "Todos",
      noTemplate: "Sin tarifa",
      noTemplateHint: "no entran a ningún pago",
      scheduled: "Cambios programados",
      scheduledHint: "el próximo",
      scheduledHintWithDate: (date: string) => `el próximo, ${date}`,
      needsAttention: "Requieren atención",
      needsAttentionHint: "versión nueva, CLABE",
      ready: "Listos",
    },
    columns: {
      operator: "Nombre",
      tariff: "Tarifa en uso",
      salary: "Sueldo",
      advances: "Anticipos",
      status: "Estado",
      nextChange: "Próximo cambio",
      nextPay: "Próximo pago",
      owedSince: "Adeuda desde",
      action: "Acción",
      select: "Seleccionar",
    },
    upToDate: "Sin atrasos",
    notInPayRun: "Fuera de la corrida",
    noTariff: "Sin tarifa",
    tariffFrom: (date: string) => `desde ${date}`,
    tariffUntil: (date: string) => `tuvo hasta ${date}`,
    tariffHadUntil: (name: string, date: string) => `tuvo ${name} hasta ${date}`,
    tariffHad: (name: string) => `tuvo ${name}`,
    tariffVersion: (name: string, version: number) => `${name} v${version}`,
    salaryMissing: "Sin sueldo",
    advancesNone: "—",
    readyGroup: (count: number) => `Listos · ${count}`,
    loadErrorTitle: "No se pudo cargar operadores",
    loadError: "Intenta de nuevo. Si persiste, vuelve más tarde.",
    retry: "Reintentar",
    emptyTitle: "Sin operadores en este filtro",
    emptyDescription:
      "Cambia el indicador o limpia la búsqueda para ver otros operadores.",
    emptyAllTitle: "Sin operadores",
    emptyAllDescription:
      "Cuando haya conductores activos aparecerán aquí con su readiness de pago.",
    panel: {
      emptyTitle: "Cómo se le paga",
      emptyDescription: "Selecciona un operador para ver tarifa, sueldo y cuenta.",
      howTitle: (name: string) => `Cómo se le paga a ${name}`,
      tabsAriaLabel: "Secciones de la ficha",
      tabResumen: "Resumen",
      tabTarifas: "Tarifas",
      tabPagos: "Pagos",
      blockedNoTariff: "No entra a ningún corte hasta que tenga tarifa.",
      blockedNotPayable:
        "Tiene tarifa asignada, pero no es pagable; no entra a un corte.",
      blockedScheduled:
        "La tarifa aún no está en uso; no entra al corte de hoy.",
      blockedDual: "Hay dos tarifas en uso a la vez; resuelve antes del corte.",
      blockedNoClabe: "Sin CLABE no se puede registrar el pago por transferencia.",
      blockedSuperseded:
        "La versión de tarifa ya fue reemplazada; asigna la que está en uso.",
      readySubtitle: "Tarifa, sueldo y cuenta listos para el próximo corte.",
      stepTariff: "Tarifa",
      stepTariffEmpty: "Sin asignar.",
      stepTariffDraftHint:
        "Asignada en borrador. Actívala para que entre a un corte.",
      stepTariffScheduledFrom: (date: string) => `desde ${date}`,
      stepSalary: "Sueldo y ritmo",
      stepSalaryEmpty: "Captura sueldo y ritmo en Empleados.",
      stepSalaryEdit: "editar en Empleados",
      stepAccount: "Cuenta para pagar",
      stepAccountOk: "Cuenta registrada · SPEI",
      stepAccountMissing: "Sin CLABE.",
      stepAccountEdit: "capturar en Empleados",
      assignInfoTitle: "Al asignar la tarifa",
      assignInfoDescription:
        "Elige desde qué fecha aplica. Si cubre el periodo abierto, el operador entra al próximo corte.",
      pickTemplateTitle: "Elegir tarifa",
      pickTemplateDescription:
        "Selecciona la tarifa a asignar. Luego eliges operadores y desde cuándo aplica.",
      pickTemplateEmpty: "No hay tarifas activas. Crea una en Tarifas.",
      pickTemplateCancel: "Cancelar",
      goToTariffs: "Ir a Tarifas",
      timelineTitle: "Tarifas en el tiempo",
      timelineEmpty: "Sin tarifa en estas fechas",
      timelineFrom: (date: string) => `desde ${date}`,
      timelineUntil: (date: string) => `hasta ${date}`,
      /** CA-U1…U5 — ficha canónica del operador (D7: En uso) */
      currentTariff: "Tarifa en uso",
      nextChange: "Próximo cambio",
      nextChangeManage: "Cambiar fecha o cancelar",
      viewTariff: "Ver la tarifa",
      viewHistory: "Historial",
      readyChecklistTitle: "Lista para cobrar",
      nextPayLabel: "Próximo pago",
      lastPayLabel: "Último pago",
      yearPayLabel: (year: number) => `En ${year}`,
      yearPayCount: (n: number) => (n === 1 ? "1 pago" : `${n} pagos`),
      yearPayTariffs: (n: number) =>
        n === 1 ? "con 1 tarifa" : `con ${n} tarifas distintas`,
      assignedByShort: (who: string) => `asignó ${who}`,
      noTariffAssigned: "Sin tarifa asignada",
      canChangeFrom: (date: string) => `Se puede cambiar desde ${date}`,
      canChangeFromHint: "Día siguiente al último periodo ya liquidado.",
      canChangeFromLoading: "Calculando desde cuándo se puede cambiar…",
      historyTitle: "Historial de tarifas",
      historyEmpty: "Todavía no tiene tarifas asignadas.",
      historyFooter:
        "Las tarifas terminadas no se borran: quedan para consulta con sus pagos.",
      historyStatus: {
        current: "En uso",
        scheduled: "Programada",
        concluded: "Terminada",
        deactivated: "Desactivada",
      },
      assignedBy: (who: string, when: string) => `Asignó ${who} el ${when}`,
      assignedByUnknown: (when: string) => `Asignada el ${when}`,
      paymentsUsed: (n: number) =>
        n === 1 ? "Se usó en 1 pago" : `Se usó en ${n} pagos`,
      paymentsNone: "Todavía no se usa en pagos",
      paymentsLoading: "Cargando pagos…",
      paymentsEmptyTitle: "Sin pagos",
      paymentsEmptyDescription: "Cuando cobre, verás cada pago y cómo se calculó.",
      paymentsHowTitle: "Cómo se calculó",
      paymentsHowHint:
        "Si la tarifa cambia después, este pago no cambia: guarda la foto de la tarifa con que se calculó.",
      paymentsTariffUsed: "Tarifa usada",
      paymentsTotalPaid: "Total pagado",
      paymentsTripsLine: (count: number, amount: string) =>
        count === 1
          ? `1 viaje · ${amount}`
          : `${count} viajes · ${amount}`,
      paymentsTripsGeneric: "Viajes / comisión",
      paymentsAssignmentFrom: (date: string) => `desde ${date}`,
      paymentsAssignmentView: "ver",
      paymentsCalculated: "Calculado",
      paymentsPaid: "Pagado",
      paymentsFilterTariffAll: "Tarifa: todas",
      paymentsFilterYear: (year: number) => `Año: ${year}`,
      paymentsSummary: (count: number, total: string) =>
        `${count} pagos · ${total}`,
      /** R2F3-6: año con más filas que la página cargada. */
      paymentsSummaryPartial: (shown: number, total: number, amountShown: string) =>
        `${shown} de ${total} pagos · ${amountShown}`,
      paymentsColFolio: "Folio",
      paymentsColPeriod: "Periodo",
      paymentsColTariff: "Tarifa usada",
      paymentsColAmount: "Importe",
      paymentsColStatus: "Estado",
      remainingPayments: (n: number) =>
        n === 1 ? "Ver el 1 restante" : `Ver los ${n} restantes`,
      paymentLink: (number: string) => number,
      rhythmLabel: "Ritmo",
      rhythmMissing: "Sin ritmo en Empleados",
      rhythmValue: (label: string) => label,
      sheetAriaLabel: (name: string) => `Ficha de ${name}`,
    },
  },
  advancesList: {
    title: "Anticipos",
    description:
      "Dinero que se le adelanta al operador y se descuenta en sus siguientes pagos.",
    entityLabelPlural: "anticipos",
    deductInPayment: "Descontar en pago",
    viewInApprovals: "Ver en Aprobaciones",
    loadErrorTitle: "No se pudieron cargar los anticipos",
    loadError: "Intenta de nuevo. Si persiste, vuelve más tarde.",
    retry: "Reintentar",
    operatorAll: "Todos los operadores",
    deliveredLabel: "Entregado",
    deductedLabel: "Descontado",
    balanceLabel: "Saldo",
    deductsInLabel: "Se descuenta en",
    balancePendingLabel: "Saldo pendiente",
    /** Sub de Operador: `Categoría · viaje` o solo categoría. */
    operatorSecondary: (category: string, tripCode: string | null | undefined) =>
      tripCode ? `${category} · ${tripCode}` : category,
    primaryAction: "Nuevo anticipo",
    pipeline: {
      ariaLabel: "Etapas de anticipos",
      pendingApproval: "Por autorizar",
      pendingDisbursement: "Por entregar",
      open: "Abiertos",
      deducted: "Descontados · 30 días",
      openHint:
        "Entregados con saldo: se descuentan solos en el siguiente corte. El monto no incluye lo reservado en pagos pendientes ni lo que un plan deja para después.",
      /** PM-03 / V-M5: count>0 sin suma de bucket en API. */
      amountMissingSum: "Ver tabla",
    },
    notReimbursementAlert: {
      title: "Un anticipo no es un reembolso",
      description:
        "Si el operador pagó un gasto del viaje de su bolsa, regístralo en Costos: se le regresa como reembolso (+). El anticipo se descuenta (−).",
    },
    exceedsPaymentAlert: {
      /** Ant-Abiertos: sin «de la semana» en el título. */
      title: (name: string) => `El anticipo de ${name} supera su pago`,
      /**
       * `periodSpan` = fechas cortas (`30 nov – 6 dic`).
       * `shortfall` = monto a descontar − pago.
       */
      description: (periodSpan: string, payment: string, shortfall: string) =>
        `Su pago estimado del corte ${periodSpan} es ${payment}; no alcanza para descontarlo todo: faltan ${shortfall}.`,
      descriptionWithPlan: (
        periodSpan: string,
        payment: string,
        plan: string,
        shortfall: string,
      ) =>
        `Su pago estimado del corte ${periodSpan} es ${payment}; no alcanza para los ${plan} por corte de su plan: faltan ${shortfall}.`,
      action: "Repartir en varios cortes",
      /** Dos o más: `count` = filas marcadas en la página. */
      multipleTitle: (count: number, hasMorePages: boolean) =>
        hasMorePages
          ? `${count} anticipos de esta página superan el pago de su operador`
          : `${count} anticipos superan el pago de su operador`,
      /** Hasta tres operadores; `names` ya viene sin repetir. */
      multipleNames: (names: readonly string[]) => {
        const shown = names.slice(0, 3);
        const rest = names.length - shown.length;
        if (rest > 0) return `${shown.join(", ")} y ${rest} más.`;
        if (shown.length < 2) return `${shown.join("")}.`;
        return `${shown.slice(0, -1).join(", ")} y ${shown[shown.length - 1]}.`;
      },
      multipleAction: "Repártelos desde su fila.",
    },
    exceedsBadge: "supera su pago",
    /** «Se descuenta en» cuando un pago enviado o autorizado ya tomó el anticipo. */
    reservedAmount: (amount: string) => `Reservado: ${amount}`,
    reservedInPendingPayment: "En un pago pendiente",
    planPerPeriod: (amount: string, remaining: number) =>
      remaining === 1
        ? `${amount} por corte · falta 1`
        : `${amount} por corte · faltan ${remaining}`,
    repartir: {
      title: "Repartir anticipo",
      description: (name: string, balance: string) =>
        `Define cuánto descontar por corte del anticipo de ${name} (saldo ${balance}). El resto queda abierto para cortes siguientes.`,
      descriptionWithReserve: (name: string, available: string) =>
        `Define cuánto descontar por corte del anticipo de ${name} (sin reservar ${available}). El resto queda abierto para cortes siguientes.`,
      balanceLabel: "Saldo pendiente",
      balanceLabelWithReserve: "Saldo sin reservar",
      capLabel: "Tope por corte",
      capHint: (cap: string) =>
        `El tope es lo menor entre el saldo disponible y su próximo pago, estimado en ${cap}. Si descuentas todo ese pago, queda en $0.00.`,
      capHintNoEstimate:
        "Tope = saldo del anticipo. Al armar el pago, el motor respeta también la capacidad del neto.",
      amountLabel: "Monto por corte",
      amountRequired: "Indica un monto mayor a 0.",
      amountExceedsCap: (cap: string) =>
        `No puede superar el tope visible (${cap}).`,
      footerNote:
        "Al armar el corte se descuenta el mínimo entre saldo, este plan y la capacidad del pago.",
      cancel: "Cancelar",
      confirm: "Guardar plan",
      saving: "Guardando…",
      successTitle: "Plan de descuento guardado",
      successDescription: (amount: string, periods: number) =>
        periods <= 1
          ? `Se descontarán ${amount} en el próximo corte.`
          : `Se descontarán ${amount} por corte · ~${periods} periodos.`,
      errorTitle: "No se pudo guardar el plan",
      actionLabel: "Repartir",
    },
  },
  workbench: {
    buckets: {
      pending: "Por armar",
      draft: "En revisión",
      approval: "En autorización",
      payable: "Por pagar",
      closed: "Pagados",
      openAdvances: "Anticipos abiertos",
    },
    bucketDescriptions: {
      pending: "Operadores con viajes, sueldo o reembolsos por pagar.",
      draft: "Borradores, devueltas para corregir y rechazadas.",
      approval:
        "Cortes esperando autorización (VoBo) antes de pagar.",
      payable:
        "Autorizados: falta registrar el pago al operador.",
      closed: "Ya pagados al operador.",
      openAdvances:
        "Anticipos entregados con saldo pendiente de descontar en un pago.",
    },
    scorecards: {
      settlements: {
        title: "Pagos",
        description:
          "Etapas del pago a operadores: pendientes, revisión, pago y cerradas.",
        ariaLabel: "Scorecard de pagos a operadores",
      },
    },
    pipeline: {
      ariaLabel: "Etapas",
      submittedBy: "Quién envió",
      age: "Antigüedad",
      ageDays: (days: number) =>
        days === 1 ? "hace 1 día" : `hace ${days} días`,
      ageToday: "hoy",
      /** PM-02 / V-M5: count>0 sin suma de bucket en API. */
      amountMissingSum: "Ver tabla",
    },
    kpis: {
      /** PM-04 / D-PM-1: atajos de atención (no espejo 1:1 del riel). */
      ariaLabel: "Atajos de atención",
      /** Conservado por datos API; ya no se muestra en el strip (riel = SoT). */
      toArm: {
        label: "Por armar (estimado)",
        detail: (count: number) =>
          count === 1 ? "1 operador" : `${count} operadores`,
      },
      inApproval: {
        label: "En autorización",
        detail: (count: number, agingDays: number | null) => {
          const base =
            count === 1 ? "1 pago" : `${count} pagos`;
          if (agingDays == null || agingDays <= 0) return base;
          return agingDays === 1
            ? `${base} · el más antiguo hace 1 día`
            : `${base} · el más antiguo hace ${agingDays} días`;
        },
      },
      /** Conservado por datos API; ya no se muestra (espejaba «Por pagar»). */
      authorizedUnpaid: {
        label: "Autorizado sin pagar",
        detail: (count: number) =>
          count === 1
            ? "1 pago listo para registrar"
            : `${count} pagos listos para registrar`,
      },
      advancesToDeduct: {
        label: "Anticipos por descontar",
        detail: (count: number) =>
          count === 1 ? "1 anticipo" : `${count} anticipos`,
      },
    },
    closedPeriod: {
      /** TB2-P3-2: título con rango de fechas (ref Operate-Pag-Workbench). */
      title: (periodLabel: string, operators: number) =>
        operators === 1
          ? `Semana ${periodLabel} cerró: 1 operador tiene pago pendiente`
          : `Semana ${periodLabel} cerró: ${operators} operadores tienen pago pendiente`,
      titleGeneric: (operators: number) =>
        operators === 1
          ? "1 operador con pagos pendientes de periodos anteriores"
          : `${operators} operadores con pagos pendientes de periodos anteriores`,
      otherPeriods: (count: number) =>
        count === 1
          ? "1 operador más con pagos pendientes de otros periodos"
          : `${count} operadores más con pagos pendientes de otros periodos`,
      /** Operadores del periodo anunciado con semanas atrasadas en el mismo corte. */
      arrearsInCut: (count: number) =>
        count === 1
          ? "1 con semanas atrasadas entra en el mismo corte, una liquidación por semana."
          : `${count} con semanas atrasadas entran en el mismo corte, una liquidación por semana.`,
      estimate: (amount: string) => `Estimado ${amount}`,
      /** PM-01 / D-PM-3: periodo con operadores pero sin monto legible. */
      estimateUnavailable: "Sin monto estimable aún",
      warnings: (count: number) =>
        count === 1
          ? "1 con avisos que revisar antes de enviar"
          : `${count} con avisos que revisar antes de enviar`,
      paidOn: (payDay: string) => `se pagaba el ${payDay}`,
      /** TEC-B F2: chip de atraso desde `PayRunSummary.days_to_pay`. */
      daysLate: (days: number) =>
        days === 1 ? "1 día tarde" : `${days} días tarde`,
      calendarWeekEyebrow: "SEM",
      cta: (week: string) => `Armar corte de la semana ${week}`,
      ctaGeneric: "Armar corte",
    },
    bulkBar: {
      selected: (count: number) =>
        count === 1 ? "1 seleccionado" : `${count} seleccionados`,
      /** PM-05 / D-PM-4: tip efectivo (sin editor CLABE local). */
      cashNote: (count: number) =>
        count === 1
          ? "· 1 sin CLABE se registra en efectivo"
          : `· ${count} sin CLABE se registran en efectivo`,
      completeClabeInEmployees: "Completar CLABE en Empleados",
      /** Tip de fila Por pagar (badge Sin CLABE). */
      noClabeCashRowTip: "Se registra en efectivo",
      downloadReceipts: "Descargar recibos",
      register: (count: number) =>
        count === 1 ? "Registrar 1 pago" : `Registrar ${count} pagos`,
      /** @deprecated F7 cableó el Sheet; se mantiene por tests legados. */
      registerSoon:
        "El registro en lote llega en la siguiente entrega. Mientras, registra uno por uno desde la fila.",
      approve: (count: number) =>
        count === 1 ? "Autorizar 1" : `Autorizar ${count}`,
      reject: "Rechazar",
      noClabeBadge: "Sin CLABE",
      omittedLeaveBatch: (count: number, motives: string) =>
        count === 1
          ? `1 pago sale del lote: ${motives}`
          : `${count} pagos salen del lote: ${motives}`,
    },
    /** Sheet Registrar N pagos (pieza #13 · F7 / Operate-Pag-Registrar). */
    batchRegister: {
      /** Operate-Pag-Registrar: título por operadores. */
      title: (operatorCount: number) =>
        operatorCount === 1
          ? "Registrar pago · 1 operador"
          : `Registrar pago · ${operatorCount} operadores`,
      /** Subtítulo: periodo · N pagos · $total (sin periodo si falta alguna fecha). */
      description: (period: string | null, paymentCount: number, total: string) =>
        [period, paymentCount === 1 ? "1 pago" : `${paymentCount} pagos`, total]
          .filter(Boolean)
          .join(" · "),
      onePeriod: {
        week: (range: string) => `Semana ${range}`,
        fortnight: (range: string) => `Quincena ${range}`,
        other: (range: string) => `Periodo ${range}`,
      },
      manyPeriods: {
        week: (n: number, range: string) => `${n} semanas, ${range}`,
        fortnight: (n: number, range: string) => `${n} quincenas, ${range}`,
        other: (n: number, range: string) => `${n} periodos, ${range}`,
      },
      withReimbursements: (period: string) => `${period} y reembolsos`,
      reimbursementsOnly: "Reembolsos",
      descriptionHint: "Anota la referencia y la fecha real de cada forma de pago.",
      transfer: "Transferencia",
      cash: "Efectivo",
      transferReference: "Referencia (rastreo SPEI)",
      cashReference: "Folio del recibo",
      /** TB4-P3-7 · D1=A: un folio por método (contrato `references`); no por operador. */
      cashReferenceHint: "Un folio para este bloque de efectivo",
      disbursedAtLabel: "Fecha de pago",
      operators: (n: number) => (n === 1 ? "1 operador" : `${n} operadores`),
      operatorPayments: {
        week: (n: number) => `${n} semanas`,
        fortnight: (n: number) => `${n} quincenas`,
        other: (n: number) => `${n} pagos`,
      },
      showAll: (n: number) => `Ver los ${n}`,
      showAllLabel: (n: number, method: string) => `Ver los ${n} operadores de ${method}`,
      showFewer: "Ver menos",
      showFewerLabel: (method: string) => `Ver menos operadores de ${method}`,
      speiMask: (lastFour: string) => `SPEI · ${lastFour}`,
      speiPlain: "SPEI",
      noClabe: "sin CLABE",
      multiWeekHint:
        "Un operador con varios pagos recibe una sola transferencia por el total.",
      downloadCashReceipts: "Descargar recibos para firma",
      downloadCashReceiptsUnavailable:
        "Los recibos se descargan desde Pagados › Exportar del corte.",
      daysAfterPayDay: (n: number) =>
        n === 0
          ? "El mismo día de pago"
          : n === 1
            ? "1 día después del día de pago"
            : `${n} días después del día de pago`,
      daysBeforePayDay: (n: number) =>
        n === 1
          ? "1 día antes del día de pago"
          : `${n} días antes del día de pago`,
      referenceRequired: "Falta la referencia",
      cashReferenceRequired: "Falta el folio del recibo",
      futureDate: "La fecha no puede ser futura",
      disbursedAtRequired: "La fecha de pago es obligatoria",
      /** @deprecated Conservado por tests/copy legado del form de un solo bloque. */
      referenceLabel: "Referencia",
      referencePlaceholder: "Ej. Semana 45",
      sourceAccountLabel: "Cuenta de origen",
      sourceAccountPlaceholder: "Ej. Banamex empresa ·· 4417",
      sourceAccountHint:
        "Opcional. Queda en observaciones del lote para tu bitácora; no se envía a un ledger de caja.",
      howPaidLabel: "Cómo se paga",
      speiLabel: (count: number) =>
        count === 1
          ? "1 por transferencia (SPEI)"
          : `${count} por transferencia (SPEI)`,
      speiHint: "A la CLABE de cada operador",
      cashLabel: (count: number) =>
        count === 1 ? "1 en efectivo" : `${count} en efectivo`,
      cashHint: (names: string) =>
        names
          ? `${names} no tiene CLABE`
          : "Sin CLABE capturada",
      cashHintPlural: (names: string) =>
        names
          ? `${names} no tienen CLABE`
          : "Sin CLABE capturada",
      captureClabe: "Capturar CLABE",
      canRegisterAlertTitle: "Puedes registrarlos",
      canRegisterAlertBody: (armers: string, approvers: string) =>
        `Los armó ${armers} y los autorizó ${approvers}. Tú no hiciste ninguno de esos pasos.`,
      soleResponsibleAlertTitle: "Eres el único que puede registrar",
      soleResponsibleAlertBody:
        "Quedará marcado como un solo responsable en el historial.",
      totalLabel: "Total a registrar",
      cancel: "Cancelar",
      confirm: (operatorCount: number) =>
        operatorCount === 1
          ? "Registrar pago de 1 operador"
          : `Registrar pago de ${operatorCount} operadores`,
      /** @deprecated Prefer `confirm(operatorCount)`. */
      confirmTotal: (total: string) => `Registrar ${total}`,
      pending: "Registrando…",
      successTitle: (count: number) =>
        count === 1 ? "1 pago registrado" : `${count} pagos registrados`,
      successPartial: (processed: number, omitted: number) =>
        `${processed} registrados; ${omitted} omitidos`,
      errorTitle: "No se pudo registrar el lote",
      emptyEligible: "Ningún pago de la selección se puede registrar",
    },
    batchApprove: {
      successTitle: (count: number) =>
        count === 1 ? "1 pago autorizado" : `${count} pagos autorizados`,
      successPartial: (processed: number, omitted: number) =>
        `${processed} autorizados; ${omitted} omitidos`,
      errorTitle: "No se pudo autorizar el lote",
      emptyEligible: "Ningún pago de la selección se puede autorizar",
    },
    batchReject: {
      successTitle: (count: number) =>
        count === 1 ? "1 pago rechazado" : `${count} pagos rechazados`,
      successPartial: (processed: number, omitted: number) =>
        `${processed} rechazados; ${omitted} omitidos`,
      errorTitle: "No se pudo rechazar el lote",
      emptyEligible: "Ningún pago de la selección se puede rechazar",
    },
    openAdvancesBridge: {
      /** @deprecated Preferir `summary` + `viewLink` (TEC-B F2). */
      linkLabel: (count: number) =>
        count === 1
          ? "1 anticipo abierto →"
          : `${count} anticipos abiertos →`,
      description:
        "Saldo pendiente de descontar en un pago.",
      summary: (count: number, amount: string | null) => {
        const head =
          count === 1 ? "1 anticipo por descontar" : `${count} anticipos por descontar`;
        const money = amount ? ` · ${amount}` : "";
        return `${head}${money} · se descuentan solos en el siguiente corte`;
      },
      viewLink: "Ver anticipos",
    },
    bucketDescriptionTooltip: "Qué incluye esta etapa",
    approvalLink: (count: number) =>
      count === 1 ? "1 en autorización →" : `${count} en autorización →`,
    actions: {
      settlePeriod: "Armar pago",
      reviewInApprovals: "Revisar en Aprobaciones",
      viewFullHistory: "Historial",
      backToWorkbench: "Volver a por pagar",
      includeContractors: "Incluir contratistas",
      approveBatch: (count: number) =>
        count === 1 ? "Autorizar 1" : `Autorizar ${count}`,
      /** @deprecated F7 cableó Autorizar N; se mantiene por tests legados. */
      approveBatchSoon:
        "La autorización en lote llega en la siguiente entrega. Mientras, autoriza uno por uno.",
    },
    filter: {
      searchPending: "Operador",
      searchPipeline: "Operador o folio",
      showFilters: "Filtros",
      branchLabel: "Sucursal",
      branchAll: "Todas las sucursales",
      branchPlaceholder: "Sucursal",
    },
    chip: {
      branch: (label: string) => `Sucursal: ${label}`,
      branchUnknown: "Sucursal",
      includeContractors: "Incluye contratistas",
      employee: (name: string) => `Operador: ${name}`,
      employeeFallback: "Operador",
    },
    backlog: {
      tableAriaLabel: "Operadores pendientes de pago",
      rhythmLabel: "Ritmo de pago",
      weekly: "Semanal",
      biweekly: "Quincenal",
      whatIsOwed: "Qué se le debe",
      estimate: "Estimado",
      notice: "Aviso",
      noNotice: "Sin aviso",
      uncalculated: "Sin calcular",
      owedPeriods: (count: number, noun: string, since: string) =>
        `${count} ${noun} · desde ${since}`,
      arrearsBadge: (count: number, noun: string) =>
        `${count} ${noun} atrasado`,
      periodTooltips: {
        trips_pending:
          "Rango sugerido con base en los viajes y pagos pendientes de este operador.",
        salary_close:
          "Rango del sueldo pendiente de pagar según su frecuencia de pago.",
        mixed:
          "Rango sugerido por los viajes pendientes; puede incluir sueldo del período anterior.",
      },
      periodTooltipFallback: "Período sugerido para este pago.",
      rowTypes: {
        trips_pending: (count: number) =>
          count === 1 ? "1 viaje pendiente" : `${count} viajes pendientes`,
        salary_close: "Cierre de sueldo",
        mixed: "Viajes + sueldo",
      },
      ageDays: (days: number) =>
        days === 1 ? "1 día" : `${days} días`,
      estimatedAmountMissing: "Sin tarifa",
      correctBadge: "Corregir",
      readOnly: "Solo lectura",
    },
    warnings: {
      /** Fallback F1 cuando no hay enrich `periodOverlap`. */
      period_overlap: "Ya hay un pago en este período",
      period_overlap_in_progress: "Ya hay un pago en curso en este período",
      period_overlap_disbursed: "Ya hay un pago registrado en este período",
      /** Fallback F1 cuando no hay enrich `periodOverlap`. */
      period_overlap_tooltip:
        "El período sugerido se cruza con un pago ya registrado o en curso del mismo operador.",
      period_overlap_tooltip_in_progress:
        "El período sugerido se cruza con un pago ya registrado o en curso de este operador.",
      period_overlap_tooltip_disbursed:
        "El período sugerido se cruza con un pago ya registrado de este operador.",
      period_overlap_cta: "Ver en historial",
      open_advance: "Anticipo por descontar",
      template_change_in_period: "Cambio de tarifa en el período",
      template_version_superseded: "Versión de tarifa reemplazada",
    },
    /**
     * api#59 V8 — base DOM Respuesta 4. `replaced_by` es la versión activa hoy y puede ser
     * menor que la reemplazada: no decir «nueva».
     */
    templateSuperseded: {
      title: "Versión de tarifa reemplazada",
      replacementSameName: (version: number) => `la versión ${version}`,
      replacementRenamed: (name: string, version: number) => `${name} versión ${version}`,
      body: (p: { name: string; version: number; replacement: string }) =>
        `Se calcula con ${p.name} versión ${p.version}, que ya fue reemplazada por ${p.replacement}. Si el operador debe cobrar con ${p.replacement}, reasígnalo indicando desde qué fecha.`,
      bodyNoReplacement: (p: { name: string; version: number }) =>
        `Se calcula con ${p.name} versión ${p.version}, que ya fue reemplazada. Si el operador debe cobrar con otra versión, reasígnalo indicando desde qué fecha.`,
    },
    /** D-1 C1 — copy DOM final (`handoff-tec-c1.md` §3.3). Nombres y fechas ya resueltos. */
    templateChange: {
      tooltip: {
        two: (p: { a: string; b: string; endA: string; startB: string }) =>
          `En este período el operador tuvo dos tarifas: ${p.a} hasta el ${p.endA} y ${p.b} desde el ${p.startB}. El pago se calcula completo con ${p.b}, el vigente al cierre. Si debe reflejar la parte de ${p.a}, agrega un ajuste manual.`,
        twoWithTrips: (p: { a: string; b: string; endA: string; startB: string }) =>
          `En este período el operador tuvo dos tarifas: ${p.a} hasta el ${p.endA} y ${p.b} desde el ${p.startB}. Todos los viajes y conceptos del período se calculan con ${p.b}, el vigente al cierre. Si debe reflejar la parte de ${p.a}, agrega un ajuste manual.`,
        several: (p: { n: number; first: string; closing: string }) =>
          `En este período el operador tuvo ${p.n} tarifas, de ${p.first} a ${p.closing}. El pago se calcula completo con ${p.closing}, el vigente al cierre. Si debe reflejar la parte de las demás tarifas, agrega un ajuste manual.`,
        severalWithTrips: (p: { n: number; first: string; closing: string }) =>
          `En este período el operador tuvo ${p.n} tarifas, de ${p.first} a ${p.closing}. Todos los viajes y conceptos del período se calculan con ${p.closing}, el vigente al cierre. Si debe reflejar la parte de las demás tarifas, agrega un ajuste manual.`,
        concurrent: (p: { a: string; b: string }) =>
          `En este período el operador tuvo dos tarifas a la vez: ${p.a} y ${p.b}. El pago se calcula completo con ${p.b}, la que empezó más tarde. Revisa sus fechas en Tarifas; si debe reflejar la parte de ${p.a}, agrega un ajuste manual.`,
        concurrentWithTrips: (p: { a: string; b: string }) =>
          `En este período el operador tuvo dos tarifas a la vez: ${p.a} y ${p.b}. Todos los viajes y conceptos del período se calculan con ${p.b}, la que empezó más tarde. Revisa sus fechas en Tarifas; si debe reflejar la parte de ${p.a}, agrega un ajuste manual.`,
      },
      alertTitle: {
        two: "Este período tiene dos tarifas",
        several: "Este período tiene varias tarifas",
        concurrent: "Este período tiene dos tarifas a la vez",
      },
      alertBody: {
        two: (p: { a: string; b: string; periodEnd: string }) =>
          `Se aplica ${p.b} a todo el período porque es el vigente el ${p.periodEnd}. Las prestaciones y deducciones de ${p.a} no se consideran. Si corresponde, corrígelo con un ajuste manual (pedirá autorización).`,
        twoWithTrips: (p: { a: string; b: string; periodEnd: string; startB: string }) =>
          `Se aplica ${p.b} a todo el período porque es el vigente el ${p.periodEnd}, también a los viajes con salida antes del ${p.startB}. Las reglas de pago, corredores, prestaciones y deducciones de ${p.a} no se consideran. Si corresponde, corrígelo con un ajuste manual (pedirá autorización).`,
        several: (p: { closing: string; periodEnd: string }) =>
          `Se aplica ${p.closing} a todo el período porque es el vigente el ${p.periodEnd}. Las prestaciones y deducciones de las demás tarifas no se consideran. Si corresponde, corrígelo con un ajuste manual (pedirá autorización).`,
        severalWithTrips: (p: { closing: string; periodEnd: string; startB: string }) =>
          `Se aplica ${p.closing} a todo el período porque es el vigente el ${p.periodEnd}, también a los viajes con salida antes del ${p.startB}. Las reglas de pago, corredores, prestaciones y deducciones de las demás tarifas no se consideran. Si corresponde, corrígelo con un ajuste manual (pedirá autorización).`,
        concurrent: (p: { a: string; b: string }) =>
          `${p.a} y ${p.b} están vigentes al mismo tiempo. Se aplica ${p.b} a todo el período porque es la que empezó más tarde. Las prestaciones y deducciones de ${p.a} no se consideran. Corrige sus fechas en Tarifas o, si corresponde, agrega un ajuste manual (pedirá autorización).`,
        concurrentWithTrips: (p: { a: string; b: string }) =>
          `${p.a} y ${p.b} están vigentes al mismo tiempo. Se aplica ${p.b} a todo el período, incluidos sus viajes, porque es la que empezó más tarde. Las reglas de pago, corredores, prestaciones y deducciones de ${p.a} no se consideran. Corrige sus fechas en Tarifas o, si corresponde, agrega un ajuste manual (pedirá autorización).`,
      },
    },
    /** ADR-0085 E11 — conflicto primario con folio («LIQ-… · Borrador · creado hace 3 días»). */
    periodOverlapFolio: {
      label: (folio: string, statusLabel: string, age: string | null) =>
        age ? `${folio} · ${statusLabel} · ${age}` : `${folio} · ${statusLabel}`,
      age: (days: number) =>
        days <= 0
          ? "creado hoy"
          : days === 1
            ? "creado hace 1 día"
            : `creado hace ${days} días`,
      tooltipContained: (folio: string) =>
        `El sueldo de este período ya está en ${folio}. El pago nuevo llevará solo viajes, reembolsos y anticipos.`,
      tooltipPartial: (folio: string, date: string) =>
        `Se cruza con ${folio}. Armar pago empezará el ${date}.`,
    },
    empty: {
      backlogTitle: "Sin operadores pendientes de pago",
      backlogDescription:
        "Todos los operadores están al corriente para este filtro. Revisa anticipos pendientes o consulta el historial.",
      pipelineTitle: "Sin pagos en esta etapa",
      pipelineDescription:
        "No hay pagos en esta etapa. Prueba otra o consulta el historial.",
      withFiltersTitle: "Sin resultados con estos filtros",
      withFiltersDescription:
        "Prueba otra sucursal, quita «Incluir contratistas» o limpia la búsqueda.",
      clearFilters: "Limpiar filtros",
      schemesBridgeTitle: "¿Listo para armar un pago?",
      schemesBridgeDescription:
        "Si aún no hay operadores por pagar, verifica tarifa asignada y sueldo + frecuencia de pago en Empleados (esa frecuencia sugiere el período del corte).",
      schemesBridgeAction: "Ir a Tarifas",
      schemesBridgeEmployeesAction: "Ir a Empleados",
    },
    loadErrorTitle: "No se pudo cargar la cola",
    loadError:
      "Intenta de nuevo. Si persiste, consulta el historial de pagos.",
    retry: "Reintentar",
    readiness: {
      title: "Antes de armar un pago, verifica que la configuración esté completa.",
      ariaLabel: "Prerrequisitos para pagar a operadores",
      chipsAriaLabel: "Estado de configuración de pagos a operadores",
      /**
       * Proxy sin endpoint de baseSalary: el conteo es empleados activos;
       * el copy empuja a capturar sueldo en la ficha (no afirma «ya tienen sueldo»).
       */
      operatorsSalaryLabel: "empleados activos — captura sueldo en ficha",
      templatesActiveLabel: "tarifas activas",
      assignmentsActiveLabel: "operadores asignados a una tarifa",
      tripsCompletedLabel: "viajes completados",
      relatedConfigDescription:
        "Tarifas y asignación de operadores",
      cta: {
        operatorsSalary: "Capturar sueldo en Empleados",
        templatesActive: "Ir a Tarifas",
        assignmentsActive: "Ir a Tarifas → Operadores",
        tripsCompleted: "Ir a Viajes",
        generic: "Revisar",
      },
    },
  },
  actions: {
    createSettlement: "Armar pago",
    createAdvance: "Registrar anticipo",
    createAgreement: "Nueva tarifa",
    manageAgreements: "Tarifas",
    calculatePreview: "Calcular vista previa del pago",
    approve: "Autorizar",
    reject: "Rechazar",
    disburse: "Registrar pago al operador",
    awaitingTreasuryDisburse:
      "Autorizado: falta que tesorería registre el pago.",
    saveDraft: "Guardar como borrador",
    submitApproval: "Enviar a autorización",
    pedirVobo: "Enviar a autorización",
    makerExecuteForbidden:
      "Quien armó el pago no puede registrarlo; pide a otro usuario con permiso de tesorería que lo registre.",
    cancelSettlement: "Cancelar pago…",
    cancel: "Cancelar",
    confirm: "Confirmar",
    backToList: "Volver a por pagar",
    backToWorkbench: "Volver a por pagar",
    backToPendingApproval: "Volver a en autorización",
    backToRegistry: "Volver al historial",
    backToAdvances: "Volver a anticipos",
    backToApprovals: "Volver a aprobaciones",
    backToAgreements: "Volver a Tarifas",
    viewDetail: "Ver detalle",
    viewDetails: "Ver detalles",
    exportCsv: "Exportar CSV",
    sendToApproval: "Enviar a autorización",
    authorizeAdvance: "Autorizar anticipo",
    rejectAdvance: "Rechazar anticipo",
    recordAdvanceDisbursement: "Registrar entrega / pago",
    viewDriverFile: "Ver expediente chofer",
    viewTripPrefix: "Ver viaje",
    openActionsMenuSr: "Abrir menú de acciones",
  },
  status: {
    draft: "Borrador",
    pending_approval: "En autorización",
    approved: "Autorizado",
    disbursed: "Pagado",
    rejected: "Rechazado",
    cancelled: "Cancelado",
  },
  advanceStatus: {
    draft: "Borrador",
    pending_approval: "En autorización",
    pending_disbursement: "Autorizado (pendiente entrega)",
    disbursed: "Entregado (abierto)",
    partially_applied: "Parcialmente descontado",
    fully_applied: "Descontado al 100%",
    rejected: "Rechazado",
    cancelled: "Cancelado",
  },
  fields: {
    employee: "Operador",
    period: "Período de pago",
    periodStart: "Fecha inicio",
    periodEnd: "Fecha fin",
    settlementNumber: "Folio de pago",
    folio: "Folio de anticipo",
    amount: "Monto entregado",
    netAmount: "A pagar",
    grossAmount: "Lo ganado",
    totalDeductions: "Deducciones totales",
    totalCommissions: "Pago por viajes realizados",
    totalReimbursements: "Gastos y casetas por reembolsar",
    totalDiscounts: "Descuentos",
    totalBonuses: "Bonos e incentivos",
    tripsCount: "Viajes realizados",
    calculationType: "Regla de pago",
    baseRate: "Tarifa fija por viaje",
    ratePerKm: "Tarifa por km recorrido",
    percentageRate: "% del flete facturado",
    helperDailyRate: "Tarifa diaria ayudante",
    paymentMethod: "Método de entrega",
    bankReference: "Referencia de pago (transferencia o folio)",
    notes: "Observaciones / Notas",
    category: "Categoría de anticipo",
    balanceRemaining: "Saldo por descontar",
    tripCode: "Viaje",
    route: "Ruta del viaje",
    distance: "Distancia (km)",
    freightRevenue: "Flete facturado",
    status: "Estado",
    action: "Acción",
    deliveryDate: "Entrega",
    /** Primary cuando `disbursedAt` es null (pre-entrega). */
    deliveryPending: "Pendiente",
    validity: "Desde / hasta",
    rateFormula: "Tarifa / Fórmula",
    schemeSalary: "Tarifa / Sueldo",
    commissionRules: "Reglas de comisión",
    noFixedSalary: "Sin sueldo base",
    compositeScheme: "Sueldo + pago por viajes",
    noCommission: "Sin pago por viaje",
    minGuaranteedPrefix: "mín.",
    salaryOnly: "Solo sueldo base",
    fromPrefix: "Desde",
    toPrefix: "hasta",
    allStatuses: "Todos los estados",
    activeStatus: "Activo",
    inactiveStatus: "Inactivo",
    overlapConflictStatus: "Fechas encimadas",
    searchPlaceholder: "Operador o folio",
    searchAriaLabel: "Buscar por operador o folio",
    pendingConcept: "Concepto pendiente",
    estimatedAmount: "A pagar (est.)",
  },
  toasts: {
    dataRefreshed: "Datos actualizados",
    exportSettlementsSuccess: "Archivo CSV de pagos generado",
    exportAdvancesSuccess: "Archivo CSV de anticipos generado",
    noSettlementsToExport: "No hay pagos para exportar",
    noAdvancesToExport: "No hay anticipos para exportar",
    approveSettlementSuccess: "Pago autorizado correctamente",
    approveSettlementError: "Error al autorizar el pago",
    rejectSettlementSuccess: "Pago rechazado",
    rejectSettlementError: "Error al rechazar el pago",
    rejectSettlementReasonRequired: "Especifica el motivo del rechazo",
    submitSettlementSuccess: "Pago enviado a autorización",
    submitSettlementError: "Error al enviar el pago a autorización",
    cancelSettlementSuccess: "Pago cancelado",
    cancelSettlementError: "Error al cancelar el pago",
    submitAdvanceSuccess: "Anticipo enviado a autorización",
    submitAdvanceError: "Error al enviar anticipo",
    approveAdvanceSuccess: "Anticipo autorizado correctamente",
    approveAdvanceError: "Error al autorizar anticipo",
    rejectAdvanceSuccess: "Anticipo rechazado",
    rejectAdvanceError: "Error al rechazar anticipo",
    rejectAdvanceReasonRequired: "Especifica el motivo del rechazo",
    disburseAdvanceSuccess: "Anticipo entregado correctamente",
    disburseAdvanceError: "Error al registrar entrega de anticipo",
    settingsUnavailable:
      "No pudimos leer la regla de autorización de liquidaciones; recarga la página antes de mover dinero.",
    selfDisburseRejected:
      "No puedes registrar este pago: lo registraste tú y hay otro usuario activo que puede hacerlo.",
  },
  actionDialogs: {
    approveSettlement: {
      title: "¿Autorizar pago?",
      descriptionPart1: "Estás por autorizar el folio",
      descriptionPart2: "del operador",
      descriptionPart3: "por un monto neto de",
      descriptionPart4:
        ". Una vez autorizado, quedará listo para que tesorería registre el pago al operador.",
      confirm: "Sí, autorizar pago",
      pending: "Autorizando...",
      cancel: "Cancelar",
    },
    cancelSettlement: {
      draftTitle: "¿Cancelar pago?",
      draftBody: (folio: string) =>
        `Se cancelará el folio ${folio} en borrador. Los anticipos descontados (si los hay) se restaurarán. Esta acción no se puede deshacer.`,
      title: (folio: string) => `Cancelar pago ${folio}`,
      body: "Indica el motivo (mínimo 5 caracteres). Quedará en el historial de autorización.",
      /** ADR-0085 E11 punto 10 (literal). */
      approvedWarningTitle: "Si ya entregaste el efectivo, no canceles.",
      approvedWarning:
        "Se anula la autorización y los anticipos descontados vuelven a quedar por descontar. Para pagarle al operador tendrás que armar un pago nuevo, que pedirá autorización otra vez.",
      approvedConfirmLabel:
        "Confirmo que este pago no se ha entregado al operador, ni en efectivo ni por transferencia, y que el operador no ha firmado el recibo.",
      pendingWarning:
        "Se cierra la solicitud de autorización en curso y los anticipos descontados vuelven a quedar por descontar.",
      reasonLabel: "Motivo",
      reasonPlaceholder: "Ej. Período equivocado; se arma de nuevo con las fechas correctas",
      reasonTooShort: "El motivo debe tener al menos 5 caracteres",
      reasonTooLong: "El motivo no puede pasar de 500 caracteres",
      confirm: "Sí, cancelar pago",
      pending: "Cancelando...",
      cancel: "Volver",
    },
    rejectSettlement: {
      title: "Rechazar pago",
      descriptionPrefix: "Especifica el motivo por el cual no se autoriza el folio",
      reasonLabel: "Motivo de rechazo *",
      reasonPlaceholder: "Ej. Falta comprobante de casetas o ajuste en km...",
      confirm: "Confirmar rechazo",
      pending: "Rechazando...",
      cancel: "Cancelar",
    },
    rejectAdvance: {
      title: "Rechazar anticipo",
      descriptionPrefix: "Especifica el motivo por el cual no se autoriza el anticipo",
      reasonLabel: "Motivo de rechazo *",
      reasonPlaceholder: "Ej. Excede el tope semanal de dieta o viaje cancelado...",
      confirm: "Confirmar rechazo",
      pending: "Rechazando...",
      cancel: "Cancelar",
    },
    disburseAdvance: {
      title: "Registrar entrega de anticipo",
      descriptionPart1: "Confirma la entrega o transferencia de",
      descriptionPart2: "al operador",
      bankRefLabel: "Referencia / Folio SPEI",
      bankRefPlaceholder: "Ej. SPEI-992811",
      bankRefOptionalHint: "Opcional en pagos en efectivo.",
      paymentMethodLabel: "Método de pago *",
      paymentMethodPlaceholder: "Seleccionar método",
      methodDiffersFromAuthorized: (authorizedLabel: string) =>
        `El método es distinto al autorizado (${authorizedLabel}).`,
      methodChangedToCash: (authorizedLabel: string) =>
        `Se autorizó por ${authorizedLabel} y vas a registrar la entrega en efectivo. Confirma que el operador recibió el dinero en mano.`,
      methodChangeAudit: "El cambio de método queda registrado en el historial de autorización.",
      errorAlertTitle: "No se pudo registrar la entrega",
      invalidPayload:
        "Los datos de la entrega no son válidos. Revisa el método de pago y la referencia.",
      confirm: "Confirmar entrega",
      pending: "Registrando...",
      cancel: "Cancelar",
    },
    deactivateAgreement: {
      title: "¿Desactivar tarifa?",
      description:
        "La tarifa dejará de aplicarse en pagos futuros. El pago ya registrado no cambia.",
      confirm: "Desactivar tarifa",
      pending: "Desactivando...",
      cancel: "Cancelar",
    },
    closeAgreementValidity: {
      title: "Poner fecha de fin a la tarifa",
      description:
        "Define el último día. A partir del día siguiente dejará de ser elegible para pagos nuevos.",
      dateLabel: "Hasta *",
      confirm: "Poner fecha de fin",
      pending: "Guardando...",
      cancel: "Cancelar",
    },
    deleteAgreement: {
      title: "¿Eliminar tarifa?",
      description:
        "Esta acción es permanente. Solo elimina tarifas que no hayan sido usadas en pagos. Si ya se pagó con esta tarifa, desactívala o ponle fecha de fin.",
      confirm: "Eliminar tarifa",
      pending: "Eliminando...",
      cancel: "Cancelar",
    },
  },
  agreementGovernance: {
    overlapCreateTitle: "Hay otra tarifa activa en las mismas fechas",
    overlapCreateDescription:
      "Este operador ya tiene tarifa(s) activa(s) que cubren parte del rango que estás creando. Para evitar ambigüedad al armar el pago, cierra la anterior o desactívala después de guardar.",
    overlapCreateClosePreviousLabel:
      "Cerrar la(s) tarifa(s) anterior(es) al día previo del inicio de esta",
    settlementAmbiguityTitle: "Varias asignaciones vigentes en la fecha fin del período",
    settlementAmbiguityDescriptionPrefix:
      "El cálculo del pago aplica la asignación que empezó más tarde (desde",
    settlementAmbiguityDescriptionSuffix:
      "). Revisa las asignaciones del operador en Tarifas.",
    reviewAgreementsAction: "Revisar tarifas",
    actions: {
      deactivate: "Desactivar tarifa",
      closeValidity: "Poner fecha de fin…",
      delete: "Eliminar tarifa",
    },
    toasts: {
      deactivateSuccess: "Tarifa desactivada",
      deactivateError: "Error al desactivar tarifa",
      closeValiditySuccess: "Fecha de fin guardada",
      closeValidityError: "No se pudo guardar la fecha de fin",
      deleteSuccess: "Tarifa eliminada",
      deleteError: "Error al eliminar tarifa",
      closePreviousOnCreateError: "No se pudo cerrar la tarifa anterior",
    },
  },
  confirmSubmitDialog: {
    title: "¿Enviar pago para autorización?",
    description: "Revisa el monto a pagar antes de enviarlo a autorización.",
    confirmAction: "Confirmar y enviar",
  },
  registry: {
    title: "Historial",
    description: "Pagos registrados de operadores.",
    entityLabelPlural: "pagos",
    loadErrorTitle: "No se pudo cargar el historial",
    loadError: "Intenta de nuevo. Si persiste, vuelve a por pagar.",
    retry: "Reintentar",
    filters: {
      showFilters: "Filtros",
      statusLabel: "Estado",
      statusAll: "Todos los estados",
      operatorLabel: "Operador",
      operatorAll: "Todos los operadores",
    },
  },
  empty: {
    settlements: "No hay pagos registrados en este período.",
    advances:
      "Un anticipo es efectivo adelantado al operador; se descuenta en el pago. Usa «Nuevo anticipo» para capturarlo. No lo dupliques como gasto del viaje en Costos.",
    /** Sin permiso de crear no hay botón que nombrar. */
    advancesReadOnly:
      "Un anticipo es efectivo adelantado al operador; se descuenta en el pago. No lo dupliques como gasto del viaje en Costos.",
    agreements:
      "Ningún operador tiene una tarifa asignada. Usa asignación masiva para vincular operadores.",
    trips: "No se encontraron viajes completados pendientes de pago para este operador en las fechas seleccionadas.",
    selectOperatorPrompt: "Selecciona un operador y un rango de fechas para calcular el pago automáticamente.",
    settlementsTitle: "No hay pagos registrados",
    advancesTitle: "Sin anticipos abiertos",
    agreementsTitle: "Sin asignaciones de tarifa",
    withFiltersDescription: "Intenta ajustar los filtros de búsqueda",
    clearFilters: "Limpiar filtros",
  },
  agreementsPage: {
    title: "Tarifas de operadores",
    description:
      "Configura sueldos base y comisiones por clase de ruta para cada operador.",
  },
  detailPage: {
    notFound: {
      title: "Pago no encontrado",
      description:
        "No se encontró el pago solicitado o no tienes permisos para consultarlo.",
    },
    selfConfirmNotice:
      "Lo armaste tú: si lo autorizas quedará como autoaprobado",
    ownBlockedNotice:
      "Lo armaste tú; debe autorizarlo otra persona",
    fallbacks: {
      paymentTitle: "Pago",
      noAgreement: "Sin tarifa",
      /** Neutro: no inventar una marca cuando faltan legalName / tradeName / tenant. */
      companyName: "Sin razón social configurada",
      speiMethod: "SPEI",
      noCommission: "Sin pago por viaje",
      weeklyPeriod: "semanal",
    },
    receiptDialog: {
      /** No firmable (draft / pending / rejected / cancelled). */
      previewTitle: "Vista previa del recibo",
      previewDescription: "Vista previa para revisión; no es un documento para firma.",
      /** Firmable autorizado, aún sin pagar. */
      signableTitle: "Recibo para firma",
      signableDescription:
        "Documento listo para firma del operador. Imprímelo y recoge la firma.",
      /** Ya dispersado. */
      paidTitle: "Recibo de pago",
      paidDescription: "Recibo del pago registrado. Imprímelo para firma o archivo.",
      print: "Imprimir",
      preparing: "Preparando...",
      /** Suggested PDF filename stem (browser appends .pdf). Folio-first, filesystem-safe. */
      printDocumentTitle: (folio: string) => `Recibo-${folio}`,
    },
    formula: {
      ariaLabel: "Fórmula del pago",
      trips: "Por viajes",
      tripsSub: (count: number) =>
        count === 1 ? "1 viaje" : `${count} viajes`,
      salaryAndFixed: "Sueldo y fijos",
      salaryAndFixedSub: (salary: string, fixed: string) =>
        `sueldo ${salary} · fijos ${fixed}`,
      reimbursements: "Reembolsos",
      reimbursementsSub: (count: number) =>
        count === 0
          ? "Sin reembolsos"
          : count === 1
            ? "1 gasto de su bolsa"
            : `${count} gastos de su bolsa`,
      deductions: "Anticipos y descuentos",
      deductionsSub: (advances: string, other: string) =>
        `anticipo ${advances} · otros ${other}`,
      netToPay: "A pagar",
      netToPaySub: (firstName: string) =>
        firstName ? `lo que recibe ${firstName}` : "lo que recibe el operador",
    },
    inspector: {
      whyTitle: "Por qué este monto",
      howTitle: (firstName: string) =>
        firstName ? `Cómo se le paga a ${firstName}` : "Cómo se le paga",
      activityTitle: "Actividad",
      viewPayeeCard: "Ver ficha de pago",
      tariff: "Tarifa",
      effectiveFrom: "Vigente desde",
      rhythm: "Ritmo",
      baseSalary: "Sueldo base",
      account: "Cuenta",
      accountMissing: "Sin CLABE",
      whyTripFixed: (count: number, amount: string) =>
        count === 1
          ? `1 viaje fue ruta con tarifa fija (${amount}).`
          : `${count} viajes fueron ruta con tarifa fija.`,
      whyTripsCommission: (count: number) =>
        count === 1
          ? "1 viaje se pagó por comisión de la tarifa."
          : `${count} viajes se pagaron por comisión de la tarifa.`,
      whySalary: "Se suman su sueldo y los fijos del periodo.",
      whyReimbursements: "Se suman los gastos que pagó de su bolsa.",
      whyDeductions: "Se descuentan anticipos y descuentos de la tarifa.",
      emptyWhy: "Sin partidas para explicar este monto.",
    },
    tripsSection: {
      title: (count: number) =>
        count === 1 ? "Por viajes · 1" : `Por viajes · ${count}`,
      subtitle: "Cada viaje muestra la regla de la tarifa que se aplicó.",
      colTrip: "Viaje",
      colRoute: "Ruta",
      colClass: "Clase",
      colKm: "Km",
      colRule: "Regla aplicada",
      colPay: "Paga",
      ruleFallback: "Estándar",
      ruleKmTimesRate: (km: string, rate: string) => `${km} km × ${rate}`,
      /** Addendum A1-3: regla corta (artboard Detalle). */
      ruleFixedRoute: "Ruta con tarifa fija",
      ruleFixedPerTrip: "Monto fijo por viaje",
      rulePercentOfFreight: (percent: string) => `${percent}% del flete`,
      ruleMinimumGuaranteed: "Mínimo garantizado",
      ruleNoRule: "Sin regla para esta clase",
      ruleNoTripPay: "Sin pago por viaje",
    },
    balanceStrip: {
      /** F3: desglose compensación | reembolsos | total (antes de VoBo/dispersión). */
      compensation: "Compensación",
      compensationSubtext: "Sueldo, viajes, prestaciones y bonos",
      reimbursements: "Reembolsos",
      reimbursementsSubtext:
        "Si el gasto fue de su bolsa, aquí se lo regresas",
      reimbursementsNone: "Sin reembolsos en este pago",
      totalGross: "Total",
      totalGrossSubtext: "Compensación + reembolsos",
      /** Compat / recibo: el total bruto del corte (antes = «Lo ganado»). */
      grossEarnings: "Total",
      grossEarningsSubtext: "Compensación + reembolsos",
      tripsCount: (count: number) => (count === 1 ? "1 viaje" : `${count} viajes`),
      discounts: "Descuentos",
      discountsBreakdown: (advances: string, otherDeductions: string) =>
        `Anticipos ${advances} · Otros descuentos ${otherDeductions}`,
      discountsAdvancesOnly: "Anticipos descontados en este pago",
      discountsOtherOnly: "Deducciones y ajustes en contra",
      discountsNone: "Sin descuentos en este pago",
      netToPay: "A pagar",
      netSubtext: "Lo que recibe el operador",
      netShortfall: (excess: string, zero: string) =>
        `Los descuentos superan el total por ${excess}; a pagar queda en ${zero}.`,
      perceptionAriaLabel: "Desglose de compensación, reembolsos y total",
    },
    workflow: {
      title: "Progreso del pago",
      step1: "Elaboró",
      step2: "Autorizó",
      step3: "Pagó",
      pendingManagement: "Pendiente de gerencia",
      pendingDisbursement: "Pendiente de pago",
      notDisbursed: "Sin pago",
      notApproved: "Sin autorizar",
      selfSegregatedApproval: "Autorizado en modo un solo responsable",
      selfSegregatedApprovalCount: (count: number) =>
        `Autorizado en modo un solo responsable (${count} autorizador al momento)`,
      selfSegregatedDisbursement: "Pago registrado en modo un solo responsable",
      selfSegregatedDisbursementCount: (count: number) =>
        `Pago registrado en modo un solo responsable (${count} ejecutor al momento)`,
    },
    paymentInfo: {
      title: "Pago registrado",
      method: "Método",
      reference: "Referencia",
      disbursedAt: "Fecha",
    },
    tariff: {
      title: "Cómo se calculó este pago",
      subtitle: "Tarifa aplicada al momento del cálculo.",
      expandLabel: "Ver tarifa aplicada",
      collapseLabel: "Ocultar tarifa",
      disclaimer: "Registrado al calcular este pago; no cambia si editas tarifas después.",
      scheme: "Tarifa:",
      fixedSalary: "Sueldo base:",
      routesTitle: "Pago por tipo de ruta:",
      ratePerKm: "Tarifa por kilómetro:",
      percentageRate: "% del flete:",
      fixedPerTrip: "Tarifa fija por viaje:",
      helperDailyRate: "Tarifa diaria ayudante:",
      compositeLabel: "Sueldo + pago por viajes",
    },
    items: {
      title: "Desglose",
      subtitle: "Compensación, reembolsos y descuentos aplicados.",
      expandLabel: "Ver desglose",
      collapseLabel: "Ocultar desglose",
      earningsTitle: "1. Ingresos del período (+)",
      earningsSubtitle:
        "Compensación (sueldo, viajes, prestaciones, bonos) y reembolsos por separado.",
      deductionsTitle: "2. Descuentos (−)",
      deductionsSubtitle: "Anticipos y otras deducciones que se restan del total.",
      subtotalEarnings: "Subtotal ingresos:",
      subtotalAdvances: "Anticipos:",
      subtotalOtherDeductions: "Otros descuentos:",
      subtotalDeductions: "Subtotal descuentos:",
      emptyEarnings: "No hay ingresos desglosados en este pago.",
      emptyDeductions: "No hay descuentos en este pago.",
      earningsTableAriaLabel: "Desglose de ingresos",
      deductionsTableAriaLabel: "Desglose de descuentos",
      headerConcept: "Concepto",
      headerCategory: "Categoría",
      headerTripReference: "Viaje / Referencia",
      headerReference: "Referencia",
      headerQuantity: "Cantidad",
      headerUnitRate: "Tarifa unit.",
      headerAmount: "Importe",
      headerDeductedAmount: "Monto descontado",
      countConceptSingular: "concepto",
      countConceptPlural: "conceptos",
      countDeductionSingular: "descuento",
      countDeductionPlural: "descuentos",
      viewTripFallback: "Ver viaje",
      linkedAdvanceFallback: "Anticipo vinculado",
      guaranteedBaseSalary: "Sueldo base garantizado",
      tripCommissionTitle: "Pago por viaje",
      /** ADR-0086 D1: viaje pagado al mínimo de su regla. */
      minimumGuaranteedLegend: (calculated: string) =>
        `Mínimo garantizado (cálculo: ${calculated})`,
      minimumGuaranteedLegendNoCalc: "Mínimo garantizado",
      reimbursementPrefix: "Reembolso",
      advanceDeductionTitle: "Descuento de anticipo",
      receiptPrefix: "Comprobante",
      templateDeductionCategory: "Deducción de tarifa",
      templateDeductionSubtitle: "De la tarifa del operador",
      fixedAllowanceCategory: "Prestación fija",
    },
    rejection: {
      title: "Pago rechazado por gerencia",
      reasonLabel: "Motivo:",
      reasonFallback: "Sin motivo especificado.",
      reopenDraftBtn: "Armar pago nuevo con este periodo",
    },
    notes: {
      title: "Observaciones y notas de patio",
      noNotes: "Sin observaciones registradas.",
    },
    motive: {
      title: "Motivo",
      finiquito: "Finiquito",
      adjustment: "Ajuste",
      reimbursement: "Reembolso",
    },
    receipt: {
      documentTitle: "Pago a operador — Período",
      documentSubtitle: "Comprobante operativo de pago a operador del período",
      folioLabel: "FOLIO:",
      statusLabel: "Estado:",
      issueDateLabel: "Emisión:",
      driverLabel: "Operador / Conductor:",
      settledPeriodLabel: "Período pagado:",
      paymentMethodLabel: "Método de pago:",
      bankRefLabel: "Ref. de pago:",
      earningsTitle: "1. Ingresos del Período (Sueldo, Viajes y Reembolsos) (+)",
      earningsTable: {
        concept: "Concepto / Detalle",
        type: "Tipo",
        trip: "Viaje",
        quantity: "Cant.",
        rate: "Tarifa",
        amount: "Importe",
        empty: "Sin ingresos ni viajes registrados en este período",
        subtotal: "Subtotal Ingresos (+):",
      },
      /** ADR-0085 E11 — viajes cerrados en este pago sin comisión. */
      zeroTripsTitle: "Viajes incluidos sin comisión",
      zeroTripsHint: "Estos viajes quedan cerrados en este pago con $0 y no se pagarán en otro.",
      zeroTripsTable: {
        trip: "Viaje",
        reason: "Motivo",
      },
      zeroTripsReasons: {
        scheme: "La tarifa no paga comisión en este viaje",
        zero_km: "Pago por km sin distancia registrada",
        zero_freight: "Sin flete capturado (regla por porcentaje)",
        no_rule: "La tarifa no tiene regla para este tipo de ruta",
      },
      zeroTripsReasonFallback: "Sin comisión",
      deductionsTitle: "2. Descuentos (−)",
      deductionsTable: {
        concept: "Concepto",
        type: "Tipo",
        reference: "Folio / Referencia",
        amount: "Monto Descontado",
        empty: "Sin deducciones ni anticipos aplicados",
        subtotal: "Total Descuentos (−):",
      },
      balance: {
        totalEarningsLabel: "(+) Total Ingresos",
        totalDeductionsLabel: "(−) Total Descuentos",
        netToPayLabel: "(=) NETO A PAGAR AL OPERADOR",
      },
      notesTitle: "Observaciones del pago:",
      signatures: {
        driverTitle: "Firma de Conformidad del Operador",
        driverDisclaimer:
          "Recibí a mi entera satisfacción la cantidad neta indicada por concepto de mis servicios y viajes del período.",
        approverTitle: "Revisado y Autorizado / Empresa",
        disburserTitle: "Pago registrado / Empresa",
        approverDefaultName: "Tesorería / Operaciones",
        approverDisclaimerDisbursed: "Pago revisado y registrado por administración.",
        approverDisclaimerPending: "Pago autorizado, pendiente de registrar.",
        pendingPaymentBanner: "PENDIENTE DE PAGO",
        finalReceiptBanner: "Recibo de pago",
        disbursedOnPrefix: "Pagado el",
      },
      /** D28: borrador, en autorización, rechazada y cancelada no se firman. */
      reviewWatermark: "NO VÁLIDO PARA FIRMA",
      reviewSignaturesNotice:
        "Documento de revisión. No firmar: puede cambiar antes de autorizarse.",
      lastModified: (dateTime: string) => `Última modificación: ${dateTime}`,
    },
  },
  createPage: {
    header: {
      title: "Armar pago",
      subtitle:
        "Calcula lo ganado por viajes y descuenta anticipos. Es caja operativa a dispersar, no un recibo de nómina.",
      /** Con la corrida encendida (addendum ADR-0085 F9, PRD D8). */
      outOfCycleTitle: "Pago fuera de ciclo",
      outOfCycleSubtitle:
        "Para finiquito, ajuste o reembolso. Los atrasos ya entran al corte.",
    },
    /** Operate-Pag-FueraDeCiclo — TB4-P3-3: `motive` en create; notes intacto. */
    outOfCycleMotive: {
      label: "Motivo",
      groupAria: "Motivo del pago fuera de ciclo",
      finiquito: "Finiquito",
      adjustment: "Ajuste",
      reimbursement: "Reembolso",
    },
    /** H-DOM-1 · Operate-Pag-FueraDeCiclo: una semana del ritmo, no rango libre. */
    outOfCyclePeriod: {
      label: "Semana",
      labelBiweekly: "Quincena",
      labelMonthly: "Mes",
      placeholder: "Elige el periodo del ritmo",
      lastSuffix: "(su última semana)",
      lastSuffixBiweekly: "(su última quincena)",
      lastSuffixMonthly: "(su último mes)",
      hint:
        "Se elige una semana de su ritmo, no un rango libre: así el sueldo y los fijos se calculan una sola vez por semana.",
      hintBiweekly:
        "Se elige una quincena de su ritmo, no un rango libre: así el sueldo y los fijos se calculan una sola vez por quincena.",
      hintMonthly:
        "Se elige un mes de su ritmo, no un rango libre: así el sueldo y los fijos se calculan una sola vez por mes.",
      needsSalary:
        "Este operador no tiene frecuencia de pago en Empleados. Configúrala para elegir una semana de su ritmo.",
      needsSalaryLink: "Abrir Empleados",
      needsEmployee: "Selecciona un operador para ver las semanas de su ritmo.",
    },
    /** 422 SETTLEMENT_PERIOD_NOT_ALIGNED (F0/F9). */
    periodNotAligned: {
      title: "El pago debe cubrir un período completo",
      description: (period: string) =>
        `Su frecuencia de pago cambió o el rango no coincide con un período. El período que corresponde es ${period}.`,
      action: "Usar ese período",
    },
    sections: {
      filtersTitle: "1. Operador y período",
      /** A1-7: con la corrida, el subtítulo ya dice lo del período completo. */
      filtersDescriptionOutOfCycle: "Selecciona el operador y el período a pagar.",
      filtersDescription:
        "Selecciona el operador y el período. Con sueldo semanal, quincenal o mensual, el pago cubre un período completo de su frecuencia de pago (ficha en Empleados).",
      /** Bajo el stepper cuando hay operador: dónde editar sueldo + frecuencia. */
      periodFrequencyHint:
        "Sueldo y frecuencia de pago se editan en Empleados; esa frecuencia alimenta el período sugerido del corte.",
      agreementActiveLabel: "Tarifa de pago aplicada",
      templateAppliedValue: (name: string, version?: number) =>
        version != null ? `${name} versión ${version}` : name,
      agreementProfileSalaryHint:
        "El sueldo base se toma de la ficha del empleado al armar el pago; asigna una tarifa si aún no tiene una.",
      agreementProfileSalaryHintLink: "Editar sueldo y frecuencia en Empleados",
      tripsTitle: "2. Viajes del período",
      tripsDescription:
        "Viajes finalizados con pago calculado según la tarifa del operador.",
      tripsShowCalcDetail: "Ver detalle de cálculo",
      tripsHideCalcDetail: "Ocultar detalle de cálculo",
      advancesTitle: "3. Anticipos por descontar",
      advancesDescription: "Elige qué anticipos descontar de este pago y ajusta montos si hace falta.",
      notesTitle: "4. Observaciones",
      notesPlaceholder: "Instrucciones para tesorería, cuentas o condiciones especiales...",
    },
    summary: {
      cardTitle: "Resumen a pagar",
      cardSubtitle: "Cálculo en vivo",
      /** F3: compensación agregada (sin mezclar reembolsos). */
      compensationLabel: "Compensación",
      compensationSubtext: "Sueldo, viajes, prestaciones y bonos",
      /** @deprecated Prefer compensationLabel — se mantiene por tests legacy. */
      earnedLabel: "Compensación",
      advancesLabel: "Anticipos",
      netTotalLabel: "A pagar",
      netTotalSubtext: "Lo que recibirá el operador",
      earnedBreakdownTitle: "Detalle de la compensación",
      fixedSalaryLabel: "Sueldo base",
      fixedSalaryLabelWithPeriod: (periodLabel: string) =>
        `Sueldo base (${periodLabel.toLowerCase()})`,
      fixedAllowancesLabel: "Prestaciones fijas",
      fixedAllowancesLabelWithPeriod: (periodLabel: string) =>
        `Prestaciones fijas (${periodLabel.toLowerCase()})`,
      deductionsLabel: "Deducciones de tarifa",
      commissionsLabel: "Pago por viajes",
      reimbursementsLabel: "Reembolsos",
      reimbursementsHint:
        "Si el gasto fue de su bolsa, aquí se lo regresas. Suma al total a dispersar.",
      totalGrossLabel: "Total",
      totalGrossSubtext: "Compensación + reembolsos",
      perceptionAriaLabel: "Desglose de compensación, reembolsos y total",
      submitApprovalBtn: "Enviar a autorización",
      pedirVoboBtn: "Enviar a autorización",
      submitApprovalSegregationHint:
        "Otro usuario con permiso debe autorizarlo en En autorización (también puedes verlo en Aprobaciones).",
      submitApprovalSegregationHintSingle:
        "Como eres el único autorizador activo, podrás autorizar este pago tú mismo; quedará marcado como autoaprobado.",
      bypassDraftHint: (thresholdLabel: string) =>
        `El neto es menor a ${thresholdLabel} (monto mínimo para pedir autorización) y no hay correcciones manuales: se guarda en borrador. Debe registrar el pago otra persona; pídeselo a un contador o administrador.`,
      bypassDraftHintSingle: (thresholdLabel: string) =>
        `El neto es menor a ${thresholdLabel} (monto mínimo para pedir autorización) y no hay correcciones manuales: se guarda en borrador. Como eres el único usuario que puede registrar pagos, podrás hacerlo tú mismo; quedará marcado en el historial.`,
      bypassDraftHintNoAmount:
        "La regla no pide autorización por monto y no hay correcciones manuales: se guarda en borrador. Debe registrar el pago otra persona; pídeselo a un contador o administrador.",
      bypassDraftHintNoAmountSingle:
        "La regla no pide autorización por monto y no hay correcciones manuales: se guarda en borrador. Como eres el único usuario que puede registrar pagos, podrás hacerlo tú mismo; quedará marcado en el historial.",
      commercialFreightHint:
        "El % del flete usa el monto comercial al completar el viaje, no el monto de la factura timbrada.",
      reservedAdvanceHint: "Reservado en un pago pendiente; se aplica al registrar el pago.",
      reservedElsewhereHint: (folio: string) =>
        `Reservado en ${folio}. Se libera cuando ese pago se pague o se cancele.`,
      saveDraftBtn: "Guardar borrador",
      cancelBtn: "Cancelar",
      noItemsToSettle: "No hay viajes ni sueldo base para pagar en este período.",
      actionsBlockedUntilReady:
        "Configura una tarifa válida para guardar o enviar. Para pagar solo reembolsos, arma un pago de reembolsos.",
      /** F1 tres bolsillos: franja corta bajo el neto (sin cambiar tabs/pasos). */
      channelsTeachingAriaLabel: "Tres bolsillos del pago a operadores",
      /** A1-7: la franja se pliega detrás de esta pregunta. */
      channelsTeachingToggle: "¿Qué se descuenta aquí?",
      channelsTeachingIntro: "Tres bolsillos — no registres el mismo dinero dos veces:",
      channelsTeachingExpense:
        "Gasto del viaje en Costos → reembolso aquí (+); no lo registres otra vez como anticipo",
      channelsTeachingAdvance: "Anticipo → descuento (−)",
      channelsTeachingFixed: "Pago fijo de tarifa → bruto (+ 1× por período)",
      periodMismatchAlertTitle: "El rango excede un período de pago",
      periodMismatchAlertDescription: (periodLabel: string, amount: string) =>
        `El sueldo base y las prestaciones fijas cubren 1 período ${periodLabel.toLowerCase()} (${amount}). Si necesitas pagar varias ${periodLabel === "Semanal" ? "semanas" : periodLabel === "Quincenal" ? "quincenas" : "meses"}, arma un pago por ${periodLabel === "Semanal" ? "semana" : periodLabel === "Quincenal" ? "quincena" : "mes"}.`,
    },
    advances: {
      selectAll: "Descontar todo",
      clearAll: "Quitar descuentos",
      amountAriaLabel: "Monto a descontar del anticipo",
      emptyAdvances: "El operador no tiene anticipos pendientes de descontar.",
      applyCol: "Aplicar",
      folioCol: "Folio",
      conceptCol: "Concepto / Tipo",
      balanceCol: "Saldo pendiente",
      deductCol: "Monto a descontar",
      deliveredPrefix: "Entregado:",
    },
    trips: {
      coveredBySalary: "Sin pago por viaje",
      emptyTrips: "No hay viajes completados pendientes de pago para este operador en las fechas seleccionadas.",
      supportParticipationBadge: "Apoyo",
      corridorBadgePrefix: "Ruta fija",
      corridorBadgeLabel: "Ruta fija",
      multipleOperatorsBadge: "Varios operadores",
      multipleOperatorsBadgeTitle:
        "Participaron varios operadores. Cada uno recibe el 100 % de la comisión según su regla.",
      falseTripBadge: "Viaje en falso",
      revenueSplitBadge: "Prorrateo",
      revenueSplitBadgeTitle: "Flete prorrateado",
      distanceOdometerSuffix: "por odómetro",
      distanceUnavailableLabel: "Sin km usable",
      distanceGapHint:
        "Este viaje no tiene tramos con llegada ni odómetro; se paga el mínimo garantizado de la regla, o $0 si no tiene.",
      freightGapHint:
        "Este viaje no tiene flete capturado; se paga el mínimo garantizado de la regla, o $0 si no tiene.",
      /** ADR-0086 D1: el cálculo quedó bajo el mínimo de la regla. */
      minimumGuaranteedBadge: "Mínimo garantizado",
      minimumGuaranteedBadgeTitle: (calculated: string, minimum: string) =>
        `El cálculo dio ${calculated}; se paga el mínimo garantizado de ${minimum}.`,
      tripCol: "Viaje",
      routeCol: "Ruta / Tipo",
      payCol: "A pagar",
      reimbursementsCol: "Reembolsos",
      ruleCol: "Regla de pago",
      opsDetailCol: "Detalle",
    },
    /** ADR-0085 E11.2 — sin km usable o flete en $0: una sola confirmación al enviar. */
    missingDataGate: {
      alertTitle: "Viajes con datos faltantes",
      alertDescription: (count: number) =>
        `Hay ${count} viaje(s) sin km usable o con flete en $0. Se pagará el mínimo garantizado de su regla (o $0 si no tiene). Si el viaje fue más largo o tiene flete, corrige el odómetro o la tarifa en el viaje antes de enviar.`,
      ackLabel: (count: number) =>
        `Confirmo enviar ${count} viaje(s) con datos faltantes`,
      submitBlockedHint: "No se puede enviar: confirma los viajes con datos faltantes",
      serverAckRequired:
        "El pago se recalculó y hay viajes con datos faltantes. Revísalos y confirma para enviar.",
      tripsListAriaLabel: "Viajes con datos faltantes",
      missingKm: "sin km",
      missingFreight: "sin flete",
      moreTrips: (count: number) => `y ${count} más`,
    },
    /** F3 claridad piloto: ack local del subtotal de reembolsos antes de VoBo (sin campo API). */
    reimbursementsAckGate: {
      alertTitle: "Este pago incluye reembolsos",
      alertDescription: (amount: string) =>
        `Hay ${amount} de reembolsos (gastos que el operador cubrió de su bolsa). Se suman al total a dispersar; no son solo tarifa o comisión.`,
      ackLabel: (amount: string) =>
        `Confirmo el subtotal de reembolsos (${amount}) en este pago`,
      submitBlockedHint:
        "No se puede enviar: confirma el subtotal de reembolsos",
    },
    /** ADR-0085 E11 — por qué un viaje entra en $0. */
    zeroReason: {
      scheme: "$0 por tarifa",
      zero_km: "Sin km",
      zero_freight: "Sin flete",
      no_rule: "Sin regla de pago",
      schemeTitle: "La regla de la tarifa da $0 en este viaje. Entra a este pago sin comisión.",
      zeroKmTitle: "El viaje no tiene tramos con llegada ni odómetro y la regla es por km.",
      zeroFreightTitle: "El viaje no tiene flete capturado y la regla es por porcentaje.",
      noRuleTitle:
        "La tarifa no tiene regla para este tipo de ruta. Si lo incluyes, entra en $0 y no se vuelve a pagar.",
    },
    /** ADR-0085 E11 — viajes sin regla de pago: se confirman antes de guardar o enviar. */
    noRuleGate: {
      dialogTitle: "¿Incluir viajes sin regla de pago?",
      dialogDescription: (count: number) =>
        count === 1
          ? "La tarifa del operador no tiene regla para 1 viaje. Si lo incluyes, entra a este pago en $0 y ya no aparecerá en Por pagar."
          : `La tarifa del operador no tiene regla para ${count} viajes. Si los incluyes, entran a este pago en $0 y ya no aparecerán en Por pagar.`,
      fixHint:
        "Si deben pagarse, regresa y agrega la regla en Tarifas. Después de guardar, solo se corrige cancelando el pago.",
      confirmAction: "Incluir en $0",
      cancelAction: "Regresar",
    },
    /** ADR-0085 E11 — sueldo, prestaciones y deducciones van una vez por período. */
    periodicBlock: {
      containedTitle: "El sueldo de este período ya está en otro pago",
      containedDescription: (folio: string, status: string, period: string) =>
        `${folio} (${status}, ${period}) ya trae el sueldo base, las prestaciones fijas y las deducciones de la tarifa, así que aquí no se vuelven a sumar. Este pago lleva solo viajes, reembolsos y anticipos.`,
      partialTitle: "El período se cruza con otro pago",
      partialDescription: (folio: string, status: string, period: string) =>
        `${folio} (${status}) ya cubre ${period}. El sueldo se paga por período completo y no se divide por días: mueve el inicio de este pago al día siguiente para no pagarlo dos veces.`,
      partialDescriptionNoSuggestion: (folio: string, status: string, period: string) =>
        `${folio} (${status}) ya cubre ${period}. Ajusta las fechas para que este pago no incluya esos días.`,
      startOnAction: (date: string) => `Mover inicio al ${date}`,
      viewSettlementAction: (folio: string) => `Ver ${folio}`,
      submitBlockedHint: "Para guardar, mueve la fecha de inicio.",
      submitBlockedHintNoSuggestion: "Para guardar, ajusta las fechas.",
    },
    conflicts: {
      tripInActiveSettlementTitle: "Algunos viajes ya están en otro pago",
      tripInActiveSettlementLinePrefix: (tripCode: string) => `${tripCode} está en `,
      tripInActiveSettlementLineStatus: (status: string) => ` (${status})`,
      tripInActiveSettlementHint:
        "Se recalculó el pago sin esos viajes. Revisa el total y vuelve a guardar.",
    },
    dialog: {
      title: "¿Confirmar y enviar?",
      voboTitle: "¿Enviar a autorización?",
      description: "Revisa el monto a pagar antes de enviar a autorización.",
      voboDescription:
        "Se reserva el saldo de anticipos y el pago pasa a En autorización. Quien lo envía no puede autorizarlo.",
      driverLabel: "Operador",
      periodLabel: "Período",
      netLabel: "A pagar",
      confirmAction: "Confirmar y enviar",
      cancelAction: "Regresar a editar",
    },
    empty: {
      selectOperatorTitle: "Selecciona un operador",
      selectOperatorDescription: "Elige operador y fechas para calcular el pago automáticamente.",
      calculatingTitle: "Calculando el pago…",
      calculatingDescription: "Consultando viajes concluidos y anticipos abiertos.",
      previewErrorTitle: "No se pudo calcular el pago",
      noAgreementTitle: "Sin tarifa asignada",
      noAgreementDescription:
        "No hay una tarifa asignada para este operador en el período seleccionado. Asigna una tarifa antes de armar el pago.",
      missingSchemeTitle: "Sin tarifa asignada",
      missingSchemeDescription:
        "Este operador no tiene una tarifa vigente para el período. Crea o asígnale una en Tarifas para poder calcular sueldo, pago por viajes y prestaciones.",
      /** api#60 — 422 `COMPENSATION_PERIOD_MISMATCH` (ritmo ≠ salary_type). */
      periodMismatchTitle: "Ritmo de pago no coincide",
      periodMismatchDescription:
        "La tarifa asignada tiene prestaciones o deducciones con un periodo distinto al ritmo de pago del operador. Usa una tarifa del mismo ritmo o corrige el sueldo del operador en su ficha.",
      /** api#59 V5 — 422 `MISSING_COMPENSATION_SCHEME` con `details.reason`. */
      deactivatedSchemeTitle: "Tarifa desactivada",
      deactivatedSchemeDescription: (template: string) =>
        `${template} fue desactivada y no se usa para calcular pagos. Reasigna al operador o corrige sus fechas en Tarifas.`,
      deactivatedSchemeUnnamed: "La tarifa asignada",
      draftSchemeTitle: "Tarifa en borrador",
      draftSchemeDescription: (template: string) =>
        `${template} está en borrador y no se usa para calcular pagos. Actívala o reasigna al operador en Tarifas de pago.`,
      draftSchemeUnnamed: "La tarifa asignada",
      schemeWithVersion: (name: string, version: number) => `${name} versión ${version}`,
      incompleteAgreementTitle: "Tarifa incompleta",
      incompleteAgreementDescription:
        "Hay una tarifa asignada, pero no genera montos pagables en este período. Completa reglas o prestaciones en Tarifas. Si la tarifa usa sueldo base, configúralo en la ficha del empleado.",
      configureAgreementAction: "Ir a Tarifas",
      configureCompensationAction: "Ir a Tarifas",
      configureIncompleteCompensationAction: "Completar tarifa",
      configureEmployeeSalaryAction: "Configurar sueldo en empleado",
    },
    toasts: {
      missingRequiredParams: "Completa los datos del operador y rango de fechas",
      submitSuccess: "Pago enviado para autorización",
      draftSuccess: "Pago guardado como borrador",
      submitDegradedToDraft: "Pago guardado como borrador",
      submitDegradedToDraftHint:
        "El neto quedó debajo del monto mínimo para pedir autorización, así que no la requiere: quedó listo para que otro usuario registre el pago.",
      createError: "Error al generar el pago",
      agreementRequired: "Asigna una tarifa para armar el pago",
    },
  },
  /** ADR-0085 E11-F3 — reembolsos de gastos que pagó el operador (handoff PRD 04 §B). */
  reimbursements: {
    kindLabel: "Pago de reembolsos",
    createAction: "Armar pago de reembolsos",
    tripLineSettledIn: (tripCode: string, folio: string) =>
      `Viaje ${tripCode} · comisión en ${folio}`,
    tripLineNotSettled: (tripCode: string) =>
      `Viaje ${tripCode} · sin comisión en pagos de este operador`,
    manualPayeeLine: "Asignado a este operador por cambio de conductor",
    table: {
      trip: "Viaje",
      concept: "Concepto",
      reason: "Motivo",
      approvedAt: "Aprobado el",
      amount: "Monto",
      total: "Total",
      driverReassigned: "Cambio de conductor",
    },
    /** E11 punto 10: el texto de `approved` es literal del ADR más la frase que aprobó el CEO. */
    lateAlert: {
      title: "Hay reembolsos nuevos para este operador",
      approvedBody: (amount: string) =>
        `Después de autorizar este pago se aprobaron gastos pagados por el operador por ${amount}. No forman parte de este pago. Puedes registrarlo tal como está y pagar los reembolsos en un pago aparte. Si no armas un pago aparte, se sumarán al siguiente pago del operador.`,
      draftBody: (amount: string) =>
        `Después de armar este pago se aprobaron gastos pagados por el operador por ${amount}. No forman parte de este pago y no se agregan a él. Puedes pagarlos en un pago aparte o dejarlos para el siguiente pago del operador.`,
      viewExpenses: "Ver gastos",
    },
    lateSheet: {
      title: "Reembolsos nuevos",
      description: "Gastos pagados por el operador que se aprobaron después de este pago.",
      empty: "Estos gastos ya se incluyeron en otro pago.",
    },
    cancelled: {
      title: "Pago cancelado",
      body: "Sus viajes, sueldo y reembolsos quedaron libres para armar un pago nuevo.",
      rebuildAction: "Armar pago nuevo con este período",
    },
    detail: {
      subtitle: (date: string) => `Pago de reembolsos · creado el ${date}`,
      grossSubtext: "Reembolsos y partidas manuales",
    },
    lateSection: {
      title: (count: number) => `Reembolsos de viajes ya incluidos en otro pago (${count})`,
      description: "Gastos aprobados después de que su viaje entró en otro pago. Se pagan en este.",
    },
    payeeSection: {
      title: (count: number) => `Requiere definir a quién se reembolsa (${count})`,
      description: (operator: string) =>
        `Al viaje le cambiaron de conductor. Marca solo los gastos que pagó ${operator}; los que no marques quedan pendientes para el conductor que corresponda.`,
      checkboxLabel: (operator: string, amount: string, tripCode: string) =>
        `Reembolsar a ${operator} el gasto de ${amount} del viaje ${tripCode}`,
      footer: "Lo que marques queda registrado con tu nombre y la fecha.",
      operatorFallback: "este operador",
    },
    createPage: {
      title: "Pago de reembolsos",
      subtitle: "Paga al operador los gastos de viaje que cubrió con su dinero. No lleva viajes ni sueldo.",
      operatorLabel: "Operador",
      readyTitle: (count: number) => `1. Reembolsos a pagar (${count})`,
      readyDescription:
        "Gastos aprobados que pagó el operador. Entran completos; si alguno está mal, corrígelo en Costos del viaje.",
      readyEmpty: "Sin reembolsos listos. Revisa los gastos por definir abajo.",
      payeePrefix: "2.",
      advancesTitle: (count: number) => `3. Anticipos por descontar (${count})`,
      notesTitle: "4. Observaciones",
      backToFolio: (folio: string) => `Volver a ${folio}`,
      backToFolioFallback: "Volver al pago",
      backToPending: "Volver a por pagar",
      noEmployeeTitle: "Elige al operador desde Por pagar",
      noEmployeeAction: "Ir a Por pagar",
      loadingTitle: "Buscando reembolsos pendientes…",
      emptyTitle: "Este operador no tiene reembolsos pendientes",
      emptyDescription: "Aparecen aquí cuando se aprueba en Costos un gasto que pagó el operador.",
      emptyAction: "Volver",
      requiresExpensesError:
        "Marca al menos un gasto. Un pago de reembolsos necesita al menos un reembolso.",
      dialogKindLabel: "Tipo",
    },
    errors: {
      requiresExpensesTitle: "No hay reembolsos para pagar",
      requiresExpensesBody: "Otro usuario pudo haberlos incluido en otro pago. Se actualizó la lista.",
      payeeNotDriverTitle: (tripCode: string) => `Este operador no manejó el viaje ${tripCode}`,
      payeeNotDriverTitleFallback: "Este operador no manejó el viaje",
      payeeNotDriverBody:
        "Solo se puede reembolsar a un conductor que haya tenido asignado ese viaje. Se quitó la marca de ese gasto.",
      payeeNotDriverRow: "Este operador no tuvo asignado el viaje.",
      notEligibleTitle: "Un gasto ya no se puede reembolsar aquí",
      notEligibleBody: (tripCode: string) =>
        `El gasto del viaje ${tripCode} cambió o ya está en otro pago. Se actualizó la lista.`,
      notEligibleBodyFallback: "Un gasto cambió o ya está en otro pago. Se actualizó la lista.",
      notEligibleRow: "Este gasto ya no se puede reembolsar aquí.",
      inActiveSettlementTitle: "Algunos reembolsos ya están en otro pago",
      inActiveSettlementLinePrefix: (tripCode: string, amount: string | null) =>
        amount ? `Viaje ${tripCode} · ${amount} está en ` : `Viaje ${tripCode} está en `,
      inActiveSettlementLineStatus: (status: string) => ` (${status})`,
      inActiveSettlementFallback: "Otro pago tomó estos reembolsos mientras armabas este.",
      inActiveSettlementHint: "Se recalculó el pago sin ellos. Revisa el total y vuelve a guardar.",
      alreadyPaidTitle: "No se pudo registrar el pago",
      alreadyPaidBody: (folio: string) =>
        `Un reembolso de este pago ya se pagó en ${folio}. Para no pagarlo dos veces, cancela este pago y ármalo de nuevo sin ese gasto.`,
      alreadyPaidBodyNoFolio:
        "Un reembolso de este pago ya se pagó en otro pago. Para no pagarlo dos veces, cancela este pago y ármalo de nuevo sin ese gasto.",
    },
    backlog: {
      rowType: "Solo reembolsos",
      periodNotApplicable: "No aplica",
      periodTooltip: "Un pago de reembolsos no lleva período.",
      payeeRequiredBadge: (count: number) => `Requiere definir a quién se reembolsa · ${count}`,
      payeeRequiredTooltip:
        "Al viaje le cambiaron de conductor. Al armar el pago, marca los gastos que pagó este operador.",
    },
    receipt: {
      documentTitle: "Pago de reembolsos a operador",
      documentSubtitle: "Comprobante operativo de reembolso de gastos de viaje",
      dateLabel: "Fecha:",
      earningsTitle: "1. Reembolsos de gastos de viaje (+)",
      driverDisclaimer:
        "Recibí a mi entera satisfacción la cantidad neta indicada por concepto de reembolso de gastos de viaje que pagué.",
    },
  },
  agreementsDialog: {
    title: "Configurar tarifa de operador",
    description: "Define el sueldo base recurrente y las comisiones por clase de ruta para este operador.",
    employeeLabel: "Operador / Conductor *",
    employeePlaceholder: "Seleccionar operador",
    fixedSalarySectionTitle: "Sueldo base recurrente",
    fixedSalarySectionDescription: "Ingreso fijo periódico garantizado al chofer independientemente de los viajes.",
    fixedSalarySuggestedNotice: "Monto y frecuencia sugeridos según la ficha laboral del operador.",
    fixedSalaryAmountLabel: "Monto de sueldo base ($)",
    fixedSalaryPeriodLabel: "Frecuencia de pago",
    fixedSalaryGuaranteedLabel: "Sueldo 100% garantizado (se paga íntegro aunque no haya viajes en el período)",
    routesSectionTitle: "Comisiones por clase de ruta",
    routesSectionDescription:
      "Cada clase de ruta puede tener su propia regla de pago. Debe coincidir con la clase elegida al despachar el viaje (Foráneo, Local o Transfer / Patio).",
    addRuleButton: "Agregar condición de ruta",
    routeTypeLabel: "Clase de ruta",
    calculationTypeLabel: "Tipo de comisión",
    calculationTypePlaceholder: "Seleccionar tipo de comisión",
    ratePerKmLabel: "Tarifa por kilómetro ($/km)",
    percentageRateLabel: "% del flete",
    baseRateLabel: "Tarifa fija por viaje ($)",
    helperDailyRateLabel: "Tarifa diaria / ayudante ($/día)",
    minimumGuaranteedLabel: "Garantía mínima por viaje ($)",
    localCoveredNote:
      "Esta clase de ruta queda cubierta íntegramente por el sueldo base recurrente (sin comisión adicional).",
    effectiveFromLabel: "Desde *",
    effectiveToLabel: "Hasta (opcional)",
    notesLabel: "Observaciones adicionales",
    notesPlaceholder: "Detalles sobre viáticos, bono de rendimiento o condiciones especiales...",
    saving: "Guardando tarifa...",
    save: "Guardar tarifa de operador",
    toastSuccess: "Tarifa de operador guardada exitosamente",
    toastErrorTitle: "Error al registrar tarifa",
  },
  advancesDialog: {
    title: "Registrar anticipo a operador",
    description:
      "Efectivo adelantado al operador: se reserva al autorizar o entregar y se descuenta en el pago. No registres el mismo desembolso otra vez como gasto del viaje en Costos.",
    employeeLabel: "Operador / Empleado *",
    employeePlaceholder: "Seleccionar operador",
    amountLabel: "Monto ($) *",
    categoryLabel: "Categoría *",
    categoryPlaceholder: "Categoría",
    paymentMethodLabel: "Método de entrega *",
    paymentMethodPlaceholder: "Método",
    tripLabel: "Viaje (opcional)",
    tripNone: "Sin viaje (cuenta del operador)",
    tripNoDriver:
      "Este empleado no tiene rol de operador; no se puede etiquetar un viaje.",
    bankReferenceLabel: "Referencia bancaria / Folio",
    bankReferencePlaceholder: "Ej. SPEI 889922",
    notesLabel: "Notas / Justificación",
    notesPlaceholder: "Detalles del viaje o motivo de la entrega...",
    saving: "Guardando...",
    save: "Registrar anticipo",
    toastSuccess: "Anticipo registrado exitosamente",
    toastErrorTitle: "Error al registrar anticipo",
  },
  /** ADR-0099 F6b (handoff 07 D15–D20): corregir, editar, nota y cancelar anticipos. */
  advanceFlow: {
    menu: {
      edit: "Editar anticipo…",
      correctAndResubmit: "Corregir y reenviar",
      resubmitUnchanged: "Reenviar sin cambios",
      addNote: "Agregar nota…",
      cancel: "Cancelar anticipo…",
      returnForCorrection: "Devolver para corregir",
      history: "Ver historial",
    },
    editSheet: {
      title: (folio: string) => `Editar anticipo ${folio}`,
      correctTitle: (folio: string) => `Corregir anticipo ${folio}`,
      description: "Los cambios quedan en el historial de autorización.",
      operatorHint: "Para cambiar al operador, cancela este anticipo y crea otro.",
      materialHintSigned: (field: string, name: string, role: string | null, date: string) =>
        `Cambiar ${field} anula la autorización de ${name}${role ? ` (${role})` : ""} del ${date}.`,
      materialHintRestart: (field: string) => `Cambiar ${field} reinicia la autorización.`,
      materialFields: "monto, categoría, método o viaje",
      save: "Guardar cambios",
      saveAndResubmit: "Guardar y reenviar",
      saving: "Guardando…",
      cancel: "Cancelar",
      validationTitle: "Revisa los campos marcados",
      saveErrorTitle: "No se pudo guardar el anticipo",
    },
    staleAlert: {
      title: "Cambió de estado mientras lo editabas",
      body: "Recarga para ver cómo está ahora.",
      lostChanges: "Los cambios sin guardar se perderán.",
      action: "Cerrar y recargar",
    },
    confirmMaterial: {
      title: "¿Guardar y volver a autorización?",
      restart: "La autorización empieza de nuevo con la regla vigente.",
      signatureVoided: (name: string) => `Se anula la firma de ${name} (paso 1).`,
      authorizationLost: (name: string, role: string | null, date: string) =>
        `Pierde la autorización de ${name}${role ? ` (${role})` : ""} del ${date} y vuelve a autorización.`,
      authorizationLostUnknown: "Pierde la autorización vigente y vuelve a autorización.",
      requesterWarning: "Quedarás como solicitante: no podrás autorizar este cambio.",
      confirm: "Guardar y volver a autorización",
      back: "Seguir editando",
    },
    fieldLabels: {
      employeeId: "Operador",
      amount: "Monto",
      category: "Categoría",
      paymentMethod: "Método de pago",
      tripId: "Viaje",
    } as Record<string, string>,
    toasts: {
      updated: "Anticipo actualizado",
      flowRestarted: "Anticipo actualizado; la autorización empezó de nuevo",
      reapprovalRequired: "Anticipo actualizado; requiere nueva autorización",
      resubmitted: "Anticipo reenviado a autorización",
      noteAdded: "Nota agregada",
      noteError: "No se pudo agregar la nota",
      cancelled: "Anticipo cancelado",
      cancelError: "No se pudo cancelar el anticipo",
      returned: "Anticipo devuelto para corregir",
      returnError: "No se pudo devolver el anticipo",
    },
    noteDialog: {
      title: "Agregar nota",
      currentLabel: "Nota actual",
      currentEmpty: "Sin nota.",
      additionalLabel: "Nota adicional",
      additionalPlaceholder: "Ej. El operador devolvió $500 en efectivo.",
      hint: "La nota anterior no se modifica.",
      required: "Escribe la nota adicional",
      tooLong: "La nota completa no puede pasar de 500 caracteres.",
      save: "Agregar nota",
      saving: "Guardando…",
      cancel: "Cancelar",
    },
    cancelDialog: {
      draftTitle: "¿Cancelar este borrador?",
      draftBody: "No se podrá recuperar.",
      title: (folio: string) => `Cancelar anticipo ${folio}`,
      body: "Indica el motivo (mínimo 5 caracteres).",
      authorizedWarning: "Se anula la autorización vigente.",
      reasonLabel: "Motivo",
      reasonTooShort: "El motivo debe tener al menos 5 caracteres",
      reasonTooLong: "El motivo no puede pasar de 500 caracteres",
      confirm: "Cancelar anticipo",
      pending: "Cancelando…",
      back: "Volver",
    },
  },
  /** ADR-0099 F6c + ADR-0085 E10 (handoff 07 D21–D28): corregir, devolver y recibo. */
  settlementFlow: {
    header: {
      correct: "Corregir",
      returnForCorrection: "Devolver para corregir",
      previewReceipt: "Vista previa del recibo",
      printReceipt: "Imprimir recibo",
      history: "Ver historial completo",
      menuHistory: "Ver historial",
      moreActions: "Más",
      moreActionsSr: "Más acciones",
    },
    returnedAlert: {
      correctAndResubmit: "Corregir y reenviar",
      resubmitUnchanged: "Reenviar sin cambios",
    },
    returnedChip: "Devuelto",
    /** D3 preferido: solo en sheets; opcional bajo cluster ≥2xl — no entre CTAs (H1). */
    returnVsRejectHint:
      "Si solo hay un error corregible, devuelve el pago; rechazar lo cierra.",
    sheet: {
      title: (folio: string) => `Corregir pago ${folio}`,
      description: "Los cambios quedan en el historial de autorización.",
      calculatedTitle: "Lo calcula el sistema",
      calculatedHint:
        "Se calculó con la tarifa guardada al crearla. Para cambiar viajes, periodo u operador hay que cancelar este pago y crear otro.",
      operatorLabel: "Operador",
      periodLabel: "Periodo",
      tripsLabel: "Viajes",
      tripsCount: (count: number) => (count === 1 ? "1 viaje" : `${count} viajes`),
      calculatedSubtotalLabel: "Subtotal calculado",
      advancesTitle: "Anticipos aplicados",
      advancesDraftHint: "Elige qué anticipos descontar y ajusta el monto si hace falta.",
      advancesLockedHint:
        "Los anticipos solo se cambian en borrador. Si hay un error, devuélvelo para corregir.",
      advancesDeductedAtCreate:
        "Estos anticipos se descontaron al crear el pago y no se cambian aquí.",
      advancesReserved:
        "Estos anticipos ya están reservados para este pago y no se cambian aquí.",
      advancesLoading: "Cargando anticipos del operador…",
      advancesLoadError: "No se pudieron cargar los anticipos del operador.",
      advancesEmpty: "Sin anticipos aplicados.",
      advanceBalance: (amount: string) => `Saldo disponible: ${amount}`,
      advanceAmountLabel: (folio: string) => `Monto a descontar de ${folio}`,
      notesTitle: "Notas",
      notesPlaceholder: "Instrucciones para tesorería o condiciones especiales…",
      authorizerHint:
        "¿Prefieres que quien lo capturó lo corrija? Usa Devolver para corregir.",
      footerTotals: (a: string, a2: string, b: string, b2: string, c: string, c2: string) =>
        `Ingresos ${a} → ${a2} · Deducciones ${b} → ${b2} · Neto ${c} → ${c2}`,
      perceptionsLabel: "Ingresos",
      deductionsLabel: "Deducciones",
      netLabel: "Neto",
      consequence: {
        draft: "Sigue en borrador.",
        pending_approval:
          "La autorización empieza de nuevo con la regla vigente. Quedarás como solicitante.",
        approved:
          "Pierde la autorización vigente y vuelve a autorización aunque el neto quede debajo del monto mínimo. Quedarás como solicitante.",
      },
      save: "Guardar",
      saveCorrection: "Guardar corrección",
      saveAndResubmit: "Guardar y reenviar",
      saveDraft: "Guardar borrador",
      saving: "Guardando…",
      cancel: "Cancelar",
      validationTitle: "Revisa los campos marcados",
      saveErrorTitle: "No se pudo guardar la corrección",
    },
    manualItems: {
      title: "Partidas manuales",
      description: "Bonos, penalizaciones, retenciones o ajustes capturados a mano.",
      empty: "Sin partidas manuales.",
      add: "Agregar partida",
      remove: "Quitar partida",
      typeLabel: "Tipo",
      typePlaceholder: "Tipo de partida",
      types: {
        bonus: "Bono",
        penalty_deduction: "Penalización",
        tax_deduction: "Retención de impuestos",
        adjustment: "Ajuste",
      },
      directionLabel: "Sentido",
      directionPlaceholder: "Elige el sentido",
      directionAdd: "Suma al pago",
      directionSubtract: "Resta al pago",
      descriptionLabel: "Descripción",
      descriptionPlaceholder: "Ej. Bono por puntualidad",
      amountLabel: "Monto",
      tripLabel: "Viaje (opcional)",
      tripNone: "Sin viaje",
      signAdds: (amount: string) => `+${amount} al pago`,
      signSubtracts: (amount: string) => `−${amount} al pago`,
      rowLabel: (index: number) => `Partida ${index}`,
    },
    confirm: {
      title: "¿Guardar y volver a autorización?",
      itemsTitle: "Partidas manuales",
      added: (label: string) => `Nueva: ${label}`,
      removed: (label: string) => `Se quita: ${label}`,
      changed: (from: string, to: string) => `${from} → ${to}`,
      notesChanged: "Notas: cambian",
      netLine: (from: string, to: string) => `Neto: ${from} → ${to}`,
      requesterWarning: "Quedarás como solicitante: no podrás autorizar este cambio.",
      confirm: "Guardar y volver a autorización",
      back: "Seguir editando",
    },
    staleAlert: {
      title: "Cambió de estado mientras lo editabas",
      body: "Recarga para ver cómo está ahora.",
      lostChanges: "Los cambios sin guardar se perderán.",
      action: "Cerrar y recargar",
    },
    disburse: {
      title: "Registrar pago al operador",
      revisionChangedTitle: "El pago cambió",
      revisionChanged:
        "El pago cambió desde que lo abriste. Revisa el neto antes de registrar el pago.",
      reload: "Recargar",
      successTitle: "Pago registrado correctamente",
      dialogDescriptionPrefix:
        "Captura la referencia bancaria o folio de la transferencia efectuada para registrar el folio",
      /** D4: descripción cuando el default / método es efectivo (Sin CLABE). */
      dialogDescriptionPrefixCash:
        "Captura el folio o recibo del pago en efectivo para registrar el folio",
      errorAlertTitle: "No se pudo registrar el pago",
      operatorLabel: "Operador",
      netAmountLabel: "Monto neto pagado",
      methodLabel: "Método de pago *",
      methodPlaceholder: "Seleccionar método",
      referenceLabel: "Referencia bancaria / Folio SPEI *",
      referencePlaceholder: "Ej. SPEI-998823 o Cheque #452",
      /** D3: referencia sigue obligatoria también en efectivo — solo hint. */
      referenceCashHint:
        "En efectivo también captura un folio, recibo o nota del pago (obligatorio).",
      disbursedAtLabel: "Fecha y hora de transferencia",
      /** D4: label de fecha cuando el método es efectivo. */
      disbursedAtLabelCash: "Fecha y hora de pago",
      /**
       * D2 soft-warn: SPEI sin CLABE sigue permitido (registro, no mueve dinero).
       * Confirm permanece habilitado.
       */
      noClabeSpeiWarning:
        "Este operador no tiene CLABE en expediente. Si confirmas transferencia (SPEI), el historial lo registrará como SPEI aunque no haya cuenta capturada.",
      notesLabel: "Observaciones de tesorería",
      notesPlaceholder:
        "Comprobante, cuenta de destino o notas adicionales...",
      cancel: "Cancelar",
      confirm: "Confirmar pago realizado",
      pending: "Registrando...",
    },
    toasts: {
      updated: "Pago actualizado",
      flowRestarted: "Pago actualizado; la autorización empezó de nuevo",
      reapprovalRequired: "Pago corregido; vuelve a autorización",
      resubmitted: "Pago reenviado a autorización",
      returned: "Pago devuelto para corregir",
      returnError: "No se pudo devolver el pago",
    },
    create: {
      manualItemsHint: "Las correcciones manuales siempre piden autorización.",
      manualItemsLabel: "Partidas manuales",
      manualAdditionsLabel: "Bonos y ajustes a favor",
      manualDeductionsLabel: "Penalizaciones y ajustes en contra",
    },
    /** Tope de descuentos: bruto → tarifa → manuales en contra → anticipos. */
    deductionsCap: {
      advancesExceed: (max: string) =>
        `Los anticipos superan lo que cabe en este pago (máximo ${max}). El resto queda pendiente en el anticipo para el siguiente corte.`,
      manualExceed: "Los descuentos manuales superan lo que ganó el operador en este corte.",
      fitMaxAction: "Descontar el máximo posible",
      maxDeductibleHint: (max: string) => `Máximo a descontar en este pago: ${max}`,
      pendingNextCut: (amount: string) => `Quedan ${amount} pendientes para el siguiente corte.`,
      templateOmitted: (amount: string) => `No aplicado ${amount} por ingreso insuficiente`,
      templateOmittedLine: (label: string, amount: string) =>
        `${label}: no aplicado ${amount} por ingreso insuficiente`,
      uncoveredLabel: "Descuento no cubierto",
      uncoveredHint: "Descuentos que superaron lo ganado; no se cobran en este pago.",
      actionErrorTitle: "Los descuentos superan lo ganado",
    },
  },
  periodStepper: {
    label: "Período de pago",
    weekPrefix: (weekNum: number) => `Sem ${weekNum}`,
    prevAriaLabel: "Período anterior",
    nextAriaLabel: "Período siguiente",
  },
  /**
   * F6 — Wizard Armar corte (Operate-Pagos-Corte.dc.html).
   * Copy ≠ nómina; exceso deducciones bloquea (no neto $0).
   */
  cutWizard: {
    title: "Armar corte",
    subtitle:
      "Calculamos el pago de todos los operadores del ritmo elegido. Revisa solo los que tienen aviso.",
    backLabel: "Volver a pagos",
    stepsAriaLabel: "Pasos para armar el corte",
    steps: [
      { id: "period", title: "Periodo", description: "Ritmo y fechas" },
      { id: "review", title: "Revisar", description: "Avisos y montos" },
      { id: "send", title: "Enviar", description: "Resultado" },
    ],
    statusDraft: "Sin enviar",
    period: {
      rhythmLabel: "Ritmo del corte",
      rhythmHelp:
        "Solo entran operadores con tarifa pagable de este ritmo. Los de otro ritmo quedan fuera.",
      weekly: "Semanal",
      biweekly: "Quincenal",
      monthly: "Mensual",
      includeContractors: "Incluir contratistas",
      /** D-CW-1 — hint bajo el checkbox del Periodo (opt-in = batch del corte). */
      includeContractorsHint:
        "Por defecto no entran al corte. Márcalo solo si también les armamos pago en este ritmo.",
      eligibleCount: (count: number) =>
        count === 1
          ? "1 operador en este periodo"
          : `${count} operadores en este periodo`,
      eligibleHint: (includable: number, blocking: number, excluded: number) =>
        `${includable} listos · ${blocking} con bloqueo · ${excluded} fuera`,
      /** PM-08 + D-CW-4 — glosario Fuera / Bloqueados en el resumen del Periodo. */
      outsideHint:
        "Fuera = ritmo/tarifa distinto; no entran al enviar. Bloqueados entran a Revisar; hay que corregirlos o no se envían.",
      loadingPreview: "Calculando operadores…",
      previewError: "No se pudo calcular el corte. Revisa el periodo e intenta de nuevo.",
      emptyEligible:
        "Nadie entra en este periodo con el ritmo elegido. Cambia fechas o ritmo, o asigna tarifas en Operadores.",
    },
    review: {
      chipsAriaLabel: "Filtro de operadores del corte",
      chipAll: "Todos",
      chipWithWarning: "Con aviso",
      chipReady: "Listos",
      searchPlaceholder: "Buscar operador",
      groupWithWarning: (count: number) => `Con aviso · ${count}`,
      groupReady: (count: number) => `Listos · ${count}`,
      expandReady: (count: number) =>
        count === 1 ? "Ver el 1 restante" : `Ver los ${count} restantes`,
      collapseReady: "Ocultar listos",
      columns: {
        operator: "Operador",
        warning: "Aviso",
        amount: "A pagar",
        action: "",
      },
      outsideOfCut: "Fuera del corte",
      blockedAmount: "Bloqueado",
      noWarning: "—",
      tripsSubtitle: (count: number) =>
        count === 1 ? "1 viaje" : `${count} viajes`,
      actions: {
        assignTariff: "Asignar tarifa",
        viewOperator: "Ver ficha",
        viewPayment: "Ver pago",
        review: "Revisar",
        changeAmount: "Cambiar monto",
        viewTrip: "Ver viaje",
        viewHistory: "Ver en historial",
        splitAdvance: "Repartir",
        definePayee: "Definir a quién",
        confirmZeroKm: "Confirmar",
        view: "Ver",
      },
      inspectorTitle: "Resumen del corte",
      inspectorIncluded: (included: number, total: number) =>
        `${included} de ${total} operadores incluidos`,
      inspectorCompensation: "Compensación",
      inspectorReimbursements: "Reembolsos",
      inspectorAdvances: "Anticipos y descuentos",
      inspectorNet: "A pagar",
      inspectorNetHint: "Suma estimada de filas enviables (sin bloqueadas ni fuera)",
      outsideTitle: (count: number) => `Fuera de este corte · ${count}`,
      outsideEmpty: "Nadie queda fuera con el ritmo y periodo actuales.",
      sendAlertTitle: "Qué pasa al enviar",
      sendAlertBody: (count: number) =>
        count === 1
          ? "Se crea un pago por operador. Según tus reglas de autorización, va a «En autorización». Nada se paga todavía."
          : `Se crea un pago por operador. Según tus reglas de autorización, los ${count} van a «En autorización». Nada se paga todavía.`,
      includableNote:
        "Los avisos marcados como «Incluido» no bloquean el envío. Las filas bloqueadas no entran en el envío.",
      saveDrafts: "Guardar como borradores",
      sendN: (count: number) =>
        count === 1
          ? "Enviar 1 pago a autorización"
          : `Enviar ${count} pagos a autorización`,
      sendDisabledEmpty: "No hay filas enviables: corrige bloqueos o cambia el periodo.",
      sending: "Enviando…",
    },
    send: {
      successTitle: (count: number) =>
        count === 1 ? "1 pago creado" : `${count} pagos creados`,
      didNotEnterTitle: (count: number) =>
        count === 1 ? "No entraron · 1" : `No entraron · ${count}`,
      /** @deprecated usar didNotEnterTitle (C30) */
      omittedTitle: (count: number) =>
        count === 1 ? "No entraron · 1" : `No entraron · ${count}`,
      omittedReason: "Motivo",
      replayNote: "Reenvío idempotente: se devolvió el mismo resultado del corte anterior.",
      goToApproval: "Ir a En autorización",
      goToPayable: "Ir a Pagos",
      emptyCreated: "No se creó ningún pago en este envío.",
      columns: {
        folio: "Folio",
        amount: "Neto",
        status: "Estado",
      },
    },
    toastErrorTitle: "No se pudo armar el corte",
    toastDraftSuccessTitle: "Borradores guardados",
    toastSendSuccessTitle: "Corte enviado",
  },
} as const;

