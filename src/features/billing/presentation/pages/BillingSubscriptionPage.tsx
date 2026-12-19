import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@features/auth";
import { useBranches } from "@features/branches";
import { isApiError } from "@shared/api/interceptors/error-handler";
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
const CARD_UPDATE_WAIT_MS = 60_000;
const AUTH_OK_RETRY_MS = 3_000;

type WaitMode = "sync" | "attempt" | "auth_ok";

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

function isServerFailure(error: unknown): boolean {
  return isApiError(error) && error.status >= 500;
}

function isCardUpdateCandidate(
  invoice: { collection?: { state?: string; chargesOnCardUpdate?: boolean } | null },
): boolean {
  const state = invoice.collection?.state;
  return (
    Boolean(invoice.collection?.chargesOnCardUpdate) &&
    (state === "retry" || state === "new_card" || state === "authentication")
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
  const location = useLocation();
  const navigate = useNavigate();

  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const [fiscalSheetOpen, setFiscalSheetOpen] = useState(false);
  const [manageCardsOpen, setManageCardsOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [localAuth, setLocalAuth] = useState<ChargeNoticeOverlay["localAuth"]>(
    null,
  );
  const [waitInvoiceIds, setWaitInvoiceIds] = useState<string[]>([]);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [paidWatchTick, setPaidWatchTick] = useState(0);
  const stripeConfigured = isStripePublishableConfigured() && !stripeGatewayDown;
  const noticeRef = useRef<HTMLDivElement>(null);
  const openedSyncDone = useRef(false);
  const pollStartedAt = useRef<number | null>(null);
  const toastedPaidIds = useRef(new Set<string>());
  const paidWatchIdsRef = useRef(new Set<string>());
  const sessionAuthAttemptIds = useRef(new Set<string>());
  const waitModeRef = useRef<WaitMode | null>(null);
  const waitSnapshotRef = useRef(
    new Map<string, { state: string | undefined; attemptedAt: string | null }>(),
  );
  const waitDeadlineRef = useRef<number | null>(null);
  const stripeJsOkIds = useRef(new Set<string>());
  const authOkRetryDone = useRef(new Set<string>());
  const stripeReturnPending = useRef(false);
  const stripeReturnSyncDone = useRef(false);
  const authRetryTimers = useRef<number[]>([]);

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
      bankInvoiceId: bankOpen ? payingInvoiceId : null,
      localAuth,
      waitInvoiceIds,
    }),
    [bankOpen, localAuth, payingInvoiceId, waitInvoiceIds],
  );
  const defaultPmForNotice = (paymentMethods.data ?? []).find((pm) => pm.isDefault);
  const chargeView = arrearsData
    ? resolveChargeNotice({
        arrears: arrearsData,
        canUpdate: canUpdateBilling,
        overlay,
        currentCard: defaultPmForNotice
          ? { brand: defaultPmForNotice.brand, last4: defaultPmForNotice.last4 }
          : null,
      })
    : null;

  const confirmingOpen = (arrearsData?.invoices ?? []).some((invoice) =>
    isConfirmingCollection(invoice.collection),
  );

  const rememberPaidWatch = useCallback((ids: readonly string[]) => {
    let added = false;
    for (const id of ids) {
      if (toastedPaidIds.current.has(id) || paidWatchIdsRef.current.has(id)) {
        continue;
      }
      paidWatchIdsRef.current.add(id);
      added = true;
    }
    if (added) setPaidWatchTick((n) => n + 1);
  }, []);

  const forgetPaidWatch = useCallback((id: string) => {
    if (!paidWatchIdsRef.current.delete(id)) return;
    setPaidWatchTick((n) => n + 1);
  }, []);

  const clearWait = useCallback(() => {
    waitModeRef.current = null;
    waitDeadlineRef.current = null;
    waitSnapshotRef.current = new Map();
    setWaitInvoiceIds([]);
  }, []);

  const startWait = useCallback(
    (ids: string[], mode: WaitMode) => {
      waitModeRef.current = mode;
      pollStartedAt.current = Date.now();
      rememberPaidWatch(ids);
      setWaitInvoiceIds(ids);
    },
    [rememberPaidWatch],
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
        stripeJsOkIds.current.delete(invoiceId);
        forgetPaidWatch(invoiceId);
        clearWait();
        return;
      }
      const open = (arrearsResult.data?.invoices ?? []).find(
        (invoice) => invoice.id === invoiceId,
      );
      const stripeOk = stripeJsOkIds.current.has(invoiceId);
      if (open?.collection?.state === "authentication") {
        if (stripeOk) {
          setLocalAuth(null);
          startWait([invoiceId], "auth_ok");
          if (!authOkRetryDone.current.has(invoiceId)) {
            authOkRetryDone.current.add(invoiceId);
            const timer = window.setTimeout(() => {
              void runPaymentSyncRef.current?.(invoiceId);
            }, AUTH_OK_RETRY_MS);
            authRetryTimers.current.push(timer);
          }
        } else if (sessionAuthAttemptIds.current.has(invoiceId)) {
          setLocalAuth({
            invoiceId,
            kind: open.collection.authenticationFailed
              ? "auth_failed"
              : "abandon",
          });
          if (waitModeRef.current === "sync") clearWait();
        } else {
          setLocalAuth(null);
          if (waitModeRef.current === "sync") clearWait();
        }
      } else {
        setLocalAuth(null);
        if (
          waitModeRef.current === "sync" ||
          waitModeRef.current === "auth_ok"
        ) {
          clearWait();
        }
      }
      if (open?.collection?.state === "confirming") {
        pollStartedAt.current = Date.now();
        if (waitModeRef.current === "sync") clearWait();
      }
      void periodKey;
    },
    [
      arrears,
      clearWait,
      copy.arrears,
      forgetPaidWatch,
      saasInvoices,
      startWait,
      toastSuccess,
    ],
  );

  const runPaymentSyncRef = useRef<
    ((invoiceId: string) => Promise<unknown>) | null
  >(null);

  const runPaymentSync = useCallback(
    async (invoiceId: string) => {
      openedSyncDone.current = true;
      const sync = await syncPayment.mutateAsync(invoiceId);
      const periodKey = arrearsData?.invoices.find((i) => i.id === invoiceId)
        ?.periodKey;
      await applySyncOutcome(invoiceId, periodKey);
      return sync;
    },
    [applySyncOutcome, arrearsData?.invoices, syncPayment],
  );
  runPaymentSyncRef.current = runPaymentSync;

  const rereadCharge = useCallback(async () => {
    const [arrearsResult] = await Promise.all([
      arrears.refetch(),
      saasInvoices.refetch(),
    ]);
    return arrearsResult.data;
  }, [arrears, saasInvoices]);

  const announceChargeResult = useCallback(
    (data: typeof arrearsData) => {
      const view = data
        ? resolveChargeNotice({
            arrears: data,
            canUpdate: canUpdateBilling,
            overlay,
          })
        : null;
      window.requestAnimationFrame(() => {
        noticeRef.current?.focus();
      });
      return Boolean(view?.banner);
    },
    [canUpdateBilling, overlay],
  );

  const settleUnknownCharge = useCallback(
    async (invoiceId: string) => {
      startWait([invoiceId], "sync");
      try {
        await runPaymentSync(invoiceId);
      } catch {
        /* La marca local se queda hasta que payment-sync y arrears respondan. */
      }
    },
    [runPaymentSync, startWait],
  );

  const handlePayOrConfirm = useCallback(
    async (invoiceId: string) => {
      setPayingInvoiceId(invoiceId);
      setLocalAuth(null);
      stripeJsOkIds.current.delete(invoiceId);
      authOkRetryDone.current.delete(invoiceId);
      sessionAuthAttemptIds.current.add(invoiceId);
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
            const confirmed = await confirmCardPayment(secret, {
              paymentMethodId: result.paymentMethodId,
              returnUrl: `${window.location.origin}/settings/subscription`,
            });
            setBankOpen(false);
            if (confirmed.ok) {
              stripeJsOkIds.current.add(invoiceId);
              rememberPaidWatch([invoiceId]);
            }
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
          rememberPaidWatch([invoiceId]);
          await settleUnknownCharge(invoiceId);
          return;
        }
        if (isNetworkFailure(error) || isServerFailure(error)) {
          rememberPaidWatch([invoiceId]);
          await settleUnknownCharge(invoiceId);
          return;
        }
        if (isApiError(error) && error.code === "SAAS_INVOICE_NOT_OPEN") {
          await rereadCharge();
          return;
        }
        if (isApiError(error) && error.code === "SAAS_PAYMENT_FAILED") {
          const data = await rereadCharge();
          if (!announceChargeResult(data)) {
            toastError(copy.arrears.payFailed);
          }
          return;
        }
        const data = await rereadCharge();
        if (isApiError(error) && error.code === "SAAS_CARD_RAIL_NOT_ENABLED") {
          toastError(copy.arrears.payCardRailOff);
          window.requestAnimationFrame(() => {
            noticeRef.current?.focus();
          });
          return;
        }
        announceChargeResult(data);
        toastError(copy.arrears.payFailed);
      } finally {
        setPayingInvoiceId(null);
      }
    },
    [
      announceChargeResult,
      copy.arrears.payCardRailOff,
      copy.arrears.payFailed,
      copy.paymentMethods.gatewayUnavailable,
      payInvoice,
      rememberPaidWatch,
      rereadCharge,
      runPaymentSync,
      settleUnknownCharge,
      toastError,
    ],
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const hasStripeReturn = STRIPE_RETURN_PARAMS.some((key) => params.has(key));
    if (hasStripeReturn) {
      if (canUpdateBilling) {
        stripeReturnPending.current = true;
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
    }
    if (
      !stripeReturnPending.current ||
      stripeReturnSyncDone.current ||
      !canUpdateBilling
    ) {
      return;
    }
    let invoiceId: string | null = null;
    try {
      invoiceId = sessionStorage.getItem(PAYMENT_SYNC_STORAGE_KEY);
    } catch {
      invoiceId = null;
    }
    const target =
      invoiceId ??
      arrearsData?.invoices.find((invoice) =>
        isConfirmingCollection(invoice.collection) ||
        invoice.collection?.state === "authentication",
      )?.id;
    if (!target) return;
    stripeReturnSyncDone.current = true;
    stripeReturnPending.current = false;
    openedSyncDone.current = true;
    sessionAuthAttemptIds.current.add(target);
    rememberPaidWatch([target]);
    void runPaymentSync(target).then(() => {
      noticeRef.current?.focus();
    });
  }, [
    arrearsData?.invoices,
    canUpdateBilling,
    location.pathname,
    location.search,
    navigate,
    rememberPaidWatch,
    runPaymentSync,
  ]);

  useEffect(() => {
    if (!canUpdateBilling || openedSyncDone.current) return;
    if (stripeReturnPending.current || stripeReturnSyncDone.current) return;
    if (!arrearsData) return;
    const confirming = arrearsData.invoices.find((invoice) =>
      isConfirmingCollection(invoice.collection),
    );
    if (!confirming) return;
    openedSyncDone.current = true;
    void runPaymentSync(confirming.id);
  }, [arrearsData, canUpdateBilling, runPaymentSync]);

  useEffect(() => {
    const ids = (arrearsData?.invoices ?? [])
      .filter((invoice) => isConfirmingCollection(invoice.collection))
      .map((invoice) => invoice.id);
    if (ids.length) rememberPaidWatch(ids);
  }, [arrearsData?.invoices, rememberPaidWatch]);

  useEffect(() => {
    const watchingPaid = [...paidWatchIdsRef.current].some(
      (id) => !toastedPaidIds.current.has(id),
    );
    if (!confirmingOpen && waitInvoiceIds.length === 0 && !watchingPaid) return;
    if (pollStartedAt.current == null) pollStartedAt.current = Date.now();

    let timeoutId = 0;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const waitingSync =
        waitModeRef.current === "sync" ? waitInvoiceIds[0] : undefined;
      if (waitingSync) {
        void runPaymentSync(waitingSync).catch(() => {
          void arrears.refetch();
          void saasInvoices.refetch();
        });
        return;
      }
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
  }, [
    arrears,
    confirmingOpen,
    paidWatchTick,
    runPaymentSync,
    saasInvoices,
    waitInvoiceIds,
  ]);

  useEffect(() => {
    const paid = (saasInvoices.data ?? []).find(
      (invoice) =>
        paidWatchIdsRef.current.has(invoice.id) && invoice.status === "paid",
    );
    if (paid && !toastedPaidIds.current.has(paid.id)) {
      toastedPaidIds.current.add(paid.id);
      toastSuccess(
        copy.arrears.payReceived(formatBillingPeriodKeyLong(paid.periodKey)),
      );
      forgetPaidWatch(paid.id);
      clearWait();
      setLocalAuth(null);
    }
  }, [
    clearWait,
    copy.arrears,
    forgetPaidWatch,
    paidWatchTick,
    saasInvoices.data,
    toastSuccess,
  ]);

  useEffect(() => {
    if (waitModeRef.current !== "attempt") return;
    if (
      waitDeadlineRef.current != null &&
      Date.now() >= waitDeadlineRef.current
    ) {
      clearWait();
      return;
    }
    const stillWaiting = waitInvoiceIds.some((id) => {
      const snap = waitSnapshotRef.current.get(id);
      const invoice = (arrearsData?.invoices ?? []).find((item) => item.id === id);
      if (!invoice) return false;
      if (isConfirmingCollection(invoice.collection)) return false;
      const state = invoice.collection?.state;
      const attemptedAt = invoice.collection?.attemptedAt ?? null;
      if (attemptedAt && attemptedAt !== (snap?.attemptedAt ?? null)) {
        return false;
      }
      if (state && state !== snap?.state) return false;
      return true;
    });
    if (!stillWaiting) clearWait();
  }, [arrearsData?.invoices, clearWait, waitInvoiceIds]);

  useEffect(() => {
    const timers = authRetryTimers;
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const handleCardSaved = useCallback(async () => {
    setManageCardsOpen(false);
    const previous = arrears.data?.invoices ?? [];
    const candidates = previous.filter(isCardUpdateCandidate);
    const result = await arrears.refetch();
    if (candidates.length === 0) {
      toastSuccess(copy.paymentMethods.cardSaved);
      return;
    }
    const charging = candidates[0]!;
    toastSuccess(
      copy.paymentMethods.setupChargeStarted(
        formatBillingPeriodKeyLong(charging.periodKey),
      ),
    );
    waitSnapshotRef.current = new Map(
      candidates.map((invoice) => [
        invoice.id,
        {
          state: invoice.collection?.state,
          attemptedAt: invoice.collection?.attemptedAt ?? null,
        },
      ]),
    );
    waitDeadlineRef.current = Date.now() + CARD_UPDATE_WAIT_MS;
    startWait(
      candidates.map((invoice) => invoice.id),
      "attempt",
    );
    const refreshed = result.data?.invoices ?? [];
    const alreadyMoved = candidates.every((candidate) => {
      const next = refreshed.find((invoice) => invoice.id === candidate.id);
      if (!next) return true;
      if (isConfirmingCollection(next.collection)) return true;
      if (
        next.collection?.attemptedAt &&
        next.collection.attemptedAt !== candidate.collection?.attemptedAt
      ) {
        return true;
      }
      return next.collection?.state !== candidate.collection?.state;
    });
    if (alreadyMoved) clearWait();
  }, [
    arrears,
    clearWait,
    copy.paymentMethods,
    startWait,
    toastSuccess,
  ]);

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

  const showPaymentMethods =
    (cardRailEnabled && stripeConfigured) ||
    (hasOpenArrears && outOfCardRail);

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
                className="[&>svg]:mt-0.5 [&>svg]:self-start [&>svg]:text-warning-soft-foreground"
                data-testid="billing-missing-fiscal"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <p>{fiscalNotice.description}</p>
                  {canUpdateBilling ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="min-h-11 shrink-0 sm:min-h-8"
                      onClick={() => setFiscalSheetOpen(true)}
                    >
                      {fiscalNotice.cta}
                    </Button>
                  ) : null}
                </div>
              </AlertWithIcon>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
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
