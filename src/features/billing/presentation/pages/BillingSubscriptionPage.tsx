import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@features/auth";
import { useBranches } from "@features/branches";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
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
  useSyncSaasInvoicePayment,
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
import { confirmCardPayment } from "../utils/confirmCardPayment";
import {
  isConfirmingCollection,
  resolveChargeNotice,
  type ChargeNoticeOverlay,
} from "../utils/chargeNotice";
import { resolveTenantGraceDeadline } from "../utils/billingGrace";
import { resolveBillingNotice } from "../utils/billingNotice";
import { computeStampUsagePercent } from "../utils/stampUsageThresholds";
import { resolveAutoChargeChargedLabel } from "../utils/autoChargeChargedLabel";
import {
  formatBillingPeriodKey,
  formatBillingPeriodKeyLong,
} from "../utils/billingFormatters";

const STRIPE_RETURN_PARAMS = [
  "payment_intent",
  "payment_intent_client_secret",
  "redirect_status",
  "setup_intent",
  "setup_intent_client_secret",
] as const;

const PAYMENT_SYNC_STORAGE_KEY = "billing.paymentSyncInvoiceId";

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

function isNetworkFailure(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.isTimeout || error.status === 0;
}

export function BillingSubscriptionPage() {
  const copy = billingCopy;
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const { success: toastSuccess, error: toastError } = useToast();
  const canReadBilling = hasPermission("billing", "read");
  const canUpdateBilling = hasPermission("billing", "update");
  const canReadBranches = hasPermission("branches", "read");
  const location = useLocation();
  const navigate = useNavigate();

  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const [fiscalSheetOpen, setFiscalSheetOpen] = useState(false);
  const [manageCardsOpen, setManageCardsOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [localAuth, setLocalAuth] = useState<ChargeNoticeOverlay["localAuth"]>(
    null,
  );
  const [networkWaitInvoiceId, setNetworkWaitInvoiceId] = useState<
    string | null
  >(null);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const stripeConfigured = isStripePublishableConfigured() && !stripeGatewayDown;
  const noticeRef = useRef<HTMLDivElement>(null);
  const openedSyncDone = useRef(false);
  const pollStartedAt = useRef<number | null>(null);
  const toastedPaidIds = useRef(new Set<string>());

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
  const syncPayment = useSyncSaasInvoicePayment();
  const { data: branchesResult } = useBranches(
    {
      page: 1,
      limit: 1,
      filters: { isActive: true },
    },
    { enabled: canReadBranches && canReadBilling },
  );

  const arrearsData = arrears.data;
  const overlay: ChargeNoticeOverlay = useMemo(
    () => ({
      bankOpen,
      localAuth,
      networkWaitInvoiceId,
    }),
    [bankOpen, localAuth, networkWaitInvoiceId],
  );
  const chargeView = arrearsData
    ? resolveChargeNotice({
        arrears: arrearsData,
        canUpdate: canUpdateBilling,
        overlay,
      })
    : null;

  const confirmingOpen = (arrearsData?.invoices ?? []).some((invoice) =>
    isConfirmingCollection(invoice.collection),
  );

  const applySyncOutcome = useCallback(
    async (invoiceId: string, periodKey: string | undefined) => {
      const [arrearsResult, invoicesResult] = await Promise.all([
        arrears.refetch(),
        saasInvoices.refetch(),
      ]);
      const paid = (invoicesResult.data ?? []).find(
        (invoice) => invoice.id === invoiceId && invoice.status === "paid",
      );
      if (paid && !toastedPaidIds.current.has(invoiceId)) {
        toastedPaidIds.current.add(invoiceId);
        toastSuccess(
          copy.arrears.payReceived(
            formatBillingPeriodKeyLong(paid.periodKey),
          ),
        );
        setLocalAuth(null);
        setNetworkWaitInvoiceId(null);
        return;
      }
      const open = (arrearsResult.data?.invoices ?? []).find(
        (invoice) => invoice.id === invoiceId,
      );
      if (open?.collection?.state === "authentication") {
        setLocalAuth({
          invoiceId,
          kind: open.collection.authenticationFailed
            ? "auth_failed"
            : "abandon",
        });
      } else {
        setLocalAuth(null);
      }
      if (open?.collection?.state === "confirming") {
        pollStartedAt.current = Date.now();
      }
      void periodKey;
    },
    [arrears, copy.arrears, saasInvoices, toastSuccess],
  );

  const runPaymentSync = useCallback(
    async (invoiceId: string) => {
      const sync = await syncPayment.mutateAsync(invoiceId);
      const periodKey = arrearsData?.invoices.find((i) => i.id === invoiceId)
        ?.periodKey;
      await applySyncOutcome(invoiceId, periodKey);
      return sync;
    },
    [applySyncOutcome, arrearsData?.invoices, syncPayment],
  );

  const handlePayOrConfirm = useCallback(
    async (invoiceId: string) => {
      setPayingInvoiceId(invoiceId);
      setLocalAuth(null);
      try {
        const result = await payInvoice.mutateAsync(invoiceId);
        if (result.status === "requires_action") {
          const secret = result.clientSecret?.trim();
          if (secret) {
            try {
              sessionStorage.setItem(PAYMENT_SYNC_STORAGE_KEY, invoiceId);
            } catch {
              /* ignore */
            }
            setBankOpen(true);
            await confirmCardPayment(secret, {
              paymentMethodId: result.paymentMethodId,
              returnUrl: `${window.location.origin}/settings/subscription`,
            });
            setBankOpen(false);
          }
        }
        await runPaymentSync(invoiceId);
        noticeRef.current?.focus();
      } catch (error) {
        setBankOpen(false);
        if (isSaasStripeNotConfiguredError(error)) {
          setStripeGatewayDown(true);
          toastError(copy.paymentMethods.gatewayUnavailable);
          return;
        }
        if (isApiError(error) && error.code === "SAAS_CHARGE_IN_FLIGHT") {
          setNetworkWaitInvoiceId(invoiceId);
          await arrears.refetch();
          pollStartedAt.current = Date.now();
          return;
        }
        if (isNetworkFailure(error)) {
          setNetworkWaitInvoiceId(invoiceId);
          pollStartedAt.current = Date.now();
          return;
        }
        if (isApiError(error) && error.code === "SAAS_PAYMENT_FAILED") {
          await arrears.refetch();
          return;
        }
        toastError(getErrorMessage(error) || copy.arrears.payFailed);
      } finally {
        setPayingInvoiceId(null);
      }
    },
    [
      arrears,
      copy.arrears.payFailed,
      copy.paymentMethods.gatewayUnavailable,
      payInvoice,
      runPaymentSync,
      toastError,
    ],
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const hasStripeReturn = STRIPE_RETURN_PARAMS.some((key) => params.has(key));
    if (!hasStripeReturn || !canUpdateBilling) return;
    let invoiceId: string | null = null;
    try {
      invoiceId = sessionStorage.getItem(PAYMENT_SYNC_STORAGE_KEY);
    } catch {
      invoiceId = null;
    }
    STRIPE_RETURN_PARAMS.forEach((key) => params.delete(key));
    const nextSearch = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : "",
      },
      { replace: true },
    );
    const target =
      invoiceId ??
      arrearsData?.invoices.find((invoice) =>
        isConfirmingCollection(invoice.collection) ||
        invoice.collection?.state === "authentication",
      )?.id;
    if (target) {
      void runPaymentSync(target).then(() => {
        noticeRef.current?.focus();
      });
    }
  }, [
    arrearsData?.invoices,
    canUpdateBilling,
    location.pathname,
    location.search,
    navigate,
    runPaymentSync,
  ]);

  useEffect(() => {
    if (!canUpdateBilling || openedSyncDone.current) return;
    if (!arrearsData) return;
    const confirming = arrearsData.invoices.find((invoice) =>
      isConfirmingCollection(invoice.collection),
    );
    if (!confirming) return;
    openedSyncDone.current = true;
    void runPaymentSync(confirming.id);
  }, [arrearsData, canUpdateBilling, runPaymentSync]);

  useEffect(() => {
    if (!confirmingOpen && !networkWaitInvoiceId) return;
    if (pollStartedAt.current == null) pollStartedAt.current = Date.now();

    let timeoutId = 0;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void arrears.refetch();
      void saasInvoices.refetch();
    };
    const schedule = () => {
      const elapsed = Date.now() - (pollStartedAt.current ?? Date.now());
      const wait = elapsed < 60_000 ? 3_000 : 30_000;
      timeoutId = window.setTimeout(() => {
        tick();
        schedule();
      }, wait);
    };
    schedule();
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [arrears, confirmingOpen, networkWaitInvoiceId, saasInvoices]);

  useEffect(() => {
    const waitingIds = new Set<string>();
    if (networkWaitInvoiceId) waitingIds.add(networkWaitInvoiceId);
    for (const invoice of arrearsData?.invoices ?? []) {
      if (isConfirmingCollection(invoice.collection)) {
        waitingIds.add(invoice.id);
      }
    }
    if (waitingIds.size === 0) return;
    const paid = (saasInvoices.data ?? []).find(
      (invoice) => waitingIds.has(invoice.id) && invoice.status === "paid",
    );
    if (paid && !toastedPaidIds.current.has(paid.id)) {
      toastedPaidIds.current.add(paid.id);
      toastSuccess(
        copy.arrears.payReceived(formatBillingPeriodKeyLong(paid.periodKey)),
      );
      setNetworkWaitInvoiceId(null);
      setLocalAuth(null);
    }
  }, [
    arrearsData?.invoices,
    copy.arrears,
    networkWaitInvoiceId,
    saasInvoices.data,
    toastSuccess,
  ]);

  const handleCardSaved = useCallback(async () => {
    const result = await arrears.refetch();
    const charging = result.data?.invoices.find(
      (invoice) =>
        invoice.collection?.chargesOnCardUpdate ||
        isConfirmingCollection(invoice.collection),
    );
    if (charging) {
      toastSuccess(
        copy.paymentMethods.setupChargeStarted(
          formatBillingPeriodKeyLong(charging.periodKey),
        ),
      );
      pollStartedAt.current = Date.now();
      return;
    }
    toastSuccess(copy.paymentMethods.setupSuccess);
  }, [arrears, copy.paymentMethods, toastSuccess]);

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

  const periodUntilLabel = sub?.currentPeriodEnd
    ? copy.planStatusStrip.periodUntil(formatDate(sub.currentPeriodEnd))
    : null;

  const fiscalIncomplete =
    Boolean(fiscalReceiver.data) && fiscalReceiver.data?.complete === false;
  const fiscalNotice =
    fiscalIncomplete &&
    (fiscalReceiver.data?.missing?.length ?? 0) === 0 &&
    (fiscalReceiver.data?.errors?.length ?? 0) > 0
      ? copy.reviewFiscal
      : copy.missingFiscal;

  const defaultPm = (paymentMethods.data ?? []).find((pm) => pm.isDefault);
  const cardRail = arrearsData?.cardRail ?? null;
  const cardRailEnabled = Boolean(cardRail?.enabled);
  const outOfCardRail = Boolean(cardRail && !cardRail.enabled);
  const nextChargeLabel =
    sub?.currentPeriodEnd && !hasOpenArrears
      ? copy.planSummary.nextCharge(
          formatDate(sub.currentPeriodEnd),
          !outOfCardRail && defaultPm
            ? copy.paymentMethods.cardLabel(
                (defaultPm.brand ?? copy.paymentMethods.brandFallback).trim(),
                defaultPm.last4?.trim() || "••••",
              )
            : null,
          fiscalReceiver.data?.billingEmail?.trim() || null,
        )
      : null;

  const showPaymentMethods = stripeConfigured || (hasOpenArrears && outOfCardRail);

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
                    canUpdate={
                      canUpdateBilling && stripeConfigured && cardRailEnabled
                    }
                    overlay={overlay}
                    payingInvoiceId={payingInvoiceId}
                    noticeRef={noticeRef}
                    onPayInvoice={
                      canUpdateBilling ? handlePayOrConfirm : undefined
                    }
                    onConfirmInvoice={
                      canUpdateBilling ? handlePayOrConfirm : undefined
                    }
                    onChangeCard={
                      canUpdateBilling
                        ? () => setManageCardsOpen(true)
                        : undefined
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
                {showPaymentMethods ? (
                  <PaymentMethodsCard
                    enabled={canReadBilling}
                    onGatewayUnavailable={() => setStripeGatewayDown(true)}
                    description={chargeView?.howYouPay.description}
                    hideCard={chargeView?.howYouPay.hideCard}
                    hideActions={chargeView?.howYouPay.hideActions}
                    cardNote={chargeView?.howYouPay.cardNote}
                    saveHint={chargeView?.howYouPay.saveHint}
                    manageOpen={manageCardsOpen}
                    onManageOpenChange={setManageCardsOpen}
                    onCardSaved={handleCardSaved}
                    allowWithoutStripe={hasOpenArrears && outOfCardRail}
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
