/**
 * Copy de la ficha de cuenta y la ficha de suscripción (pedido
 * 2026-11-25-consola-cuentas-y-fichas · F3 · X10–X13). Archivo propio para no tocar
 * `opsCopy.ts` mientras el polish ops-ds 0.2 sigue sin commit.
 */
import type {
  PlatformAccountContacts,
  PlatformAccountDetail,
  PlatformRequiredActionCode,
} from "../../domain/accounts";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const opsFichasCopy = {
  account: {
    back: "Cuentas",
    meta: (parts: { rfc: string | null; idShort: string; since: string | null; subs: number }) =>
      [
        parts.rfc,
        `cuenta ${parts.idShort}`,
        parts.since ? `cliente desde ${parts.since}` : null,
        plural(parts.subs, "suscripción", "suscripciones"),
      ]
        .filter(Boolean)
        .join(" · "),
    registerPayment: "Registrar pago",
    notFound: "No encontramos esta cuenta.",
    loadError: "No se pudo cargar la cuenta.",
    retry: "Reintentar",
    tabs: {
      resumen: "Resumen",
      suscripciones: "Suscripciones",
      cobranza: "Cobranza",
      contactos: "Contactos y acceso",
      auditoria: "Auditoría",
    },
    tabsAria: "Ficha de la cuenta",
    alerts: {
      overdueTitle: (amount: string) => `Saldo vencido · ${amount}`,
      overdueBody: (days: number) =>
        `El cobro más antiguo lleva ${plural(days, "día", "días")} vencido.`,
      dueSoonTitle: (amount: string) => `Cobro por vencer · ${amount}`,
      dueSoonBody: (date: string) => `Vence el ${date}.`,
    },
    kpi: {
      aria: "Indicadores de la cuenta",
      health: "Salud",
      healthCaption: (n: number, product: string | null) =>
        n > 1 && product ? `peor de ${n} suscripciones · ${product}` : "de la suscripción",
      healthEmpty: "—",
      balance: "Saldo por cobrar",
      balanceCaption: (overdue: boolean, days: number, nextDue: string | null) =>
        overdue
          ? `vencido ${plural(days, "día", "días")}`
          : nextDue
            ? `vence el ${nextDue}`
            : "sin cobros abiertos",
      subscriptions: "Suscripciones",
      subscriptionsCaption: (parts: string[]) => parts.join(" · ") || "—",
      nextEvent: "Próximo evento",
      nextEventHint:
        "El evento más cercano entre fin de prueba, vencimiento de un cobro y renovación del periodo.",
      nextEventValue: (days: number) =>
        days <= 0 ? "hoy" : plural(days, "día", "días"),
      nextEventKinds: {
        trial_ends: "fin de prueba",
        invoice_due: "vence un cobro",
        period_end: "renovación",
      } satisfies Record<NonNullable<PlatformAccountDetail["kpis"]["nextEvent"]>["kind"], string>,
      nextEventNone: "—",
    },
    sectionSubscriptions: "Suscripciones",
    sectionSubscriptionsMeta: (n: number) => plural(n, "producto", "productos"),
    requiresAction: "Requiere acción",
    requiresActionEmpty: "Nada pendiente.",
    recentActivity: "Actividad reciente",
    recentActivityEmpty: "Sin actividad registrada.",
    seeAudit: "Ver auditoría",
    system: "sistema",
    saasInvoices: {
      title: "Facturas SaaS",
      loading: "Cargando facturas…",
      error: "No se pudieron cargar las facturas SaaS.",
      retry: "Reintentar",
      empty: "Aún no hay facturas SaaS",
      emptyHint: "Los cobros y comprobantes de esta cuenta aparecen en Cobranza.",
      openCollections: "Abrir en Cobranza",
      viewAll: "Ver todas en Cobranza",
      columns: {
        period: "Mes",
        chargeFolio: "Folio de cobro",
        status: "Estado",
        seriesFolio: "Serie y folio",
        actions: "Descargas",
      },
      downloadPdf: "PDF",
      downloadXml: "XML",
      downloading: "…",
      downloadStarted: "Descarga iniciada",
      downloadError: "No se pudo descargar el comprobante",
      downloadUnavailable: "Todavía no hay archivo para descargar",
      noSeries: "—",
    },
    actions: {
      suspended: () => "Acceso suspendido",
      cxc_overdue: (a: string | null) => (a ? `Saldo vencido · ${a}` : "Saldo vencido"),
      past_due: () => "Cobro pendiente",
      trial_ending: (_a: string | null, date: string | null) =>
        date ? `La prueba termina el ${date}` : "La prueba está por terminar",
      health_below_threshold: () => "Salud baja (menos de 40)",
      invoice_due_soon: (a: string | null, date: string | null) =>
        `Cobro por vencer${date ? ` el ${date}` : ""}${a ? ` · ${a}` : ""}`,
      quota_near_limit: (_a: string | null, _d: string | null, pct: number | null) =>
        `Timbres al ${pct ?? "—"} %`,
      quota_exceeded: (_a: string | null, _d: string | null, pct: number | null) =>
        `Timbres agotados (${pct ?? "—"} %)`,
      admin_activation_pending: (_a: string | null, date: string | null) =>
        date ? `Admin sin activar · la invitación vence el ${date}` : "Admin sin activar",
      admin_activation_stalled: () => "Activación detenida: reenvía la invitación",
    } satisfies Record<
      PlatformRequiredActionCode,
      (amount: string | null, date: string | null, pct: number | null) => string
    >,
    card: {
      open: "Abrir suscripción",
      tenant: "Tenant",
      access: "Acceso",
      addons: "Addons",
      addonsNone: "ninguno",
      addonUnits: (name: string, units: number | null) =>
        units == null ? name : `${name} · ${units} ${units === 1 ? "unidad" : "unidades"}`,
      renewal: "Renovación",
      trialEnd: "Fin de prueba",
      stamps: "Timbres CFDI del mes",
      /** F-V5-2: acciones rápidas al pie de la tarjeta (reutilizan los diálogos de la suscripción). */
      quick: {
        changePlan: "Cambiar plan",
        resend: "Reenviar invitación",
        extendTrial: "Extender prueba",
        more: "Más",
        moreAria: (product: string) => `Más acciones de ${product}`,
      },
      activation: {
        activated: "admin activado",
        pending: "admin pendiente",
        email_failed: "envío fallido",
        expired: "invitación vencida",
        none: "sin invitación",
      },
    },
    cobranzaHint: "Cobros SaaS de cada suscripción. Las acciones de cobro siguen en cada suscripción.",
    contacts: {
      title: "Contactos",
      readOnly: "Solo lectura. El alta y la edición de contactos llegan en otro pedido.",
      empty: "Sin contactos registrados.",
      kinds: {
        billing: "Cobranza",
        admin: "Administración",
        operations: "Operación",
        other: "Otro",
      } satisfies Record<PlatformAccountContacts["contacts"][number]["kind"], string>,
      primary: "principal",
      access: "Acceso por suscripción",
      activeUsers: (n: number) => plural(n, "usuario activo", "usuarios activos"),
    },
  },
  subscription: {
    titlePrefix: "Suscripción de",
    meta: (sub: string, idShort: string, since: string) => `${sub} · tenant ${idShort} · desde ${since}`,
    accessActive: "acceso activo",
    tabs: {
      plan: "Plan y uso",
      activacion: "Activación",
      cobranza: "Cobranza",
      config: (product: string) => `Configuración ${product}`,
      auditoria: "Auditoría",
    },
    tabsAria: "Ficha de la suscripción",
    risk: {
      title: "Acciones sobre esta suscripción",
      description: (product: string) =>
        `Afectan solo a ${product}. La cuenta y sus otros productos no cambian.`,
      rotateTitle: "Rotar credenciales del admin",
      rotateBody: (sub: string) => `Cierra las sesiones del admin de ${sub}.`,
      rotate: "Rotar…",
      suspendTitle: (product: string) => `Suspender suscripción de ${product}`,
      suspendBody: "Bloquea el acceso de los usuarios a este producto · reversible · pide motivo.",
      suspend: "Suspender…",
      reactivateTitle: (product: string) => `Reactivar suscripción de ${product}`,
      reactivateBody: "Devuelve el acceso a los usuarios de este producto.",
      reactivate: "Reactivar…",
    },
  },
} as const;
