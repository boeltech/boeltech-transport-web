/**
 * Copy de la lista de Cuentas (pedido 2026-11-25-consola-cuentas-y-fichas · F2).
 * Archivo propio para no tocar `opsCopy.ts` mientras el polish ops-ds 0.2 sigue sin commit.
 */
import type {
  PlatformAccountIndicator,
  PlatformAccountStageReason,
  PlatformAccountSuggestedActionCode,
  PlatformAccountView,
} from "../../domain/accounts";

export const opsAccountsCopy = {
  title: "Cuentas",
  description:
    "Clientes de Boeltech y sus suscripciones. Las que requieren atención aparecen primero.",
  descriptionScoped: (product: string) =>
    `Cuentas con suscripción a ${product}. Etapa, plan y saldo son los de esa suscripción.`,
  searchPlaceholder: "Nombre, RFC o subdominio",
  views: {
    all: "Todas",
    requires_attention: "Requieren atención",
    trialing: "En prueba",
    overdue_balance: "Saldo vencido",
    suspended: "Suspendidas",
  } satisfies Record<PlatformAccountView, string>,
  viewsAria: "Vistas rápidas",
  filters: {
    stage: "Etapa",
    access: "Acceso",
    addon: "Addon",
    addonOfProduct: (product: string) => `Addon de ${product}`,
    all: "Todos",
    allStages: "Todas",
    anyAddon: "Cualquiera",
    searchChip: (q: string) => `Buscar: ${q}`,
    stageChip: (label: string) => `Etapa: ${label}`,
    accessChip: (label: string) => `Acceso: ${label}`,
    addonChip: (label: string) => `Addon: ${label}`,
    clearSearch: "Quitar búsqueda",
    clearStage: "Quitar filtro de etapa",
    clearAccess: "Quitar filtro de acceso",
    clearAddon: "Quitar filtro de addon",
    clearAll: "Limpiar filtros",
    toolbarAria: "Filtros de cuentas",
  },
  columns: {
    account: "Cuenta",
    products: "Productos",
    planAndAddons: "Plan y addons",
    stage: "Etapa",
    balance: "Saldo por cobrar",
    lastActivity: "Última actividad",
    action: "Acción",
    status: "Estado",
  },
  rowStatus: {
    ok: "Sin pendientes",
    warn: "Requiere atención",
    danger: "Suspendida",
  },
  stageReasons: {
    access_suspended: "acceso suspendido",
    past_due: "cobro pendiente",
    health_below_threshold: "salud baja",
    admin_activation_pending: "admin sin activar",
    no_subscription: "sin suscripción",
    trial: "en prueba",
    no_trips_yet: "sin viajes aún",
    active: "activa",
    cancelled: "dada de baja",
  } satisfies Record<PlatformAccountStageReason, string>,
  /** Nota bajo la etapa: con alcance Todos lleva el producto; con alcance, solo la causa. */
  stageNote: (product: string | null, reason: string, trialDaysLeft: number | null) => {
    const text =
      trialDaysLeft == null
        ? reason
        : trialDaysLeft <= 0
          ? "la prueba termina hoy"
          : `termina en ${trialDaysLeft} ${trialDaysLeft === 1 ? "día" : "días"}`;
    return product ? `${product} · ${text}` : text;
  },
  indicator: (i: PlatformAccountIndicator): string => {
    switch (i.code) {
      case "quota_near_limit":
      case "quota_exceeded":
        return i.included
          ? `Timbres ${Math.round(((i.used ?? 0) / i.included) * 100)} %`
          : "Timbres";
      case "health_low":
        return `Salud ${i.score ?? "—"}`;
      default:
        return "Activación detenida";
    }
  },
  balanceOverdue: (days: number) => `vencido ${days} ${days === 1 ? "día" : "días"}`,
  /** V4 F-4. */
  balanceDueIn: (days: number) =>
    days <= 0 ? "vence hoy" : `vence en ${days} ${days === 1 ? "día" : "días"}`,
  autoChargeFailed: "cobro automático rechazado",
  /** V4 F-3. */
  since: (date: string) => `cliente desde ${date}`,
  /** V4 F-6. */
  addonUnits: (name: string, units: number | null) => (units == null ? name : `${name} · ${units}`),
  footer: (from: number, to: number, total: number) =>
    `${from}–${to} de ${total} ${total === 1 ? "cuenta" : "cuentas"} · orden: requieren atención primero`,
  activityNone: "Sin actividad",
  activitySystem: "sistema",
  addonsNone: "sin addons",
  actions: {
    review_suspension: "Revisar suspensión",
    view_collections: "Ver cobros",
    review_trial: "Revisar prueba",
    review_activation: "Revisar activación",
    view_health: "Ver salud",
    open_account: "Abrir",
  } satisfies Record<PlatformAccountSuggestedActionCode, string>,
  /** Descubribilidad Facturas SaaS (pedido consola-facturas-saas). */
  saasInvoices: "Facturas SaaS",
  empty: "No hay cuentas.",
  emptyFiltered: "Ninguna cuenta coincide con la vista o el filtro.",
  emptyFilteredHint: "Prueba otra vista o limpia los filtros.",
  emptyFilteredClear: "Limpiar filtros",
  error: "No se pudo cargar el listado.",
  retry: "Reintentar",
  refresh: "Actualizar",
} as const;
