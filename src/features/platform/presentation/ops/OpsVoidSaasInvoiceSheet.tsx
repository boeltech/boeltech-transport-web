import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { useToast } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
} from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import {
  VOID_ONLY_REASON_CODES,
  type PlatformSaasInvoice,
  type VoidOnlyReasonCode,
} from "../../domain/entities";
import { useVoidSaasInvoice } from "../../application/hooks/usePlatformSaasAr";
import { isSaasInvoiceVoidedError } from "../../application/saasInvoiceVoidedError";
import { platformCopy } from "../copy/platformCopy";
import {
  formatBillingPeriodKey,
  formatBillingPriceCents,
} from "../utils/platformBillingFormatters";
import {
  voidSaasInvoiceSchema,
  type VoidSaasInvoiceFormData,
} from "../validation";
import { hasStampedInvoice } from "./chargeActions";
import { OpsChangeList } from "./OpsChangeList";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import {
  CANCEL_PENDING_THRESHOLD_CENTS,
  voidFollowsWithReissue,
  voidReasonCodeLabel,
} from "./voidSaasInvoiceUi";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsFormErrors,
  OpsLabel,
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
  OpsTextarea,
} from "./ui";

export interface OpsVoidSaasInvoiceSuccess {
  tenantId: string;
  periodKey: string;
  followThroughReissue: boolean;
}

export interface OpsVoidSaasInvoiceSheetProps {
  invoice: PlatformSaasInvoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folio de cobro (Cobranza); si falta, se usa el periodo. */
  folio?: string | null;
  /** Nombre de cuenta / tenant para el subtítulo. */
  accountLabel?: string | null;
  /** Tras anular: `followThroughReissue` pide abrir «Volver a emitir». */
  onVoided?: (result: OpsVoidSaasInvoiceSuccess) => void;
  /** Abre la hoja de la factura cuando su cancelación quedó pendiente. */
  onOpenInvoice?: (invoice: PlatformSaasInvoice) => void;
}

function resolveVoidErrorMessage(
  error: unknown,
  hasStampedPaymentsCopy: string,
): string {
  if (
    isApiError(error) &&
    error.code === "SAAS_INVOICE_HAS_STAMPED_PAYMENTS"
  ) {
    return hasStampedPaymentsCopy;
  }
  return getErrorMessage(error);
}

export function OpsVoidSaasInvoiceSheet({
  invoice,
  open,
  onOpenChange,
  folio = null,
  accountLabel = null,
  onVoided,
  onOpenInvoice,
}: OpsVoidSaasInvoiceSheetProps) {
  const copy = platformCopy.ar.void;
  const { toast } = useToast();
  const [apiError, setApiError] = useState<{ title: string; description: string } | null>(null);

  const displayFolio =
    folio?.trim() ||
    (invoice ? formatBillingPeriodKey(invoice.periodKey) : null);
  const stamped = hasStampedInvoice(invoice?.cfdi);
  // La factura sustituida sí se timbró, aunque la de este cobro todavía no.
  const periodWasInvoiced =
    stamped || invoice?.cfdi?.voidBlock === "substitute_original_cancelled";
  const overThreshold =
    (invoice?.totalCents ?? 0) > CANCEL_PENDING_THRESHOLD_CENTS;

  const form = useForm<VoidSaasInvoiceFormData>({
    resolver: zodResolver(voidSaasInvoiceSchema),
    defaultValues: {
      voidReason: "",
      confirmed: false,
    },
  });

  const voidReasonCode = form.watch("voidReasonCode");

  const voidMutation = useVoidSaasInvoice();

  useEffect(() => {
    if (!open) {
      setApiError(null);
      return;
    }
    setApiError(null);
    form.reset({
      voidReason: "",
      confirmed: false,
    });
  }, [open, invoice, form]);

  const changeBullets = [
    copy.changes.voided,
    copy.changes.stripeStops,
    stamped ? copy.changes.cancelNoOp : copy.changes.discardPending,
  ];
  const satHint = stamped && voidReasonCode ? copy.satHint03 : null;

  const onSubmit = form.handleSubmit(async (values) => {
    if (!invoice) return;
    setApiError(null);

    try {
      await voidMutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        payload: {
          voidReasonCode: values.voidReasonCode,
          voidReason: values.voidReason?.trim() || null,
        },
      });
      toast({ title: copy.success, variant: "success" });
      onOpenChange(false);
      onVoided?.({
        tenantId: invoice.tenantId,
        periodKey: invoice.periodKey,
        followThroughReissue: voidFollowsWithReissue(periodWasInvoiced, values.voidReasonCode),
      });
    } catch (error) {
      // Sin `onVoided`: la factura sigue en trámite y no se ofrece emitir otro cobro.
      if (isSaasInvoiceVoidedError(error)) {
        toast({
          title: copy.voidedTitle,
          description: copy.voidedPending,
          variant: "warning",
          duration: 12_000,
          ...(onOpenInvoice
            ? { action: { label: copy.openInvoice, onClick: () => onOpenInvoice(invoice) } }
            : {}),
        });
        onOpenChange(false);
        return;
      }
      const notice = isUnconfirmedRequest(error)
        ? UNCONFIRMED_REQUEST_COPY
        : {
            title: copy.error,
            description: resolveVoidErrorMessage(error, copy.hasStampedPayments),
          };
      setApiError(notice);
      toast({ ...notice, variant: "error" });
    }
  });

  const summaryErrors = collectFieldErrorMessages(form.formState.errors);
  const voidReasonError = form.formState.errors.voidReason?.message;
  const confirmedError = form.formState.errors.confirmed?.message;
  const reasonCodeError = form.formState.errors.voidReasonCode?.message;

  const amountLabel = invoice
    ? formatBillingPriceCents(invoice.totalCents)
    : "—";
  const periodLabel = invoice
    ? formatBillingPeriodKey(invoice.periodKey)
    : "—";
  const who = copy.whoLine(accountLabel, amountLabel, periodLabel);

  const irreversibleBody =
    copy.irreversibleText +
    (periodWasInvoiced ? "" : copy.irreversibleIssueAgain) +
    (stamped && overThreshold
      ? copy.irreversibleOverThreshold
      : "");

  return (
    <OpsRiskSheetShell
      open={open}
      onOpenChange={onOpenChange}
      tone="danger"
      title={copy.title(displayFolio)}
      description={who}
      contentClassName="sm:max-w-lg overflow-y-auto"
      testId="ops-void-invoice-sheet"
      footer={
        <>
          <OpsButton
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={voidMutation.isPending}
          >
            {copy.cancel}
          </OpsButton>
          <OpsButton
            type="submit"
            form="ops-void-invoice-form"
            variant="danger"
            disabled={!invoice}
            loading={voidMutation.isPending}
          >
            {voidMutation.isPending
              ? copy.submitting
              : copy.submit(displayFolio)}
          </OpsButton>
        </>
      }
    >
      {apiError ? (
        <OpsAlert tone="danger" title={apiError.title}>
          {apiError.description}
        </OpsAlert>
      ) : null}

      <form
        id="ops-void-invoice-form"
        onSubmit={onSubmit}
        className="space-y-4"
        noValidate
      >
        <OpsFormErrors messages={summaryErrors} />

        <OpsChangeList label={copy.changesLabel} items={changeBullets} tone="danger" />
        <OpsChangeList label={copy.keepsLabel} items={copy.keeps} tone="keeps" />

        <OpsAlert tone="danger" title={copy.irreversibleTitle}>
          {irreversibleBody}
        </OpsAlert>
        {periodWasInvoiced ? (
          <OpsAlert tone="warn" title={copy.noReissue} data-testid="ops-void-no-reissue" />
        ) : null}

        <div className="space-y-1.5">
          <OpsLabel htmlFor="ops-voidReasonCode">
            {copy.reason}{" "}
            <span className="font-normal ops-text-muted">
              · {copy.reasonAuditHint}
            </span>
          </OpsLabel>
          <Controller
            control={form.control}
            name="voidReasonCode"
            render={({ field }) => (
              <OpsSelect
                value={field.value}
                onValueChange={(value) =>
                  field.onChange(value as VoidOnlyReasonCode)
                }
              >
                <OpsSelectTrigger
                  id="ops-voidReasonCode"
                  aria-invalid={reasonCodeError ? true : undefined}
                  data-testid="ops-void-reason-code"
                >
                  <OpsSelectValue placeholder="Elige un motivo" />
                </OpsSelectTrigger>
                <OpsSelectContent>
                  {VOID_ONLY_REASON_CODES.map((code) => (
                    <OpsSelectItem key={code} value={code}>
                      {voidReasonCodeLabel(code, copy)}
                    </OpsSelectItem>
                  ))}
                </OpsSelectContent>
              </OpsSelect>
            )}
          />
          <OpsFieldError
            fieldId="ops-voidReasonCode"
            message={reasonCodeError}
          />
        </div>

        <div className="space-y-1.5">
          <OpsLabel htmlFor="ops-voidReason">{copy.detail}</OpsLabel>
          <OpsTextarea
            id="ops-voidReason"
            rows={2}
            placeholder={copy.detailPlaceholder}
            {...form.register("voidReason")}
            {...getRegisterFieldErrorProps("ops-voidReason", voidReasonError)}
          />
          <OpsFieldError fieldId="ops-voidReason" message={voidReasonError} />
          {satHint ? (
            <p className="m-0 ops-type-caption ops-text-muted">{satHint}</p>
          ) : null}
        </div>

        <div className="space-y-1">
          <Controller
            control={form.control}
            name="confirmed"
            render={({ field }) => (
              <OpsCheckbox
                id="ops-void-confirmed"
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                label={copy.confirmCheck}
                data-testid="ops-void-confirm"
              />
            )}
          />
          <OpsFieldError
            fieldId="ops-void-confirmed"
            message={confirmedError}
          />
        </div>
      </form>
    </OpsRiskSheetShell>
  );
}

/** Alias de compatibilidad (mocks / imports legacy del Dialog). */
export { OpsVoidSaasInvoiceSheet as OpsVoidSaasInvoiceDialog };
