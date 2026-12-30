import { useEffect, useMemo, useState } from "react";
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
import type { SaasCfdiStatusView } from "@shared/saas-cfdi";
import {
  VOID_SAAS_INVOICE_ITEM_KINDS,
  VOID_SAAS_INVOICE_REASON_CODES,
  type PlatformSaasInvoice,
  type VoidSaasInvoiceReasonCode,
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
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import {
  buildVoidSaasInvoicePayload,
  CANCEL_PENDING_THRESHOLD_CENTS,
  isStampedIngresoView,
  previewReplacementTotals,
  voidChangeBullets,
  voidFollowsWithReissue,
  voidNeedsReplacement,
  voidOtherAllowsOptionalReplacement,
  voidReasonCodeLabel,
  voidSatHint,
} from "./voidSaasInvoiceUi";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsFormErrors,
  OpsInput,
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
  stamped: boolean;
  followThroughReissue: boolean;
}

export interface OpsVoidSaasInvoiceSheetProps {
  invoice: PlatformSaasInvoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folio de cobro (Cobranza); si falta, se usa el periodo. */
  folio?: string | null;
  /** status_view FS8 del aditivo CFDI si la fila lo trae. */
  cfdiStatusView?: SaasCfdiStatusView | null;
  /** Nombre de cuenta / tenant para el subtítulo. */
  accountLabel?: string | null;
  /** Tras void exitoso: follow-through a Emitir en rama no timbrada. */
  onVoided?: (result: OpsVoidSaasInvoiceSuccess) => void;
  /** Abre la hoja de la factura cuando su cancelación quedó pendiente. */
  onOpenInvoice?: (invoice: PlatformSaasInvoice) => void;
}

function defaultReplacement(
  invoice: PlatformSaasInvoice | null,
): NonNullable<VoidSaasInvoiceFormData["replacementItems"]>[number] {
  return {
    kind: "subscription",
    code: invoice?.planCode ?? null,
    description: invoice
      ? `${invoice.planCode} · ${formatBillingPeriodKey(invoice.periodKey)}`
      : "",
    quantity: 1,
    unitPriceCents: invoice?.subtotalCents ?? 0,
  };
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
  cfdiStatusView = null,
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
  const hasStampedIngreso = isStampedIngresoView(cfdiStatusView);
  const overThreshold =
    (invoice?.totalCents ?? 0) > CANCEL_PENDING_THRESHOLD_CENTS;

  const form = useForm<VoidSaasInvoiceFormData>({
    resolver: zodResolver(voidSaasInvoiceSchema),
    defaultValues: {
      voidReason: "",
      confirmed: false,
      replacementItems: [defaultReplacement(invoice)],
    },
  });

  const voidReasonCode = form.watch("voidReasonCode");
  const replacementDesc = form.watch("replacementItems.0.description");
  const replacementQty = form.watch("replacementItems.0.quantity");
  const replacementUnit = form.watch("replacementItems.0.unitPriceCents");
  const wantsReplacement = Boolean(replacementDesc?.trim());
  const replacementPreview = previewReplacementTotals(
    Number(replacementQty),
    Number(replacementUnit),
  );
  const needsReplacement = voidNeedsReplacement(
    hasStampedIngreso,
    voidReasonCode,
    wantsReplacement,
  );
  const showReplacement =
    needsReplacement ||
    voidOtherAllowsOptionalReplacement(hasStampedIngreso, voidReasonCode);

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
      replacementItems: [defaultReplacement(invoice)],
    });
  }, [open, invoice, form]);

  const changeBullets = useMemo(
    () =>
      voidChangeBullets({
        hasStampedIngreso,
        voidReasonCode,
        wantsReplacement,
        copy: copy.changes,
      }),
    [copy.changes, hasStampedIngreso, voidReasonCode, wantsReplacement],
  );

  const satHint = useMemo(
    () =>
      voidSatHint({
        hasStampedIngreso,
        voidReasonCode,
        wantsReplacement,
        satHint01: copy.satHint01,
        satHint03: copy.satHint03,
      }),
    [
      copy.satHint01,
      copy.satHint03,
      hasStampedIngreso,
      voidReasonCode,
      wantsReplacement,
    ],
  );

  const onSubmit = form.handleSubmit(async (values) => {
    if (!invoice) return;
    setApiError(null);

    const requiredReplacement = voidNeedsReplacement(
      hasStampedIngreso,
      values.voidReasonCode,
      false,
    );
    if (requiredReplacement) {
      const item = values.replacementItems?.[0];
      if (!item?.description?.trim()) {
        form.setError("replacementItems.0.description", {
          message: copy.replacement.required,
        });
        return;
      }
    }

    try {
      await voidMutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        payload: buildVoidSaasInvoicePayload(values, { hasStampedIngreso }),
      });
      toast({ title: copy.success, variant: "success" });
      onOpenChange(false);
      onVoided?.({
        tenantId: invoice.tenantId,
        periodKey: invoice.periodKey,
        stamped: hasStampedIngreso,
        followThroughReissue: voidFollowsWithReissue(
          hasStampedIngreso,
          values.voidReasonCode,
        ),
      });
    } catch (error) {
      // Sin `onVoided`: no se ofrece emitir otro cobro; si hacía falta, el api ya lo creó.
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
  const replacement = form.formState.errors.replacementItems?.[0];

  const amountLabel = invoice
    ? formatBillingPriceCents(invoice.totalCents)
    : "—";
  const periodLabel = invoice
    ? formatBillingPeriodKey(invoice.periodKey)
    : "—";
  const who = copy.whoLine(accountLabel, amountLabel, periodLabel);

  const irreversibleBody =
    copy.irreversibleText +
    (hasStampedIngreso && overThreshold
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

        <div className="space-y-1.5">
          <p className="ops-label m-0">{copy.changesLabel}</p>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {changeBullets.map((line) => (
              <li key={line} className="flex gap-2 ops-type-body">
                <span className="ops-text-danger shrink-0" aria-hidden>
                  →
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1">
          <p className="ops-label m-0">{copy.keepsLabel}</p>
          <ul className="m-0 list-none space-y-1 p-0">
            {copy.keeps.map((line) => (
              <li
                key={line}
                className="flex gap-2 ops-type-caption ops-text-muted"
              >
                <span className="shrink-0" aria-hidden>
                  ·
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <OpsAlert tone="danger" title={copy.irreversibleTitle}>
          {irreversibleBody}
        </OpsAlert>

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
                  field.onChange(value as VoidSaasInvoiceReasonCode)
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
                  {VOID_SAAS_INVOICE_REASON_CODES.map((code) => (
                    <OpsSelectItem key={code} value={code}>
                      {voidReasonCodeLabel(code, hasStampedIngreso, copy)}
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

        {showReplacement ? (
          <div
            className="space-y-3 rounded-[3px] border border-[var(--ops-border)] p-3"
            data-testid="ops-void-replacement"
          >
            <div>
              <p className="ops-label m-0">{copy.replacement.title}</p>
              <p className="m-0 mt-1 ops-type-caption ops-text-muted">
                {copy.replacement.hint}
              </p>
            </div>

            <div className="space-y-1.5">
              <OpsLabel htmlFor="ops-void-repl-kind">
                {copy.replacement.kind}
              </OpsLabel>
              <Controller
                control={form.control}
                name="replacementItems.0.kind"
                render={({ field }) => (
                  <OpsSelect
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    <OpsSelectTrigger id="ops-void-repl-kind">
                      <OpsSelectValue />
                    </OpsSelectTrigger>
                    <OpsSelectContent>
                      {VOID_SAAS_INVOICE_ITEM_KINDS.map((kind) => (
                        <OpsSelectItem key={kind} value={kind}>
                          {copy.replacement.kinds[kind]}
                        </OpsSelectItem>
                      ))}
                    </OpsSelectContent>
                  </OpsSelect>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <OpsLabel htmlFor="ops-void-repl-description">
                {copy.replacement.description}
              </OpsLabel>
              <OpsInput
                id="ops-void-repl-description"
                {...form.register("replacementItems.0.description")}
                {...getRegisterFieldErrorProps(
                  "ops-void-repl-description",
                  replacement?.description?.message,
                )}
              />
              <OpsFieldError
                fieldId="ops-void-repl-description"
                message={replacement?.description?.message}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <OpsLabel htmlFor="ops-void-repl-qty">
                  {copy.replacement.quantity}
                </OpsLabel>
                <OpsInput
                  id="ops-void-repl-qty"
                  type="number"
                  min={0.0001}
                  step="any"
                  {...form.register("replacementItems.0.quantity", {
                    valueAsNumber: true,
                  })}
                  {...getRegisterFieldErrorProps(
                    "ops-void-repl-qty",
                    replacement?.quantity?.message,
                  )}
                />
                <OpsFieldError
                  fieldId="ops-void-repl-qty"
                  message={replacement?.quantity?.message}
                />
              </div>
              <div className="space-y-1.5">
                <OpsLabel htmlFor="ops-void-repl-price">
                  {copy.replacement.unitPriceCents}
                </OpsLabel>
                <OpsInput
                  id="ops-void-repl-price"
                  type="number"
                  min={0}
                  step={1}
                  data-testid="ops-void-repl-price"
                  {...form.register("replacementItems.0.unitPriceCents", {
                    valueAsNumber: true,
                  })}
                  {...getRegisterFieldErrorProps(
                    "ops-void-repl-price",
                    replacement?.unitPriceCents?.message,
                  )}
                />
                <p className="m-0 ops-type-caption ops-text-muted">
                  {copy.replacement.unitPriceHint}
                </p>
                <OpsFieldError
                  fieldId="ops-void-repl-price"
                  message={replacement?.unitPriceCents?.message}
                />
              </div>
            </div>

            <dl
              className="space-y-1"
              data-testid="ops-void-replacement-preview"
            >
              <div className="flex justify-between gap-2 ops-type-caption ops-text-muted">
                <dt>{copy.replacement.previewSubtotal}</dt>
                <dd className="tabular-nums">
                  {formatBillingPriceCents(replacementPreview.subtotalCents)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 ops-type-caption ops-text-muted">
                <dt>{copy.replacement.previewIva}</dt>
                <dd className="tabular-nums">
                  {formatBillingPriceCents(replacementPreview.taxCents)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 text-base font-semibold">
                <dt>{copy.replacement.previewTotal}</dt>
                <dd className="tabular-nums">
                  {formatBillingPriceCents(replacementPreview.totalCents)}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}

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
