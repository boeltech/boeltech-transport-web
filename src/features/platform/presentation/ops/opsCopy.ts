/** Copy ES-MX consola ops v1 (PRD §F · AUDIT-D* · LID-D8) — superficie D4. */
export const opsCopy = {
  brand: "Boeltech Ops",
  /** Wordmark M4 — sustituye badge «Ops» + Shield. */
  wordmark: "boeltech/ops",
  monogram: "b/",
  envLabel: "Consola",
  theme: {
    trigger: "Tema de la consola",
    menuLabel: "Elegir tema",
    system: "Sistema",
    light: "Claro",
    dark: "Oscuro",
  },
  cmdk: {
    placeholder: "Buscar cuenta, cobro o acción…",
    trigger: "Buscar…",
    empty: "Sin cuentas que coincidan.",
    emptyHint: "Prueba otro nombre o identificador.",
    groupTenants: "Cuentas",
    shortcutHint: "⌘K",
  },
  a11y: {
    cmdkTitle: "Buscar en Boeltech Ops",
    cmdkDescription: "Escribe para filtrar cuentas y acciones. Escape cierra.",
  },

  nav: {
    hoy: "Hoy",
    empresas: "Cuentas",
    cobranza: "Cobranza",
    catalogo: "Catálogo",
    uso: "Uso",
    auditoria: "Auditoría",
    seguridad: "Seguridad",
    designSystem: "Design System",
    logout: "Cerrar sesión",
    erpLink: "Ir al login de tlamx",
    openMenu: "Abrir menú",
  },
  designSystem: {
    brand: "Boeltech Ops",
    badge: "Design System",
    subtitle:
      "ops-ds 0.2 · polish de legibilidad: tres bordes, estado sólido -soft/-line, forma por significado, roles control y label, inputs elevados, léxico único y OpsHint. Acento acero (≠ #0969DA) · light + dark aislado del ERP.",
    preview: {
      label: "Vista previa",
      light: "Claro",
      dark: "Oscuro",
      hint: "Local al showcase — no cambia el tema de la consola.",
    },
    groups: {
      foundations: "Foundations",
      components: "Components",
      patterns: "Patterns",
    },
    sections: {
      brand: "Marca",
      color: "Color",
      typography: "Tipografía",
      density: "Densidad / Espaciado",
      contrast: "Contraste",
      components: "Components",
      patterns: "Patterns",
    },
  },
  money: {
    currency: "MXN",
  },
  /**
   * Glosario D7 (ops-ds 0.2 · POL-07): definición de cada KPI y término de
   * dominio. Se muestra con `OpsHint`; qué mide y, si aplica, cómo se calcula.
   */
  glossary: {
    hintAria: (term: string) => `Qué es ${term}`,
    mrr: "Estimado de lo que las suscripciones activas facturan cada mes. No incluye cargos únicos ni excedentes.",
    saldoVencido:
      "Cobros SaaS que pasaron su fecha de vencimiento sin pagarse. En Hoy se suma el de las cuentas con cobro pendiente.",
    saldoPorCobrar:
      "Cobros SaaS de la cuenta que siguen abiertos, vencidos o no. El número es cuántas facturas abiertas tiene. No es CFDI de transporte.",
    salud:
      "Puntaje de 0 a 100 calculado con las señales fiscal, pago, adopción, flota y engagement. Menos de 40 se considera en riesgo.",
    suspendidas:
      "Cuentas con el acceso cortado: nadie de la cuenta puede entrar al ERP hasta reactivarla.",
    activacionHoy:
      "Cuentas en alta cuyo administrador todavía no activa su acceso.",
    prueba:
      "Cuentas en periodo de prueba, incluidas las que vencen en 7 días o menos.",
    acceso:
      "Si la cuenta puede entrar al ERP. Es distinto del estado de su suscripción.",
    activacion:
      "Estado de la invitación al administrador de la cuenta: pendiente, falló el email, expirada o activada.",
    complementos:
      "Complementos y packs contratados aparte del plan, con precio mensual congelado al activarlos.",
    timbres:
      "Timbres usados en el periodo contra los incluidos en el plan. Desde 80 % se marca en ámbar; al 100 %, en rojo.",
  },
  hoy: {
    title: "Hoy",
    description:
      "Mando operativo · métricas primero, luego la cola de atención.",
    queuesRule: "Colas",
    kpiAria: "Indicadores de Hoy",
    generatedAt: (iso: string) => `Actualizado ${iso}`,
    kpi: {
      mora: {
        label: "Saldo vencido",
        caption: (n: number) =>
          n === 1
            ? "1 cuenta · cobro pendiente"
            : `${n} cuentas · cobro pendiente`,
      },
      suspended: {
        label: "Suspendidas",
        caption: "Acceso cortado",
      },
      activation: {
        label: "Activación",
        caption: "Admin pendiente",
      },
      trial: {
        label: "Prueba",
        caption: "≤ 7 días restantes",
      },
    },
    chips: {
      activation: "Activar admin",
      trial: "Prueba ≤7 d",
      pastDue: "Cobro pendiente",
      suspended: "Suspendidas",
    },
    columns: {
      tenant: "Cuenta",
      plan: "Plan",
      balance: "Saldo",
      days: "Señal",
      actions: "Acción",
    },
    empty: {
      title: "Cola vacía",
      description: "No hay cuentas en esta cola ahora.",
    },
    error: {
      title: "No se pudo cargar Hoy",
      description: "No pudimos cargar Hoy. Intenta de nuevo.",
      retry: "Reintentar",
    },
    cta: {
      resend: "Reenviar activación",
      viewHub: "Ver ficha",
      registerPayment: "Registrar pago",
      reactivate: "Reactivar",
      suspend: "Suspender",
    },
    view: "Ver",
  },
  registerPayment: {
    title: "Registrar pago",
    description:
      "Elige un cobro SaaS abierto. Factura SaaS · no es CFDI de transporte.",
    empty: "No hay cobros abiertos para esta cuenta.",
    emptyHint: "Emite un cobro desde Cobranza o revisa Cobranza.",
    loading: "Cargando cobros…",
    columns: {
      period: "Periodo",
      total: "Total",
      due: "Vence",
      action: "Acción",
    },
    select: "Registrar pago",
    close: "Cerrar",
    goCobranza: "Ver Cobranza",
  },
  hub: {
    back: "Cuentas",
    saasBanner: "Factura SaaS · no es CFDI de transporte",
    statusRule: "Estado",
    kpiAria: "Indicadores de la cuenta",
    kpi: {
      health: {
        label: "Salud",
        caption: "Score operativo",
        empty: "—",
      },
      openAr: {
        label: "Saldo por cobrar",
        caption: (n: number) =>
          n === 1 ? "1 factura abierta" : `${n} facturas abiertas`,
      },
      access: {
        label: "Acceso",
        caption: "Estado de plataforma",
      },
      activation: {
        label: "Activación",
      },
      modules: {
        label: "Complementos",
        caption: (n: number) =>
          n === 1 ? "1 complemento activo" : `${n} complementos activos`,
        empty: "0",
      },
    },
    strip: {
      accessLabel: "Acceso",
      subscriptionLabel: "Suscripción",
      planLabel: "Plan",
      planMissing: "Sin plan",
      subscriptionMissing: "Sin suscripción",
      lifecycleLabel: "Etapa",
      viewAr: "Cobros",
      /** Aviso de cobro pendiente según el acceso de la cuenta. */
      pastDueNotice: {
        active: "Sigue operando · cobro pendiente",
        suspended: "Acceso suspendido · cobro pendiente",
        cancelled: "Acceso cancelado · cobro pendiente",
      },
      /**
       * Fecha de referencia de gracia (inicio de periodo + 14 días). El corte
       * es manual: la fecha dice hasta cuándo, o desde cuándo ya venció.
       */
      graceUntil: (date: string) => `gracia hasta el ${date}`,
      graceExpired: (date: string) => `gracia vencida el ${date}`,
    },
    tabs: {
      resumen: "Resumen",
      suscripcion: "Suscripción",
      uso: "Uso",
      cobranza: "Cobranza",
      activacion: "Activación",
      auditoria: "Auditoría",
    },
    semaphores: {
      acceso: "Acceso",
      cobranza: "Cobranza",
      capacidad: "Capacidad",
      timbres: "Timbres",
    },
    semaphoreTones: {
      ok: "En orden",
      warn: "Atención",
      danger: "Riesgo",
      unknown: "Sin dato",
    },
    primary: {
      continueOnboarding: "Continuar alta",
      resendActivation: "Reenviar activación",
      registerPayment: "Registrar pago",
      changePlan: "Cambiar plan",
      reactivate: "Reactivar cuenta",
      attachAddon: "Adjuntar complemento",
    },
    overflow: {
      more: "Más",
      suspend: "Suspender cuenta",
      rotate: "Rotar enlace",
      resend: "Reenviar activación",
      attachAddon: "Adjuntar complemento",
    },
    loadError: {
      title: "No se pudo cargar la cuenta",
      description: "Intenta recargar o vuelve al listado.",
      retry: "Reintentar",
    },
    notFound: "Cuenta no encontrada",
    modules: {
      title: "Complementos contratados",
      description:
        "Complementos y packs contratados directamente. Precio mensual congelado al activar, sin IVA.",
      add: "Agregar complemento",
      loading: "Cargando complementos…",
      error: {
        title: "No se pudieron cargar los complementos",
        description: "Intenta de nuevo en unos segundos.",
        retry: "Reintentar",
      },
      empty: {
        title: "Sin complementos",
        description:
          "La cuenta opera solo con su plan. Los complementos contratados aparecerán aquí.",
      },
      columns: {
        module: "Complemento",
        kind: "Tipo",
        activatedAt: "Desde",
        price: "Precio mensual",
        actions: "Acción",
      },
      kindLabels: {
        addon: "Complemento",
        pack: "Pack",
        minipack: "Mini-pack",
      } as Record<string, string>,
      tierLabels: {
        ea: "Acceso anticipado",
        ga: "Disponibilidad general",
      },
      retired: "Retirado del catálogo",
      includes: (names: string) => `Incluye: ${names}`,
      total: "Total mensual de complementos",
      profitabilityLevel: "Indicador interno de margen",
      remove: "Quitar",
      removeAria: (name: string) => `Quitar ${name}`,
      removeDialog: {
        title: "Quitar complemento",
        description: (name: string) =>
          `Se quitará «${name}» de la cuenta. Su ERP puede tardar hasta 2 minutos en reflejarlo.`,
        lockedPrice: "Precio mensual congelado",
        modulesLost: "Módulos que deja de tener",
        loadingPreview: "Calculando impacto…",
        previewFailedTitle: "No se pudo calcular el impacto",
        previewFailedHint:
          "Puedes quitarlo de todos modos; revisa Auditoría después.",
        cancel: "Cancelar",
        confirm: "Quitar complemento",
        confirming: "Quitando…",
        success: (name: string) => `Complemento quitado: ${name}`,
        error: "No se pudo quitar el complemento",
      },
    },
  },
  preview: {
    changePlanTitle: "Cambiar plan",
    changePlanDescription:
      "Revisa el impacto antes de aplicar. Factura SaaS · no es CFDI de transporte.",
    attachTitle: "Adjuntar complemento",
    attachDescription:
      "Revisa módulos ganados o perdidos. En v1 solo puedes cambiar plan o complemento del catálogo.",
    planLabel: "Plan destino",
    moduleLabel: "Complemento",
    reasonLabel: "Razón (auditoría)",
    reasonPlaceholder: "Ej. upgrade solicitado por deal desk…",
    reviewImpact: "Revisar impacto",
    apply: "Aplicar cambio",
    applyAddon: "Adjuntar",
    cancel: "Cancelar",
    loadingPreview: "Calculando impacto…",
    previewError: "No se pudo calcular el impacto",
    applySuccess: "Plan actualizado",
    applyAddonSuccess: (name: string) => `Complemento activado: ${name}`,
    moduleActive: "ya activo",
    moduleIncluded: "ya incluido",
    applyError: "No se pudo aplicar el cambio",
    currentPlan: "Plan actual",
    targetPlan: "Plan destino",
    modulesGained: "Módulos ganados",
    modulesLost: "Módulos perdidos",
    none: "Ninguno",
    capacity: {
      title: "Capacidad",
      maxUsers: "Usuarios",
      maxBranches: "Sucursales",
      historyMonths: "Meses de historial",
      includedStamps: "Timbres incluidos",
      stampsPerMotriz: "Timbres / motriz",
    },
    pricePending: "Lista pendiente de calibración",
    priceEstimate: (amount: string) => `Estimado mensual: ${amount}`,
    warnings: {
      PLAN_UNCHANGED: "El plan destino es el mismo que el actual",
      BRANCH_OVER_QUOTA_BLOCKS_PLAN_CHANGE:
        "Hay más sucursales activas que el tope del plan destino",
      MODULES_REQUIRE_OPERACION_PLAN:
        "Hay complementos que requieren plan Operación",
      MODULES_REQUIRE_OPERATIONAL_MOTRIZ:
        "Hay complementos que requieren suscripción operativa motriz",
      ADDONS_WILL_BE_REVOKED:
        "Se quitarán los complementos activos de esta cuenta",
      PERIOD_IN_PROGRESS_BILLED_FULL:
        "El periodo en curso se cobra completo. A partir del siguiente ya no.",
      PLAN_PREREQUISITE_NOT_MET: "El plan actual no admite este complemento",
      ENTITLEMENT_ALREADY_ACTIVE: "El complemento ya está activo",
      ENTITLEMENT_NOT_FOUND: "El complemento no está activo",
    },
    periodBilledFull:
      "El periodo en curso se cobra completo. A partir del siguiente ya no.",
    modulesToRevoke: "Complementos que se quitan",
    effectiveAt: (iso: string) => `Efectivo: ${iso}`,
  },
  ar: {
    title: "Cobranza",
    description:
      "Cobros SaaS: quién debe, de qué mes y si está atrasado.",
    saasBanner: "Factura SaaS · no es CFDI de transporte",
    agingCurrent: "Al corriente",
    agingPage: "En esta página",
    exceptionsAttention: "Requiere atención",
    chargeNotYetTitle: "Aún no corre el cobro automático",
    chargeNotYetDescription:
      "Si hay cargo pendiente y tarjeta, Ops intenta cobrar solo.",
  },
  catalog: {
    title: "Catálogo",
    description:
      "Planes, complementos y packs. Precios de lista: pendiente de calibración.",
    pricePending: "Lista pendiente de calibración",
    tabs: {
      plans: "Planes",
      modules: "Complementos",
      packs: "Packs de timbres",
    },
    columns: {
      name: "Nombre",
      code: "Código",
      capacity: "Capacidad",
      stamps: "Timbres",
      price: "Precio",
      activeTenants: "Cuentas activas",
      action: "Acción",
    },
    useInTenant: "Usar en cuenta…",
    activeTenantsLink: (count: number) =>
      count === 1 ? "1 cuenta" : `${count} cuentas`,
    activeTenantsEmpty: "Ninguna",
    empty: "No hay ítems en el catálogo.",
    loading: "Cargando catálogo…",
    error: "No se pudo cargar el catálogo",
    retry: "Reintentar",
    satLink: "Catálogos SAT (importación)",
    motrizBand: (min: number | null, max: number | null) => {
      if (min == null && max == null) return "—";
      if (min != null && max != null) return `${min}–${max} motrices`;
      if (min != null) return `≥${min} motrices`;
      return `≤${max} motrices`;
    },
    packStamps: (n: number) => `${n} timbres`,
  },
  useInTenant: {
    title: "Usar en cuenta",
    description: "Elige la cuenta para abrir su ficha con vista previa.",
    searchPlaceholder: "Buscar por nombre o identificador…",
    empty: "Sin cuentas que coincidan.",
    loading: "Buscando…",
    cancel: "Cancelar",
    open: "Abrir vista previa",
  },
  usage: {
    title: "Uso",
    description:
      "Motrices activas y timbres del periodo (hora CDMX). Ábrelo en la ficha → Uso.",
    period: (key: string) => `Periodo ${key} (CDMX)`,
    motrizHelp:
      "Motriz activa: unidades del periodo (tracto, torton, rabón, pickup) con actividad.",
    columns: {
      tenant: "Cuenta",
      plan: "Plan",
      stamps: "Timbres",
      overage: "Excedente",
      motrices: "Motrices",
      action: "Acción",
    },
    selectTenant: "Selecciona una fila para ver motrices activas.",
    motricesValue: (q: number | null | undefined) =>
      q == null || !Number.isFinite(q) ? "—" : String(q),
    stampsValue: (used: number, included: number) =>
      `${used} / ${included}`,
    openHub: "Ver ficha",
    empty: "Sin filas de uso para este periodo.",
    loading: "Cargando uso…",
    error: "No se pudo cargar el uso",
    retry: "Reintentar",
  },
  audit: {
    title: "Auditoría",
    description:
      "Cambios hechos desde la consola (alta, plan, complemento, cobro, suspensión…). Sin acceso en nombre del cliente en v1.",
    columns: {
      date: "Fecha",
      operator: "Operador",
      action: "Acción",
      tenant: "Cuenta",
      details: "Detalle",
    },
    empty: "Sin eventos de auditoría.",
    loading: "Cargando auditoría…",
    error: "No se pudo cargar la auditoría",
    retry: "Reintentar",
    clearTenant: "Quitar filtro de cuenta",
    filterAction: "Acción",
    filterAll: "Todas",
  },
  tenants: {
    title: "Cuentas",
    description: "Etapa y plan. Abre la ficha para salud y cobro.",
    create: "Crear cuenta",
    searchPlaceholder: "Buscar por nombre o identificador…",
    columns: {
      name: "Cuenta",
      plan: "Plan",
      stage: "Etapa",
      modules: "Complementos",
      date: "Fecha",
      action: "Acción",
      health: "Salud",
      access: "Acceso",
      commercial: "Comercial",
    },
    modulesEmpty: "—",
    modulesCell: (count: number, names: string) =>
      names ? `${count} · ${names}` : String(count),
    modulesMore: (extra: number) => ` +${extra}`,
    empty: "No hay cuentas.",
    emptyFiltered: "Ninguna cuenta coincide con el filtro.",
    loading: "Cargando cuentas…",
    readOnly: "Solo lectura: no puedes crear ni mutar cuentas.",
    filterAccess: "Acceso",
    filterModule: "Complemento",
    filterAll: "Todos",
    commercialEmpty: "Sin suscripción",
    viewAr: "Cobros",
    page: (page: number, totalPages: number) =>
      `Página ${page} de ${Math.max(1, totalPages)}`,
    prev: "Anterior",
    next: "Siguiente",
  },
  security: {
    title: "Seguridad",
    description: "Verificación en dos pasos del operador.",
    statusEnabled: "MFA activo",
    statusDisabled: "MFA inactivo",
  },
  ledger: {
    rule: "Salud",
  },
  quota: {
    stamps: "Timbres",
    unknown: "—",
  },
  secrets: {
    rule: "Códigos de recuperación",
    copy: "Copiar códigos",
    copied: "Copiado",
    example: "Códigos de ejemplo. No son de una cuenta.",
  },
  usagePanel: {
    overageStamps: (count: number) =>
      count === 1
        ? "1 timbre fuera del paquete"
        : `${count} timbres fuera del paquete`,
  },
  create: {
    title: "Crear cuenta",
    description: "Alta SaaS + activación admin. Factura SaaS · no es CFDI.",
  },
} as const;
