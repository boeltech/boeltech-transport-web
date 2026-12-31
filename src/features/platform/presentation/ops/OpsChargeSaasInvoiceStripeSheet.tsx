import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@shared/hooks";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { isSaasStripeNotConfiguredError } from "@features/billing";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { platformQueryKeys } from "../../domain/entities";
import {
  useChargeSaasInvoiceStripe,
  usePlatformTenantPaymentMethods,
} from "../../application/hooks/usePlatformSaasAr";
import { platformCopy } from "../copy/platformCopy";
import {
  formatBillingPeriodKey,
  formatBillingPriceCents,
} from "../utils/platformBillingFormatters";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import {
  OpsAlert,
  OpsBadge,
  OpsButton,
  OpsSheet,
  OpsSheetContent,
  OpsSheetDescription,
  OpsSheetFooter,
  OpsSheetHeader,
  OpsSheetTitle,
} from "./ui";

interface OpsChargeSaasInvoiceStripeSheetProps {
  invoice: PlatformSaasInvoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGatewayUnavailable?: () => void;
}

export function OpsChargeSaasInvoiceStripeSheet({
  invoice,
  open,
  onOpenChange,
  onGatewayUnavailable,
}: OpsChargeSaasInvoiceStripeSheetProps) {
  const copy = platformCopy.ar.chargeStripe;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const tenantId = invoice?.tenantId ?? "";
  const paymentMethods = usePlatformTenantPaymentMethods(tenantId, {
    enabled: open && !!tenantId,
  });

  const defaultPm = useMemo(() => {
    const items = paymentMethods.data ?? [];
    return items.find((pm) => pm.isDefault) ?? null;
  }, [paymentMethods.data]);

  const chargeMutation = useChargeSaasInvoiceStripe();

  useEffect(() => {
    if (!open || !paymentMethods.isError) return;
    if (isSaasStripeNotConfiguredError(paymentMethods.error)) {
      onGatewayUnavailable?.();
      toast({
        title: copy.gatewayUnavailable,
        variant: "error",
      });
      onOpenChange(false);
    }
  }, [
    open,
    paymentMethods.isError,
    paymentMethods.error,
    onGatewayUnavailable,
    onOpenChange,
    toast,
    copy.gatewayUnavailable,
  ]);

  const refreshChargeViews = (id: string) => {
    queryClient.invalidateQueries({ queryKey: platformQueryKeys.ar() });
    queryClient.invalidateQueries({
      queryKey: platformQueryKeys.tenantSaasInvoices(id),
    });
    queryClient.invalidateQueries({
      queryKey: platformQueryKeys.tenantSubscription(id),
    });
    queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
  };

  const busy = chargeMutation.isPending;
  const canSubmit = Boolean(invoice && defaultPm);

  const handleConfirm = async () => {
    if (!invoice || !defaultPm) return;
    try {
      const result = await chargeMutation.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
      });

      if (result.status === "requires_action") {
        refreshChargeViews(invoice.tenantId);
        toast({ title: copy.requiresAction, variant: "default" });
        onOpenChange(false);
        return;
      }

      if (result.status === "processing") {
        refreshChargeViews(invoice.tenantId);
        toast({ title: copy.processing, variant: "default" });
        onOpenChange(false);
        return;
      }

      if (result.status === "failed") {
        toast({ title: copy.failed, variant: "error" });
        return;
      }

      toast({ title: copy.success, variant: "success" });
      onOpenChange(false);
    } catch (error) {
      if (isSaasStripeNotConfiguredError(error)) {
        onGatewayUnavailable?.();
        toast({
          title: copy.gatewayUnavailable,
          variant: "error",
        });
        onOpenChange(false);
        return;
      }
      // Se pausó, o se avisó una transferencia, después de abrir la hoja: la lista debe decirlo.
      if (
        isApiError(error) &&
        (error.code === "SAAS_CHARGE_PAUSED" || error.code === "SAAS_CHARGE_TRANSFER_IN_REVIEW")
      ) {
        refreshChargeViews(invoice.tenantId);
      }
      toast({
        ...describeSendOnceError(error, copy.error),
        variant: "error",
      });
    }
  };

  const cardBadge = defaultPm?.last4
    ? platformCopy.ar.card.cardOnFile(defaultPm.last4)
    : null;

  return (
    <OpsSheet open={open} onOpenChange={onOpenChange}>
      <OpsSheetContent
        className="sm:max-w-md overflow-y-auto"
        onFocusOutside={(e) => e.preventDefault()}
        data-testid="ops-charge-stripe-sheet"
      >
        <OpsSheetHeader>
          <OpsSheetTitle>{copy.title}</OpsSheetTitle>
          <OpsSheetDescription>
            {copy.description}
            {invoice ? (
              <> · {formatBillingPeriodKey(invoice.periodKey)}</>
            ) : null}
          </OpsSheetDescription>
        </OpsSheetHeader>

        <div className="mt-4 space-y-4">
          <div className="ops-preview space-y-1">
            <p className="text-sm ops-text-muted">{copy.amountLabel}</p>
            <p className="text-2xl font-semibold tabular-nums">
              {invoice
                ? formatBillingPriceCents(invoice.amountDueCents)
                : "—"}
            </p>
            <p className="ops-type-caption ops-text-muted">{copy.amountHint}</p>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">{copy.cardLabel}</p>
            {paymentMethods.isLoading ? (
              <p className="text-sm ops-text-muted">
                {platformCopy.ar.card.cardLoading}
              </p>
            ) : cardBadge ? (
              <OpsBadge tone="accent">
                {cardBadge}
                {defaultPm?.brand ? ` · ${defaultPm.brand}` : null}
              </OpsBadge>
            ) : (
              <p className="text-sm ops-text-muted">{copy.cardMissing}</p>
            )}
          </div>

          {invoice?.externalCreditInvoice ? (
            <OpsAlert tone="notice" data-testid="ops-charge-external-credit">
              {opsExternalComplementCopy.externalCredit.chargeNotice(
                invoice.externalCreditInvoice.responsibleName,
              )}
            </OpsAlert>
          ) : null}
        </div>

        <OpsSheetFooter className="mt-6 gap-2 sm:justify-end">
          <OpsButton
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {copy.cancel}
          </OpsButton>
          <OpsButton
            type="button"
            disabled={!canSubmit}
            loading={busy}
            onClick={() => void handleConfirm()}
          >
            {chargeMutation.isPending ? copy.submitting : copy.submit}
          </OpsButton>
        </OpsSheetFooter>
      </OpsSheetContent>
    </OpsSheet>
  );
}
