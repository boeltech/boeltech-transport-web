/**
 * Una sola decisión «se puede corregir» post-cierre (handoff FE C2-3 §C.1).
 * Delega en el paquete; no copia la matriz.
 */
import {
  canCorrectTripAfterClose,
  resolvePostCloseInvoiceState,
  type TripCorrectionType,
} from "@boeltech/cfdi-domain";
import type { TripLinkedInvoice } from "@features/trips/domain";
import type { TripOperationalOutcomeType, TripStatusType } from "@features/trips/domain";

export type PostCloseCorrectionType =
  | "cargo_fiscal"
  | "amount_fiscal"
  | "stop_fiscal"
  | "fleet_fiscal";

export type PostCloseCorrectionUi =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "apply_now" }
  | {
      kind: "defer";
      folio: string;
      invoiceId: string;
      canSubstitute: boolean;
      askAdminHint: boolean;
    }
  | { kind: "blocked"; reason: "INVOICE_STAMPING"; folio: string }
  | { kind: "blocked"; reason: "TRIP_HAS_ACTIVE_SPLIT" };

export type ResolvePostCloseCorrectionInput = {
  readonly type: PostCloseCorrectionType;
  readonly tripStatus: TripStatusType;
  readonly operationalOutcome: TripOperationalOutcomeType;
  readonly cfdiEmissionIntent: string | null | undefined;
  readonly hasActiveSplit: boolean;
  /** `trips_fiscal_edit.execute`. */
  readonly canExecuteFiscalEdit: boolean;
  /** Contador: corrige pero no sustituye. */
  readonly canAdminManagerFiscal: boolean;
  readonly invoicesLoading: boolean;
  readonly linkedInvoices: readonly Pick<
    TripLinkedInvoice,
    "id" | "status" | "billingScope" | "serie" | "folio" | "createdAt"
  >[];
  /**
   * Si el defer apunta a una factura que no se puede sustituir (cobros).
   * Default true cuando no se conoce.
   */
  readonly canSubstituteInvoice?: boolean;
};

function formatLinkedFolio(
  invoice: Pick<TripLinkedInvoice, "serie" | "folio">,
): string {
  const serie = invoice.serie?.trim() || "";
  return serie ? `${serie}-${invoice.folio}` : String(invoice.folio);
}

/**
 * Factura que «gana» para copy de defer/stamping: misma prioridad que el
 * paquete (stamping > stamped|cancellation_pending > draft), ignorando accessory.
 */
function pickGoverningInvoice(
  invoices: ResolvePostCloseCorrectionInput["linkedInvoices"],
): (typeof invoices)[number] | null {
  const relevant = invoices.filter(
    (inv) =>
      inv.billingScope !== "accessory" && inv.status !== "cancelled",
  );
  if (relevant.length === 0) return null;

  const stamping = relevant.find((inv) => inv.status === "stamping");
  if (stamping) return stamping;

  const stamped = relevant
    .filter(
      (inv) =>
        inv.status === "stamped" || inv.status === "cancellation_pending",
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (stamped[0]) return stamped[0];

  const draft = relevant
    .filter((inv) => inv.status === "draft")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return draft[0] ?? null;
}

export function resolvePostCloseCorrection(
  input: ResolvePostCloseCorrectionInput,
): PostCloseCorrectionUi {
  if (!input.canExecuteFiscalEdit) {
    return { kind: "hidden" };
  }

  if (input.invoicesLoading) {
    return { kind: "loading" };
  }

  const invoiceState = resolvePostCloseInvoiceState(
    input.linkedInvoices.map((inv) => ({
      status: inv.status,
      billingScope: inv.billingScope,
    })),
  );

  const result = canCorrectTripAfterClose(
    input.type as TripCorrectionType,
    {
      status: input.tripStatus,
      operationalOutcome: input.operationalOutcome,
      sinCfdi: input.cfdiEmissionIntent === "sin_cfdi_efectivo",
      hasActiveSplit: input.hasActiveSplit,
    },
    invoiceState,
  );

  if (result.mode === "blocked") {
    if (result.reason === "INVOICE_STAMPING") {
      const governing = pickGoverningInvoice(input.linkedInvoices);
      return {
        kind: "blocked",
        reason: "INVOICE_STAMPING",
        folio: governing ? formatLinkedFolio(governing) : "la factura",
      };
    }
    if (result.reason === "TRIP_HAS_ACTIVE_SPLIT") {
      return { kind: "blocked", reason: "TRIP_HAS_ACTIVE_SPLIT" };
    }
    return { kind: "hidden" };
  }

  if (result.mode === "apply_now") {
    return { kind: "apply_now" };
  }

  const governing = pickGoverningInvoice(input.linkedInvoices);
  const folio = governing ? formatLinkedFolio(governing) : "la factura";
  const invoiceId = governing?.id ?? "";
  const canSubstitute =
    input.canSubstituteInvoice !== false && Boolean(invoiceId);
  return {
    kind: "defer",
    folio,
    invoiceId,
    canSubstitute,
    askAdminHint: !input.canAdminManagerFiscal,
  };
}
