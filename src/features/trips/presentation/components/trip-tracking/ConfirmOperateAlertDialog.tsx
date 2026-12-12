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
import { cn } from "@shared/lib/utils/cn";

export interface ConfirmOperateAlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  discardLabel: string;
  onConfirm: () => void;
  /** Cancelar carga y otras destructivas — mismo estilo que «Eliminar carga». */
  destructive?: boolean;
  isPending?: boolean;
}

/**
 * Confirmación binaria Operate (AlertDialog del DS).
 * Composición local — no `window.confirm`; patrón «Eliminar carga».
 */
export function ConfirmOperateAlertDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  discardLabel,
  onConfirm,
  destructive = false,
  isPending = false,
}: ConfirmOperateAlertDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onClick={(event) => event.stopPropagation()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{discardLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            className={cn(
              destructive &&
                "bg-destructive text-destructive-foreground hover:bg-destructive/90",
            )}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
