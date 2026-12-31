import type { TenantGraceStatus } from "../utils/billingGrace";

/** Fecha límite ya pasada; `null` si aún no pasa o no hay fecha. */
function gracePassedText(deadlineLabel: string, status: TenantGraceStatus): string | null {
  if (!deadlineLabel || status === "upcoming") return null;
  return status === "overdue"
    ? `Puedes seguir operando y facturando con normalidad. Tu pago venció el ${deadlineLabel}; regularízalo lo antes posible.`
    : "Puedes seguir operando y facturando con normalidad. Regulariza el pago lo antes posible.";
}

export const billingCopy = {
  page: {
    sectionTitle: "Tu plan",
    title: "Tu plan",
    description:
      "Cobro por motriz, bolsa del mes y saldo pendiente, si hay.",
    /** Regreso contextual desde avisos / paywall (`state.from` + `fromLabel`). */
    backTo: (fromLabel: string) => `Volver a ${fromLabel}`,
  },
  /** Secciones colapsables bajo el resumen (D4 / FS1). */
  sections: {
    paymentMethod: {
      title: "Cómo pagas",
      expand: "Mostrar",
      collapse: "Ocultar",
    },
    planDetail: {
      title: "Detalle del plan",
      description:
        "Tu cobro por motriz, complementos, bolsa de timbres y desglose del mes.",
      expand: "Mostrar",
      collapse: "Ocultar",
    },
    history: {
      title: "Cargos y facturas",
      description: "Cada mes cobrado, con su factura.",
      expand: "Mostrar",
      collapse: "Ocultar",
    },
  },
  /**
   * FS9 — se retira el aviso «no son CFDI». Clave retenida vacía por
   * compat de tests históricos hasta que se actualicen.
   */
  payZone: {
    saasDisclaimer: "",
  },
  /** Resumen unificado above-the-fold (D1) + próximo cobro (FS7). */
  planSummary: {
    loading: "Cargando plan…",
    /** Plan flat (sin $/motriz): subtotal muted; estimado sigue siendo el héroe. */
    flatPriceLabel: "Cargo del plan",
    /** Misma etiqueta operativa que costs.totalLabel (hero del estimado). */
    estimatedLabel: "Estimado a pagar",
    estimatedHint: "Incluye impuestos",
    quotePending: "Pendiente de cotización Boeltech",
    stampsLabel: "Bolsa de timbres",
    nextCharge: (dateLabel: string, cardLabel: string | null, email: string | null) => {
      if (cardLabel && email) {
        return `Se cobra el ${dateLabel} a tu ${cardLabel} y te llega su factura a ${email}.`;
      }
      if (cardLabel) {
        return `Se cobra el ${dateLabel} a tu ${cardLabel}.`;
      }
      if (email) {
        return `Próximo cobro el ${dateLabel}. Te llega la factura a ${email}.`;
      }
      return `Próximo cobro el ${dateLabel}.`;
    },
  },
  /** FS3–FS4 · receptor fiscal de la suscripción. */
  fiscalReceiver: {
    cardTitle: "A quién te facturamos",
    cardDescription:
      "Datos con los que Boeltech factura tu suscripción. Aplican a todas las suscripciones de tu cuenta.",
    badgeComplete: "Completos",
    badgeIncomplete: "Incompletos",
    loading: "Cargando datos fiscales…",
    unavailable: "No pudimos mostrar los datos fiscales.",
    empty: "Aún no hay datos fiscales de facturación para tu cuenta.",
    edit: "Editar",
    completeCta: "Completar datos",
    view: "Ver datos",
    readOnlyHint:
      "Solo consulta. Pide a un administrador que complete o corrija estos datos.",
    copyFromCompanyTitle: "Usar los de «Datos para facturar»",
    copyFromCompanyHint:
      "Copia RFC, razón social, régimen y código postal de tu empresa emisora. Puedes cambiarlos antes de guardar.",
    copyFromCompanyCta: "Copiar",
    copyFromCompanyDone: "Copiados. Revisa y guarda.",
    copyFromCompanyUnavailable:
      "No pudimos leer los datos de la empresa. Complétalos a mano.",
    fields: {
      legalName: "Razón social",
      rfc: "RFC",
      postalCode: "CP fiscal",
      taxRegime: "Régimen",
      cfdiUse: "Uso",
      billingEmail: "Correo",
    },
    billingEmailEmpty: "Sin correo de facturación",
    saveSuccessComplete: "Datos fiscales guardados",
    saveError: "No se pudieron guardar los datos fiscales",
    /** FS3 — línea bajo el badge cuando el GET trae `errors[]` de `legal_name`. */
    reviewLegalName: "Revisa la razón social",
    /** FS4 — Sheet alineado al artboard Operate-Plan-DatosSheet (F8 · P2–P5). */
    sheet: {
      eyebrow: "Tu plan",
      title: "A quién te facturamos",
      description: "Los usa Boeltech para facturar tu suscripción.",
      intro:
        "Copia los datos tal como aparecen en tu constancia de situación fiscal. Aplican a todas las suscripciones de tu cuenta y a las facturas que se emitan desde ahora; las ya emitidas no cambian.",
      sectionReceiver: "A quién se factura",
      sectionDelivery: "Dónde la recibes",
      fields: {
        rfc: "RFC",
        postalCode: "Código postal fiscal",
        postalCodeNote: "Domicilio fiscal",
        legalName: "Razón social",
        taxRegime: "Régimen fiscal",
        cfdiUse: "Para qué se usa la factura",
        cfdiUseNote: "Uso CFDI",
        billingEmail: "Correo para recibir facturas",
      },
      placeholders: {
        postalCode: "5 dígitos",
        taxRegime: "Elige el de tu constancia",
        cfdiUse: "Elige el uso",
      },
      hints: {
        legalName:
          "Sin «SA de CV» ni otro régimen de sociedad, como en la constancia.",
        cfdiUse: "Si no sabes cuál, deja G03.",
        billingEmail:
          "Llegan PDF y XML de cada factura, nota de crédito y comprobante de pago.",
      },
      missing: "Falta.",
      missingPostalCode: "Falta. Es el código postal de tu constancia.",
      strippedSuffix: (suffix: string) =>
        `Quitamos «${suffix}». Confírmalo con tu constancia de situación fiscal.`,
      undoStrip: "Deshacer",
      legalNameSuffixWarning: (suffix: string) =>
        `Parece incluir el régimen societario («${suffix}»). En la constancia va sin él.`,
      missingCount: (n: number) =>
        n === 1 ? "Falta 1 dato" : `Faltan ${n} datos`,
      reviewMany: (n: number) => `Revisa ${n} datos marcados`,
      /** VIS P2-3 — con un solo error el detalle ya está en el campo. */
      reviewOne: "Revisa el dato marcado",
      /** Q19 — el GET del receptor falló. */
      loadError: "No pudimos cargar tus datos fiscales.",
      loadErrorHint: "Revisa tu conexión e inténtalo de nuevo.",
      retry: "Reintentar",
      /** VIS P2-5 — solo lectura: dato sin capturar. */
      readOnlyEmpty: "Sin capturar",
      cancel: "Cancelar",
      close: "Cerrar",
      save: "Guardar datos",
      saving: "Guardando…",
    },
  },
  /** FS5 — aviso al final del orden de avisos. */
  missingFiscal: {
    title: "Faltan datos para facturar tu suscripción",
    description:
      "Sin los datos fiscales completos, Boeltech no puede emitir tus facturas. Tu cobro y tu operación siguen normales.",
    cta: "Completar datos",
  },
  /** FS5 (F8b · P4) — no falta nada pero el validador marca `errors[]`. */
  reviewFiscal: {
    title: "Revisa los datos para facturar tu suscripción",
    description:
      "Hay un dato que Boeltech no puede usar para emitir tus facturas. Tu cobro y tu operación siguen normales.",
    cta: "Revisar datos",
  },
  /** Aviso único de la parte superior: se muestra solo el primero que aplique. */
  notices: {
    noPlan: {
      title: "Tu empresa no tiene un plan activo",
      description:
        "Sin un plan activo no puedes crear viajes ni facturar. Escríbenos para activarlo; entretanto puedes entrar y consultar esta página.",
    },
    accessDenied: {
      title: "No puedes ver tu plan",
      description:
        "Tu usuario no tiene permiso para consultar el plan de la empresa. Si necesitas ese acceso, pide ayuda a un administrador.",
    },
    /**
     * Soft-gate sin `billing.read` (p. ej. Gerente por URL): estado operativo
     * vía `/billing/access`, sin cobro ni detalle comercial.
     */
    noCommercialAccess: {
      title: "Sin acceso al detalle del plan",
      description:
        "Tu usuario no puede consultar cobros, métodos de pago ni el detalle comercial. Si necesitas ese acceso, pide ayuda a un administrador.",
    },
    blocked: {
      title: "Tu plan está pausado o cancelado",
      description:
        "Mientras esté en este estado no puedes crear viajes ni facturar. Escríbenos para reactivarlo.",
    },
    /** @deprecated Surfacer de saldo = BillingArrearsCard (D3); copy retenido por compat de tests históricos. */
    arrears: {
      title: "Saldo pendiente",
      description: (args: {
        totalLabel: string;
        periodsLabel: string;
        dueOrOverdueLabel: string;
      }) =>
        `Tienes un saldo de ${args.totalLabel} por mes(es) ${args.periodsLabel}. ${args.dueOrOverdueLabel} Puedes seguir operando y facturando con normalidad; contacta a Boeltech para regularizar.`,
      dueOn: (dateLabel: string) =>
        dateLabel
          ? `Vence el ${dateLabel}.`
          : "Consulta la fecha de vencimiento abajo.",
      overdueBy: (days: number) =>
        days === 1
          ? "Venció hace 1 día."
          : `Venció hace ${days} días.`,
    },
    pastDue: {
      title: "Pago pendiente",
      description: (deadlineLabel: string, status: TenantGraceStatus = "upcoming") =>
        gracePassedText(deadlineLabel, status) ??
        (deadlineLabel
          ? `Puedes seguir operando y facturando con normalidad. Regulariza el pago con Boeltech antes del ${deadlineLabel}.`
          : "Puedes seguir operando y facturando con normalidad. Contacta a Boeltech para regularizar el pago."),
      softCapNote:
        "Si agotas los timbres del plan, puedes seguir emitiendo; el excedente se suma al estimado del mes.",
    },
    trialExhausted: {
      title: "Se acabaron los timbres de tu prueba",
      description: (included: number) =>
        included === 1
          ? "Usaste el único timbre de la prueba. Ya no puedes facturar hasta activar tu plan."
          : `Usaste los ${included} timbres de la prueba. Ya no puedes facturar hasta activar tu plan.`,
    },
    trialEnded: {
      title: "Tu prueba llegó a su fecha de fin",
      description: (date: string) =>
        `La fecha de fin registrada es ${date}. El timbrado puede quedar bloqueado; escríbenos para activar tu plan y evitar perder el acceso operativo.`,
    },
    stampsExhausted: {
      title: "Se acabaron los timbres del mes",
      description: (runOutSentence: string) =>
        runOutSentence ||
        "Escríbenos para saber cómo seguir facturando este mes.",
    },
    stampsLow: {
      title: "Te quedan pocos timbres este mes",
      description: (remaining: number) =>
        remaining === 1
          ? "Te queda 1 timbre en la bolsa del mes."
          : `Te quedan ${remaining} timbres en la bolsa del mes.`,
    },
    /**
     * ADR-0095 OVER_LIMIT — operar OK; no crear/invitar/alta hasta ajustar.
     * Un solo aviso cubre users, branches o ambos.
     */
    capacityOverQuota: {
      title: {
        users: "Usuarios por encima de tu cupo",
        branches: "Sucursales por encima de tu cupo",
        both: "Cupo de usuarios y sucursales excedido",
      },
      description: {
        users:
          "Puedes seguir operando con lo que ya tienes. No puedes crear ni invitar usuarios hasta desactivar a alguien o ajustar el cupo con Boeltech.",
        branches:
          "Puedes seguir operando con lo que ya tienes. No puedes dar de alta sucursales hasta desactivar alguna o ajustar el cupo con Boeltech.",
        both:
          "Puedes seguir operando con lo que ya tienes. No puedes crear usuarios ni dar de alta sucursales hasta desactivar recursos o ajustar el cupo con Boeltech.",
      },
      goUsers: "Ir a usuarios",
      goBranches: "Ir a sucursales",
    },
    contactCta: "Escribir a Boeltech",
  },
  stamps: {
    title: "Bolsa de timbres del mes",
    description:
      "Cada factura o complemento de pago usa un timbre de la bolsa (30 por motriz).",
    periodLabel: (period: string) => `Mes en curso: ${period}`,
    loading: "Cargando consumo…",
    unavailable: "No pudimos mostrar tu consumo de timbres.",
    summary: (used: number, included: number) =>
      `${used} de ${included} timbres usados`,
    bolsaHint: (stampsPerMotriz: number, qFact: number) =>
      qFact === 1
        ? `Bolsa = ${stampsPerMotriz} × 1 motriz`
        : `Bolsa = ${stampsPerMotriz} × ${qFact} motrices`,
    remaining: (count: number) =>
      count === 1
        ? "Te queda 1 timbre en la bolsa este mes"
        : `Te quedan ${count} timbres en la bolsa este mes`,
    prepaidRemaining: (count: number) =>
      count === 1
        ? "Además tienes 1 timbre comprado aparte, sin fecha de vencimiento."
        : `Además tienes ${count} timbres comprados aparte, sin fecha de vencimiento.`,
    usedPercent: (percent: number) => `${percent}% usado`,
    /** Qué pasa al agotar el paquete del plan, en una sola frase. */
    runOut: {
      soft_cap:
        "Si se acaba la bolsa, puedes seguir facturando y se cobra cada timbre extra.",
      hard_cap:
        "Si se acaba la bolsa, la facturación se detiene hasta el siguiente mes.",
    } as Record<string, string>,
    overageTitle: "Timbres extra (fuera de bolsa)",
    overage: (stamps: number, amount: string) =>
      stamps === 1
        ? `1 timbre extra este mes · ${amount} estimado`
        : `${stamps} timbres extra este mes · ${amount} estimado`,
    overageUnit: (unitPrice: string) =>
      `Tarifa de tu banda: ${unitPrice} por timbre extra`,
    history: {
      showLabel: "Ver meses anteriores",
      hideLabel: "Ocultar meses anteriores",
      columns: {
        period: "Mes",
        used: "Timbres usados",
        overage: "Extra",
      },
      none: "Sin extra",
      empty: "Aún no hay meses cerrados con consumo.",
      mobileUsed: (used: number) =>
        used === 1 ? "1 timbre usado" : `${used} timbres usados`,
      mobileOverage: (count: number) =>
        count === 1 ? "1 extra" : `${count} extra`,
    },
  },
  /** Above-the-fold: plan + estado (D1). Detalle en BillingPlanCard. */
  planStatusStrip: {
    loading: "Cargando plan…",
    periodUntil: (endLabel: string) => `Periodo hasta ${endLabel}`,
    charged: "Cobrado",
    chargedPeriod: (period: string) => `Cobrado · ${period}`,
  },
  plan: {
    title: "Tu cobro por motriz",
    description:
      "Pagás por motriz. Tu banda incluye usuarios, sucursales e historial consultable en listados. Sin fee ni mínimo de cuenta.",
    /** SoT §2 — micro-pitch con N/M/H de la banda granted. */
    capacityPitch: (users: string, branches: string, history: string) =>
      `Tu banda incluye ${users} usuarios, ${branches} sucursales y ${history} de historial consultable en listados. Si te pasas de cupo tras un downgrade, sigues operando lo existente; no puedes crecer hasta ajustar.`,
    pendingBandHint:
      "Cambio de cupo programado el 1.º del próximo mes (ciclo CDMX).",
    loading: "Cargando plan…",
    empty: {
      title: "Tu empresa no tiene un plan activo",
      description:
        "Cuando Boeltech active tu plan verás aquí el precio por motriz y tu bolsa.",
      contactCta: "Escribir a Boeltech",
    },
    planFallback: "Plan comercial",
    pricePerMotriz: (amount: string) => `${amount} / motriz / mes`,
    pricePerMotrizQuote: "Cotización por flota",
    pricePerMotrizQuoteHint:
      "Flotas de más de 100 motrices se cotizan deal a deal.",
    noFeeNote: "Sin fee de plataforma ni mínimo de cuenta.",
    bandLabels: {
      micro: "Micro",
      pequena: "Pequeña",
      mediana: "Mediana",
      grande: "Grande (cotización)",
    } as Record<string, string>,
    fields: {
      band: "Banda",
      /** Glosa humana; la fórmula 30×Q vive en Bolsa de timbres. */
      qFact: "Motrices cobrables",
      bolsa: "Bolsa de timbres",
      overageUnit: "Timbre extra",
      users: "Usuarios",
      branches: "Sucursales",
      historyConsultable: "Historial consultable",
      trial: "Fin de la prueba",
      notes: "Notas de tu acuerdo",
      legacyMonthly: "Precio mensual del plan",
    },
    /** usage / granted; granted null → ilimitado. */
    usageGranted: (usage: number, grantedLabel: string) =>
      `${usage} / ${grantedLabel}`,
    overLimitHint: "Por encima del cupo — no puedes crecer hasta ajustar.",
    bandRange: (range: string) => `${range} motrices`,
    qFactValue: (q: number) =>
      q === 1 ? "1 motriz este periodo" : `${q} motrices este periodo`,
    qFactPending: "Aún no hay conteo de motrices para este periodo.",
    /** Cupo en claro; el desglose 30× vive en Bolsa de timbres. */
    bolsaValue: (bolsa: number, _stampsPer?: number, _q?: number | null) =>
      `${bolsa} timbres`,
    overageUnitValue: (amount: string) => `${amount} / timbre`,
    cargoEstimate: (q: number, unit: string, total: string) =>
      q === 1
        ? `1 motriz × ${unit} = ${total}`
        : `${q} motrices × ${unit} = ${total}`,
    statusLabels: {
      trialing: "En prueba",
      active: "Activa",
      past_due: "Pago pendiente",
      paused: "Pausada",
      canceled: "Cancelada",
    } as Record<string, string>,
    cycleLabels: {
      monthly: "cada mes",
      annual: "cada año",
    } as Record<string, string>,
    trialQuotaHint: (included: number) =>
      included === 1
        ? "Durante la prueba tienes 1 timbre; al activar tu plan se restaura la bolsa completa."
        : `Durante la prueba tienes ${included} timbres; al activar tu plan se restaura la bolsa completa.`,
    trialEndedHint:
      "La fecha de fin de prueba ya pasó. Activa tu plan para seguir facturando.",
    unlimited: "Sin límite",
    historyMonths: (months: number) =>
      months === 1 ? "1 mes" : `${months} meses`,
    /** SoT: historial = consultable en listados (nunca “retención SAT”). */
    historyMonthsConsultable: (months: number) =>
      months === 1
        ? "1 mes consultable en listados"
        : `${months} meses consultables en listados`,
    periodRange: (start: string, end: string) => `${start} — ${end}`,
  },
  costs: {
    title: "Este mes",
    description:
      "Estimación del mes en curso (motrices × precio de banda + extras).",
    periodLabel: (period: string) => `Mes en curso: ${period}`,
    loading: "Cargando el estimado…",
    unavailable: "No pudimos mostrar el estimado de tu mes.",
    totalLabel: "Estimado a pagar",
    totalHint: "Incluye impuestos",
    cycleHint: (cycle: string) => `Se cobra ${cycle}`,
    rows: {
      plan: "Precio del plan",
      motrizCargo: "Cargo por motrices",
      motrizQuote: "Cargo por motrices (cotización)",
      modules: "Módulos adicionales",
      overage: "Timbres extra (fuera de bolsa)",
      subtotal: "Subtotal",
      iva: "Impuestos",
    },
    motrizCargoHint: (q: number, unit: string) =>
      q === 1 ? `1 motriz × ${unit}` : `${q} motrices × ${unit}`,
    quotePending: "Pendiente de cotización Boeltech",
    breakdownToggle: {
      show: "Ver desglose",
      hide: "Ocultar desglose",
    },
    disclaimer:
      "Es una estimación. Boeltech te envía la factura del mes por correo.",
  },
  /** HS-47 — facturas ya enviadas que se consultan sin plan. Textos firmados. */
  pendingStamps: {
    title: "Facturas que enviaste a timbrar",
    description:
      "Consulta qué pasó con ellas, aunque no tengas un plan activo. Consultar no las envía de nuevo.",
    columns: {
      invoice: "Factura",
      receiver: "Receptor",
      sent: "Enviada",
      result: "Resultado",
      actions: "Acciones",
    },
    sentAt: (dateLabel: string) => `Enviada el ${dateLabel}`,
    noSentAt: "Sin fecha",
    status: {
      unconfirmed: "Sin respuesta",
      stamped: "Timbrada",
      draft: "Borrador",
    },
    result: {
      pending: "Todavía no sabemos si se timbró. Consulta para saberlo.",
      consulting: "Estamos preguntando al PAC. Puede tardar unos segundos.",
      stamped: "El PAC confirmó que se timbró. Ya puedes descargarla.",
      draft:
        "No se timbró y volvió a borrador. Para timbrarla se necesita un plan activo.",
      waiting: (minutes: number) =>
        `El PAC todavía no confirma esta factura. Vuelve a consultar en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
      unanswered:
        "El PAC todavía no confirma esta factura. Si sigue así, escribe a Boeltech para que la revise.",
      consult_failed:
        "No pudimos hacer la consulta. La factura sigue igual. Intenta otra vez.",
      /** El folio de la original va en medio. */
      originalOpenBefore: "Falta terminar de cancelar la original",
      originalOpenAfter: ". Vuelve a consultar en unos minutos.",
    },
    consult: "Consultar en el PAC",
    consulting: "Consultando…",
    consultAria: (label: string, folio: string) => `${label}, factura ${folio}`,
    downloadAria: (kind: string, folio: string) =>
      `Descargar ${kind} de ${folio}`,
    listFailed: {
      title: "No pudimos revisar tus facturas enviadas",
      description: "Puede haber facturas sin respuesta.",
      retry: "Reintentar",
    },
  },
  arrears: {
    title: "Saldo pendiente",
    description:
      "Todavía debes cargos de suscripción de meses anteriores. Puedes seguir operando; paga con tu método guardado o escríbenos.",
    /** Orientación de gracia (misma idea que notice past_due; solo en la card). */
    graceOperate: (deadlineLabel: string, status: TenantGraceStatus = "upcoming") =>
      gracePassedText(deadlineLabel, status) ??
      (deadlineLabel
        ? `Puedes seguir operando y facturando con normalidad. Regulariza el pago antes del ${deadlineLabel}.`
        : "Puedes seguir operando y facturando con normalidad. Contacta a Boeltech para regularizar el pago."),
    graceOperateShort: "Puedes seguir operando y facturando con normalidad.",
    loading: "Cargando saldo…",
    openCount: (count: number) =>
      count === 1 ? "1 cargo pendiente" : `${count} cargos pendientes`,
    totalLabel: "Total por pagar",
    columns: {
      period: "Mes",
      amount: "Monto (MXN)",
      dueDate: "Vencimiento",
      invoice: "Factura",
      action: "Acción",
      daysOverdue: "Atraso",
    },
    /** Estado de un cobro open que aún no vence (nunca «Al corriente»). */
    pendingPayment: "Por pagar",
    daysOverdue: (days: number) =>
      days === 1 ? "1 día de atraso" : `${days} días de atraso`,
    dueOn: (dateLabel: string) => `Vence el ${dateLabel}`,
    overdueOn: (dateLabel: string) => `Venció el ${dateLabel}`,
    /** CTA cargo SaaS (ADR-0076) — no confundir con pagar factura CFDI del viaje. */
    payNow: "Pagar ahora",
    confirmPay: "Confirmar pago",
    changeCard: "Cambiar tarjeta",
    confirmingPay: "Confirmando pago",
    openingBank: "Abriendo tu banco…",
    paying: "Procesando cargo…",
    payReceived: (periodLabel: string) =>
      `Recibimos tu pago de ${periodLabel}.`,
    paySuccess: "Cargo de suscripción registrado",
    payRequiresAction: "Confirma la autenticación de tu tarjeta para completar el cargo.",
    payFailed: "No se pudo completar el cargo de suscripción.",
    payCardRailOff:
      "El pago con tarjeta no está disponible para esta cuenta. Paga por transferencia.",
    /** Con un cargo no encontrado. */
    payCardRailOffNotFound:
      "El pago con tarjeta no está disponible para esta cuenta.",
    payTransferInReview: "Este cargo tiene una transferencia en revisión.",
    payUnderReview:
      "Estamos revisando un pago de este cargo. Por ahora no se cobrará a tu tarjeta.",
    payNeedsCard:
      "Guarda un método de pago abajo para pagar el cargo de suscripción desde aquí.",
    autoChargeFailed: "No se pudo cobrar la tarjeta",
    autoChargeFailedHint:
      "El cargo de suscripción Tlamx sigue pendiente. Usa Pagar ahora o transfiere.",
    autoChargeRequiresAction: "Tu banco pide confirmación",
    autoChargeRequiresActionHint:
      "Pulsa Pagar ahora para confirmar el cargo de suscripción Tlamx.",
    transferHint:
      "Paga por transferencia. ¿Necesitas los datos bancarios?",
    transferWithDataBefore: "Paga por transferencia con los datos de ",
    transferWithDataLink: "Cómo pagas",
    transferWithDataAfter: ". No olvides poner el concepto.",
    notice: {
      monthPrefix: (periodLabel: string, title: string) =>
        `${periodLabel}: ${title}`,
      s1Title: "No se pudo cobrar la tarjeta.",
      s1Body: (nextAttemptLabel: string) =>
        `El cargo sigue pendiente; lo intentamos de nuevo el ${nextAttemptLabel}. Usa Pagar ahora o transfiere.`,
      s1BodyRead: (nextAttemptLabel: string) =>
        `El cargo sigue pendiente; lo intentamos de nuevo el ${nextAttemptLabel}.`,
      s1bBody:
        "Ya no lo intentaremos en automático. Usa Pagar ahora, cambia la tarjeta o transfiere.",
      s1bBodyRead: "Pide a un administrador que pague o cambie la tarjeta.",
      s2Title: "Necesitas otra tarjeta.",
      s2Body: (cardLabel: string) =>
        `No pudimos cobrar con tu ${cardLabel}. Cambia la tarjeta o transfiere.`,
      s2ExpiredBody: (cardLabel: string) =>
        `Tu ${cardLabel} ya venció. Cambia la tarjeta o transfiere.`,
      s2TitleRead: "Hace falta otra tarjeta.",
      s2BodyRead: "Pide a un administrador que la cambie.",
      s3Title: "Tu banco pide que confirmes el pago.",
      s3Body:
        "Todavía no se cobra nada. Confírmalo aquí; tu banco te dirá cómo.",
      s3TitleRead: "El banco pide confirmar el pago.",
      s3BodyRead: "Pide a un administrador que lo confirme.",
      s4Title: "Estamos confirmando tu pago.",
      s4Body:
        "No pagues de nuevo ni transfieras por ahora. Puedes salir; el resultado aparecerá aquí.",
      s4bTitle: "Tu pago está tardando en confirmarse.",
      s4bBody:
        "Boeltech ya lo está revisando. No pagues de nuevo ni transfieras por ahora.",
      /** El cargo tiene un aviso no encontrado: antes de pagar se corrige. */
      notFound: {
        s1Body: (nextAttemptLabel: string) =>
          `Lo intentamos de nuevo el ${nextAttemptLabel}. Si ya transferiste, corrige el aviso antes.`,
        s1bBody:
          "Ya no lo intentaremos en automático. Si ya transferiste, corrige el aviso.",
        s2Body: (cardLabel: string) =>
          `No pudimos cobrar con tu ${cardLabel}. Si ya transferiste, corrige el aviso antes de cambiar la tarjeta.`,
        s2ExpiredBody: (cardLabel: string) =>
          `Tu ${cardLabel} ya venció. Si ya transferiste, corrige el aviso antes de cambiar la tarjeta.`,
        s3Body:
          "Todavía no se cobra nada. Si ya transferiste, corrige el aviso antes de confirmar.",
        abandonBody:
          "No se hizo ningún cobro. Si ya transferiste, corrige el aviso antes de confirmar.",
        authFailedBody:
          "No se hizo ningún cobro. Si ya transferiste, corrige el aviso antes de intentar de nuevo.",
        bodyRead:
          "Si ya transferiste, corrige el aviso. Si no, pide a un administrador que pague.",
      },
      bankTitle: "Sigue las instrucciones de tu banco.",
      bankBody: "No cierres esta página.",
      abandonTitle: "No terminaste la confirmación.",
      abandonBody:
        "No se hizo ningún cobro. Confirma el pago cuando quieras o transfiere.",
      authFailedTitle: "Tu banco no aprobó la confirmación.",
      authFailedBody:
        "No se hizo ningún cobro. Inténtalo otra vez, cambia la tarjeta o transfiere.",
    },
    /** Orientación de estimado; el disclaimer SaaS≠CFDI vive en payZone (D5). */
    footer: "El estimado del mes en curso aparece en el resumen de arriba.",
    contactCta: "Escribir a Boeltech",
  },
  saasInvoiceHistory: {
    title: "Cargos y facturas",
    description: "Cada mes cobrado, con su factura.",
    loading: "Cargando cargos…",
    unavailable: "No pudimos mostrar el historial de cargos.",
    columns: {
      period: "Mes y folio",
      status: "Estado",
      amount: "Monto (MXN)",
      collected: "Cobrado",
      method: "Cómo",
      payment: "Pago",
      invoice: "Factura",
    },
    status: {
      paid: "Pagado",
      void: "Anulado",
    },
    methods: {
      stripe: "Tarjeta",
      card_external: "Tarjeta",
      spei: "Transferencia",
      manual: "Manual",
      other: "Otro",
    } as Record<string, string>,
    methodUnknown: "—",
    /** Identificador de cobro: lo usa Saldo pendiente; el historial ya no lo pinta. */
    chargeFolioLabel: "Folio de cobro",
    uuidLabel: "UUID",
    copyUuid: "Copiar UUID",
    copyUuidOf: (seriesFolio: string) => `Copiar UUID de ${seriesFolio}`,
    copied: "Copiado",
    copyFailed: "No se pudo copiar. Selecciona el texto para copiarlo.",
    documentNames: {
      I: "Factura",
      P: "Complemento de pago",
      E: "Nota de crédito",
    },
    complementPending:
      "Aún no se emite. Aparecerá aquí con su PDF y XML.",
    documentsOf: (month: string) => `Comprobantes de ${month}`,
    viewDetail: (month: string) => `Ver detalle de ${month}`,
    hideDetail: (month: string) => `Ocultar detalle de ${month}`,
    viewDetailShort: "Ver detalle",
    hideDetailShort: "Ocultar detalle",
    cardLast4: (last4: string) => `Tarjeta •• ${last4}`,
    refunded: (amount: string, dateLabel: string) =>
      `Devuelto: ${amount} · ${dateLabel}`,
    refundOpen: (amount: string, dateLabel: string) =>
      `Devolución en trámite: ${amount} · ${dateLabel}`,
    duplicateRefunded: (amount: string, dateLabel: string) =>
      `Cobro repetido devuelto: ${amount} · ${dateLabel}`,
    duplicateRefundOpen: (amount: string, dateLabel: string) =>
      `Cobro repetido en trámite: ${amount} · ${dateLabel}`,
    disputeOpen: (dateLabel: string) =>
      `En aclaración con tu banco desde el ${dateLabel}`,
    disputeWon: (dateLabel: string) => `Aclaración cerrada · ${dateLabel}`,
    disputeLost: (amount: string, dateLabel: string) =>
      `Tu banco te devolvió ${amount} · ${dateLabel}`,
    emptyTitle: "Aún no hay cargos cobrados",
    empty: "El estimado de este mes está arriba.",
    downloadPdf: "PDF",
    downloadXml: "XML",
    downloading: "…",
    downloadStarted: "Descarga iniciada",
    downloadError: "No se pudo descargar el comprobante",
    /** PRD D2: has_* sin cfdi.id — mensaje, nunca CTA disabled que parezca texto. */
    downloadAvailableSoon: "Descarga disponible pronto",
    downloadUnavailable:
      "La descarga aún no está disponible para este comprobante.",
  },
  paymentMethods: {
    title: "Cómo pagas",
    description:
      "El cargo de cada mes se cobra solo a tu tarjeta. También puedes pagar por transferencia.",
    descriptionConfirming:
      "El cargo de cada mes se cobra solo a tu tarjeta.",
    descriptionTransfer:
      "Pagas por transferencia. Si necesitas los datos bancarios, escríbenos.",
    descriptionTransferSaved:
      "Por ahora no cobramos a tu tarjeta guardada. Paga por transferencia.",
    descriptionTransferReview: "Pagas por transferencia.",
    descriptionTransferReady: "Pagas por transferencia. Usa estos datos.",
    bankLabel: "Banco",
    beneficiaryLabel: "Beneficiario",
    clabeLabel: "CLABE",
    exactAmountLabel: "Monto exacto",
    conceptLabel: "Concepto",
    copyBeneficiary: "Copiar beneficiario",
    copyClabe: "Copiar CLABE",
    copyAmount: "Copiar monto",
    copyConcept: "Copiar concepto",
    copied: "Copiado",
    copyFailed: "No se pudo copiar. Selecciona el texto para copiarlo.",
    beneficiaryIssuer: "El beneficiario es quien emite tus facturas de tlamx.",
    whenCharge: "Cuando tengas un cargo, aquí verás el monto y el concepto.",
    oneTransfer: (count: number) =>
      `Una sola transferencia por el total cubre tus ${count} cargos.`,
    alreadyTransferred:
      "¿Ya transferiste? No pagues de nuevo: el cargo sigue aquí hasta que Boeltech registre tu pago.",
    sendReceipt: "Enviar comprobante",
    viewTransferData: "Ver datos para transferir",
    transferListLabel: "Datos para transferir",
    howYouPayAnchor: "como-pagas",
    loading: "Cargando métodos de pago…",
    empty: "Aún no hay una tarjeta guardada para la suscripción.",
    autoChargeHint:
      "Esta tarjeta se usa para el cargo mensual de Tlamx. Puedes seguir pagando por transferencia.",
    rejectedOn: (dateLabel: string) => `rechazada el ${dateLabel}`,
    expiredOn: (monthYear: string) => `Venció ${monthYear}`,
    chargeOnSave:
      "Al guardar otra tarjeta intentamos cobrar de inmediato.",
    chargeOnSavePayNow: "Al guardar la tarjeta, usa Pagar ahora.",
    setupChargeStarted: (periodLabel: string) =>
      `Tarjeta guardada. Estamos cobrando ${periodLabel}.`,
    brandFallback: "Tarjeta",
    cardLabel: (brand: string, last4: string) => `${brand} •••• ${last4}`,
    expires: (month: string, year: string) => `Vence ${month}/${year}`,
    defaultBadge: "Predeterminada",
    setDefault: "Usar por defecto",
    defaultSuccess: "Método de pago predeterminado actualizado",
    delete: "Eliminar",
    deleteTitle: "¿Eliminar este método de pago?",
    deleteDescription: (label: string) =>
      `Se quitará ${label} de los cargos de suscripción. Puedes agregar otra tarjeta después.`,
    deleteSuccess: "Método de pago eliminado",
    /** FS1: CTA única en la card; mutaciones viven en el Sheet. */
    manageCards: "Cambiar tarjeta",
    manageTitle: "Tarjetas de la suscripción",
    manageDescription:
      "Agrega, elimina o elige la tarjeta predeterminada para el cargo mensual.",
    addCard: "Agregar tarjeta",
    startingSetup: "Preparando…",
    saveCard: "Guardar tarjeta",
    saving: "Guardando…",
    cancel: "Cancelar",
    setupSuccess: "Método de pago guardado para la suscripción",
    cardSaved: "Tarjeta guardada",
    setupError: "No se pudo guardar la tarjeta. Revisa los datos e inténtalo de nuevo.",
    elementsHint:
      "Los datos de la tarjeta los procesa Stripe; no se almacenan en Boeltech.",
    readOnlyHint:
      "Solo puedes consultar los métodos guardados. Pide a un administrador si necesitas agregar o cambiar la tarjeta.",
    gatewayUnavailable:
      "El cobro con tarjeta no está disponible en este momento. Contacta a Boeltech o usa transferencia.",
    /** Con un cargo no encontrado. */
    gatewayUnavailableNotFound:
      "El cobro con tarjeta no está disponible en este momento. Contacta a Boeltech.",
  },
  modules: {
    title: "Complementos",
    description:
      "Lo que contrataste además de los módulos de operación de tu plan.",
    loading: "Cargando complementos…",
    empty: {
      title: "Sin complementos contratados",
      description:
        "Tu plan incluye los módulos de operación. Estos se contratan aparte.",
    },
    eaBadge: "Versión anticipada",
    activeBadge: "Activo",
    availableBadge: "Disponible",
    priceFrozenCaption: "Precio congelado",
    pricePerMonth: (amount: string) => `${amount}/mes`,
    includesMembers: (count: number) =>
      count === 1 ? "Incluye 1 módulo" : `Incluye ${count} módulos`,
    activatedAt: (date: string) => `Desde el ${date}`,
    requestActivation: "Solicitar activación",
    requestByAdmin: "Lo solicita un administrador",
    availableBlurb:
      "Mapa de flota, historial de recorrido y alertas.",
    learnMore: "Conocer más",
    openFleetMap: "Abrir mapa de flota",
    level: {
      label: "Análisis de rentabilidad",
      profitabilityLink: "Ver rentabilidad de tus viajes",
    },
  },
  /** Transferencia avisada por la cuenta, mientras Boeltech la busca. */
  transferNotice: {
    badge: "En revisión",
    title: "Transferencia en revisión",
    titleOne: "1 transferencia en revisión",
    body: "No transfieras de nuevo. Boeltech está buscando tu pago en el banco.",
    monthBody: (months: string, amount: string) =>
      `${months}, ${amount}. No la pagues de nuevo.`,
    cardBody: (chargeCount: number) =>
      chargeCount === 1
        ? "No cobraremos este cargo a tu tarjeta mientras buscamos tu pago."
        : "No cobraremos estos cargos a tu tarjeta mientras buscamos tu pago.",
    amountLabel: "Monto",
    dateLabel: "Fecha",
    keyLabel: "Clave",
    fileLabel: "Archivo",
    reportedLabel: "Avisó",
    reportedBy: (name: string, dateLabel: string) => `${name}, ${dateLabel}`,
    correct: "Corregir aviso",
    problems: "¿Problemas?",
    /** Línea bajo la tabla de «Saldo pendiente», por partes: monto y negritas. */
    line: {
      reported: "Avisaste una transferencia por ",
      ofMonths: (months: string) => ` de ${months}. `,
      doNotTransfer: "No transfieras de nuevo:",
      doNotRepeat: "No la hagas de nuevo:",
      balance: " el saldo baja cuando Boeltech registre tu pago.",
      balancePayRest:
        " el saldo baja cuando Boeltech registre tu pago. Paga el resto con los datos de Cómo pagas.",
      underReview: "Estamos revisando un pago de este cargo. ",
      doNotPay: "No pagues de nuevo:",
      underReviewOf: (month: string) =>
        `Estamos revisando un pago de ${month}. `,
      doNotPayMonth: "No pagues ese mes de nuevo:",
      underReviewAfter:
        " por ahora no se cobrará a tu tarjeta. Si tienes dudas, ",
      contact: "escríbenos",
      /** «No encontramos tu transferencia». */
      notFound: "No encontramos tu transferencia de ",
      checkNotice: "Antes de pagar, revisa tu aviso en ",
      checkNoticeLink: "Cómo pagas",
      /** «Llegó otro monto». Con otros cargos o de un solo cargo. */
      received: "Recibimos ",
      forMonths: (months: string) => ` por ${months}. `,
      notCovers: (several: boolean) =>
        several ? " y no cubre tus cargos. " : " y no cubre tu cargo. ",
      notCoversMonths: (months: string) => ` y no cubre ${months}. `,
      doNotTransferYet: "No transfieras todavía:",
      doNotPayAgain: (several: boolean) =>
        several ? "No pagues esos meses de nuevo:" : "No pagues ese mes de nuevo:",
      doNotPayYet: (several: boolean) =>
        several
          ? "No pagues esos meses todavía:"
          : "No pagues ese mes todavía:",
      balanceAfterDifference:
        " el saldo baja cuando resolvamos la diferencia y registremos tu pago.",
      balanceSame: " tu saldo sigue igual. Escríbenos para resolverlo.",
    },
    notFound: {
      title: "No encontramos tu transferencia",
      month: (months: string, amount: string) => `${months}, ${amount}.`,
      /** Con un solo cargo. */
      cardResumes: (several: boolean) =>
        `Volveremos a cobrar ${several ? "estos cargos" : "este cargo"} a tu tarjeta. Si ya transferiste, corrige el aviso: mientras lo revisamos no cobramos a tu tarjeta.`,
      /** Bajo los datos para transferir. */
      included: (months: string, several: boolean) =>
        `Incluye ${months}, que avisaste y no encontramos. Si ya ${several ? "los" : "lo"} transferiste, corrige el aviso antes de pagar.`,
    },
    otherAmount: {
      title: "Llegó otro monto",
      amountLabel: "Monto avisado",
      /** Con un solo cargo o con otros cargos. */
      received: (received: string, total: string, several: boolean) =>
        several
          ? `Recibimos ${received} y tus cargos suman ${total}. `
          : `Recibimos ${received} y tu cargo es de ${total}. `,
      receivedFor: (
        months: string,
        received: string,
        total: string,
        several: boolean,
      ) =>
        several
          ? `${months}: recibimos ${received} y esos cargos suman ${total}. `
          : `${months}: recibimos ${received} y el cargo es de ${total}. `,
      doNotPayAgain: (several: boolean) =>
        several ? "No los pagues de nuevo:" : "No lo pagues de nuevo:",
      doNotPayYet: (several: boolean) =>
        several ? "No los pagues todavía:" : "No lo pagues todavía:",
      returnDifference: (difference: string) =>
        ` escríbenos para devolverte la diferencia de ${difference}.`,
      returnAll:
        " escríbenos para devolverte ese dinero y que hagas una sola transferencia por el total.",
      returnAllFor: (total: string) =>
        ` escríbenos para devolverte ese dinero y que hagas una sola transferencia por ${total}.`,
    },
    report: {
      prompt: "¿Ya transferiste? Avísanos para no pagar de nuevo.",
      cta: "Ya transferí",
    },
    sheet: {
      titleCreate: "Avisar transferencia",
      titleCorrect: "Corregir aviso",
      description: "Boeltech la busca en el banco y registra tu pago.",
      descriptionOtherAmount: (received: string) =>
        `Recibimos ${received}. Marca los cargos que pagaste con ese dinero.`,
      charges: "¿Qué cargos pagaste?",
      alsoNotFound: (months: string, several: boolean) =>
        `¿También transferiste ${months}? No ${several ? "los" : "lo"} avises aquí: usa «Corregir aviso» y marca ahí todos los cargos que pagaste.`,
      total: "Total transferido",
      totalHint: "Debe ser el monto exacto que transferiste. ¿Fue otro?",
      totalContact: "Escríbenos",
      paidOn: "Fecha de la transferencia",
      evidence: "Clave de rastreo o comprobante",
      evidenceHint: "Con uno basta. Con los dos lo encontramos más rápido.",
      trackingKey: "Clave de rastreo",
      trackingKeyPlaceholder: "18 a 30 letras y números",
      trackingKeyHint:
        "Viene en el comprobante de tu banco. Si transferiste desde el mismo banco, puede no aparecer.",
      receipt: "Comprobante",
      upload: "Subir comprobante",
      uploadHint: "PDF, JPG o PNG, hasta 10 MB",
      removeReceipt: "Quitar comprobante",
      receiptReady: (name: string) => `Comprobante elegido: ${name}`,
      receiptRemoved: "Comprobante quitado",
      cancel: "Cancelar",
      send: "Enviar aviso",
      /** Con «Llegó otro monto». */
      save: "Guardar cambios",
      resend: "Enviar de nuevo",
    },
    /** «Pagar ahora» en un cargo no encontrado. */
    payNotFound: {
      title: (months: string) => `¿Pagar ${months} con tu tarjeta?`,
      body: "Avisaste una transferencia de este cargo y no la encontramos. Si ya la hiciste, corrige el aviso: si pagas ahora, pagarías dos veces.",
      review: "Revisar aviso",
    },
    /** Hoja de tarjetas: guardar o elegir otra también cobra. */
    cardChargesNotFound: (months: string, several: boolean) =>
      `Al guardar o elegir otra tarjeta intentaremos cobrar ${months}, que avisaste y no encontramos. Si ya ${several ? "los" : "lo"} transferiste, corrige el aviso antes.`,
    withdraw: {
      cta: "Retirar aviso",
      title: "¿Retirar el aviso?",
      /** Con un solo cargo. */
      body: (several: boolean) =>
        several
          ? "Úsalo solo si no hiciste la transferencia. Los cargos vuelven a quedar por pagar."
          : "Úsalo solo si no hiciste la transferencia. El cargo vuelve a quedar por pagar.",
      cardResumes: "El cobro automático a tu tarjeta se reanuda.",
      keep: "Conservar aviso",
      confirm: "Retirar aviso",
    },
    errors: {
      paidOnRequired: "Elige la fecha de la transferencia.",
      paidOnFuture: "La fecha no puede ser posterior a hoy.",
      chargesRequired: "Marca al menos un cargo.",
      evidenceRequired: "Escribe la clave de rastreo o sube el comprobante.",
      trackingKeyInvalid:
        "La clave tiene de 18 a 30 letras y números. Si tu comprobante no la trae, deja el campo vacío y sube el comprobante.",
      receiptInvalid: "Usa un PDF, JPG o PNG de hasta 10 MB.",
      receiptUploadFailed:
        "No pudimos subir el comprobante. Intenta de nuevo o escribe la clave de rastreo.",
      chargeNotOpen: "Este cargo ya no está pendiente.",
      alreadyReported: "Este cargo ya tiene una transferencia en revisión.",
      chargePaused:
        "Estamos revisando un pago de este cargo. Por ahora no se cobrará a tu tarjeta.",
      chargeInFlight:
        "Estamos confirmando un pago con tarjeta de este cargo. Espera el resultado antes de avisar.",
      changed:
        "Este aviso cambió mientras lo tenías abierto. Revísalo antes de continuar.",
      withdrawn:
        "Este aviso ya se retiró. Si hiciste la transferencia, avisa de nuevo con «Ya transferí».",
      /** Con los avisos apagados. */
      withdrawnDisabled:
        "Este aviso ya se retiró. Si hiciste la transferencia, escríbenos.",
      notFound:
        "No encontramos este aviso. Actualiza la página. Si ya transferiste y no lo ves, escríbenos.",
      keyReused:
        "Ya recibimos este aviso con los datos que enviaste antes. Si falta cambiar algo, usa «Corregir aviso».",
      disabled: "Por ahora no se puede avisar desde aquí. Escríbenos.",
      sendFailed: "No pudimos enviar el aviso. Intenta de nuevo.",
      saveFailed: "No pudimos guardar los cambios. Intenta de nuevo.",
      withdrawFailed: "No pudimos retirar el aviso. Intenta de nuevo.",
    },
  },
  contact: {
    /** Link mailto (D5) — sin Card. */
    prompt: "¿Necesitas ajustar flota, banda o cobro?",
    cta: "Escribir a Boeltech",
    email: "billing@boeltech.com",
    /** @deprecated Retenido por compat de tests; la UI usa prompt + cta. */
    title: "¿Necesitas ajustar tu flota o banda?",
    description:
      "Escríbenos para revisar motrices cobrables, módulos adicionales o dudas de cobro.",
  },
} as const;
