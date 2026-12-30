import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useToast } from "@shared/hooks";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { formatSaasCfdiSeriesFolio } from "@shared/saas-cfdi";
import type { PlatformSaasInvoiceDetail } from "../../domain/entities";
import {
  useChangeSaasInvoiceDueDate,
  usePlatformTenantSaasInvoices,
} from "../../application/hooks/usePlatformSaasAr";
import { hasStampedInvoice } from "./chargeActions";
import { chargeSheetSubtitle } from "./chargeCorrectionUi";
import { daysBetween, dueDateErrors, dueDateRange } from "./dueDateForm";
import { OpsChangeList } from "./OpsChangeList";
import { formatDayKey, formatShortDayKey } from "./opsChargeDetailCopy";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { todayMexicoCity } from "./registerPaymentForm";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsFormErrors,
  OpsInput,
  OpsLabel,
  OpsTextarea,
} from "./ui";

export interface OpsChangeDueDateSheetProps {
  invoice: PlatformSaasInvoiceDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountLabel?: string | null;
  billingEmail?: string | null;
  /** `past_due`: la suscripción puede salir de la mora con la nueva fecha. */
  subscriptionStatus?: string | null;
  /** Hay tarjeta guardada: la nueva fecha no detiene el cobro automático. */
  cardMayBeCharged: boolean;
  product?: ReactNode;
}

/** «Cambiar el vencimiento»: solo la fecha; no toca el monto ni la factura. */
export function OpsChangeDueDateSheet(props: OpsChangeDueDateSheetProps) {
  return props.open ? <ChangeDueDate {...props} /> : null;
}

const plural = (n: number) => (n === 1 ? "día" : "días");

function ChangeDueDate({
  invoice,
  open,
  onOpenChange,
  accountLabel,
  billingEmail,
  subscriptionStatus,
  cardMayBeCharged,
  product,
}: OpsChangeDueDateSheetProps) {
  const { toast } = useToast();
  const uid = useId();
  const [range] = useState(() => dueDateRange());
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [apiError, setApiError] = useState<{ title: string; description: string } | null>(null);
  const mutation = useChangeSaasInvoiceDueDate();
  const tenantInvoices = usePlatformTenantSaasInvoices(invoice.tenantId);

  const current = invoice.dueDate ? todayMexicoCity(new Date(invoice.dueDate)) : null;
  const errors = dueDateErrors({ date, reason, current }, range);
  const shown = submitted ? errors : {};
  const validDate = date && !errors.date ? date : null;
  const overdue = invoice.daysOverdue > 0;
  // Si otro cobro sigue vencido, la suscripción no sale de la mora.
  const leavesArrears =
    overdue &&
    subscriptionStatus === "past_due" &&
    tenantInvoices.data != null &&
    !tenantInvoices.data.some(
      (i) => i.id !== invoice.id && i.status === "open" && i.daysOverdue > 0,
    );
  const stamped = hasStampedInvoice(invoice.cfdi);
  const invoiceFolio = formatSaasCfdiSeriesFolio(invoice.cfdi?.series, invoice.cfdi?.folio);
  const daysAhead = validDate ? daysBetween(range.min, validDate) : null;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setApiError(null);
    if (errors.date || errors.reason || mutation.isPending) return;
    try {
      const { notified } = await mutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        payload: { dueDate: date, reason: reason.trim(), notify },
      });
      const title = `El cobro vence el ${formatDayKey(date)}`;
      toast(
        notify && !notified
          ? {
              title,
              description: "La fecha cambió, pero no se pudo enviar el correo. Avísale al cliente.",
              variant: "warning",
              duration: 12_000,
            }
          : {
              title,
              description: notify ? "Le avisamos al cliente por correo." : undefined,
              variant: "success",
            },
      );
      onOpenChange(false);
    } catch (error) {
      setApiError(describeSendOnceError(error, "No se pudo cambiar el vencimiento"));
    }
  };

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={onOpenChange}
      title="Cambiar el vencimiento"
      titleClassName="ops-pay-title"
      description={
        <>
          {chargeSheetSubtitle(invoice, accountLabel)} {product}
        </>
      }
      contentClassName="ops-pay-sheet overflow-y-auto"
      testId="ops-change-due-date-sheet"
      footer={
        <>
          <OpsButton
            type="button"
            variant="ghost"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </OpsButton>
          <OpsButton type="submit" form={`${uid}-form`} loading={mutation.isPending}>
            {mutation.isPending
              ? "Cambiando…"
              : validDate
                ? `Cambiar al ${formatDayKey(validDate)}`
                : "Cambiar el vencimiento"}
          </OpsButton>
        </>
      }
    >
      {apiError ? (
        <OpsAlert tone="danger" title={apiError.title}>
          {apiError.description}
        </OpsAlert>
      ) : null}
      <form id={`${uid}-form`} onSubmit={onSubmit} className="space-y-4" noValidate>
        <OpsFormErrors
          messages={[
            ...(shown.date ? [{ id: `${uid}-date`, message: shown.date }] : []),
            ...(shown.reason ? [{ id: `${uid}-reason`, message: shown.reason }] : []),
          ]}
        />
        <div className="ops-pay-grid">
          <div className="ops-pay-field">
            <OpsLabel htmlFor={`${uid}-current`}>Vence hoy</OpsLabel>
            <OpsInput
              id={`${uid}-current`}
              mono
              disabled
              value={formatCollectionsDate(invoice.dueDate)}
              aria-describedby={overdue ? `${uid}-current-hint` : undefined}
            />
            {overdue ? (
              <p id={`${uid}-current-hint`} className="ops-type-caption ops-text-muted m-0">
                vencido {invoice.daysOverdue} {plural(invoice.daysOverdue)}
              </p>
            ) : null}
          </div>
          <div className="ops-pay-field">
            <OpsLabel htmlFor={`${uid}-date`}>Nueva fecha</OpsLabel>
            <OpsInput
              id={`${uid}-date`}
              type="date"
              mono
              min={range.min}
              max={range.max}
              value={date}
              error={Boolean(shown.date)}
              aria-invalid={shown.date ? true : undefined}
              aria-describedby={shown.date ? `${uid}-date-error` : `${uid}-date-hint`}
              onChange={(e) => setDate(e.target.value)}
            />
            {shown.date ? (
              <OpsFieldError fieldId={`${uid}-date`} message={shown.date} />
            ) : (
              <p id={`${uid}-date-hint`} className="ops-type-caption ops-text-muted m-0">
                {daysAhead == null
                  ? `hasta el ${formatDayKey(range.max)}`
                  : daysAhead === 0
                    ? "hoy"
                    : `${daysAhead} ${plural(daysAhead)} a partir de hoy`}
              </p>
            )}
          </div>
        </div>

        <div className="ops-pay-field">
          <OpsLabel htmlFor={`${uid}-reason`}>
            Motivo <span className="ops-pay-optional">· queda en Auditoría</span>
          </OpsLabel>
          <OpsTextarea
            id={`${uid}-reason`}
            rows={2}
            maxLength={500}
            placeholder="Prórroga acordada con el cliente"
            value={reason}
            aria-invalid={shown.reason ? true : undefined}
            aria-describedby={shown.reason ? `${uid}-reason-error` : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
          <OpsFieldError fieldId={`${uid}-reason`} message={shown.reason} />
        </div>

        <OpsChangeList
          label="Qué cambia"
          tone="accent"
          items={[
            ...(overdue
              ? [
                  validDate
                    ? `Deja de aparecer como vencido hasta el ${formatShortDayKey(validDate)}.`
                    : "Deja de aparecer como vencido hasta la nueva fecha.",
                ]
              : []),
            "Los avisos de cobro que envíes mostrarán la nueva fecha.",
            ...(leavesArrears
              ? [
                  "La suscripción deja de estar en mora. Si el acceso ya está suspendido, se reactiva aparte.",
                ]
              : []),
          ]}
        />
        <OpsChangeList
          label="Qué no cambia"
          tone="keeps"
          items={[
            `El monto${stamped ? ` y la factura${invoiceFolio ? ` ${invoiceFolio}` : ""}` : ""}. No se emite nada ante el SAT.`,
          ]}
        />

        <div>
          <OpsCheckbox
            label="Avisar al cliente"
            checked={notify}
            aria-describedby={`${uid}-notify-hint`}
            onChange={(e) => setNotify(e.target.checked)}
          />
          <p id={`${uid}-notify-hint`} className="ops-type-caption ops-text-muted m-0">
            {billingEmail
              ? `Correo con la nueva fecha a ${billingEmail} y a los administradores del cliente.`
              : "Correo con la nueva fecha a los administradores del cliente."}
          </p>
        </div>

        {cardMayBeCharged ? (
          <OpsAlert tone="warn" title="El cobro a la tarjeta no espera a la nueva fecha">
            El cliente tiene tarjeta guardada: el cobro automático puede hacerse antes del nuevo
            vencimiento.
          </OpsAlert>
        ) : null}
      </form>
    </OpsRiskSheetShell>
  );
}
