import { BRAND } from "@shared/ui/brand";

/** Cuándo se vuelve a consultar en el SAT la factura anterior; sin dato, la espera larga. */
export const originalCheckWhen = (minutes: number | null | undefined) =>
  minutes === 15 ? "en unos 15 minutos" : "en cerca de una hora";

export const platformCopy = {
  brand: {
    name: BRAND.platformName,
    subtitle: BRAND.platformSubtitle,
    company: BRAND.companyName,
    /** Producto tenant (tlamx); no usar como nombre de esta consola. */
    tenantProduct: BRAND.productName,
  },
  shell: {
    headerContext: "Consola de plataforma",
    openMenu: "Abrir menú",
    closeMenu: "Cerrar menú",
    collapseSidebar: "Colapsar",
    readOnlyHint: "solo lectura",
    guestRole: "Operador",
    userMenu: "Menú de cuenta",
    authLoading: "Cargando sesión…",
  },
  login: {
    title: BRAND.platformName,
    description: `Inicia sesión con tu cuenta de operador ${BRAND.companyName}. Este acceso es distinto al login de empresas en ${BRAND.productName}.`,
    emailLabel: "Correo",
    passwordLabel: "Contraseña",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    validation: {
      emailInvalid: "Correo inválido",
      passwordRequired: "La contraseña es requerida",
      mfaCodeMin: "Ingresa el código de 6 dígitos",
      mfaCodeMax: "Código demasiado largo",
    },
    validationSummaryTitle: "Revisa tus credenciales",
    submit: "Entrar a plataforma",
    submitting: "Iniciando sesión…",
    tenantLink: `¿Usas ${BRAND.productName} en tu empresa?`,
    tenantLinkAction: `Ir al login de ${BRAND.productName}`,
    errors: {
      invalidCredentials: "Credenciales inválidas. Verifica tu correo y contraseña.",
      sessionExpired: "Tu sesión de plataforma expiró. Inicia sesión de nuevo.",
    },
    mfa: {
      title: "Verificación en dos pasos",
      description:
        "Ingresa el código de tu app autenticadora o un código de recuperación.",
      codeLabel: "Código",
      validationSummaryTitle: "Revisa el código",
      submit: "Verificar y entrar",
      submitting: "Verificando…",
      back: "Volver al login",
      invalidCode: "Código MFA inválido. Inténtalo de nuevo.",
    },
  },
  security: {
    title: "Seguridad",
    description:
      "Protege la consola de plataforma con autenticación en dos pasos (TOTP).",
    mfaRequiredTitle: "MFA obligatorio",
    mfaRequiredBanner:
      "Los propietarios de plataforma deben activar MFA antes de continuar.",
    errorTitle: "No se pudo completar la acción",
    statusEnabled: "MFA activo",
    statusDisabled: "MFA inactivo",
    setup: "Configurar MFA",
    confirm: "Confirmar código",
    disable: "Desactivar MFA",
    secretHint: "Guarda este secreto o escanea el QR en tu app autenticadora.",
    qrAlt: "Código QR para configurar MFA de plataforma",
    qrError: "No se pudo generar el QR. Usa el secreto manual.",
    qrLoading: "Generando código QR…",
    recoveryTitle: "Códigos de recuperación",
    recoveryHint:
      "Guárdalos en un lugar seguro. Cada código solo se puede usar una vez.",
    passwordLabel: "Contraseña actual",
    codeLabel: "Código TOTP",
    enabledAt: (iso: string) => `Activado el ${iso}`,
    enabledToast: "MFA activado",
    disabledToast: "MFA desactivado",
  },
  nav: {
    dashboard: "Hoy",
    tenants: "Cuentas",
    ar: "Cobros",
    catalogs: "Catálogos globales",
    audit: "Historial",
    security: "Seguridad",
    logout: "Cerrar sesión",
    erpLink: `Ir a ${BRAND.productName}`,
  },
  pulse: {
    title: "Hoy",
    description:
      "Cola de atención e indicadores. Prioriza cuentas en riesgo o con prueba por vencer.",
    generatedAt: (iso: string) => `Generado ${iso}`,
    healthAsOf: (iso: string) => `Health actualizado ${iso}`,
    healthPending: "Health pendiente de primer refresh",
    kpis: {
      mrr: "Ingreso recurrente mensual (MRR)",
      mrrHint: "Ingreso recurrente mensual estimado",
      mrrAria: "Ver cuentas",
      cxcOverdue: "Saldo vencido",
      cxcOverdueHint: "Saldo abierto vencido",
      cxcOverdueAria: "Ver saldo vencido",
      atRisk: "En riesgo",
      atRiskHint: "Cuentas en riesgo o salud < 40",
      atRiskAria: "Ver cuentas en riesgo",
      trials: "Pruebas activas",
      trialsHint: "Suscripciones en prueba",
      trialsAria: "Ver pruebas activas",
    },
    queue: {
      title: "Cola de atención",
      description: "Cuentas que requieren revisión hoy.",
      empty: {
        title: "Sin pendientes",
        description: "No hay cuentas en la cola de atención.",
      },
      columns: {
        tenant: "Cuenta",
        stage: "Etapa",
        health: "Health",
        reasons: "Motivos",
      },
    },
    reasonCodes: {
      health_below_threshold: "Salud baja",
      cxc_overdue: "Saldo vencido",
      past_due: "Cobro pendiente",
      trial_ending: "Prueba por vencer",
      suspended: "Suspendida",
    } as Record<string, string>,
    error: {
      title: "No se pudo cargar Hoy",
      description:
        "Revisa la conexión con la API de plataforma e intenta recargar la página.",
      retry: "Reintentar",
    },
  },
  lifecycle: {
    labels: {
      prospect: "Prospecto",
      provisioning: "Aprovisionando",
      trialing: "En prueba",
      onboarding: "Onboarding",
      active: "Activa",
      at_risk: "En riesgo",
      suspended: "Suspendida",
      churned: "Baja",
      archived: "Archivada",
    } as Record<string, string>,
  },
  health: {
    nullLabel: "—",
    scoreLabel: (score: number) => String(score),
    breakdownTitle: "Salud de la cuenta",
    breakdownDescription: "Señales ponderadas del último refresh (solo lectura).",
    asOf: (iso: string) => `Actualizado ${iso}`,
    pending: "Sin score aún (primer refresh pendiente).",
    signals: {
      fiscal: "Fiscal",
      payment: "Pago",
      adoption: "Adopción",
      fleet: "Flota",
      engagement: "Engagement",
    },
    tone: {
      healthy: "Saludable",
      watch: "Vigilancia",
      risk: "En riesgo",
      unknown: "Sin dato",
    },
  },
  dashboard: {
    title: "Panel de plataforma",
    description: `Indicadores del parque de clientes ${BRAND.productName}.`,
    cards: {
      totalTenants: "Cuentas registradas",
      totalTenantsHint: "Cuentas dadas de alta en plataforma",
      activeTenants: "Cuentas activas",
      activeTenantsHint: "Sin suspensión de acceso",
      suspendedTenants: "Cuentas suspendidas",
      suspendedTenantsHint: "Requieren revisión o reactivación",
      totalUsers: "Usuarios activos",
      totalUsersHint: "Suma en todas las cuentas",
      newTenants: "Altas últimos 30 días",
      newTenantsHint: "Nuevas cuentas en los últimos 30 días",
    },
    plans: {
      title: "Distribución por plan",
      description: "Cuántas cuentas tiene asignado cada plan comercial.",
      columns: {
        plan: "Plan",
        tenants: "Cuentas",
        share: "Participación",
      },
      tenantCount: (count: number) =>
        count === 1 ? "1 cuenta" : `${count} cuentas`,
      empty: {
        title: "Sin cuentas con plan",
        description: "Aún no hay cuentas con plan comercial asignado.",
      },
    },
    quickLinks: {
      title: "Accesos rápidos",
      description: "Tareas frecuentes de la consola.",
      tenants: {
        label: "Cuentas",
        description: "Lista, alta y detalle.",
      },
      audit: {
        label: "Historial",
        description: "Cambios de operadores y del sistema.",
      },
      catalogs: {
        label: "Catálogos globales",
        description: "Catálogos compartidos del ecosistema.",
      },
    },
    error: {
      title: "No se pudieron cargar las métricas",
      description:
        "Revisa la conexión con la API de plataforma e intenta recargar la página.",
    },
  },
  tenants: {
    list: {
      title: "Cuentas",
      description: "Consulta acceso, suscripción, etapa y salud de cada cuenta.",
      entityLabelPlural: "cuentas",
      searchPlaceholder: "Buscar por nombre o identificador…",
      create: "Nueva cuenta",
      readOnlyHint:
        "Tu rol es de soporte: puedes consultar cuentas, pero no crear ni cambiar su estado.",
      readOnlyTitle: "Solo lectura",
      filters: {
        showFilters: "Filtros",
        access: "Acceso",
        commercial: "Suscripción",
        plan: "Plan",
        stage: "Etapa",
        atRisk: "En riesgo",
        health: "Health",
        allAccess: "Todos",
        allCommercial: "Todas las suscripciones",
        allPlans: "Todos los planes",
        allStages: "Todas las etapas",
        allHealth: "Cualquier health",
        atRiskOnly: "Solo en riesgo",
        allRisk: "Todas",
        healthHealthy: "Saludable (≥ 70)",
        healthWatch: "Vigilancia (40–69)",
        healthRisk: "Crítico (< 40)",
        accessChip: (label: string) => `Acceso: ${label}`,
        commercialChip: (label: string) => `Suscripción: ${label}`,
        planChip: (label: string) => `Plan: ${label}`,
        stageChip: (label: string) => `Etapa: ${label}`,
        atRiskChip: "En riesgo",
        healthChip: (label: string) => `Health: ${label}`,
      },
      columns: {
        name: "Cuenta",
        plan: "Plan",
        health: "Health",
        stage: "Etapa",
        access: "Acceso",
        commercial: "Suscripción",
      },
      commercialEmpty: "Sin suscripción",
      openTenantAria: (name: string) => `Abrir cuenta ${name}`,
      empty: {
        title: "Sin cuentas",
        description: "Crea la primera cuenta desde aquí.",
        searchTitle: "Sin coincidencias",
        searchDescription:
          "No hay cuentas que coincidan con la búsqueda o filtros actuales.",
      },
      refreshSuccess: "Lista actualizada",
    },
    detail: {
      title: "Detalle de cuenta",
      back: "Volver a cuentas",
      notFound: {
        title: "Cuenta no encontrada",
        description: "La cuenta no existe o fue eliminada.",
      },
      loadError: {
        title: "No se pudo cargar la cuenta",
        description: "Revisa tu conexión e intenta de nuevo.",
        retry: "Reintentar",
      },
      tabs: {
        summary: "Resumen",
        commercial: "Comercial",
        activity: "Actividad",
      },
      activity: {
        title: "Actividad reciente",
        description: "Eventos de auditoría de esta cuenta.",
        empty: {
          title: "Sin eventos",
          description: "Aún no hay actividad registrada para esta cuenta.",
        },
        error: {
          title: "No se pudo cargar la actividad",
          description: "Intenta recargar o abre el historial completo.",
          retry: "Reintentar",
        },
        /** Same label as header «Más → Historial» (D6). */
        viewAll: "Historial",
        columns: {
          date: "Fecha",
          operator: "Quién",
          action: "Qué",
          details: "Detalle",
        },
      },
      sections: {
        thisMonth: "Este mes",
        thisMonthDescription:
          "Plan, consumo de timbres y total estimado del periodo.",
        planFallback: "Plan comercial",
        overview: "Datos de alta",
        usage: "Capacidad",
        capacity: "Capacidad de la cuenta",
        /** usage · branches; con granted (ADR-0095) muestra usage/granted. */
        capacitySummary: (
          users: number,
          branches: number,
          granted?: {
            users: number | null;
            branches: number | null;
          },
        ) => {
          if (!granted) {
            return `${users} usuarios · ${branches} sucursales`;
          }
          const usersGranted =
            granted.users == null ? "Ilimitado" : String(granted.users);
          const branchesGranted =
            granted.branches == null ? "Ilimitado" : String(granted.branches);
          return `${users} / ${usersGranted} usuarios · ${branches} / ${branchesGranted} sucursales`;
        },
        plan: "Plan comercial",
        subscription: "Detalle del plan",
        stampUsage: "Consumo de timbres",
        governance: "Estado de la cuenta",
        advanced: "Más detalle",
        advancedShow: "Ver detalle del plan",
        advancedHide: "Ocultar detalle del plan",
        breakdownShow: "Ver desglose",
        breakdownHide: "Ocultar desglose",
        adminActivation: "Activación del administrador",
        healthShow: "Ver salud",
        healthHide: "Ocultar salud",
      },
      adminActivation: {
        title: "Activación del administrador",
        description:
          "Estado del enlace enviado al admin inicial. La contraseña se entrega aparte; el correo solo activa el acceso.",
        fields: {
          status: "Estado",
          email: "Correo",
          name: "Nombre",
          expiresAt: "Vence",
          lastSentAt: "Último envío",
          sendAttempts: "Intentos de envío",
          lastSendError: "Último error de envío",
          activatedAt: "Activó el",
        },
        statusLabels: {
          pending: "Pendiente",
          email_failed: "Email falló",
          expired: "Expirada",
          activated: "Activado",
          none: "Sin activación",
        } as Record<string, string>,
        statusHints: {
          pending: "El administrador aún no activó el acceso.",
          email_failed:
            "La cuenta quedó creada, pero el email no se envió. Reenvía la invitación.",
          expired: "El enlace venció. Reenvía para emitir uno nuevo.",
          activated: "El administrador ya activó su acceso.",
          none: "Cuenta anterior al flujo de activación; sin fila de invite.",
        } as Record<string, string>,
        resend: "Reenviar invitación",
        resending: "Reenviando…",
        resendSuccess: "Invitación de activación reenviada",
        resendError: "No se pudo reenviar la invitación",
        rotate: "Rotar contraseña",
        rotateDialog: {
          title: "Rotar contraseña del administrador",
          description:
            "Define una nueva contraseña sin activar la cuenta. Entrégala por un canal seguro; no se envía en el correo.",
          passwordLabel: "Nueva contraseña",
          resendLabel: "Reenviar enlace de activación",
          submit: "Guardar contraseña",
          submitting: "Guardando…",
          success: "Contraseña actualizada",
          successWithResend: "Contraseña actualizada y activación reenviada",
          error: "No se pudo actualizar la contraseña",
          cancel: "Cancelar",
        },
        readOnlyHint: "Solo el propietario puede reenviar o rotar credenciales.",
      },
      /**
       * First-paint strip in tenant detail header (all tabs).
       * Acceso = tenants.status; Suscripción = subscription.status; lifecycle = secondary.
       */
      commercialStrip: {
        accessLabel: "Acceso",
        subscriptionLabel: "Suscripción",
        planLabel: "Plan",
        planMissing: "Sin plan",
        subscriptionMissing: "Sin suscripción",
        pastDueOperating: "Sigue operando · cobro pendiente",
        graceRef: (deadlineLabel: string) =>
          `Referencia de gracia: ${deadlineLabel}`,
        graceMissing: "Referencia de gracia no disponible",
        /** Same-page Cobros (tab Comercial · AR); not global ledger. */
        viewAr: "Cobros",
        trialEnds: (dateLabel: string) => `Fin de prueba: ${dateLabel}`,
        lifecycleLabel: "Etapa",
        lifecycleTooltip: (stageLabel: string) =>
          `Etapa del ciclo de vida: ${stageLabel}. Síntesis secundaria; no sustituye Acceso ni Suscripción.`,
      },
      governance: {
        title: "Estado de la cuenta",
        helpLabel: "¿Por qué hay dos estados?",
        helpHide: "Ocultar explicación",
        helpBody:
          "Acceso controla si pueden iniciar sesión. Suscripción controla si pueden operar. Puedes cerrar el acceso sin cambiar el plan, o pausar la operación dejando el acceso abierto.",
        accessTitle: "Acceso",
        accessEffect: {
          active: "Pueden iniciar sesión.",
          suspended: "No pueden iniciar sesión.",
          cancelled: "Cuenta cancelada: no pueden iniciar sesión.",
        },
        commercialTitle: "Suscripción",
        commercialEffect: {
          trialing: "Puede operar en periodo de prueba.",
          active: "Puede operar con el plan contratado.",
          past_due: "Sigue operando · cobro pendiente.",
          paused: "No puede operar.",
          canceled: "No puede operar.",
          missing: "Sin suscripción: no puede operar.",
        },
        commercialLoading: "Cargando suscripción…",
        declaredFleetLabel: "Flota declarada",
        declaredFleetNone: "Sin declarar",
        declaredFleetValue: (bandLabel: string, units?: number | null) =>
          units != null ? `${bandLabel} · ${units}` : bandLabel,
        declaredFleetEdit: "Editar flota",
        declaredFleetBandLabel: "Banda",
        declaredFleetUnitsLabel: "Unidades (opcional)",
        declaredFleetBandNone: "Sin declarar",
        declaredFleetSave: "Guardar",
        declaredFleetSaving: "Guardando…",
        declaredFleetCancel: "Cancelar",
        declaredFleetSuccess: "Flota declarada actualizada",
        declaredFleetError: "No se pudo actualizar la flota",
        grace: {
          /** Compact orientation under effects — ATF banner owns the job (D4). */
          orientation: (deadlineLabel: string) =>
            `Referencia de gracia: ${deadlineLabel}. Para pausar o reactivar el plan usa Gestionar suscripción.`,
          orientationMissing:
            "Referencia de gracia no disponible. Para pausar o reactivar el plan usa Gestionar suscripción.",
          openSubscription: "Gestionar suscripción",
          readOnlyHint: "Solo el propietario puede cambiar el estado comercial.",
        },
      },
      metrics: {
        monthlyPrice: "Precio del plan",
        monthlyPriceHint: "Precio de lista mensual",
        stampsUsed: "Timbres usados",
        stampsHint: (period: string) => `Periodo ${period}`,
        estimatedTotal: "Total estimado",
        estimatedTotalHint: "Con IVA · periodo actual",
        activeModules: "Módulos contratados",
        activeModulesHint: "Complementos activos",
      },
      /** SoT v5 — hero/fila de precio (Q×P, pending Q, cotización, legacy). */
      planPrice: {
        quote: "Cotización por flota",
        quoteHint:
          "Banda Grande / SOW: sin P de lista; el cargo se acuerda deal a deal.",
        pendingQ: "Sin Q facturable aún",
        pricePerMotriz: (amount: string) => `${amount} / motriz / mes`,
        cargoHint: (unit: string, q: number) =>
          q === 1
            ? `${unit}/motriz · 1 motriz`
            : `${unit}/motriz · ${q} motrices`,
        bolsaHint: (stampsPer: number, q: number) =>
          `Bolsa: ${stampsPer} × ${q}`,
        labelCargo: "Cargo por motrices",
        labelUnit: "Precio por motriz",
        labelQuote: "Precio",
        labelLegacy: "Precio de lista",
      },
      usage: {
        users: "Usuarios activos",
        branches: "Sucursales activas",
        trips: "Viajes registrados",
        createdAt: "Alta",
        suspendedAt: "Suspensión",
      },
      subscription: {
        loading: "Cargando plan…",
        unavailable: "Sin suscripción comercial registrada.",
        description:
          "Límites del plan, periodo, notas internas e indicador de margen.",
        periodPulseHint:
          "El consumo de timbres del periodo está en Resumen → Este mes.",
        levelBadge: (level: string) => `Indicador ${level}`,
        trialQuotaHint:
          "En prueba: cupo de 15 timbres. Al pasar a Activa se restaura el paquete del plan.",
        trialExhaustedTitle: "Cupo de prueba agotado",
        trialExhaustedDescription:
          "La cuenta usó los 15 timbres de prueba. El timbrado está bloqueado hasta reactivar el plan.",
        trialExpiredTitle: "Periodo de prueba vencido",
        trialExpiredDescription:
          "La fecha de fin de prueba ya pasó. El timbrado está bloqueado hasta reactivar el plan.",
        unlimited: "Ilimitado",
        historyMonths: (months: number) =>
          months === 1 ? "1 mes" : `${months} meses`,
        /** SoT ADR-0095: historial = consultable en listados (nunca “retención SAT”). */
        historyMonthsConsultable: (months: number) =>
          months === 1
            ? "1 mes consultable en listados"
            : `${months} meses consultables en listados`,
        /** usage / granted; granted null → ilimitado. */
        usageGranted: (usage: number, grantedLabel: string) =>
          `${usage} / ${grantedLabel}`,
        /** Operador platform: exceso visible; operar OK, no crecer. */
        overLimitHint:
          "OVER_LIMIT — por encima del cupo: puede operar; no puede crecer.",
        pendingBandHint:
          "Cupo baja el 1.º del próximo mes (ciclo CDMX).",
        fields: {
          plan: "Plan comercial",
          status: "Estado",
          cycle: "Ciclo de facturación",
          price: "Precio de lista",
          period: "Periodo actual",
          profitabilityLevel: "Indicador interno de margen",
          users: "Usuarios",
          branches: "Sucursales",
          historyConsultable: "Historial consultable",
          /** @deprecated alias — usar historyConsultable (ADR-0095). */
          historyRetention: "Historial consultable",
          trial: "Fin de prueba",
          notes: "Notas del acuerdo",
        },
        statusLabels: {
          trialing: "En prueba",
          active: "Activa",
          past_due: "Cobro pendiente",
          paused: "Pausada",
          canceled: "Cancelada",
        },
        cycleLabels: {
          monthly: "Mensual",
          annual: "Anual",
        },
      },
      stampUsage: {
        loading: "Cargando consumo…",
        unavailable: "Consumo de timbres no disponible.",
        description: "Timbres usados al facturar en el periodo actual.",
        summary: (used: number, included: number) =>
          `${used} de ${included} timbres`,
        remaining: (count: number) =>
          count === 1 ? "1 timbre disponible" : `${count} timbres disponibles`,
        prepaidRemaining: (count: number) =>
          count === 1
            ? "1 timbre prepago disponible"
            : `${count} timbres prepago disponibles`,
        usedPercent: (percent: number) => `${percent}% del paquete usado`,
        period: "Periodo",
        quotaPolicy: "Política de excedente",
        quotaPolicyLabels: {
          soft_cap: "Permite excedente",
          hard_cap: "Corta al límite",
        } as Record<string, string>,
        quotaPolicyDescriptions: {
          soft_cap:
            "Puede superar el paquete incluido; el excedente se cobra por timbre adicional.",
          hard_cap:
            "Al agotar el paquete, el timbrado se detiene hasta el siguiente periodo.",
        } as Record<string, string>,
        overageTitle: "Excedente del periodo",
        overage: (stamps: number, amount: string) =>
          `${stamps} timbre${stamps === 1 ? "" : "s"} fuera del paquete (${amount} estimado)`,
        usageAlerts: {
          watch: {
            title: "Consumo en seguimiento (70%)",
            description: (remaining: number) =>
              remaining <= 0
                ? "La cuenta alcanzó el umbral de seguimiento del paquete incluido."
                : `≥70% del paquete. Quedan ${remaining} timbre${remaining === 1 ? "" : "s"} en el periodo.`,
          },
          warning: {
            title: "Paquete casi agotado (90%)",
            description: (remaining: number) =>
              remaining <= 0
                ? "La cuenta agotó el paquete incluido. Revisa la política de excedente o contacta a facturación."
                : `Quedan ${remaining} timbre${remaining === 1 ? "" : "s"} del paquete incluido.`,
          },
          exhausted: {
            title: "Paquete agotado (100%)",
            description:
              "La cuenta consumió el 100% de los timbres incluidos. Si permite excedente, puede seguir timbrando; el excedente se cobra por timbre adicional.",
          },
        },
        exportCsv: "Descargar estimado",
        exportSuccess: "Estimado descargado",
        exportError: "No se pudo descargar el estimado",
        exportEstimateHint:
          "Estimado con precios y módulos actuales (no es snapshot histórico del periodo). No usar para CFDI ni para Nuevo cobro.",
      },
      actions: {
        manageSubscription: "Gestionar suscripción",
        grantStampPack: "Acreditar prepago",
        viewCollections: "Cobros",
        viewHistory: "Historial",
        moreActions: "Más acciones",
        suspend: "Suspender",
        reactivate: "Reactivar",
        cancel: "Cancelar cuenta",
      },
      suspendedAt: (date: string) => `Suspendida el ${date}`,
    },
    stampPacks: {
      title: "Acreditar timbres prepago",
      description:
        "Asigna un pack del catálogo (50 / 150 / 500). Sin caducidad; se consume antes del excedente. No aplica en periodo de prueba.",
      balanceTitle: "Saldo prepago actual",
      balanceSummary: (remaining: number) =>
        remaining === 1
          ? "1 timbre prepago disponible"
          : `${remaining} timbres prepago disponibles`,
      fields: {
        pack: "Pack prepago",
        notes: "Notas (opcional)",
      },
      placeholders: {
        pack: "Selecciona un pack",
        notes: "Ej. transferencia SPEI, folio comercial…",
      },
      selectedHint: (stamps: number, price: string) =>
        `Se acreditarán ${stamps} timbres (${price}).`,
      cancel: "Cancelar",
      submit: "Acreditar pack",
      submitting: "Acreditando…",
      success: "Prepago acreditado",
      error: "No se pudo acreditar el prepago",
      remainingLabel: "Prepago disponible",
      remaining: (count: number) =>
        count === 1 ? "1 timbre" : `${count} timbres`,
    },
    create: {
      title: "Nueva cuenta",
      description: "Alta con administrador inicial y plan comercial.",
      back: "Volver a cuentas",
      sections: {
        company: "Cuenta",
        companyDescription:
          "Datos que identifican a la cuenta en la consola y en el sistema.",
        admin: "Administrador inicial",
        adminDescription:
          "Usuario administrador que recibirá acceso al entorno recién creado.",
        plan: "Plan comercial",
        planDescription:
          "Define capacidad y paquete de timbres desde el primer día. La flota es orientativa: puedes elegir otro plan.",
      },
      fields: {
        companyName: "Nombre comercial",
        subdomain: "Identificador (subdominio)",
        adminEmail: "Correo del administrador",
        adminPassword: "Contraseña inicial",
        adminFirstName: "Nombre",
        adminLastName: "Apellido",
        fleetBand: "¿Cuántas unidades opera la cuenta?",
        fleetBandPlaceholder: "Opcional — tip de plan",
        fleetBandNone: "Sin declarar (default Micro)",
        plan: "Plan comercial",
        planPlaceholder: "Selecciona un plan",
        recommendedBadge: "Recomendado",
      },
      fleetBands: {
        "1_5": "1–5 unidades",
        "6_30": "6–30 unidades",
        "31_100": "31–100 unidades",
        "100_plus": "Más de 100 unidades",
        "1_10": "1–10 unidades (declaración anterior)",
        "11_30": "11–30 unidades (declaración anterior)",
      } as Record<string, string>,
      hints: {
        subdomain:
          "Solo minúsculas, números y guiones (sin guión al inicio o final). Mínimo 3 caracteres.",
        subdomainPreview: (value: string) =>
          value
            ? `Identificador: ${value}`
            : "El identificador aparecerá aquí al escribirlo.",
        adminPassword:
          "Entre 8 y 128 caracteres, con mayúscula, minúscula y número. Genera una segura, cópiala y entrégala por un canal seguro: la contraseña no se envía por correo.",
        adminEmail:
          "Será el usuario con el que el administrador inicia sesión tras activar el acceso.",
        fleetBand:
          "Rangos orientativos del catálogo comercial. No bloquean un plan distinto.",
        planOverride:
          "Puedes elegir otro plan distinto al sugerido según flota.",
      },
      passwordActions: {
        show: "Mostrar contraseña",
        hide: "Ocultar contraseña",
        generate: "Generar segura",
        copy: "Copiar contraseña",
        copied: "Contraseña copiada",
        copyError: "No se pudo copiar la contraseña",
      },
      plansLoading: "Cargando planes comerciales…",
      plansEmpty:
        "No hay planes comerciales disponibles. Intenta de nuevo más tarde.",
      planPreview: {
        title: "Resumen del plan seleccionado",
        price: "Precio de lista",
        pricePerMotriz: (amount: string) => `${amount} / motriz / mes`,
        users: "Usuarios incluidos",
        branches: "Sucursales incluidas",
        stamps: "Timbres incluidos",
        unlimited: "Ilimitado",
        stampsPerMonth: (count: number) => `${count} timbres/mes`,
        stampsPerMotriz: (count: number) => `${count} timbres / motriz`,
      },
      notice: {
        title: "Qué ocurre al crear",
        description:
          "Se crea la cuenta y se envía un enlace de activación al administrador. La contraseña no va en el correo: cópiala y entrégala por un canal seguro. El admin activa el acceso con el enlace y luego inicia sesión en el ERP.",
      },
      validation: {
        companyNameRequired: "El nombre comercial es requerido",
        companyNameMax: "Máximo 255 caracteres",
        subdomainMin: "Mínimo 3 caracteres",
        subdomainMax: "Máximo 50 caracteres",
        subdomainFormat:
          "Solo minúsculas, números y guiones; sin guión al inicio o final",
        adminEmailInvalid: "Correo inválido",
        adminPasswordMin: "La contraseña debe tener al menos 8 caracteres",
        adminPasswordMax: "Máximo 128 caracteres",
        adminPasswordComplexity:
          "Debe contener mayúscula, minúscula y número",
        adminFirstNameRequired: "Nombre requerido",
        adminFirstNameMax: "Máximo 100 caracteres",
        adminLastNameRequired: "Apellido requerido",
        adminLastNameMax: "Máximo 100 caracteres",
        planRequired: "Selecciona un plan",
        summaryTitle: "Revisa los datos de la cuenta",
      },
      cancel: "Cancelar",
      submit: "Crear cuenta",
      submitting: "Creando cuenta…",
      success: "Cuenta creada correctamente",
      successPending:
        "Cuenta creada. Se envió la invitación de activación al administrador.",
      successEmailFailed:
        "Cuenta creada, pero no se pudo enviar el email de activación.",
      successEmailFailedHint:
        "Reenvía la invitación desde el detalle de la cuenta.",
      error: "No se pudo crear la cuenta",
      accessDenied: "No tienes permiso para crear cuentas.",
    },
    manageSubscription: {
      title: "Gestionar suscripción",
      description: "Cambia el plan y cómo puede operar esta cuenta.",
      fleetHint: (bandLabel: string, planName: string) =>
        `Con flota ${bandLabel}, suele encajar ${planName}. Puedes elegir otro.`,
      fields: {
        plan: "Plan",
        status: "Estado",
        cycle: "Ciclo",
        trial: "Fin de prueba",
        notes: "Notas internas",
      },
      placeholders: {
        plan: "Selecciona un plan",
        notes: "Ej. acuerdo de pago del 12/ago; pendiente de confirmar…",
      },
      notesHint: "Opcional. Referencia de acuerdo o cobro para el equipo.",
      statusEffects: {
        trialing: "Puede operar en periodo de prueba.",
        active: "Puede operar con el plan.",
        past_due: {
          active: "Sigue operando · cobro pendiente.",
          suspended: "Acceso suspendido · cobro pendiente.",
          cancelled: "Acceso cancelado · cobro pendiente.",
        },
        paused: "No puede operar.",
        canceled: "No puede operar.",
      },
      sectionPlan: "Plan",
      sectionStatus: "Cómo opera",
      sectionNotes: "Notas (opcional)",
      cancel: "Cancelar",
      submit: "Guardar",
      submitting: "Guardando…",
      success: "Cambios guardados",
      error: "No se pudieron guardar los cambios",
      loadingPreview: "Calculando impacto en complementos…",
      previewError: "No se pudo calcular el impacto",
      modulesToRevoke: "Complementos que se quitan",
      periodBilledFull:
        "El periodo en curso se cobra completo. A partir del siguiente ya no.",
      none: "Ninguno",
    },
    suspend: {
      suspendTitle: "Suspender cuenta",
      reactivateTitle: "Reactivar cuenta",
      cancelTitle: "Cancelar cuenta (acceso)",
      suspendDescription:
        "Bloquea el inicio de sesión de todos los usuarios hasta reactivar. No cambia la suscripción ni los módulos.",
      suspendImpact:
        "Impacto: nadie de esta cuenta podrá entrar al ERP hasta que la reactives. La factura SaaS y el saldo por cobrar no se borran.",
      reactivateDescription:
        "Restaura el inicio de sesión. Si la suscripción está pausada o cancelada, la cuenta podría seguir sin poder operar.",
      reactivatePastDueHint:
        "Hay saldo o cobro pendiente. Registra el pago SaaS antes de reactivar si la política lo exige.",
      reactivateRegisterPayment: "Registrar pago",
      cancelDescription:
        "Baja definitiva de acceso. No cancela la suscripción ni revoca módulos; usa Gestionar suscripción para el eje comercial.",
      reasonLabel: "Motivo (opcional)",
      reasonPlaceholder: "Ej. impago, solicitud del cliente…",
      reasonCodeLabel: "Motivo",
      reasonCodes: {
        past_due_policy: "Política por mora",
        customer_request: "Solicitud del cliente",
        abuse: "Abuso",
        other: "Otro",
      },
      reasonDetailLabel: "Detalle del motivo",
      reasonDetailPlaceholder: "Describe el motivo (obligatorio si eliges Otro)",
      confirmationLabel: "Escribe el identificador de la cuenta para confirmar",
      confirmationHint: (subdomain: string, name: string) =>
        `Escribe «${subdomain}» o «${name}» exactamente.`,
      confirmationMismatch: "No suspendimos: el nombre no coincide.",
      confirmSuspend: "Confirmar suspensión",
      confirmReactivate: "Reactivar cuenta",
      confirmCancel: "Confirmar cancelación de acceso",
      cancel: "Cancelar",
      success: "Acceso actualizado",
      error: "No se pudo actualizar el acceso",
    },
  },
  catalogs: {
    title: "Catálogos globales",
    description:
      "Actualiza las tablas oficiales SAT que usan todas las cuentas (release kit).",
    entityLabelPlural: "catálogos",
    search: {
      placeholder: "Buscar por nombre o código…",
    },
    groups: {
      geography: {
        title: "Geografía",
        description:
          "Carga en este orden: estados → municipios → localidades/colonias → códigos postales.",
      },
      cartaPorte: {
        title: "Carta Porte",
        description:
          "Claves de mercancía, equipo y figuras para el complemento.",
      },
      cfdi: {
        title: "CFDI",
        description: "Formas de pago, usos CFDI, regímenes, monedas y afines.",
      },
      other: {
        title: "Otros",
        description: "Catálogos SAT que no encajan en los grupos anteriores.",
      },
    },
    table: {
      columns: {
        catalog: "Catálogo",
        version: "Versión",
        items: "Ítems",
        action: "Acción",
      },
      versionEmpty: "—",
      itemsEmpty: "—",
    },
    import: "Actualizar",
    readOnlyHint:
      "Tu rol es de soporte: puedes consultar catálogos, pero no actualizarlos.",
    readOnlyTitle: "Solo lectura",
    csvTypeMismatchHint:
      "El archivo no coincide con el catálogo seleccionado. Descarga la plantilla del tipo correcto o elige otro catálogo.",
    empty: {
      title: "Sin catálogos",
      description: "No hay catálogos disponibles para actualizar.",
      searchTitle: "Sin coincidencias",
      searchDescription: "Prueba con otro nombre o código.",
    },
    error: {
      title: "No se pudieron cargar los catálogos",
      description:
        "Revisa la conexión con la API de plataforma e intenta recargar la página.",
    },
  },
  audit: {
    title: "Historial",
    description: "Cambios de operadores y del sistema.",
    entityLabelPlural: "eventos",
    tenantFilter: {
      title: "Filtrando por cuenta",
      description: (tenantName: string) =>
        `Mostrando solo eventos de ${tenantName}.`,
      clear: "Ver todos los eventos",
    },
    refreshSuccess: "Historial actualizado",
    filters: {
      showFilters: "Filtros",
      action: "Acción",
      allActions: "Todas las acciones",
      date: "Fecha",
      dateHeading: "Filtrar por fecha",
      datePlaceholder: "Filtrar por fecha",
      dateFrom: "Desde",
      dateTo: "Hasta",
      applyDates: "Aplicar fechas",
      tenantChip: (label: string) => `Cuenta: ${label}`,
      actionChip: (label: string) => `Acción: ${label}`,
      dateFromChip: (label: string) => `Desde: ${label}`,
      dateToChip: (label: string) => `Hasta: ${label}`,
      dateChip: (label: string) => `Fecha: ${label}`,
    },
    columns: {
      date: "Fecha",
      operator: "Quién",
      action: "Qué",
      tenant: "Cuenta",
      details: "Detalle",
    },
    actions: {
      tenant_created: "Cuenta creada",
      tenant_status_changed: "Acceso de cuenta",
      tenant_plan_assigned: "Plan asignado",
      tenant_fleet_declared: "Flota declarada",
      tenant_self_serve_registered: "Alta pública",
      tenant_admin_activation_sent: "Activación enviada",
      tenant_admin_activation_resent: "Activación reenviada",
      tenant_admin_activated: "Admin activado",
      tenant_admin_credentials_rotated: "Credenciales rotadas",
      trial_auto_cut: "Corte automático de prueba",
      catalog_import: "Catálogo actualizado",
      subscription_assigned: "Suscripción asignada",
      module_entitled: "Módulo activado",
      module_revoked: "Módulo revocado",
      stamp_pack_granted: "Prepago acreditado",
      saas_invoice_issued: "Cobro emitido",
      saas_invoice_paid: "Cobro pagado",
      saas_invoice_voided: "Cobro anulado",
      saas_invoice_auto_issue_sweep: "Barrido de emisión",
      saas_invoice_auto_charge_sweep: "Barrido de cobro",
      saas_stripe_charge_failed: "Cobro con tarjeta rechazado",
      saas_stripe_charge_requires_action: "Cobro requiere autenticación",
      tenant_approval_policies_viewed: "Reglas de autorización consultadas",
      tenant_viewed: "Cuenta consultada",
      tenant_health_viewed: "Salud de cuenta consultada",
      tenant_usage_viewed: "Uso consultado",
      tenant_subscription_viewed: "Suscripción consultada",
      tenant_q_fact_viewed: "Diagnóstico de facturación consultado",
      tenant_entitlements_viewed: "Módulos consultados",
      tenant_stamp_packs_viewed: "Prepagos consultados",
      tenant_saas_invoices_viewed: "Cobros consultados",
      tenant_saas_invoice_viewed: "Cobro consultado",
      tenant_payment_methods_viewed: "Métodos de pago consultados",
      tenants_listed: "Listado de cuentas consultado",
      platform_metrics_viewed: "Métricas consultadas",
      platform_pulse_viewed: "Hoy consultado",
      platform_ar_listed: "Cobranza consultada",
      platform_ar_close_run_viewed: "Cierre de mes consultado",
      platform_ar_charge_run_viewed: "Cobro automático consultado",
      platform_today_viewed: "Hoy consultado",
      platform_ar_close_summary_viewed: "Cierre del mes consultado",
      platform_ar_aging_viewed: "Antigüedad de saldos consultada",
      platform_ar_counts_viewed: "Conteos de Cobranza consultados",
      platform_billing_reconciliation_viewed: "Conciliación de cobro consultada",
      tenant_demo_seed_applied: "Datos de ejemplo cargados",
      subscription_past_due_auto: "Suscripción → cobro pendiente (auto)",
      subscription_active_restored_auto: "Suscripción → activa (auto)",
    },
    systemOperator: "Sistema",
    selfServeOperator: "Alta pública",
    unknownTenant: "Cuenta desconocida",
    noDetail: "Sin detalle",
    viewTenantAudit: "Historial",
    openTenantAria: (name: string) => `Abrir cuenta ${name}`,
    empty: {
      title: "Sin eventos",
      description: "No hay registros con los filtros actuales.",
      searchTitle: "Sin coincidencias",
      searchDescription:
        "Prueba ampliando el rango de fechas o quitando filtros.",
    },
    error: {
      title: "No se pudo cargar el historial",
      description:
        "Revisa la conexión con la API de plataforma e intenta recargar.",
      retry: "Reintentar",
    },
    metadata: {
      statusChanged: (
        previousStatus: string,
        status: string,
        reason?: string | null,
      ) =>
        reason
          ? `${previousStatus} → ${status} · ${reason}`
          : `${previousStatus} → ${status}`,
      planAssigned: (planCode: string) => `Plan: ${planCode}`,
      tenantCreated: (
        subdomain: string,
        planCode?: string | null,
        adminEmail?: string | null,
      ) =>
        adminEmail
          ? planCode
            ? `${subdomain} · ${planCode} · ${adminEmail}`
            : `${subdomain} · ${adminEmail}`
          : planCode
            ? `${subdomain} · ${planCode}`
            : subdomain,
      catalogImport: (typeCode?: string | null, version?: string | null) =>
        typeCode
          ? version
            ? `${typeCode} v${version}`
            : typeCode
          : "Catálogo actualizado",
      subscriptionAssigned: (planCode: string, status?: string | null) =>
        status ? `Plan: ${planCode} · ${status}` : `Plan: ${planCode}`,
      moduleEntitled: (moduleCode: string) => `Módulo: ${moduleCode}`,
      moduleRevoked: (moduleCode: string) => `Módulo: ${moduleCode}`,
      fleetDeclared: (band?: string | null, units?: number | null) =>
        band
          ? units != null
            ? `Banda ${band} · ${units} unidades`
            : `Banda ${band}`
          : "Flota declarada",
      stampPackGranted: (catalogCode?: string | null) =>
        catalogCode ? `Pack: ${catalogCode}` : "Prepago acreditado",
      selfServeRegistered: (
        subdomain: string,
        planCode?: string | null,
        adminEmail?: string | null,
      ) =>
        adminEmail
          ? planCode
            ? `${subdomain} · ${planCode} · ${adminEmail}`
            : `${subdomain} · ${adminEmail}`
          : planCode
            ? `${subdomain} · ${planCode} · en prueba`
            : `${subdomain} · en prueba`,
      trialAutoCut: (reason?: string | null, planCode?: string | null) => {
        const parts = ["→ Cancelada"];
        if (reason) parts.unshift(reason);
        if (planCode) parts.push(planCode);
        return parts.join(" · ");
      },
      activationSent: (email?: string | null, sendFailed?: boolean) => {
        const base = email ? `Email: ${email}` : "Activación enviada";
        return sendFailed ? `${base} · envío fallido` : base;
      },
      activationResent: (email?: string | null, sendFailed?: boolean) => {
        const base = email ? `Reenviado a ${email}` : "Activación reenviada";
        return sendFailed ? `${base} · envío fallido` : base;
      },
      adminActivated: (email?: string | null) =>
        email ? `Activó: ${email}` : "Admin activado",
      credentialsRotated: (
        email?: string | null,
        resendActivation?: boolean | null,
      ) => {
        const base = email ? `Rotadas · ${email}` : "Credenciales rotadas";
        return resendActivation ? `${base} · reenvío` : base;
      },
      saasInvoiceIssued: (
        periodKey?: string | null,
        totalLabel?: string | null,
      ) => {
        const parts: string[] = [];
        if (periodKey) parts.push(periodKey);
        if (totalLabel) parts.push(totalLabel);
        return parts.length > 0 ? parts.join(" · ") : "Cobro emitido";
      },
      saasInvoicePaid: (
        totalLabel?: string | null,
        method?: string | null,
      ) => {
        const parts: string[] = [];
        if (totalLabel) parts.push(totalLabel);
        if (method) parts.push(method);
        return parts.length > 0 ? parts.join(" · ") : "Cobro pagado";
      },
      saasInvoiceVoided: (reason?: string | null) =>
        reason ? `Anulado · ${reason}` : "Cobro anulado",
      subscriptionPastDueAuto: (overdueCount?: number | null) =>
        overdueCount != null
          ? `Cobro pendiente · ${overdueCount} cobro(s) vencido(s)`
          : "Suscripción → cobro pendiente",
      stripeChargeFailed: (
        amountLabel?: string | null,
        failureCode?: string | null,
      ) => {
        const parts: string[] = [];
        if (amountLabel) parts.push(amountLabel);
        if (failureCode) parts.push(failureCode);
        return parts.join(" · ");
      },
      stripeChargeRequiresAction: (amountLabel: string) => amountLabel,
      demoSeedApplied: (includeDraftTrip: boolean) =>
        includeDraftTrip ? "Con viaje en borrador" : "Sin viaje en borrador",
    },
  },
  ar: {
    title: "Cobros",
    description: "Quién debe, de qué mes y si está atrasado.",
    entityLabelPlural: "cobros",
    navHint: "Cobros",
    columns: {
      tenant: "Cuenta",
      period: "Mes",
      status: "Estado",
      total: "Monto",
      dueDate: "Vence",
      daysOverdue: "Atraso",
      dueAndOverdue: "Vence / atraso",
      method: "Método",
      invoice: "Factura",
      actions: "Acciones",
    },
    status: {
      draft: "Borrador",
      open: "Pendiente",
      paid: "Pagado",
      void: "Anulado",
    },
    views: {
      pending: "Pendientes",
      overdue: "Atrasados",
      all: "Todos",
      exceptions: "Excepciones",
      ariaLabel: "Vista de cobros",
      chipWithCount: (label: string, count: number) => `${label} ${count}`,
      chipAria: (label: string, count: number) => `${label}, ${count}`,
    },
    origin: {
      auto: "Auto-emitido",
      autoHint: "Emitido solo al cerrar el mes",
    },
    skipReasons: {
      NOT_CUSTOMER: "No es una cuenta de cliente",
      SUB_NOT_ELIGIBLE:
        "La suscripción no se cobra (prueba, pausada o cancelada)",
      NO_CUT: "No hay corte de este mes",
      CUT_NO_FLEET: "Sin flota cobrable en ese mes",
      CUT_QUOTE: "El plan exige cotización",
      CUT_ERROR: "El corte de ese mes falló",
      CUT_NOT_BILLABLE: "El corte no está listo para emitir",
      MISSING_PLAN_CODE: "Falta el plan en el corte",
      MODULES_SNAPSHOT_NULL: "El corte no congeló los módulos",
      TOTAL_ZERO: "El monto del mes quedó en cero",
      VOID_HOLD: "Hay un cobro anulado de este mes",
      ISSUE_FAILED: "La emisión automática no creó el cobro",
    },
    closeRun: {
      periodLabel: (period: string) => `Mes ${period}`,
      ranAt: (when: string) => `Corrida ${when}`,
      notYetTitle: "El mes cerrado aún no se emite",
      notYetDescription: "La corrida corre sola al día siguiente del cierre.",
      zeroTitle: "Mes cerrado emitido · 0 excepciones",
      zeroDescription: "Pasa a Pendientes y cobra.",
      actionableTitle: (count: number) =>
        count === 1
          ? "Mes cerrado emitido · 1 excepción"
          : `Mes cerrado emitido · ${count} excepciones`,
      actionableDescription:
        "Hay excepciones que no se emitieron solas.",
      actionableOnExceptions: "Estas filas no se emitieron solas.",
      viewExceptions: "Ver excepciones",
      csvCaption: "El CSV es para el CFDI fuera.",
      loading: "Consultando el cierre del mes…",
      errorTitle: "No se pudo cargar el cierre del mes",
      errorDescription: "Intenta recargar. Los cobros de abajo siguen disponibles.",
    },
    chargeRun: {
      ranAt: (when: string) => `Corrida ${when}`,
      notYetTitle: "Aún no corre el cobro automático",
      notYetDescription:
        "Si hay cargo pendiente y tarjeta, Ops intenta cobrar solo.",
      ranTitle: "Cobro automático",
      countsLine: (counts: {
        charged: number;
        noPaymentMethod: number;
        failed: number;
        requiresAction: number;
        processing: number;
      }) => {
        const parts: string[] = [
          counts.charged === 1 ? "1 cobrado" : `${counts.charged} cobrados`,
        ];
        if (counts.noPaymentMethod > 0) {
          parts.push(
            counts.noPaymentMethod === 1
              ? "1 sin tarjeta"
              : `${counts.noPaymentMethod} sin tarjeta`,
          );
        }
        if (counts.failed > 0) {
          parts.push(
            counts.failed === 1 ? "1 falló" : `${counts.failed} fallaron`,
          );
        }
        if (counts.requiresAction > 0) {
          parts.push(
            counts.requiresAction === 1
              ? "1 por confirmar"
              : `${counts.requiresAction} por confirmar`,
          );
        }
        if (counts.processing > 0) {
          parts.push(
            counts.processing === 1
              ? "1 procesando"
              : `${counts.processing} procesando`,
          );
        }
        return parts.join(" · ");
      },
      attentionDescription:
        "Hay cargos que no se cobraron solos. Revisa Pendientes.",
      attentionOnPending:
        "Cobra a mano o espera el siguiente intento automático.",
      zeroDescription: "La última corrida no dejó cargos por atender.",
      viewPending: "Ver pendientes",
      loading: "Consultando la última corrida de cobro…",
      errorTitle: "No se pudo cargar la corrida de cobro",
      errorDescription:
        "Intenta recargar. Los cobros de abajo siguen disponibles.",
    },
    chargeChip: {
      charged: "Cobrado",
      noPaymentMethod: "Sin tarjeta",
      failed: "Falló",
      requiresAction: "Confirmar tarjeta",
      processing: "Procesando",
    },
    exceptions: {
      emptyNotRanTitle: "Aún no corre la emisión",
      emptyNotRanDescription:
        "Cuando corra el job verás aquí solo las excepciones accionables.",
      emptyZeroTitle: "Sin excepciones",
      emptyZeroDescription:
        "El mes cerrado ya se emitió. Ve a Pendientes para cobrar.",
      emptyTitle: "Sin excepciones",
      emptyDescription: "No hay excepciones accionables con los filtros actuales.",
      columns: {
        tenant: "Cuenta",
        reason: "Motivo",
        amount: "Monto",
        actions: "Acciones",
      },
    },
    filters: {
      showFilters: "Filtros",
      status: "Estado",
      statusAll: "Todos",
      periodKey: "Mes de cobro",
      periodKeyPlaceholder: "Elegir mes",
      periodChip: (label: string) => `Mes: ${label}`,
      minDaysOverdue: "Días de atraso mín.",
      overdueNone: "Sin mínimo",
      tenant: "Cuenta",
      tenantPlaceholder: "Buscar cuenta…",
      tenantEmpty: "No hay cuentas con ese nombre",
      tenantClear: "Quitar filtro de cuenta",
      tenantSearching: "Buscando…",
      tenantChip: (label: string) => `Cuenta: ${label}`,
    },
    actions: {
      issue: "Nuevo cobro",
      issueDraft: "Emitir",
      issueDraftSubmitting: "Emitiendo…",
      issueDraftSuccess: "Cobro emitido",
      issueDraftError: "No se pudo emitir el cobro",
      markPaid: "Registrar pago",
      chargeStripe: "Cobrar con Stripe",
      void: "Anular",
      viewTenant: "Ver cuenta",
      viewAr: "Ver en Cobros",
      menuAria: "Acciones del cobro",
    },
    empty: {
      title: "Sin cobros",
      description: "No hay cobros con los filtros actuales.",
    },
    error: {
      title: "No se pudieron cargar los cobros",
      description: "Intenta recargar en un momento.",
    },
    readOnlyAlert:
      "Tu rol es de solo lectura: puedes consultar los cobros, pero no emitir ni cobrar.",
    refreshToast: "Cobros actualizados",
    refreshAria: "Actualizar lista",
    card: {
      title: "Cobros",
      description: "Cargos de esta cuenta · últimos 12 meses.",
      loading: "Cargando…",
      emptyTitle: "Sin cobros",
      empty: "Aún no hay cobros emitidos.",
      paidCaption: "Cobrado",
      viewAll: "Ver todos en Cobros",
      openBadge: (n: number) =>
        n === 1 ? "1 cobro pendiente" : `${n} cobros pendientes`,
      daysOverdue: (n: number) =>
        n === 1 ? "1 día de atraso" : `${n} días de atraso`,
      closeExportTitle: "Cierre del mes",
      closeExportDescription:
        "CSV del periodo cerrado para el CFDI fuera. El cobro del mes se emite solo.",
      skipBannerTitle: "Este mes no se emitió solo",
      skipBannerPolicy:
        "No se emite cobro por política. El 1:1 tampoco aplica.",
      closePeriodLabel: "Mes de cierre",
      closePeriodPlaceholder: "2026-07",
      exportClose: "Exportar cierre",
      exportCloseSuccess: "Cierre descargado",
      exportCloseError: "No se pudo exportar el cierre",
      exportCloseNotClosed:
        "Solo periodos cerrados. El mes en curso es estimado (card Este mes).",
      exportCloseInvalidPeriod: "Usa el formato AAAA-MM (ej. 2026-07).",
      /** Badge tarjeta SaaS (ADR-0076) — no CFDI de flete. */
      cardOnFile: (last4: string) => `Tarjeta ••${last4}`,
      cardMissing: "Sin tarjeta",
      cardLoading: "Tarjeta…",
      chargeNeedsCard:
        "La cuenta no tiene tarjeta guardada para cargos de suscripción. Pídele que la agregue en Ajustes → Suscripción.",
    },
    chargeStripe: {
      title: "Cobrar con Stripe",
      description:
        "Cargo de suscripción SaaS Boeltech a la tarjeta guardada de la cuenta. No es un cobro de flete ni CFDI de viaje.",
      amountLabel: "Monto a cobrar",
      amountHint: "Igual al saldo pendiente del cobro (no editable).",
      cardLabel: "Tarjeta",
      cardMissing:
        "Sin tarjeta predeterminada. No se puede cobrar hasta que la cuenta guarde un método de pago.",
      cancel: "Cancelar",
      submit: "Confirmar cobro",
      submitting: "Cobrando…",
      authenticating: "Confirmando autenticación…",
      success: "Cargo de suscripción registrado",
      requiresAction:
        "El banco pide que el cliente confirme el pago. Reenvía el enlace de pago.",
      processing: "sin respuesta de Stripe · consultando",
      failed: "No se pudo completar el cargo de suscripción.",
      error: "No se pudo cobrar con Stripe",
      gatewayUnavailable:
        "Cobro con Stripe no está configurado en este entorno.",
    },
    closeHint:
      "El cobro del mes cerrado se emite solo. El CSV sigue siendo para el CFDI fuera.",
    issue: {
      title: "Nuevo cobro del mes",
      description:
        "Se calcula el monto del mes cerrado y se crea el cobro pendiente.",
      periodKey: "Mes a emitir",
      periodPlaceholder: "2026-07",
      periodKeyClosedOnly:
        "Solo meses cerrados. El mes en curso es estimado (card Este mes).",
      initialStatus: "Estado inicial",
      statusOpen: "Emitida (pendiente de cobro)",
      statusDraft: "Borrador",
      statusDraftHint:
        "El borrador no aparece como pendiente de cobro hasta que lo emitas.",
      notes: "Notas",
      dueDays: "Días para pagar",
      preview: "Monto del mes",
      previewLoading: "Calculando…",
      previewFailed: "El monto de este mes no está disponible.",
      previewHint: "Indica un mes cerrado para ver el monto.",
      subtotal: "Subtotal",
      iva: "Impuestos",
      total: "Total",
      cancel: "Cancelar",
      submit: "Emitir cobro",
      submitDraft: "Guardar borrador",
      submitting: "Emitiendo…",
      submittingDraft: "Guardando…",
      success: "Cobro emitido",
      successDraft: "Borrador guardado",
      error: "No se pudo emitir el cobro",
      errorDraft: "No se pudo guardar el borrador",
      afterVoidNotice:
        "El cobro de este mes está anulado. Revisa el monto del corte antes de emitir. El job automático no reemite un periodo que ya tuvo cobro.",
      adjustment: {
        checking: "Revisando si este cobro se puede ajustar…",
        checkFailed:
          "No pudimos revisar los cobros de esta cuenta. Reintenta antes de emitir.",
        activeInvoice:
          "La lista muestra un cobro activo de este mes. Reintenta para actualizarla. Si sigue activo, revísalo en Cobranza: no se puede emitir otro.",
        cutFailed:
          "No puedes continuar sin el monto del mes. Reintenta; si sigue igual, repórtalo.",
        retry: "Reintentar",
        unavailable:
          "El ajuste no está disponible para este mes. El cobro saldría completo.",
        intro:
          "Ajustar este cobro (opcional). Se conservan el precio por motriz y los timbres incluidos del corte.",
        motrices: "Motrices a cobrar",
        motricesHint: (count: number) =>
          `El corte contó ${count}. Déjalo vacío para cobrar todas.`,
        discount: "Descuento (%)",
        discountHint: "Se aplica solo al cargo por motrices, antes de IVA.",
        reason: "Motivo del ajuste",
        reasonHint: "Queda en la bitácora. El cliente no lo ve.",
        discountLine: (percent: number) =>
          `Descuento del ${percent} % sobre el cargo por motrices`,
        errors: {
          motricesFormat: "Escribe un número entero.",
          discountFormat: "Escribe un número con punto y hasta 2 decimales.",
          exceedsCut: (count: number) =>
            `No puedes cobrar más motrices de las que contó el corte (${count}).`,
          unitNotExact:
            "El cargo del corte no se divide exacto entre sus motrices. Usa solo el descuento.",
          noEffect:
            "El ajuste no cambia el cobro o lo deja en cero. Revisa las motrices y el descuento.",
        },
      },
    },
    markPaid: {
      methods: {
        manual: "Manual",
        spei: "Transferencia",
        card_external: "Tarjeta",
        other: "Otro",
        stripe: "Tarjeta",
      },
    },
    void: {
      title: (folio: string | null | undefined) =>
        folio ? `Anular el cobro ${folio}` : "Anular el cobro",
      whoLine: (
        account: string | null | undefined,
        amount: string,
        period: string,
      ) =>
        [account?.trim() || null, amount, period].filter(Boolean).join(" · "),
      changesLabel: "Qué cambia",
      keepsLabel: "Qué no cambia",
      changes: {
        voided: "El cobro pasa a Anulado y deja de contar en Por cobrar.",
        stripeStops: "Stripe deja de reintentar el cargo.",
        discardPending:
          "Si había una factura pendiente de timbrar, se descarta (sin cancelación ante el SAT).",
        cancelNoOp:
          "Su factura timbrada se cancela ante el SAT con motivo 03 (operación no realizada), sin sustituto.",
      },
      keeps: [
        "El historial del cobro, sus intentos de pago y el XML de la factura cancelada (si aplica).",
        "El acceso de la cuenta.",
      ],
      irreversibleTitle: "No se puede deshacer",
      irreversibleText:
        "Un cobro anulado no vuelve a Pendiente y no se puede reactivar.",
      /** Solo si el mes no tuvo factura: si la tuvo, ya no se puede volver a emitir. */
      irreversibleIssueAgain: " Para cobrar hay que emitir uno nuevo.",
      irreversibleOverThreshold:
        " Por ser más de $1,000, el SAT pide que el cliente acepte la cancelación: la factura puede seguir vigente o en revisión.",
      reason: "Motivo",
      reasonAuditHint: "queda en Auditoría",
      reasonCodes: {
        service_not_provided: "El servicio no se dio",
        duplicate: "Duplicado",
        other: "Otro",
      },
      reasonNoBalanceSuffix: " · no deja saldo a pagar",
      detail: "Detalle",
      detailPlaceholder: "Detalle (obligatorio si eliges Otro)",
      noReissue: "Si anulas, este mes ya no se podrá volver a emitir desde aquí.",
      satHint03:
        "Ante el SAT: 03 · no se llevó a cabo la operación (sin factura sustituta).",
      confirmCheck: "Entiendo que este cobro no se puede recuperar.",
      cancel: "Cancelar",
      submit: (folio: string | null | undefined) =>
        folio ? `Anular ${folio}` : "Anular cobro",
      submitting: "Anulando…",
      success: "Cobro anulado",
      error: "No se pudo anular el cobro",
      voidedTitle: "El cobro se anuló",
      voidedPending: "La cancelación ante el SAT quedó pendiente y se reintenta sola.",
      openInvoice: "Abrir factura",
      /** El cobro se corrigió, pero su factura no se timbró. */
      correctedHeld: {
        title: "El cobro se corrigió, pero su factura quedó detenida",
        description:
          "La factura anterior ya está cancelada en el SAT, así que la nueva no se timbró. Abre la factura para ver qué sigue.",
      },
      correctedWaitingSat: {
        title: "El cobro se corrigió y su factura está en espera",
        description: (minutes: number | null) =>
          `El SAT no confirmó el estado de la factura anterior. Volveremos a consultar ${originalCheckWhen(minutes)}.`,
      },
      correctedWaitingCancellation: {
        title: "El cobro se corrigió y su factura está en espera",
        description:
          "La factura anterior tiene una cancelación en proceso en el SAT. La nueva espera hasta saber si se cancela.",
      },
      hasStampedPayments:
        "No se puede anular: este cobro ya tiene un pago. Si hay que devolver el dinero de un pago con tarjeta, haz la devolución en Stripe; la nota de crédito se genera sola. Si pagó por transferencia, pide a tu contador que haga la nota de crédito.",
    },
    closeExternal: {
      title: (folio: string | null) =>
        folio
          ? `Cerrar la factura del cobro ${folio} sin timbrarla`
          : "Cerrar la factura del cobro sin timbrarla",
      submit: "Cerrar sin timbrar",
      submitting: "Cerrando…",
      cancel: "Cancelar",
      changesLabel: "Qué cambia",
      changes: [
        "La factura detenida se cierra y no se timbra, aunque se corrija el RFC.",
        "El cobro queda como Facturado por fuera, con el folio fiscal que captures.",
        "Si después hay una devolución, la nota de crédito la hace tu contador.",
      ],
      keepsLabel: "Qué no cambia",
      keeps: [
        "El cobro sigue pagado.",
        "La factura hecha a mano no se modifica ni se revisa en el SAT.",
      ],
      irreversibleTitle: "No se puede deshacer",
      irreversibleText: "Revisa el folio fiscal: no se puede cambiar después.",
      uuid: "Folio fiscal (UUID) de la factura hecha a mano",
      uuidError: "Escribe el folio fiscal completo, con guiones.",
      reason: "Motivo",
      reasonAuditHint: "queda en Auditoría",
      reasonError: "Escribe el motivo, de 10 a 500 caracteres.",
      confirmCheck: "Entiendo que esta factura no se podrá timbrar.",
      confirmError: "Confirma que entiendes que esta factura no se podrá timbrar.",
      success: "Factura cerrada sin timbrar",
      creditNotesDiscarded: (n: number) =>
        n === 1
          ? "Había una nota de crédito pendiente y se descartó. Pide a tu contador que la haga a mano."
          : `Había ${n} notas de crédito pendientes y se descartaron. Pide a tu contador que las haga a mano.`,
      closed: (date: string, uuid: string) =>
        `Esta factura se cerró sin timbrar el ${date}. El cobro se facturó a mano con el folio fiscal ${uuid}. Si hay una devolución, la nota de crédito la hace tu contador.`,
    },
    /**
     * Textos temporales mientras «Cerrar sin timbrar» no cubra este caso. Al publicarlo se
     * cambian por los definitivos, ya aprobados (software-factory, pedido
     * 2026-12-21-facturas-saas-boeltech, textos-hs83-liberar-temporales.md):
     * - otherInvoiceStep (B3): ¿Ya hay otra factura vigente y correcta de este cobro? No timbres esta: usa «Cerrar sin timbrar» con el folio fiscal de la otra.
     * - readOnly (B7): Puedes reunir el acuse y la búsqueda en el SAT. Liberar o cerrar lo hace el propietario de la plataforma.
     * - releaseHint (B11): Elige según lo que viste en el SAT.
     * - substitutedReason (D1): No se puede liberar: el acuse dice que otra factura sustituye a la anterior. Búscala con ese folio. Si es de este cobro y está bien, usa «Cerrar sin timbrar». Si no, consulta a tu contador.
     * - otherActive (D4): No se puede liberar: quedarían dos facturas del mismo cobro. Si la otra está bien, usa «Cerrar sin timbrar». Si tiene un error, consulta a tu contador.
     * - rfcChanged (F4): El RFC de la cuenta no es el de la factura anterior, así que esta no se puede liberar. Si el de la cuenta está mal, corrígelo primero. Si el correcto es el nuevo, tu contador hace la factura a mano, con relación 04 a la anterior, y después usas «Cerrar sin timbrar».
     */
    heldCfdi: {
      otherInvoiceStep:
        "¿Ya hay otra factura vigente y correcta de este cobro? No timbres esta: déjala detenida, guarda el folio fiscal de la otra y atiende el cobro a mano con tu contador. Si la otra es a crédito, cada pago lleva un complemento hecho a mano, a más tardar el día 5 del mes siguiente al pago. La consola no te avisará.",
      readOnly:
        "Puedes reunir el acuse y la búsqueda en el SAT. Liberar lo hace el propietario de la plataforma.",
      releaseHint:
        "Libérala solo si se cumple el paso 2.",
      substitutedReason:
        "No se puede liberar: el acuse dice que otra factura sustituye a la anterior. Búscala con ese folio. Esta sigue detenida: atiende el cobro a mano con tu contador.",
      otherActive:
        "No se puede liberar: quedarían dos facturas del mismo cobro. Esta sigue detenida: atiende el cobro a mano con tu contador.",
      rfcChanged:
        "El RFC de la cuenta no es el de la factura anterior, así que esta no se puede liberar. Si el de la cuenta está mal, corrígelo primero. Si el correcto es el nuevo, tu contador hace la factura a mano, con relación 04 a la anterior, y esta sigue detenida. Si esa factura es a crédito, cada pago lleva un complemento hecho a mano, a más tardar el día 5 del mes siguiente al pago. La consola no te avisará.",
    },
    releaseCfdi: {
      heldTitle: "Factura detenida",
      nextLabel: "Qué sigue",
      releaseStep:
        "¿No hay otra, ni vigente ni cancelada, la anterior se canceló con motivo 02 o 03 y el servicio sí se dio? Usa «Liberar para timbrar».",
      otherCaseStep: "¿Es otro caso o no sabes el motivo? Déjala detenida y consulta a tu contador.",
      reasonSource:
        "El motivo está en el acuse de la solicitud de cancelación. Lo descarga el emisor en el Portal del SAT.",
      replaces: "Sustituye a",
      replacesValue: (seriesFolio: string) => `${seriesFolio} · cancelada`,
      summary: (folio: string | null, chargeStatus: string | null) =>
        [folio ? `cobro ${folio}` : null, chargeStatus].filter(Boolean).join(", "),
      charge: { paid: "pagado", unpaid: "por cobrar" },
      releasedToday: (name: string, time: string) =>
        `La liberó ${name} hoy a las ${time}. Está en cola de timbrado. Si hoy no se timbra, se detiene otra vez.`,
      expired: (date: string) =>
        `La liberación del ${date} venció sin que se timbrara. Alguien pudo hacer otra factura mientras tanto: repite la búsqueda en el Portal del SAT antes de liberarla de nuevo.`,
      submit: "Liberar para timbrar",
      submitting: "Liberando…",
      cancel: "Cancelar",
      title: (folio: string | null) =>
        folio ? `Liberar la factura del cobro ${folio}` : "Liberar la factura del cobro",
      intro:
        "Libérala solo si confirmaste que no hay otra factura de este cobro, ni vigente ni cancelada. Si ya hay una vigente, quedarían dos.",
      changesLabel: "Qué cambia",
      changes: [
        "La factura vuelve a la cola de timbrado y saldrá ligada a la anterior, ya cancelada.",
        "La liberación vale solo hoy, hasta las 23:59 del centro de México. Si hoy no se timbra, tendrás que confirmarlo de nuevo.",
      ],
      keepsLabel: "Qué no cambia",
      keeps: ["El cobro, su monto y sus pagos."],
      previewLabel: "Con qué datos saldría",
      paymentMethod: { PUE: "de contado", PPD: "a crédito" },
      /** El cobro ya se devolvió completo: según si las notas de crédito salen solas o falta alguna. */
      fullRefund: {
        queued: (registeredOn: string) =>
          `Este cobro se devolvió completo; la devolución se registró el ${registeredOn}. Libera solo si el servicio se dio y la devolución fue un descuento: saldrá la factura por el total y después la nota de crédito por lo devuelto. Si el servicio no se dio o el cliente aún debe el cobro, no la liberes: consulta a tu contador.`,
        missing: (registeredOn: string) =>
          `Este cobro se devolvió completo; la devolución se registró el ${registeredOn}. Libera solo si el servicio se dio y la devolución fue un descuento: saldrá la factura por el total, pero la consola no hará la nota de crédito de todo o parte de lo devuelto. En cuanto se timbre, pide a tu contador que haga a mano la que falte, ese mismo día. Si el servicio no se dio o el cliente aún debe el cobro, no la liberes: consulta a tu contador.`,
      },
      yearCrossing: (source: "original" | "payment", year: number, issueYear: number) =>
        `Esta factura cruza de año: ${source === "original" ? "la anterior" : "el pago"} es de ${year} y esta saldría con fecha de ${issueYear}. Avisa a quien presenta tus declaraciones y al cliente: puede afectar su deducción.`,
      irreversibleTitle: "Una vez timbrada, no se puede deshacer aquí",
      irreversibleText: "Una factura timbrada solo se quita cancelándola ante el SAT.",
      reason: "¿Con qué motivo se canceló la anterior?",
      reasonHelp: "Está en el acuse de la solicitud de cancelación.",
      reasons: [
        { value: "01", label: "01 · con errores, sustituida por otra factura" },
        { value: "02", label: "02 · con errores, sin otra factura que la sustituya" },
        { value: "03", label: "03 · no se llevó a cabo la operación" },
        { value: "04", label: "04 · factura global" },
        { value: "unknown", label: "No lo sé" },
      ],
      reasonError: "Elige el motivo que dice el acuse.",
      ackRef: "Dónde guardaste el acuse",
      ackRefHelp: "Nombre del archivo o carpeta. Aquí no se sube.",
      ackRefError: "Escribe dónde guardaste el acuse, de 5 a 200 caracteres.",
      search: "¿Qué salió hoy en la búsqueda del Portal del SAT?",
      searchHelp:
        "El emisor busca las facturas emitidas al cliente desde la fecha de la anterior hasta hoy. Incluye las canceladas; no cuentes la anterior. Si cambió el RFC, busca con los dos.",
      searchResults: [
        { value: "none", label: "No hay otra factura de este cobro, ni vigente ni cancelada" },
        { value: "other_active", label: "Hay otra, y está vigente" },
        { value: "other_cancelled", label: "Hay otra, y está cancelada" },
      ],
      searchError: "Elige qué salió en la búsqueda.",
      searchRef: "Dónde guardaste la captura de la búsqueda",
      searchRefHelp: "Debe mostrar la fecha de hoy.",
      searchRefError: "Escribe dónde guardaste la captura, de 5 a 200 caracteres.",
      proof: "Qué comprueba que el servicio sí se dio",
      proofHelp: "Por ejemplo, el uso de la cuenta en ese mes.",
      proofError: "Escribe qué comprueba el servicio, de 10 a 500 caracteres.",
      noOtherInProgress: "Nadie está por hacer otra factura a mano. Lo confirmé con el emisor y su contador.",
      serviceGiven: "El servicio se dio y el cobro sigue activo.",
      dataCorrect: "Los datos del cliente, el importe y la forma de pago son correctos hoy.",
      accountantNotified: "Ya avisé al contador que se usó el motivo 03 aunque el servicio sí se dio.",
      confirmError: "Confirma este punto para liberar la factura.",
      serviceGivenError:
        "Confírmalo para liberar. Si el servicio no se dio, no la liberes: anula el cobro con el motivo de servicio no dado. Si ya está pagado, consulta a tu contador.",
      globalReason:
        "No se puede liberar: el motivo 04 es para facturas globales y no debería aparecer aquí. Consulta a tu contador.",
      unknownReason:
        "Sin el motivo no se puede liberar. Pide al emisor el acuse de la solicitud de cancelación.",
      otherCancelled:
        "No se puede liberar: la nueva tendría que indicar que sustituye a esa otra factura, y esta indica la anterior. Consulta a tu contador.",
      success: { title: "Factura liberada por hoy", description: "Quedó en cola de timbrado. Si hoy no se timbra, tendrás que confirmarlo de nuevo." },
      errors: {
        notHeld:
          "Esta factura ya no está detenida por este motivo. Actualiza la página y revisa su estado.",
        originalNotCancelled:
          "El SAT todavía no muestra cancelada la factura anterior, así que esta no se puede liberar.",
        stampUnconfirmed: "Falta confirmar si esta factura se timbró. No se puede liberar hasta saberlo.",
        chargeInactive: "Este cobro ya no está activo. Su factura no se puede liberar.",
        reasonNotAllowed: "Solo se puede liberar si la anterior se canceló con motivo 02 o 03.",
        missingData: "Faltan datos para liberar la factura. Revisa los campos.",
        alreadyReleased: "Esta factura ya se liberó hoy y está en cola de timbrado.",
        dayChanged: "Ya es otro día. Repite la búsqueda en el Portal del SAT y confirma de nuevo.",
        ownerOnly: "Solo el propietario de la plataforma puede liberar esta factura.",
        accountNotEnabled:
          "La emisión no está activa para esta cuenta, así que la factura no saldría hoy. Actívala antes de liberarla.",
      },
    },
  },
  roles: {
    platform_owner: "Propietario plataforma",
    platform_support: "Soporte plataforma",
  },
} as const;
