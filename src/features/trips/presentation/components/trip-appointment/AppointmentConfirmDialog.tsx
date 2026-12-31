import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@shared/lib/utils/cn";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button } from "@shared/ui/button";

import { appointmentCopy as copy } from "../../copy/tripDetail/appointmentCopy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import {
  FiscalCorrectionReasonField,
  isFiscalCorrectionReasonValid,
} from "../trip-fiscal/sections/FiscalCorrectionReasonField";
import { revealFocusedField, useVisibleSheetArea } from "../trip-tracking/useVisibleSheetArea";

const dialogCopy = tripChangeCopy.dialog;

export type AppointmentChangeSummary = {
  place: string;
  before: string;
  after: string;
};

/**
 * Pide el motivo de un cambio de cita. No es el diálogo del motor: la cita no
 * toca la factura y aquí nunca se habla de ella.
 */
export function AppointmentConfirmDialog({
  change,
  onCancel,
  onConfirm,
}: {
  change: AppointmentChangeSummary;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const reasonId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState("");
  const [showError, setShowError] = useState(false);
  const visibleArea = useVisibleSheetArea();
  const invalid = !isFiscalCorrectionReasonValid(reason);
  const error = showError && invalid ? dialogCopy.reasonTooShort : null;
  const compact = Boolean(visibleArea);

  useEffect(() => {
    if (visibleArea || error) revealFocusedField(bodyRef.current);
  }, [visibleArea, error]);

  const handleConfirm = () => {
    if (invalid) {
      setShowError(true);
      document.getElementById(reasonId)?.focus();
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent
        className={cn(
          "flex max-h-[90vh] flex-col overflow-hidden",
          // Con poco alto se aprieta para que Motivo y su error quepan completos.
          compact && "translate-y-0 gap-2 p-4",
        )}
        // Con el teclado abierto, los botones quedan arriba de él.
        style={
          visibleArea
            ? { top: visibleArea.top, maxHeight: visibleArea.height }
            : undefined
        }
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(reasonId)?.focus();
        }}
      >
        <AlertDialogHeader className="shrink-0 text-left">
          <AlertDialogTitle>{copy.confirm.title}</AlertDialogTitle>
          <AlertDialogDescription className="sr-only">
            {copy.confirm.title}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div
          ref={bodyRef}
          className={cn(
            "-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1",
            compact ? "space-y-2" : "space-y-4",
          )}
        >
          <section
            className={cn(
              "rounded-md bg-muted px-3",
              compact ? "py-1.5" : "space-y-1 py-2.5",
            )}
            aria-label={dialogCopy.changesHeading}
          >
            <h3 className="text-sm font-medium text-foreground">
              {dialogCopy.changesHeading}
            </h3>
            <p className="text-sm tabular-nums text-foreground">
              {change.place}: {change.before} →{" "}
              <strong className="inline-block font-semibold">{change.after}</strong>
            </p>
          </section>
          <div data-sheet-field="">
            <FiscalCorrectionReasonField
              id={reasonId}
              value={reason}
              onChange={setReason}
              error={error}
              label={dialogCopy.reasonLabel}
              placeholder={dialogCopy.reasonPlaceholder}
            />
          </div>
        </div>
        <AlertDialogFooter className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:space-x-0">
          <AlertDialogCancel className="mt-0 h-11 sm:h-9">
            {dialogCopy.cancel}
          </AlertDialogCancel>
          <Button type="button" className="h-11 sm:h-9" onClick={handleConfirm}>
            {dialogCopy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
