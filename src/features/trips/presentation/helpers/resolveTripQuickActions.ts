/**
 * Panel «¿Qué quieres hacer?» del detalle de viaje (pedido 2026-12-26).
 *
 * Pura: viaje + permisos + reglas ya resueltas → lista de acciones agrupadas.
 * No decide elegibilidad nueva: usa las reglas de `@boeltech/cfdi-domain` y los
 * flags del API que ya consume la página.
 *
 * Para agregar un caso: una entrada en `TRIP_QUICK_ACTIONS`, su texto en
 * `tripQuickActionsCopy` y su prueba. El componente no cambia. Si usa un dato
 * nuevo, se agrega en `buildTripQuickActionsPanel`.
 */

import {
  TripStatus,
  type TripInvoicing,
  type TripStatusType,
} from "@features/trips/domain";
import { tripQuickActionsCopy as copy } from "../copy/tripQuickActionsCopy";
import { resolveFreightCancellation } from "./resolveFreightCancellation";

export type TripQuickActionGroup =
  | "available"
  | "missing"
  | "other_role"
  | "not_applicable";

/** Hoja o pestaña existente que abre la acción. El panel nunca ejecuta nada. */
export type TripQuickActionTarget =
  | {
      readonly kind: "tab";
      readonly tab: "route" | "cargo" | "costs" | "tracking" | "billing";
    }
  | { readonly kind: "assign_fleet" }
  | { readonly kind: "declare_false_trip" }
  | { readonly kind: "operate" }
  | { readonly kind: "revenue_split" }
  | { readonly kind: "create_invoice" }
  | { readonly kind: "open_invoice"; readonly invoiceId: string };

export type TripQuickActionRequirement = {
  readonly done: boolean;
  readonly text: string;
};

export type TripQuickActionOutcome = {
  readonly group: TripQuickActionGroup;
  readonly description?: string;
  readonly requirements?: readonly TripQuickActionRequirement[];
  /** La guía de la acción no explica este caso: no se ofrece. */
  readonly hideGuide?: boolean;
  readonly cta?: {
    readonly label: string;
    readonly target: TripQuickActionTarget;
  };
};

export type TripQuickAction = TripQuickActionOutcome & {
  readonly id: string;
  readonly title: string;
  readonly helpArticleId?: string;
};

/** Factura principal ya consultada; `null` mientras carga o si no hay. */
export type TripQuickActionInvoice = {
  readonly canSubstitute: boolean;
  readonly totalPaidLabel: string | null;
  readonly hasOpenReplacement: boolean;
};

export type TripQuickActionsContext = {
  readonly status: TripStatusType;
  readonly isFalseTrip: boolean;
  readonly isSinFactura: boolean;
  readonly invoicing: TripInvoicing;
  readonly cargoCount: number;
  /** Ruta lista según la página; en Reserva el API aún no la evalúa. */
  readonly routeReady: boolean;
  readonly hasArrival: boolean;
  readonly hasDeliveredCargo: boolean;
  /** Alguna carga devuelta, con el retorno planeado o no. */
  readonly hasReturnedCargo: boolean;
  /** Código de la regla de viaje en falso; `null` = se puede declarar. */
  readonly falseTripBlockCode: string | null;
  readonly hasDraftSplit: boolean;
  readonly splitAllowed: boolean;
  /** Hay un alta de factura de flete, falso o porción disponible. */
  readonly canCreateFreightInvoice: boolean;
  readonly invoice: TripQuickActionInvoice | null;
  readonly permissions: {
    readonly updateTrip: boolean;
    /** Capturar eventos de Seguimiento (update o execute). */
    readonly operateTrip: boolean;
    readonly createInvoice: boolean;
    readonly updateInvoice: boolean;
    /** Administrador o Gerente: cancelar y sustituir ante el SAT. */
    readonly substituteInvoice: boolean;
  };
  readonly access: {
    readonly canEditStructural: boolean;
    readonly canReplanPendingStops: boolean;
    readonly canAppendCargo: boolean;
    /** Puede cambiar la tarifa y ve la pestaña Costos, donde se cambia. */
    readonly canEditBaseRate: boolean;
    readonly canReassignFleet: boolean;
    /** Completado sin factura timbrada: aún se corrigen los datos a facturar. */
    readonly canCorrectBeforeStamp: boolean;
    readonly canCreateExpenses: boolean;
    readonly expenseWindowOpen: boolean;
    readonly expenseWindowUntilLabel: string | null;
  };
};

export type TripQuickActionDefinition = {
  readonly id: string;
  readonly title: string;
  readonly helpArticleId?: string;
  readonly resolve: (ctx: TripQuickActionsContext) => TripQuickActionOutcome;
};

const notApplicable = (description: string): TripQuickActionOutcome => ({
  group: "not_applicable",
  description,
});

const otherRole = (description: string): TripQuickActionOutcome => ({
  group: "other_role",
  description,
});

const available = (
  description: string,
  label: string,
  target: TripQuickActionTarget,
): TripQuickActionOutcome => ({
  group: "available",
  description,
  cta: { label, target },
});

const requirement = (
  done: boolean,
  doneText: string,
  missingText: string,
): TripQuickActionRequirement => ({
  done,
  text: done ? doneText : missingText,
});

// ── Ajustar el viaje ───────────────────────────────────────────────────────

function resolveAdjust(ctx: TripQuickActionsContext): TripQuickActionOutcome {
  const { access, status } = ctx;
  const c = copy.adjust;

  if (status === TripStatus.CANCELLED) return notApplicable(c.cancelled);

  if (status === TripStatus.COMPLETED) {
    if (access.canCorrectBeforeStamp) {
      return available(
        ctx.invoicing.hasActiveSplit ? c.beforeStampSplit : c.beforeStamp,
        c.cta,
        { kind: "tab", tab: "cargo" },
      );
    }
    if (!access.expenseWindowOpen) return notApplicable(c.windowClosed);
    if (!access.canCreateExpenses) return otherRole(c.askExpenses);
    return available(
      c.lateExpenses(access.expenseWindowUntilLabel),
      c.ctaCosts,
      { kind: "tab", tab: "costs" },
    );
  }

  if (!ctx.permissions.updateTrip) return otherRole(c.askOperation);

  if (access.canEditStructural) {
    return available(
      access.canEditBaseRate ? c.before : c.beforeNoRate,
      c.cta,
      { kind: "tab", tab: "route" },
    );
  }
  if (access.canReplanPendingStops || access.canAppendCargo) {
    return available(
      access.canEditBaseRate ? c.onRoute : c.onRouteNoRate,
      c.cta,
      {
        kind: "tab",
        tab: access.canReplanPendingStops ? "route" : "cargo",
      },
    );
  }
  if (access.canEditBaseRate) {
    return available(c.onlyRate, c.ctaCosts, { kind: "tab", tab: "costs" });
  }
  return notApplicable(c.locked);
}

// ── Personal de apoyo ──────────────────────────────────────────────────────

function resolveSupportStaff(
  ctx: TripQuickActionsContext,
): TripQuickActionOutcome {
  const c = copy.supportStaff;
  if (
    ctx.status === TripStatus.COMPLETED ||
    ctx.status === TripStatus.CANCELLED
  ) {
    return notApplicable(c.closed);
  }
  if (!ctx.permissions.updateTrip) return otherRole(c.askOperation);
  if (!ctx.access.canReassignFleet) return notApplicable(copy.adjust.locked);
  return available(c.description, c.cta, { kind: "assign_fleet" });
}

// ── Viaje en falso ─────────────────────────────────────────────────────────

function resolveFalseTrip(ctx: TripQuickActionsContext): TripQuickActionOutcome {
  const c = copy.falseTrip;
  if (ctx.isFalseTrip) return notApplicable(c.alreadyDeclared);
  if (ctx.status === TripStatus.COMPLETED) return notApplicable(c.completed);
  if (ctx.status === TripStatus.CANCELLED) return notApplicable(c.cancelled);
  if (ctx.isSinFactura) return notApplicable(c.sinFactura);
  if (ctx.status !== TripStatus.IN_PROGRESS) return notApplicable(c.beforeRoute);
  if (ctx.hasDeliveredCargo) return notApplicable(c.delivered);
  // Hubo transporte: se planea el retorno y se cobra el flete (dominio, H1).
  if (ctx.hasReturnedCargo) return notApplicable(c.returned);
  if (!ctx.permissions.operateTrip) return otherRole(c.askOperation);

  const hasSplit = ctx.invoicing.hasActiveSplit;
  if (ctx.falseTripBlockCode === null && !hasSplit) {
    return available(
      ctx.invoicing.hasActivePrimaryInvoice &&
        !ctx.permissions.substituteInvoice
        ? c.thenBilling
        : c.description,
      c.cta,
      { kind: "declare_false_trip" },
    );
  }

  if (ctx.hasArrival && !hasSplit) return notApplicable(c.unavailable);

  return {
    group: "missing",
    description: c.description,
    requirements: [
      { done: true, text: c.reqOnRoute },
      { done: true, text: c.reqNoDelivered },
      ...(hasSplit ? [{ done: false, text: c.reqNoSplit }] : []),
      requirement(ctx.hasArrival, c.reqArrivalDone, c.reqArrival),
    ],
    cta: hasSplit
      ? { label: c.ctaSplit, target: { kind: "revenue_split" } }
      : { label: c.ctaArrival, target: { kind: "operate" } },
  };
}

// ── Requisitos previos a facturar o repartir ───────────────────────────────

/**
 * Clasifica el `blockReason` del API por la pestaña que nombra su texto. Es el
 * único lugar que depende de esa redacción (el API no entrega un código).
 */
export function classifyInvoicingBlockReason(
  reason: string | null,
): "route" | "cargo" | "other" | null {
  if (!reason) return null;
  if (reason.includes("pestaña Ruta")) return "route";
  if (reason.includes("pestaña Carga")) return "cargo";
  return "other";
}

/**
 * El API entrega solo el primer motivo, y revisa la ruta antes que la carga.
 * `null` = el motivo no es ninguno de estos requisitos.
 */
function resolvePreInvoice(
  ctx: TripQuickActionsContext,
): TripQuickActionOutcome | null {
  const c = copy.preInvoice;
  const isDraft = ctx.status === TripStatus.DRAFT;
  const reason = ctx.invoicing.blockReason ?? "";
  const blockedBy = classifyInvoicingBlockReason(reason);
  // Con un motivo desconocido no se puede afirmar que la ruta esté lista.
  if (!isDraft && blockedBy === "other") return null;
  const routeDone = isDraft ? ctx.routeReady : blockedBy !== "route";
  const cargoDone = ctx.cargoCount > 0 && blockedBy !== "cargo";
  if (!isDraft && routeDone && cargoDone) return null;

  // El botón solo sale si este rol puede resolverlo en esa pestaña.
  const { access } = ctx;
  const isCompleted = ctx.status === TripStatus.COMPLETED;
  const canEditRoute = access.canEditStructural || access.canReplanPendingStops;
  const canEditCargo =
    access.canEditStructural ||
    access.canAppendCargo ||
    access.canCorrectBeforeStamp;
  const help = isCompleted
    ? !routeDone
      ? c.routeClosed
      : canEditCargo
        ? null
        : c.askCargoCompleted
    : ctx.permissions.updateTrip
      ? null
      : c.askOperation;
  const description = [
    !isDraft && !routeDone ? reason.replace(/\s*\(pestaña [^)]*\)/, "") : null,
    help,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    group: "missing",
    ...(description ? { description } : {}),
    requirements: [
      isDraft
        ? requirement(routeDone, c.reqRouteDraftDone, c.reqRouteDraft)
        : requirement(routeDone, c.reqRouteDone, c.reqRoute),
      requirement(cargoDone, c.reqCargoDone, c.reqCargo),
      ...(isDraft ? [{ done: false, text: c.reqReserve }] : []),
    ],
    ...(!routeDone
      ? canEditRoute
        ? { cta: { label: c.ctaRoute, target: { kind: "tab", tab: "route" } } }
        : {}
      : !cargoDone
        ? canEditCargo
          ? { cta: { label: c.ctaCargo, target: { kind: "tab", tab: "cargo" } } }
          : {}
        : {}),
  };
}

// ── Repartir el flete ──────────────────────────────────────────────────────

function resolveSplit(ctx: TripQuickActionsContext): TripQuickActionOutcome {
  const c = copy.split;
  const target = { kind: "revenue_split" } as const;

  if (ctx.isSinFactura) return notApplicable(c.sinFactura);
  if (ctx.isFalseTrip) return notApplicable(c.falseTrip);
  if (ctx.invoicing.hasActiveSplit) return available(c.active, c.ctaView, target);
  if (ctx.status === TripStatus.CANCELLED) return notApplicable(c.cancelled);
  if (
    ctx.invoicing.hasActivePrimaryInvoice ||
    ctx.invoicing.hasActivePrincipalInvoice
  ) {
    return notApplicable(
      ctx.invoicing.invoiceStatus === "draft" ? c.draftInvoice : c.invoiced,
    );
  }
  if (!ctx.permissions.updateTrip) return otherRole(c.askOperation);
  if (ctx.hasDraftSplit) return available(c.draft, c.ctaContinue, target);
  if (ctx.splitAllowed) return available(c.description, c.cta, target);
  return resolvePreInvoice(ctx) ?? notApplicable(copy.invoice.unavailable);
}

// ── Facturar ───────────────────────────────────────────────────────────────

/** Viaje en falso: la factura de flete vigente se cancela antes de cobrarlo. */
function resolveFreightToCancel(
  ctx: TripQuickActionsContext,
): TripQuickActionOutcome {
  const c = copy.invoice;
  const { invoicing, permissions } = ctx;
  if (!permissions.createInvoice) return otherRole(c.askBilling);

  const cancellation = resolveFreightCancellation(
    invoicing,
    permissions.substituteInvoice,
  );
  if (cancellation?.waiting) {
    return {
      group: "missing",
      hideGuide: true,
      requirements: [{ done: false, text: c.reqFreightCancelling }],
    };
  }
  const invoiceId = invoicing.primaryTransportInvoiceId ?? invoicing.invoiceId;
  if (cancellation?.state === "rejected") {
    return {
      group: "missing",
      hideGuide: true,
      description: `${cancellation.title}. ${cancellation.text}`,
      ...(permissions.substituteInvoice && invoiceId
        ? {
            cta: {
              label: c.ctaOpenFreight,
              target: { kind: "open_invoice", invoiceId },
            },
          }
        : {}),
    };
  }
  return {
    group: "missing",
    hideGuide: true,
    ...(permissions.substituteInvoice
      ? {}
      : { description: c.askManagerCancel }),
    requirements: [
      { done: false, text: c.reqCancelFreight(invoicing.invoiceFolio) },
    ],
    ...(permissions.substituteInvoice && invoiceId
      ? {
          cta: {
            label: c.ctaOpenFreight,
            target: { kind: "open_invoice", invoiceId },
          },
        }
      : {}),
  };
}

function resolveInvoice(ctx: TripQuickActionsContext): TripQuickActionOutcome {
  const c = copy.invoice;
  const { invoicing, permissions } = ctx;

  if (ctx.isSinFactura) return notApplicable(c.sinFactura);
  if (ctx.status === TripStatus.CANCELLED) return notApplicable(c.cancelled);

  if (ctx.canCreateFreightInvoice) {
    return available(
      ctx.isFalseTrip
        ? c.falseTripReady
        : invoicing.hasActiveSplit
          ? c.splitReady
          : c.description,
      c.cta,
      { kind: "create_invoice" },
    );
  }

  if (
    invoicing.hasActiveSplit &&
    invoicing.splitLegsTotal > 0 &&
    invoicing.splitLegsInvoiced >= invoicing.splitLegsTotal
  ) {
    return notApplicable(c.splitInvoiced);
  }

  if (invoicing.hasActivePrincipalInvoice && !invoicing.hasActiveSplit) {
    if (invoicing.invoiceStatus === "stamping") return notApplicable(c.stamping);
    if (invoicing.invoiceStatus !== "draft") {
      if (ctx.isFalseTrip && invoicing.hasActivePrimaryInvoice) {
        return resolveFreightToCancel(ctx);
      }
      return notApplicable(
        ctx.isFalseTrip
          ? c.falseTripInvoiced
          : c.invoiced(invoicing.invoiceFolio),
      );
    }
    if (!permissions.updateInvoice) return otherRole(c.askBilling);
    if (!invoicing.invoiceId) return notApplicable(c.unavailable);
    return available(c.draft, c.ctaDraft, {
      kind: "open_invoice",
      invoiceId: invoicing.invoiceId,
    });
  }

  if (ctx.isFalseTrip) {
    if (ctx.status === TripStatus.COMPLETED) {
      return permissions.createInvoice
        ? notApplicable(c.unavailable)
        : otherRole(c.askBilling);
    }
    return {
      group: "missing",
      requirements: [{ done: false, text: c.reqCompleted }],
      cta: { label: c.ctaTracking, target: { kind: "tab", tab: "tracking" } },
    };
  }

  const isReady = invoicing.canGenerateInvoice || invoicing.canGenerateSplitShareInvoice;
  if (!permissions.createInvoice) return otherRole(c.askBilling);
  if (isReady) return notApplicable(c.unavailable);
  return resolvePreInvoice(ctx) ?? notApplicable(c.unavailable);
}

// ── Corregir la factura ────────────────────────────────────────────────────

function resolveCorrectInvoice(
  ctx: TripQuickActionsContext,
): TripQuickActionOutcome {
  const c = copy.correctInvoice;
  const { invoicing, permissions, invoice } = ctx;

  if (ctx.isSinFactura) return notApplicable(c.sinFactura);

  if (invoicing.hasActiveSplit) {
    if (invoicing.splitLegsInvoiced < 1) return notApplicable(c.none);
    if (!permissions.substituteInvoice) return otherRole(c.askManager);
    return available(c.split, c.ctaBilling, { kind: "tab", tab: "billing" });
  }

  const isPrimaryOfFalseTrip =
    ctx.isFalseTrip && invoicing.primaryTransportInvoiceId != null;
  const invoiceId = isPrimaryOfFalseTrip
    ? invoicing.primaryTransportInvoiceId
    : invoicing.invoiceId;
  if (!invoiceId || invoicing.invoiceStatus === "cancelled") {
    return notApplicable(c.none);
  }

  const open = { kind: "open_invoice", invoiceId } as const;

  if (invoicing.invoiceStatus === "draft") {
    return permissions.updateInvoice
      ? available(c.draft, c.ctaDraft, open)
      : otherRole(c.askBilling);
  }
  if (invoicing.invoiceStatus === "stamping") return notApplicable(c.stamping);
  if (!permissions.substituteInvoice) return otherRole(c.askManager);
  const cancellation =
    invoiceId === (invoicing.primaryTransportInvoiceId ?? invoiceId)
      ? resolveFreightCancellation(invoicing, true)
      : null;
  if (cancellation?.state === "rejected") {
    return available(
      `${cancellation.title}. ${cancellation.text}`,
      c.cta,
      open,
    );
  }
  if (
    cancellation?.waiting ||
    invoicing.invoiceStatus === "cancellation_pending"
  ) {
    return available(c.cancelling, c.cta, open);
  }
  if (isPrimaryOfFalseTrip || ctx.status === TripStatus.CANCELLED) {
    return available(c.cancelInstead, c.cta, open);
  }
  if (!invoice) return available(c.checking, c.cta, open);
  if (invoice.hasOpenReplacement) {
    return available(c.replacementOpen, c.cta, open);
  }
  if (invoice.canSubstitute) return available(c.description, c.cta, open);
  if (invoice.totalPaidLabel) {
    return {
      group: "missing",
      requirements: [
        { done: true, text: c.reqRoleDone },
        { done: false, text: c.reqNoPayments(invoice.totalPaidLabel) },
      ],
      cta: { label: c.ctaPayments, target: open },
    };
  }
  return available(c.blocked, c.cta, open);
}

// ── Lista ──────────────────────────────────────────────────────────────────

/** El orden de la lista es el orden dentro de cada grupo. */
export const TRIP_QUICK_ACTIONS: readonly TripQuickActionDefinition[] = [
  {
    id: "adjust_trip",
    title: copy.adjust.title,
    helpArticleId: "ajustar-viaje-en-ruta",
    resolve: resolveAdjust,
  },
  {
    id: "support_staff",
    title: copy.supportStaff.title,
    helpArticleId: "agregar-personal-apoyo",
    resolve: resolveSupportStaff,
  },
  {
    id: "false_trip",
    title: copy.falseTrip.title,
    helpArticleId: "declarar-viaje-en-falso",
    resolve: resolveFalseTrip,
  },
  {
    id: "revenue_split",
    title: copy.split.title,
    helpArticleId: "repartir-flete",
    resolve: resolveSplit,
  },
  {
    id: "invoice_trip",
    title: copy.invoice.title,
    helpArticleId: "facturar-viaje",
    resolve: resolveInvoice,
  },
  {
    id: "correct_invoice",
    title: copy.correctInvoice.title,
    helpArticleId: "corregir-anular-cfdi",
    resolve: resolveCorrectInvoice,
  },
];

export function resolveTripQuickActions(
  ctx: TripQuickActionsContext,
  definitions: readonly TripQuickActionDefinition[] = TRIP_QUICK_ACTIONS,
): TripQuickAction[] {
  return definitions.map(({ id, title, helpArticleId, resolve }) => {
    const outcome = resolve(ctx);
    return {
      id,
      title,
      ...(helpArticleId && !outcome.hideGuide ? { helpArticleId } : {}),
      ...outcome,
    };
  });
}
