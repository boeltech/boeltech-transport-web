import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button, buttonVariants } from "@shared/ui/button";
import type { BillingArrearsInvoice } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { chargeMonths } from "../utils/transferNotice";

interface PayNotFoundChargeDialogProps {
  open: boolean;
  /** Se conserva al cerrar, para que el título no cambie mientras se va. */
  invoice: BillingArrearsInvoice;
  /** El mismo texto del botón del renglón. */
  confirmLabel: string;
  onClose: () => void;
  onPay: () => void;
  /** Lleva el foco al aviso en «Cómo pagas». */
  onReview: () => void;
}

/** Quien ya transfirió pagaría dos veces. El foco inicial va a «Revisar aviso». */
export function PayNotFoundChargeDialog({
  open,
  invoice,
  confirmLabel,
  onClose,
  onPay,
  onReview,
}: PayNotFoundChargeDialogProps) {
  const copy = billingCopy.transferNotice.payNotFound;
  const openerRef = useRef<HTMLElement | null>(null);
  const reviewingRef = useRef(false);
  const paidRef = useRef(false);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AlertDialogContent
        className="w-[calc(100%-2rem)] rounded-lg"
        onOpenAutoFocus={() => {
          openerRef.current = document.activeElement as HTMLElement | null;
          reviewingRef.current = false;
          paidRef.current = false;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (reviewingRef.current) onReview();
          else openerRef.current?.focus();
        }}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{copy.title(chargeMonths([invoice]))}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:space-x-0">
          <AlertDialogCancel
            className={buttonVariants({
              className:
                "mt-0 min-h-11 border-transparent hover:text-primary-foreground sm:min-h-9",
            })}
            onClick={() => {
              reviewingRef.current = true;
            }}
          >
            {copy.review}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 sm:min-h-9"
            onClick={() => {
              /** El botón sigue en pantalla mientras cierra: un solo cobro. */
              if (paidRef.current || !open) return;
              paidRef.current = true;
              onClose();
              onPay();
            }}
          >
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
