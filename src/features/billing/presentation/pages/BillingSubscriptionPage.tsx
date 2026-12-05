import { useCallback, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@features/auth";
import { useBranches } from "@features/branches";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { isSubscriptionPaywallExemptRole } from "@shared/constants/roles";
import { useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { AlertWithIcon } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { SettingsPageShell } from "@shared/ui/page-shells/SettingsPageShell";
import { formatDate } from "@shared/utils/dateUtils";
import {
  useIncomingFrom,
  useIncomingFromLabel,
} from "@shared/utils/listQueueFrom";
import {
  resolveModuleNavLabel,
} from "@shared/utils/masterWayfinding";
import { resolveInternalAppHref } from "@shared/utils/resolveInternalAppHref";
import {
  useBillingAccess,
  useBillingArrears,
  useBillingEntitlements,
  useBillingFiscalReceiver,
  useBillingSaasInvoices,
  useBillingSubscription,
  useBillingUsage,
} from "../../application/hooks/useBilling";
import {
  usePaySaasInvoice,
  usePaymentMethods,
} from "../../application/hooks/usePaymentMethods";
import {
  isSaasStripeNotConfiguredError,
  isStripePublishableConfigured,
} from "../../infrastructure/stripeClient";
import {
  BillingArrearsCard,
  BillingCollapsibleSection,
  BillingContactLink,
  BillingCostsCard,
  BillingFiscalReceiverCard,
  BillingFiscalReceiverSheet,
  BillingModulesCard,
  BillingPlanCard,
  BillingPlanSummary,
  BillingSaasInvoiceHistoryCard,
  BillingStampsCard,
  BillingStatusNotice,
  PaymentMethodsCard,
} from "../components";
import { billingCopy } from "../copy/billingCopy";
import { confirmCardPaymentIfRequired } from "../utils/confirmCardPayment";
import { resolveTenantGraceDeadline } from "../utils/billingGrace";
import { resolveBillingNotice } from "../utils/billingNotice";
import { computeStampUsagePercent } from "../utils/stampUsageThresholds";
import { resolveAutoChargeChargedLabel } from "../utils/autoChargeChargedLabel";
import { formatBillingPeriodKey } from "../utils/billingFormatters";

function BillingSubscriptionReturnLink() {
  const copy = billingCopy;
  const incomingFrom = useIncomingFrom();
  const incomingFromLabel = useIncomingFromLabel();
  const returnHref = incomingFrom
    ? resolveInternalAppHref(incomingFrom, "")
    : "";
  if (!returnHref) return null;

  const returnLabel =
    incomingFromLabel?.trim() || resolveModuleNavLabel(returnHref);
  if (!returnLabel) return null;

  return (
    <div className="mb-4">
      <Button variant="ghost" size="sm" className="-ml-2 h-8 px-2" asChild>
        <Link to={returnHref}>
          <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
          {copy.page.backTo(returnLabel)}
        </Link>
      </Button>
    </div>
  );
}

export function BillingSubscriptionPage() {
  const copy = billingCopy;
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const { success: toastSuccess, error: toastError } = useToast();
  const canReadBilling = hasPermission("billing", "read");
  const canUpdateBilling = hasPermission("billing", "update");
  const canReadBranches = hasPermission("branches", "read");

  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const [fiscalSheetOpen, setFiscalSheetOpen] = useState(false);
  const stripeConfigured = isStripePublishableConfigured() && !stripeGatewayDown;

  const access = useBillingAccess();
  const subscription = useBillingSubscription({ enabled: canReadBilling });
  const usage = useBillingUsage({ enabled: canReadBilling });
  const entitlements = useBillingEntitlements({ enabled: canReadBilling });
  const arrears = useBillingArrears({ enabled: canReadBilling });
  const saasInvoices = useBillingSaasInvoices({ enabled: canReadBilling });
  const fiscalReceiver = useBillingFiscalReceiver({ enabled: canReadBilling });
  const paymentMethods = usePaymentMethods({
    enabled: canReadBilling && stripeConfigured,
  });
  const payInvoice = usePaySaasInvoice();
  const { data: branchesResult } = useBranches(
    {
      page: 1,
      limit: 1,
      filters: { isActive: true },
    },
    { enabled: canReadBranches && canReadBilling },
  );

  const hasDefaultPaymentMethod = (paymentMethods.data ?? []).some(
    (pm) => pm.isDefault,
  );
  const defaultPm = (paymentMethods.data ?? []).find((pm) => pm.isDefault);

  const handlePayInvoice = useCallback(
    async (invoiceId: string) => {
      try {
        const result = await payInvoice.mutateAsync(invoiceId);

        if (result.status === "requires_action") {
          const secret = result.clientSecret?.trim();
          if (!secret) {
            toastError(copy.arrears.payFailed);
            return;
          }
          toastSuccess(copy.arrears.payRequiresAction);
          const confirmed = await confirmCardPaymentIfRequired(secret);
          if (!confirmed.ok) {
            toastError(confirmed.message);
            return;
          }
          await Promise.all([arrears.refetch(), saasInvoices.refetch()]);
          toastSuccess(copy.arrears.paySuccess);
          return;
        }

        if (result.status === "paid") {
          toastSuccess(copy.arrears.paySuccess);
          return;
        }

        if (result.status === "failed") {
          toastError(copy.arrears.payFailed);
          return;
        }

        toastSuccess(copy.arrears.paySuccess);
      } catch (error) {
        if (isSaasStripeNotConfiguredError(error)) {
          setStripeGatewayDown(true);
          toastError(copy.paymentMethods.gatewayUnavailable);
          return;
        }
        toastError(getErrorMessage(error));
      }
    },
    [
      arrears,
      saasInvoices,
      copy.arrears.payFailed,
      copy.arrears.payRequiresAction,
      copy.arrears.paySuccess,
      copy.paymentMethods.gatewayUnavailable,
      payInvoice,
      toastError,
      toastSuccess,
    ],
  );

  if (isSubscriptionPaywallExemptRole(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!canReadBilling) {
    if (access.isError) {
      return (
        <SettingsPageShell
          sectionTitle={copy.page.sectionTitle}
          title={copy.page.title}
          description={copy.page.description}
        >
          <BillingSubscriptionReturnLink />
          <AlertWithIcon
            variant="destructive"
            title={copy.notices.accessDenied.title}
          >
            <p>{copy.notices.accessDenied.description}</p>
          </AlertWithIcon>
        </SettingsPageShell>
      );
    }

    const notice = resolveBillingNotice({
      isSubscriptionResolved: !access.isLoading && !access.isError,
      status: access.data?.subscriptionStatus,
      trialEndsAt: access.data?.trialEndsAt,
      usagePercent: 0,
      branchesOverQuota: false,
      usersOverQuota: false,
      hasOpenArrears: false,
    });

    return (
      <SettingsPageShell
        sectionTitle={copy.page.sectionTitle}
        title={copy.page.title}
        description={copy.page.description}
      >
        <BillingSubscriptionReturnLink />
        <div className="space-y-6">
          <AlertWithIcon
            variant="info"
            title={copy.notices.noCommercialAccess.title}
            data-testid="billing-no-commercial-access"
          >
            <p>{copy.notices.noCommercialAccess.description}</p>
          </AlertWithIcon>
          <BillingStatusNotice
            notice={notice}
            includedStamps={0}
            stampsRemaining={0}
            trialEndsAtLabel={formatDate(access.data?.trialEndsAt)}
            graceDeadlineLabel=""
            quotaPolicy=""
          />
          <BillingContactLink />
        </div>
      </SettingsPageShell>
    );
  }

  const sub = subscription.data;
  const use = usage.data;
  const ent = entitlements.data;
  const arrearsData = arrears.data;

  const usagePercent = use
    ? computeStampUsagePercent(use.stampsUsed, use.includedStamps)
    : 0;

  const stampsRemaining = use
    ? Math.max(0, use.includedStamps - use.stampsUsed)
    : 0;

  const hasOpenArrears = (arrearsData?.totalOpenCents ?? 0) > 0;

  const usersOverQuota = sub?.capacity?.users.overQuota ?? false;
  const branchesOverQuota =
    sub?.capacity?.branches.overQuota ??
    branchesResult?.meta?.overQuota ??
    false;

  const notice = resolveBillingNotice({
    isSubscriptionResolved:
      !subscription.isLoading && !subscription.isError,
    status: sub?.status,
    trialEndsAt: sub?.trialEndsAt,
    includedStamps: use?.includedStamps,
    stampsUsed: use?.stampsUsed,
    usagePercent,
    usersOverQuota,
    branchesOverQuota,
    hasOpenArrears,
  });

  const graceDeadline = resolveTenantGraceDeadline({
    oldestDueDate: arrearsData?.oldestDueDate,
    currentPeriodStart: sub?.currentPeriodStart,
  });
  const graceDeadlineLabel = graceDeadline
    ? formatDate(graceDeadline.toISOString())
    : "";

  const periodKey = use?.periodKey ?? ent?.commercialSummary.periodKey ?? null;

  const canPayWithStripe = canUpdateBilling && stripeConfigured;

  const periodUntilLabel = sub?.currentPeriodEnd
    ? copy.planStatusStrip.periodUntil(formatDate(sub.currentPeriodEnd))
    : null;

  const fiscalIncomplete =
    Boolean(fiscalReceiver.data) && fiscalReceiver.data?.complete === false;
  // F8b · P4 — sin faltantes pero con `errors[]` (p. ej. razón social con «SA»): «Revisa».
  const fiscalNotice =
    fiscalIncomplete &&
    (fiscalReceiver.data?.missing?.length ?? 0) === 0 &&
    (fiscalReceiver.data?.errors?.length ?? 0) > 0
      ? copy.reviewFiscal
      : copy.missingFiscal;

  const nextChargeLabel =
    sub?.currentPeriodEnd && !hasOpenArrears
      ? copy.planSummary.nextCharge(
          formatDate(sub.currentPeriodEnd),
          defaultPm
            ? copy.paymentMethods.cardLabel(
                (defaultPm.brand ?? copy.paymentMethods.brandFallback).trim(),
                defaultPm.last4?.trim() || "••••",
              )
            : null,
          fiscalReceiver.data?.billingEmail?.trim() || null,
        )
      : null;

  return (
    <SettingsPageShell
      sectionTitle={copy.page.sectionTitle}
      title={copy.page.title}
      description={copy.page.description}
    >
      <BillingSubscriptionReturnLink />
      <div className="space-y-6">
        {subscription.isError ? (
          <AlertWithIcon
            variant="destructive"
            title={copy.notices.accessDenied.title}
          >
            <p>{copy.notices.accessDenied.description}</p>
          </AlertWithIcon>
        ) : (
          <>
            <BillingStatusNotice
              notice={notice}
              includedStamps={use?.includedStamps ?? 0}
              stampsRemaining={stampsRemaining}
              trialEndsAtLabel={formatDate(sub?.trialEndsAt)}
              graceDeadlineLabel={graceDeadlineLabel}
              quotaPolicy={use?.quotaPolicy ?? sub?.quotaPolicy ?? ""}
              usersOverQuota={usersOverQuota}
              branchesOverQuota={branchesOverQuota}
            />

            {fiscalIncomplete ? (
              <AlertWithIcon
                variant="warning"
                title={fiscalNotice.title}
                data-testid="billing-missing-fiscal"
              >
                <p>{fiscalNotice.description}</p>
                {canUpdateBilling ? (
                  <div className="mt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setFiscalSheetOpen(true)}
                    >
                      {fiscalNotice.cta}
                    </Button>
                  </div>
                ) : null}
              </AlertWithIcon>
            ) : null}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="min-w-0 space-y-6">
                {hasOpenArrears && arrearsData ? (
                  <BillingArrearsCard
                    data={arrearsData}
                    isLoading={arrears.isLoading}
                    graceDeadlineLabel={graceDeadlineLabel}
                    canPayWithStripe={canPayWithStripe}
                    hasDefaultPaymentMethod={hasDefaultPaymentMethod}
                    payingInvoiceId={
                      payInvoice.isPending
                        ? (payInvoice.variables ?? null)
                        : null
                    }
                    onPayInvoice={
                      canPayWithStripe ? handlePayInvoice : undefined
                    }
                  />
                ) : null}

                <BillingPlanSummary
                  subscription={sub}
                  isLoadingSubscription={subscription.isLoading}
                  periodLabel={periodUntilLabel}
                  chargedLabel={resolveAutoChargeChargedLabel(
                    arrearsData?.invoices,
                    formatBillingPeriodKey,
                  )}
                  nextChargeLabel={nextChargeLabel}
                  commercialSummary={ent?.commercialSummary}
                  isLoadingCosts={entitlements.isLoading}
                  usage={use}
                  isLoadingUsage={usage.isLoading}
                  usagePercent={usagePercent}
                  stampsRemaining={stampsRemaining}
                />

                <BillingSaasInvoiceHistoryCard
                  invoices={saasInvoices.data ?? []}
                  isLoading={saasInvoices.isLoading}
                  isError={saasInvoices.isError}
                />

                <BillingCollapsibleSection
                  title={copy.sections.planDetail.title}
                  description={copy.sections.planDetail.description}
                  expandLabel={copy.sections.planDetail.expand}
                  collapseLabel={copy.sections.planDetail.collapse}
                >
                  <div className="space-y-6">
                    <BillingPlanCard
                      subscription={sub}
                      isLoading={subscription.isLoading}
                      includedStamps={use?.includedStamps}
                      variant="detail"
                    />
                    <BillingModulesCard
                      entitlements={ent}
                      isLoading={entitlements.isLoading}
                      planName={sub?.planName}
                      profitabilityLevel={sub?.profitabilityLevel}
                    />
                    <div className="grid gap-6 xl:grid-cols-2">
                      <BillingStampsCard
                        usage={use}
                        isLoading={usage.isLoading}
                        usagePercent={usagePercent}
                        stampsRemaining={stampsRemaining}
                        stampsPerMotriz={sub?.stampsPerMotriz}
                        qFact={sub?.qFact}
                      />
                      <BillingCostsCard
                        summary={ent?.commercialSummary}
                        isLoading={entitlements.isLoading}
                        billingCycle={sub?.billingCycle}
                        periodKey={periodKey}
                        subscription={sub}
                      />
                    </div>
                  </div>
                </BillingCollapsibleSection>
              </div>

              <aside className="min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start">
                {stripeConfigured ? (
                  <PaymentMethodsCard
                    enabled={canReadBilling}
                    onGatewayUnavailable={() => setStripeGatewayDown(true)}
                  />
                ) : null}

                <BillingFiscalReceiverCard
                  receiver={fiscalReceiver.data}
                  isLoading={fiscalReceiver.isLoading}
                  isError={fiscalReceiver.isError}
                  canEdit={canUpdateBilling}
                  onEdit={() => setFiscalSheetOpen(true)}
                />

                <BillingContactLink />
              </aside>
            </div>

            <BillingFiscalReceiverSheet
              open={fiscalSheetOpen}
              onOpenChange={setFiscalSheetOpen}
              canEdit={canUpdateBilling}
            />
          </>
        )}
      </div>
    </SettingsPageShell>
  );
}
