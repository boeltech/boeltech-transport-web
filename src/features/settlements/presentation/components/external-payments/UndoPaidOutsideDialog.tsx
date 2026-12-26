import type { ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@shared/ui/dialog";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";

/** Confirmación única para deshacer un viaje o el sueldo de un periodo. */
export function UndoPaidOutsideDialog({
  open,
  title,
  body,
  children,
  isPending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  children?: ReactNode;
  isPending: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-6">{title}</DialogTitle>
          <DialogDescription className="text-foreground">{body}</DialogDescription>
        </DialogHeader>
        {children}
        {error ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden />
            <AlertTitle>{externalPaymentsCopy.undoTrip.error}</AlertTitle>
            <AlertDescription>
              {isApiError(error) && error.isNetworkError
                ? externalPaymentsCopy.connectionError
                : getErrorMessage(error)}
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>
            {externalPaymentsCopy.cancel}
          </Button>
          <Button type="button" disabled={isPending} onClick={onConfirm}>
            {isPending ? externalPaymentsCopy.saving : externalPaymentsCopy.undoTrip.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
