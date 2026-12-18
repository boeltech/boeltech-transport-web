import type {
  Trip,
  TripChangePreview,
} from "@features/trips/domain";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import type { TripChangeConfirmKind } from "@features/trips/application/hooks/trip/useTripChange";

const copy = tripChangeCopy.dialog;

function formatMoney(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return "$0.00";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(amount);
}

export type TripChangeInvoiceCopy = {
  phrase: string;
  effects: string[];
};

/**
 * Textos «frase» + «En la factura» según estado de factura y efectos del preview.
 */
export function buildTripChangeInvoiceCopy(input: {
  trip: Trip;
  kind: TripChangeConfirmKind;
  preview: TripChangePreview | null;
  previewFailed: boolean;
  stopCount?: number;
  totalDistKm?: number | null;
}): TripChangeInvoiceCopy {
  const { trip, kind, preview, previewFailed, stopCount, totalDistKm } = input;
  const folio =
    trip.changePolicy?.invoice.folio ??
    trip.invoicing?.invoiceFolio ??
    "la factura";
  const invoiceState =
    trip.changePolicy?.invoice.state ??
    trip.invoicing?.invoiceStatus ??
    "none";
  const stampingState =
    trip.changePolicy?.invoice.stampingState ??
    preview?.stampingState ??
    null;
  const baseRate = trip.costs?.baseRate ?? null;
  const amount = formatMoney(baseRate);

  if (previewFailed) {
    return { phrase: copy.previewFailed, effects: [] };
  }

  // N4 / decisión 20: clase de ruta no marca Atención fiscal ni reescribe CP.
  if (kind === "route_type") {
    return { phrase: "", effects: [] };
  }

  if (invoiceState === "stamping" && stampingState === "unresponsive") {
    return {
      phrase: copy.phrase.unresponsive(folio),
      effects: [copy.invoiceEffects.unresponsive],
    };
  }

  if (invoiceState === "stamped") {
    return {
      phrase: copy.phrase.stamped(folio),
      effects: [copy.invoiceEffects.stamped],
    };
  }

  if (invoiceState === "draft") {
    const effects: string[] = [];
    if (kind === "rate") {
      effects.push(copy.invoiceEffects.draftRate(folio, amount));
    } else if (kind === "route") {
      effects.push(
        copy.invoiceEffects.draftRoute(
          folio,
          stopCount ?? trip.stops?.length ?? 0,
          totalDistKm ?? trip.totalDistRec ?? null,
        ),
      );
      effects.push(copy.invoiceEffects.draftFreightUnchanged(amount));
    } else {
      effects.push(copy.invoiceEffects.draftGeneric(folio));
      effects.push(copy.invoiceEffects.draftFreightUnchanged(amount));
    }
    return {
      phrase: copy.phrase.draft,
      effects,
    };
  }

  return { phrase: "", effects: [] };
}
