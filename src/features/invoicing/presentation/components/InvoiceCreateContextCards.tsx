import { Badge } from "@shared/ui/badge";

import type { Invoice, InvoicePrefill } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy;
const ctxCopy = invoicingCopy.createContext;

export type InvoiceCreateContextCardsProps = {
  mode: "create" | "edit";
  prefill?: InvoicePrefill | null;
  tripId?: string;
  invoice?: Invoice | null;
  receiverName?: string;
  /** Alta: RFC del receptor en curso (viene del formulario). */
  receiverRfc?: string;
  /** Alta: total calculado en vivo desde los conceptos. */
  total?: number;
  /**
   * Origen seguro para el chevron del viaje al salir del alta (Opción S).
   * Típicamente Por facturar; nunca `/invoices/new`.
   * @deprecated A1-F2: el viaje vive en el encabezado (`InvoiceCreateTripSubline`).
   */
  tripReturnFrom?: string;
  sharePercent?: number | null;
  splitLegsInvoiced?: number;
  splitLegsTotal?: number;
  attachCartaPorte?: boolean;
  showCartaPorte?: boolean;
  cartaPorteAlreadyAttached?: boolean;
};

/**
 * A1-F2: la card Cliente · Viaje · Total salió del artboard (va en el encabezado +
 * Datos de cobro). Solo queda la franja de reparto / Carta Porte en `split_share`.
 */
export function InvoiceCreateContextCards({
  mode,
  prefill,
  sharePercent,
  splitLegsInvoiced,
  splitLegsTotal,
  attachCartaPorte,
  showCartaPorte,
  cartaPorteAlreadyAttached = false,
}: InvoiceCreateContextCardsProps) {
  if (mode === "edit") return null;

  const splitShareCopy = copy.splitShare;
  const resolvedSharePercent = sharePercent ?? prefill?.sharePercent ?? null;
  const showSplitProgress =
    splitLegsTotal != null && splitLegsTotal > 0 && splitLegsInvoiced != null;
  const showCartaPorteControl =
    Boolean(showCartaPorte) && attachCartaPorte != null;

  if (!showSplitProgress && !showCartaPorteControl) return null;

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-3">
        {showSplitProgress ? (
          <Badge
            variant="secondary"
            className="text-sm font-medium"
            aria-label={ctxCopy.splitShareProgressLabel}
          >
            {ctxCopy.splitShareProgress(splitLegsInvoiced!, splitLegsTotal!)}
          </Badge>
        ) : null}
        {resolvedSharePercent != null ? (
          <Badge variant="outline" className="text-sm font-semibold">
            {ctxCopy.splitSharePercent(resolvedSharePercent)}
          </Badge>
        ) : null}
        {showCartaPorteControl ? (
          <label className="flex items-start gap-2 text-sm">
            <input
              id="attach-carta-porte"
              type="checkbox"
              className="mt-1"
              checked={attachCartaPorte}
              disabled
            />
            <span>
              {splitShareCopy.attachCartaPorteLabel}
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {cartaPorteAlreadyAttached
                  ? splitShareCopy.attachCartaPorteDisabledHint
                  : splitShareCopy.attachCartaPorteHint}
              </span>
            </span>
          </label>
        ) : null}
      </div>
    </div>
  );
}
