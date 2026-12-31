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
import { billingCopy } from "../copy/billingCopy";

interface WithdrawTransferNoticeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Más de un cargo vuelve a quedar por pagar. */
  several: boolean;
  cardWillResume: boolean;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  /** Al cerrar, el foco vuelve a la hoja. */
  onClosed: () => void;
}

/** Confirmar el retiro. El foco inicial va a «Conservar aviso». */
export function WithdrawTransferNoticeDialog({
  open,
  onOpenChange,
  several,
  cardWillResume,
  busy,
  error,
  onConfirm,
  onClosed,
}: WithdrawTransferNoticeDialogProps) {
  const copy = billingCopy.transferNotice.withdraw;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <AlertDialogContent
        className="w-[calc(100%-2rem)] rounded-lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.body(several)}
            {cardWillResume ? ` ${copy.cardResumes}` : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel className="mt-0 min-h-11 sm:min-h-9" disabled={busy}>
            {copy.keep}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 sm:min-h-9"
            isLoading={busy}
            onClick={onConfirm}
          >
            {copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
