import { Fragment, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useToast } from "@shared/hooks";
import { formatSaasCfdiSeriesFolio } from "@shared/saas-cfdi";
import { useVoidSaasInvoice } from "../../application/hooks/usePlatformSaasAr";
import { hasStampedInvoice } from "./chargeActions";
import {
  chargeSheetSubtitle,
  describeCorrectionError,
  toastCorrected,
  type CorrectionSheetProps,
} from "./chargeCorrectionUi";
import {
  evaluateCorrection,
  linesFromInvoice,
  sameLines,
  type CorrectionLine,
  type CorrectionLineErrors,
} from "./correctAmountForm";
import { OpsChangeList } from "./OpsChangeList";
import { chargeTaxLabel } from "./opsChargeDetailCopy";
import { formatCollectionsCents, formatCollectionsDate } from "./opsCollectionsCopy";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import {
  OpsAlert,
  OpsButton,
  OpsFieldError,
  OpsFormErrors,
  OpsInput,
  OpsLabel,
  OpsTextarea,
} from "./ui";
import { CANCEL_PENDING_THRESHOLD_CENTS } from "./voidSaasInvoiceUi";

export interface OpsCorrectAmountSheetProps extends CorrectionSheetProps {
  /** Hay tarjeta guardada: el cobro corregido entra a la siguiente corrida automática. */
  cardMayBeCharged: boolean;
  product?: ReactNode;
}

/** «Corregir el monto»: anula el cobro y emite uno corregido, ligado a este. */
export function OpsCorrectAmountSheet(props: OpsCorrectAmountSheetProps) {
  return props.open ? <CorrectAmount {...props} /> : null;
}

const FIELDS = [
  ["description", "Concepto"],
  ["quantity", "Cantidad"],
  ["price", "Precio sin IVA"],
] as const satisfies ReadonlyArray<readonly [keyof CorrectionLineErrors, string]>;

function CorrectAmount({
  invoice,
  open,
  onOpenChange,
  accountLabel,
  cardMayBeCharged,
  product,
  onOpenReplacement,
  onOpenInvoice,
  onOpenReplacementInvoice,
}: OpsCorrectAmountSheetProps) {
  const { toast } = useToast();
  const uid = useId();
  const added = useRef(0);
  const [initial] = useState(() => linesFromInvoice(invoice));
  const [lines, setLines] = useState<CorrectionLine[]>(initial);
  const [reason, setReason] = useState("Error en el monto");
  const [submitted, setSubmitted] = useState(false);
  const [apiError, setApiError] = useState<{ title: string; description: string } | null>(null);
  const mutation = useVoidSaasInvoice();

  const result = useMemo(() => evaluateCorrection(lines), [lines]);
  const totals = result.totals;
  const unchanged = sameLines(initial, lines);
  const stamped = hasStampedInvoice(invoice.cfdi);
  const invoiceFolio = formatSaasCfdiSeriesFolio(invoice.cfdi?.series, invoice.cfdi?.folio);
  const formError = unchanged
    ? "Cambia algún concepto para corregir el monto."
    : result.formError;
  const reasonError = reason.trim() ? undefined : "Escribe el motivo.";
  const fieldId = (key: string, field: string) => `${uid}-${key}-${field}`;

  const edit = (key: string, change: Partial<CorrectionLine>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...change } : l)));

  const addAdjustment = () => {
    added.current += 1;
    const key = `ajuste-${added.current}`;
    setLines((prev) => [
      ...prev,
      { key, kind: "adjustment", code: null, description: "", quantity: "1", price: "" },
    ]);
    requestAnimationFrame(() => document.getElementById(fieldId(key, "description"))?.focus());
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setApiError(null);
    if (!result.items || !totals || formError || reasonError || mutation.isPending) return;
    try {
      const voided = await mutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        payload: {
          voidReasonCode: "amount_error",
          voidReason: reason.trim(),
          replacement: { expectedTotalCents: totals.totalCents, items: result.items },
        },
      });
      toastCorrected(toast, voided, { onOpenReplacement, onOpenReplacementInvoice });
      onOpenChange(false);
    } catch (error) {
      const notice = describeCorrectionError(error, toast, onOpenInvoice);
      if (notice) setApiError(notice);
      else onOpenChange(false);
    }
  };

  const summary = submitted
    ? [
        ...lines.flatMap((line, i) =>
          FIELDS.flatMap(([field, label]) => {
            const message = result.lineErrors[i]?.[field];
            return message
              ? [{ id: fieldId(line.key, field), message: `${label} ${i + 1}: ${message}` }]
              : [];
          }),
        ),
        ...(formError ? [formError] : []),
        ...(reasonError ? [{ id: `${uid}-reason`, message: reasonError }] : []),
      ]
    : [];
  const correctedLabel = totals && totals.totalCents > 0 ? formatCollectionsCents(totals.totalCents) : null;
  const totalRows = [
    ["Subtotal", invoice.subtotalCents, totals?.subtotalCents],
    [chargeTaxLabel(100, 16), invoice.taxCents, totals?.taxCents],
    ["Total", invoice.totalCents, totals?.totalCents],
  ] as const;

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={onOpenChange}
      title="Corregir el monto"
      titleClassName="ops-pay-title"
      description={
        <>
          {chargeSheetSubtitle(invoice, accountLabel)} {product}
        </>
      }
      contentClassName="ops-pay-sheet ops-correct-sheet overflow-y-auto"
      testId="ops-correct-amount-sheet"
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
              ? "Corrigiendo…"
              : correctedLabel && !unchanged
                ? `Corregir a ${correctedLabel}`
                : "Corregir el monto"}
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
        <OpsFormErrors messages={summary} />

        <fieldset className="ops-correct-lines">
          <legend className="ops-label">Qué se cobra</legend>
          {lines.map((line, i) => {
            const amount = result.amounts[i];
            const errors = submitted ? (result.lineErrors[i] ?? {}) : {};
            return (
              <div key={line.key} data-testid="ops-correct-line">
                <div className="ops-correct-line">
                  {FIELDS.map(([field, label]) => {
                    const id = fieldId(line.key, field);
                    return (
                      <Fragment key={field}>
                        {field === "quantity" ? (
                          <>
                            <span className="ops-correct-label" aria-hidden>
                              Cant.
                            </span>
                            <span className="ops-correct-label" aria-hidden>
                              Precio sin IVA
                            </span>
                            <span className="ops-correct-label" aria-hidden>
                              Importe
                            </span>
                            <span aria-hidden />
                          </>
                        ) : null}
                        <OpsInput
                          id={id}
                          data-field={field}
                          aria-label={`${label} ${i + 1}`}
                          value={line[field]}
                          maxLength={field === "description" ? 500 : 20}
                          inputMode={field === "quantity" ? "numeric" : undefined}
                          mono={field !== "description"}
                          placeholder={
                            line.kind !== "adjustment"
                              ? undefined
                              : field === "description"
                                ? "Ajuste o descuento"
                                : field === "price"
                                  ? "-500.00"
                                  : undefined
                          }
                          error={Boolean(errors[field])}
                          aria-invalid={errors[field] ? true : undefined}
                          aria-describedby={errors[field] ? `${id}-error` : undefined}
                          onChange={(e) => edit(line.key, { [field]: e.target.value })}
                        />
                      </Fragment>
                    );
                  })}
                  <span className="ops-correct-amount" data-testid="ops-correct-line-amount">
                    {amount == null ? "—" : formatCollectionsCents(amount)}
                  </span>
                  <OpsButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="ops-correct-remove"
                    aria-label={`Quitar concepto ${i + 1}`}
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  >
                    <X aria-hidden className="h-3.5 w-3.5" />
                  </OpsButton>
                </div>
                {FIELDS.map(([field]) => (
                  <OpsFieldError
                    key={field}
                    fieldId={fieldId(line.key, field)}
                    message={errors[field]}
                  />
                ))}
              </div>
            );
          })}
          <OpsButton type="button" variant="ghost" size="sm" onClick={addAdjustment}>
            Agregar ajuste o descuento
          </OpsButton>
        </fieldset>

        <table className="ops-correct-totals" data-testid="ops-correct-totals">
          <thead>
            <tr>
              <td />
              <th scope="col">Antes</th>
              <th scope="col">Corregido</th>
            </tr>
          </thead>
          <tbody>
            {totalRows.map(([label, before, after]) => (
              <tr key={label} data-total={label === "Total" ? "" : undefined}>
                <th scope="row">{label}</th>
                <td>{formatCollectionsCents(before)}</td>
                <td>{after == null ? "—" : formatCollectionsCents(after)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ops-pay-field">
          <OpsLabel htmlFor={`${uid}-reason`}>
            Motivo <span className="ops-pay-optional">· queda en Auditoría</span>
          </OpsLabel>
          <OpsTextarea
            id={`${uid}-reason`}
            rows={2}
            maxLength={2000}
            value={reason}
            aria-invalid={submitted && reasonError ? true : undefined}
            aria-describedby={submitted && reasonError ? `${uid}-reason-error` : undefined}
            onChange={(e) => setReason(e.target.value)}
          />
          <OpsFieldError
            fieldId={`${uid}-reason`}
            message={submitted ? reasonError : undefined}
          />
        </div>

        <OpsChangeList
          label="Qué cambia"
          tone="accent"
          items={[
            `Este cobro queda Anulado y sale uno corregido${correctedLabel && !unchanged ? ` por ${correctedLabel}` : ""}, ligado a este.`,
            stamped
              ? `La factura${invoiceFolio ? ` ${invoiceFolio}` : ""} se sustituye por una nueva con el monto correcto.`
              : "Si había una factura por timbrar, se descarta y sale otra con el monto correcto.",
          ]}
        />
        <OpsChangeList
          label="Qué no cambia"
          tone="keeps"
          items={[
            invoice.dueDate
              ? `El vencimiento (${formatCollectionsDate(invoice.dueDate)}) y la forma de cobro.`
              : "La forma de cobro.",
            stamped
              ? "El historial y los archivos de la factura anterior."
              : "El historial de este cobro.",
          ]}
        />

        {cardMayBeCharged ? (
          <OpsAlert tone="warn" title="El cobro corregido se puede cargar a la tarjeta">
            El cliente tiene tarjeta guardada: el nuevo total entra en la siguiente corrida de
            cobro automático.
          </OpsAlert>
        ) : null}
        {stamped && invoice.totalCents > CANCEL_PENDING_THRESHOLD_CENTS ? (
          <OpsAlert tone="notice" title="El cliente tiene que aceptar la cancelación">
            La factura anterior es de más de $1,000. Mientras no acepte, esa factura sigue vigente
            ante el SAT.
          </OpsAlert>
        ) : null}
      </form>
    </OpsRiskSheetShell>
  );
}
