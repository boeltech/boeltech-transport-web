import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import {
  approvalsCopy,
  type SelfApprovalSubject,
} from "../copy/approvalsCopy";

const copy = approvalsCopy.selfApproval;

export interface SelfApprovalConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: SelfApprovalSubject;
  onConfirm: () => void;
  isPending?: boolean;
  /** Contenido en línea al final de la descripción (p. ej. `ReapprovalConfirmNote`). */
  note?: ReactNode;
  /** Bloque aparte de la descripción (avisos, importes): no va dentro de un párrafo. */
  details?: ReactNode;
  confirmDisabled?: boolean;
}

/** ADR-0098 UX1: confirmación explícita antes de autorizar lo propio. */
export function SelfApprovalConfirmDialog({
  open,
  onOpenChange,
  subject,
  onConfirm,
  isPending = false,
  note,
  details,
  confirmDisabled = false,
}: SelfApprovalConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {/* Evita que el clic burbujee a filas clicables de tablas (portal React). */}
      <AlertDialogContent
        className="max-h-[92dvh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.confirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.confirmBody(subject)}
            {note}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {details}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{copy.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isPending || confirmDisabled}>
            {copy.confirmAction}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
