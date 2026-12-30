/** Línea del diálogo de eliminar un borrador: qué pasa con la tarifa del viaje (HS-18). */
import { useTripRateOnDelete } from "@features/invoicing/application";
import type { TripRateOnDelete } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.edit;

const money = (amount: number) =>
  amount.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

function rateLine(rate: TripRateOnDelete | null): string | null {
  switch (rate?.reason) {
    case "restored":
      return rate.previousRate === null
        ? null
        : copy.deleteRateRestored(money(rate.previousRate));
    case "changed_later":
      return copy.deleteRateChangedLater(money(rate.currentRate));
    case "closed_with_rate":
      return copy.deleteRateTripCompleted(money(rate.currentRate));
    default:
      return null;
  }
}

/** Va dentro del contenido del diálogo: se monta al abrir y ahí vuelve a pedir la factura. */
export function DraftDeleteRateNotice({ invoiceId }: { invoiceId: string }) {
  const line = rateLine(useTripRateOnDelete(invoiceId));
  return (
    <p role="status" className="text-sm empty:hidden">
      {line}
    </p>
  );
}
