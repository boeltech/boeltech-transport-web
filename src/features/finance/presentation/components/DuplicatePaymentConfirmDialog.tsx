import type { DuplicatePaymentNotice } from "@features/finance/infrastructure/financePaymentsApi";
import { AlertWithIcon } from "@shared/ui/alert";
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
import { buttonVariants } from "@shared/ui/button";
import { InfoRow } from "@shared/ui/data-display";
import { cn } from "@shared/lib/utils/cn";
import { formatDate, formatTime24h } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";

import { registerCollectionCopy } from "../copy/registerCollectionCopy";

const copy = registerCollectionCopy.duplicatePayment;

export interface DuplicatePaymentConfirmDialogProps {
  open: boolean;
  notice: DuplicatePaymentNotice | null;
  /** Facturas del cobro que se intenta registrar. */
  invoiceCount: number;
  /** PPD genera complemento de pago; PUE no. */
  emitsComplement: boolean;
  isPending?: boolean;
  onBack: () => void;
  onConfirm: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}

function DataRow({ label, value }: { label: string; value: string }) {
  return (
    <InfoRow
      variant="inline"
      label={label}
      value={<span className="block text-right">{value}</span>}
      className="flex-row items-start justify-between gap-4 py-1.5"
    />
  );
}

/** Aviso de cobro repetido: la acción segura es la principal y recibe el foco. */
export function DuplicatePaymentConfirmDialog({
  open,
  notice,
  invoiceCount,
  emitsComplement,
  isPending = false,
  onBack,
  onConfirm,
  onCloseAutoFocus,
}: DuplicatePaymentConfirmDialogProps) {
  if (!notice) return null;

  const { payments, total } = notice;
  const hiddenCount = Math.max(0, total - payments.length);
  const matchedLabels = [
    ...new Map(
      payments.flatMap((payment) =>
        payment.invoices.map((invoice) => [invoice.invoiceId, invoice.label]),
      ),
    ).values(),
  ];
  // Con cobros sin describir no se sabe si coinciden otras facturas: no se da la cuenta.
  const matched = hiddenCount === 0 ? matchedLabels : null;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onBack();
      }}
    >
      <AlertDialogContent
        className="flex max-h-[92dvh] flex-col"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{copy.title(total)}</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.support({
              paymentCount: total,
              invoiceCount,
              matchedCount: matched?.length ?? null,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div
          role="region"
          aria-label={copy.listLabel}
          tabIndex={0}
          className="min-h-0 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {payments.map((payment) => (
            <div key={payment.id} className="rounded-lg border bg-card px-4 py-1.5">
              {payment.invoices.map((invoice) => (
                <div key={invoice.invoiceId} className="border-b">
                  <DataRow label={copy.fields.invoice} value={invoice.label} />
                  <DataRow
                    label={copy.fields.amount}
                    value={formatMxCurrency(invoice.amount)}
                  />
                </div>
              ))}
              <DataRow
                label={copy.fields.paymentDate}
                value={formatDate(payment.paymentDate)}
              />
              <DataRow
                label={copy.fields.paymentForm}
                value={payment.paymentFormName ?? payment.paymentForm}
              />
              <DataRow
                label={copy.fields.reference}
                value={payment.reference ?? copy.noReference}
              />
              <DataRow
                label={copy.fields.createdBy}
                value={`${payment.createdByName ?? copy.unknownUser} · ${formatDate(payment.createdAt)}, ${formatTime24h(payment.createdAt).slice(0, 5)}`}
              />
            </div>
          ))}
          {hiddenCount > 0 ? (
            <p className="text-sm text-muted-foreground">{copy.more(hiddenCount)}</p>
          ) : null}
        </div>

        <AlertWithIcon variant="warning" className="shrink-0">
          {copy.consequence({
            invoiceCount,
            matchedLabel: matched?.length === 1 ? (matched[0] ?? null) : null,
            emitsComplement,
          })}
        </AlertWithIcon>

        <AlertDialogFooter className="shrink-0 gap-2 sm:space-x-0">
          <AlertDialogAction
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 text-foreground sm:h-9",
            )}
            disabled={isPending}
            onClick={(event) => {
              // Sigue abierto mientras se guarda; el formulario lo cierra con la respuesta.
              event.preventDefault();
              onConfirm();
            }}
          >
            {isPending ? copy.saving : copy.confirm}
          </AlertDialogAction>
          <AlertDialogCancel
            className={cn(
              buttonVariants({ variant: "default" }),
              "mt-0 h-11 border-primary hover:text-primary-foreground sm:h-9",
            )}
            disabled={isPending}
          >
            {copy.back}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
