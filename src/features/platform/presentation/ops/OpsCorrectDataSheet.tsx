import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useToast } from "@shared/hooks";
import {
  cfdiUseOptions,
  formatFiscalCatalogOption,
  formatSaasCfdiSeriesFolio,
  taxRegimeOptionsForRfc,
  type FiscalCatalogOption,
} from "@shared/saas-cfdi";
import type { PlatformFiscalReceiver } from "../../domain/saasCfdi";
import { useVoidSaasInvoice } from "../../application/hooks/usePlatformSaasAr";
import {
  chargeSheetSubtitle,
  describeCorrectionError,
  toastCorrected,
  type CorrectionSheetProps,
} from "./chargeCorrectionUi";
import { OpsChangeList } from "./OpsChangeList";
import { NEEDS_ACCOUNT_TEXT } from "./opsChargeDetailCopy";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { OpsAlert, OpsButton, OpsFieldError, OpsLabel, OpsTextarea } from "./ui";
import { CANCEL_PENDING_THRESHOLD_CENTS } from "./voidSaasInvoiceUi";

export interface OpsCorrectDataSheetProps extends CorrectionSheetProps {
  hasAccount: boolean;
  receiver: PlatformFiscalReceiver | null;
  receiverStatus: "loading" | "error" | "ready";
  onRetryReceiver: () => void;
  /** Abre la ficha fiscal; al cerrarla se vuelve a esta hoja. */
  onEditReceiver: () => void;
  product?: ReactNode;
}

/** «601 · General de Ley Personas Morales» */
const catalogText = (options: readonly FiscalCatalogOption[], code: string | null | undefined) => {
  const option = options.find((o) => o.code === code?.trim());
  return option ? formatFiscalCatalogOption(option) : code;
};

/** «Corregir datos» con factura timbrada: la sustituye por una con la ficha fiscal actual. */
export function OpsCorrectDataSheet(props: OpsCorrectDataSheetProps) {
  return props.open ? <CorrectData {...props} /> : null;
}

function CorrectData({
  invoice,
  open,
  onOpenChange,
  accountLabel,
  hasAccount,
  receiver,
  receiverStatus,
  onRetryReceiver,
  onEditReceiver,
  onOpenReplacement,
  onOpenInvoice,
  onOpenReplacementInvoice,
  product,
}: OpsCorrectDataSheetProps) {
  const { toast } = useToast();
  const uid = useId();
  const [reason, setReason] = useState("Error en los datos");
  const [submitted, setSubmitted] = useState(false);
  const [apiError, setApiError] = useState<{ title: string; description: string } | null>(null);
  const mutation = useVoidSaasInvoice();
  const invoiceFolio = formatSaasCfdiSeriesFolio(invoice.cfdi?.series, invoice.cfdi?.folio);
  const reasonError = submitted && !reason.trim() ? "Escribe el motivo." : undefined;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setApiError(null);
    if (!reason.trim() || mutation.isPending) return;
    try {
      const voided = await mutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        payload: { voidReasonCode: "data_error", voidReason: reason.trim() },
      });
      toastCorrected(toast, voided, { onOpenReplacement, onOpenReplacementInvoice });
      onOpenChange(false);
    } catch (error) {
      const notice = describeCorrectionError(error, toast, onOpenInvoice);
      if (notice) setApiError(notice);
      else onOpenChange(false);
    }
  };

  const rows: Array<[string, string | null | undefined]> = [
    ["Razón social", receiver?.legalName],
    ["RFC", receiver?.rfc],
    ["CP fiscal", receiver?.postalCode],
    ["Régimen fiscal", catalogText(taxRegimeOptionsForRfc(receiver?.rfc, receiver?.taxRegime), receiver?.taxRegime)],
    ["Uso CFDI", catalogText(cfdiUseOptions(receiver?.cfdiUse), receiver?.cfdiUse)],
  ];

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={onOpenChange}
      title="Corregir los datos de la factura"
      titleClassName="ops-pay-title"
      description={
        <>
          {chargeSheetSubtitle(invoice, accountLabel)} {product}
        </>
      }
      contentClassName="ops-pay-sheet overflow-y-auto"
      testId="ops-correct-data-sheet"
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
          <OpsButton
            type="submit"
            form={`${uid}-form`}
            disabled={!hasAccount || receiverStatus !== "ready"}
            loading={mutation.isPending}
          >
            {mutation.isPending ? "Corrigiendo…" : "Sustituir la factura"}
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
        <section aria-labelledby={`${uid}-receiver`} className="grid gap-2">
          <h3 id={`${uid}-receiver`} className="ops-label m-0">
            Datos con los que sale la factura nueva
          </h3>
          {!hasAccount ? (
            <OpsAlert tone="warn" title="Este cliente no tiene cuenta">
              {NEEDS_ACCOUNT_TEXT.correct_data}
            </OpsAlert>
          ) : receiverStatus === "loading" ? (
            <p role="status" className="ops-type-caption ops-text-muted m-0">
              Cargando los datos fiscales…
            </p>
          ) : receiverStatus === "error" ? (
            <OpsAlert tone="danger" title="No se pudieron cargar los datos fiscales">
              <OpsButton type="button" variant="outline" size="sm" onClick={onRetryReceiver}>
                Reintentar
              </OpsButton>
            </OpsAlert>
          ) : (
            <>
              <dl className="ops-correct-receiver" data-testid="ops-correct-receiver">
                {rows.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || "Falta"}</dd>
                  </div>
                ))}
              </dl>
              <p className="ops-type-caption ops-text-muted m-0">
                Si todavía están mal, corrígelos primero en la ficha fiscal.
              </p>
              <OpsButton
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start"
                onClick={onEditReceiver}
              >
                Editar datos fiscales
              </OpsButton>
            </>
          )}
        </section>

        <div className="ops-pay-field">
          <OpsLabel htmlFor={`${uid}-reason`}>
            Motivo <span className="ops-pay-optional">· queda en Auditoría</span>
          </OpsLabel>
          <OpsTextarea
            id={`${uid}-reason`}
            rows={2}
            maxLength={2000}
            value={reason}
            aria-invalid={reasonError ? true : undefined}
            aria-describedby={reasonError ? `${uid}-reason-error` : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
          <OpsFieldError fieldId={`${uid}-reason`} message={reasonError} />
        </div>

        <OpsChangeList
          label="Qué cambia"
          tone="accent"
          items={[
            "Este cobro queda Anulado y sale otro por el mismo monto, ligado a este.",
            `La factura${invoiceFolio ? ` ${invoiceFolio}` : ""} se sustituye por una nueva con estos datos.`,
          ]}
        />
        <OpsChangeList
          label="Qué no cambia"
          tone="keeps"
          items={[
            invoice.dueDate
              ? `El monto, el vencimiento (${formatCollectionsDate(invoice.dueDate)}) y la forma de cobro.`
              : "El monto y la forma de cobro.",
            "El historial y los archivos de la factura anterior.",
          ]}
        />
        {invoice.totalCents > CANCEL_PENDING_THRESHOLD_CENTS ? (
          <OpsAlert tone="notice" title="El cliente tiene que aceptar la cancelación">
            La factura anterior es de más de $1,000. Mientras no acepte, esa factura sigue vigente
            ante el SAT.
          </OpsAlert>
        ) : null}
      </form>
    </OpsRiskSheetShell>
  );
}
