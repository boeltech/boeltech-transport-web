import { useId } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy;

/** Ancho mínimo = etiqueta más ancha del botón, para que «Timbrando…» / «Guardando…» no muevan a los vecinos. */
const STABLE_LABEL_WIDTH = "min-w-[9.5rem]";

export type InvoiceFormActionBarProps = {
  isEditMode: boolean;
  /** Total mostrado en alta (línea 1 del bloque de estado). */
  total: number;
  /** Texto auxiliar de alta (serie/folio); cede su sitio a la razón de bloqueo. */
  submitHint?: string;
  isBusy: boolean;
  draftLabel: string;
  stampLabel: string;
  /** Visibilidad de Timbrar (`invoices.execute`). */
  canExecuteStamp: boolean;
  /** Bloqueo de plan/timbres: sin razón inline, botón con `disabled` nativo. */
  stampingBlocked: boolean;
  /** Razón visible cuando la Carta Porte bloquea Timbrar; `null` si no bloquea. */
  stampBlockedReason: string | null;
  formIsDirty: boolean;
  canDeleteDraft: boolean;
  draftSavedLabel?: string | null;
  onDeleteDraft: () => void;
  onDiscardChanges: () => void;
  onCancel: () => void;
  onDraft: () => void;
  onStamp: () => void;
  /** Clic sobre Timbrar con `aria-disabled` (ej. muestra el toast de bloqueo). */
  onStampBlocked: () => void;
};

/**
 * Barra inferior de «Nueva factura» / «Editar borrador».
 * Los botones son hermanos directos y anclados a la derecha; la razón de
 * bloqueo vive en el bloque de estado (altura reservada) para que nada se mueva.
 */
export function InvoiceFormActionBar({
  isEditMode,
  total,
  submitHint,
  isBusy,
  draftLabel,
  stampLabel,
  canExecuteStamp,
  stampingBlocked,
  stampBlockedReason,
  formIsDirty,
  canDeleteDraft,
  draftSavedLabel,
  onDeleteDraft,
  onDiscardChanges,
  onCancel,
  onDraft,
  onStamp,
  onStampBlocked,
}: InvoiceFormActionBarProps) {
  const reasonId = useId();
  const reason = stampBlockedReason?.trim() ? stampBlockedReason : null;
  const stampNativelyDisabled = isBusy || stampingBlocked;
  const stampAriaDisabled = reason !== null && !stampNativelyDisabled;
  const showSecondary = isEditMode ? formIsDirty : true;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
      <div className="flex min-w-0 flex-col gap-0.5 lg:flex-1">
        <div className="flex min-h-5 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {isEditMode ? (
            <>
              {canDeleteDraft ? (
                <button
                  type="button"
                  className="text-sm text-destructive underline-offset-4 hover:underline disabled:opacity-50"
                  disabled={isBusy}
                  onClick={onDeleteDraft}
                >
                  {copy.edit.deleteDraft}
                </button>
              ) : null}
              {draftSavedLabel ? (
                <span className="text-xs text-muted-foreground">
                  {draftSavedLabel}
                </span>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {copy.amountsPanel.totalLabel}{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {formatMxCurrency(total)}
              </span>
            </p>
          )}
        </div>
        <div className="min-h-8 sm:min-h-4">
          <div role="status" aria-live="polite" aria-atomic="true">
            {reason ? (
              <p
                id={reasonId}
                className="flex items-start gap-1.5 text-xs leading-4 text-muted-foreground"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-warning"
                  aria-hidden
                />
                <span className="min-w-0">{reason}</span>
              </p>
            ) : null}
          </div>
          {!reason && !isEditMode && submitHint ? (
            <p className="text-xs leading-4 text-muted-foreground">
              {submitHint}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex sm:flex-nowrap sm:items-center sm:justify-end lg:shrink-0">
        {showSecondary ? (
          <Button
            type="button"
            variant="ghost"
            className="w-full shrink-0 sm:w-auto"
            disabled={isBusy}
            onClick={isEditMode ? onDiscardChanges : onCancel}
          >
            {isEditMode ? copy.edit.discardChanges : copy.label.cancel}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className={cn(
            "w-full shrink-0 sm:w-auto",
            STABLE_LABEL_WIDTH,
            !showSecondary && "col-span-2 sm:col-span-1",
          )}
          disabled={isBusy}
          onClick={onDraft}
        >
          {draftLabel}
        </Button>
        {canExecuteStamp ? (
          <Button
            type="button"
            className={cn(
              "col-span-2 w-full shrink-0 sm:col-span-1 sm:w-auto",
              STABLE_LABEL_WIDTH,
              "aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-primary",
            )}
            disabled={stampNativelyDisabled}
            aria-disabled={stampAriaDisabled ? true : undefined}
            aria-describedby={reason ? reasonId : undefined}
            onClick={stampAriaDisabled ? onStampBlocked : onStamp}
          >
            {stampLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
