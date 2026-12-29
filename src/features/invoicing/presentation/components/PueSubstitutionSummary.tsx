import type { Invoice } from "@features/invoicing/domain";
import { useFormaPagoLabel } from "@features/catalogs";
import { financeCopy } from "@features/finance/presentation/copy";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@shared/ui/table";
import { formatDate, getTodayString } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.substitute.pueSwap;
const SHORT_FORM_LABELS = financeCopy.page.portal.paymentFormLabels;

const HEAD_CLASS = "h-9 bg-muted px-2.5 text-xs";
const CELL_CLASS = "px-2.5 py-2 align-top text-[13px] sm:whitespace-nowrap";
const NEW_CLASS = "bg-primary/10 font-medium";

/** «03 · Transferencia»: nombre corto; si no lo hay, el del catálogo. */
function usePaymentFormText(code: string | null | undefined): string {
  const { label } = useFormaPagoLabel(code);
  if (!code) return copy.formPending;
  const short = SHORT_FORM_LABELS[code];
  return short ? `${code} · ${short}` : (label ?? code).replace(" - ", " · ");
}

export interface PueSubstitutionDiffProps {
  invoice: Invoice;
  newMethod: "PUE" | "PPD";
  /** Vacía mientras no se elige. */
  newForm: string;
  newTotal: number;
  /** Texto de lo que se corrigió aparte de método y forma; null si nada. */
  otherChanges: string | null;
  onCorrectMore: () => void;
  disabled?: boolean;
}

/** HS-51 — «Qué cambia» entre la PUE de hoy y la nueva. */
export function PueSubstitutionDiff({
  invoice,
  newMethod,
  newForm,
  newTotal,
  otherChanges,
  onCorrectMore,
  disabled = false,
}: PueSubstitutionDiffProps) {
  const folio = `${invoice.serie}-${invoice.folio}`;
  const currentForm = usePaymentFormText(invoice.paymentForm);
  const nextForm = usePaymentFormText(newForm);
  const total = formatMxCurrency(newTotal);

  const rows = [
    {
      label: copy.method,
      today: copy.methodValue.PUE,
      next: copy.methodValue[newMethod],
    },
    { label: copy.form, today: currentForm, next: nextForm },
    {
      label: copy.relation,
      today: copy.relationNone,
      next: copy.relationNew(folio),
    },
    {
      label: copy.issuedOn,
      today: formatDate(invoice.issuedAt),
      next: copy.issuedToday(formatDate(getTodayString())),
    },
  ];

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{copy.diffTitle}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className={HEAD_CLASS}>{copy.diffField}</TableHead>
            <TableHead className={HEAD_CLASS}>{copy.diffToday(folio)}</TableHead>
            <TableHead className={cn(HEAD_CLASS, "bg-primary/20 text-primary")}>
              {copy.diffNew}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label}>
              <TableCell className={cn(CELL_CLASS, "font-medium")}>
                {row.label}
              </TableCell>
              <TableCell className={CELL_CLASS}>{row.today}</TableCell>
              <TableCell className={cn(CELL_CLASS, NEW_CLASS)}>
                {row.next}
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell className={cn(CELL_CLASS, "font-medium")}>
              {copy.rest}
            </TableCell>
            <TableCell className={cn(CELL_CLASS, "sm:whitespace-normal")} colSpan={2}>
              {otherChanges
                ? copy.restChanged(otherChanges, total)
                : copy.restUnchanged(total)}{" "}
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-[13px]"
                disabled={disabled}
                onClick={onCorrectMore}
              >
                {copy.correctMore}
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </section>
  );
}

/** HS-51 — «Al confirmar»: timbrar la nueva y cancelar la de hoy. */
export function PueSubstitutionSteps({
  folio,
  newMethod,
  newTotal,
}: {
  folio: string;
  newMethod: "PUE" | "PPD";
  newTotal: number;
}) {
  const total = formatMxCurrency(newTotal);
  const steps = [
    {
      title: copy.stampStep(newMethod),
      detail:
        newMethod === "PPD" ? copy.stampStepPpd(total) : copy.stampStepPue(total),
    },
    { title: copy.cancelStep(folio), detail: copy.cancelStepDetail(folio) },
  ];

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{copy.stepsTitle}</h3>
      <ol className="list-none space-y-2">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex gap-3 rounded-md border bg-card px-3 py-2.5 text-sm"
          >
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold tabular-nums"
              aria-hidden
            >
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="font-medium">{step.title}</p>
              <p className="text-xs text-muted-foreground">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="pt-2 text-xs text-muted-foreground">{copy.retryNote}</p>
    </section>
  );
}
