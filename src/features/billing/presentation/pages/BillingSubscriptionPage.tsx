import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@features/auth";
import { useBranches } from "@features/branches";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { isSubscriptionPaywallExemptRole } from "@shared/constants/roles";
import { useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { AlertDescription, AlertTitle, AlertWithIcon } from "@shared/ui/alert";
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
  useBankTransfer,
  useBillingAccess,
  useBillingArrears,
  useBillingEntitlements,
  useBillingFiscalReceiver,
  useBillingSaasInvoices,
  useBillingSubscription,
  useBillingUsage,
} from "../../application/hooks/useBilling";
import { useTransferNotices } from "../../application/hooks/useTransferNotices";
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
  BillingPendingStampsCard,
  BillingPlanCard,
  BillingPlanSummary,
  BankTransferDetails,
  BillingSaasInvoiceHistoryCard,
  BillingStampsCard,
  BillingStatusNotice,
  PaymentMethodsCard,
  ReportTransfer,
  TransferNoticeSheet,
  TransferNoticeStatus,
} from "../components";
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { confirmCardPayment } from "../utils/confirmCardPayment";
import {
  isConfirmingCollection,
  resolveChargeNotice,
  type ChargeNoticeOverlay,
} from "../utils/chargeNotice";
import { resolveTenantGraceDeadline, resolveTenantGraceStatus } from "../utils/billingGrace";
import {
  isWithoutPlanNotice,
  resolveBillingNotice,
} from "../utils/billingNotice";
import { computeStampUsagePercent } from "../utils/stampUsageThresholds";
import { resolveAutoChargeChargedLabel } from "../utils/autoChargeChargedLabel";
import {
  chargeMonths,
  earliestDueDate,
  isChargeUnderReview,
  notFoundInvoices,
  payableInvoices,
  resolveTransferNoticeViews,
  sumAmountDueCents,
} from "../utils/transferNotice";
import { unreportedInvoices } from "../utils/transferNoticeForm";
import {
  oldestOpenCharge,
  resolveTransferConcept,
} from "../utils/bankTransfer";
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
const AUTH_OK_STORAGE_KEY = "billing.stripeApprovedInvoiceIds";
const CARD_UPDATE_WAIT_MS = 60_000;
const AUTH_OK_RETRY_MS = 3_000;

type WaitMode = "sync" | "attempt" | "auth_ok";

type ChargeWait = {
  mode: WaitMode;
  startedAt: number;
  deadline: number | null;
  snapshot: { state: string | undefined; attemptedAt: string | null };
};

function readApprovedIds(): string[] {
  try {
    const raw = sessionStorage.getItem(AUTH_OK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function writeApprovedIds(ids: Iterable<string>) {
  try {
    sessionStorage.setItem(AUTH_OK_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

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

function isCardUpdateCandidate(invoice: BillingArrearsInvoice): boolean {
  if (isChargeUnderReview(invoice)) return false;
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
  const canExecuteInvoices = hasPermission("invoices", "execute");
  const canReadBranches = hasPermission("branches", "read");
  const canReportTransfer = hasPermission("billing_transfer_notices", "create");
  const canCorrectTransfer = hasPermission("billing_transfer_notices", "update");
  const location = useLocation();
  const navigate = useNavigate();

  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const [fiscalSheetOpen, setFiscalSheetOpen] = useState(false);
  const [manageCardsOpen, setManageCardsOpen] = useState(false);
  const [transferDetailsOpen, setTransferDetailsOpen] = useState(false);
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [transferSheetNotice, setTransferSheetNotice] =
    useState<BillingTransferNotice | null>(null);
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
  const waitsRef = useRef(new Map<string, ChargeWait>());
  const stripeJsOkIds = useRef(new Set<string>(readApprovedIds()));
  const authOkRetryDone = useRef(new Set<string>());
  const stripeReturnPending = useRef(false);
  const stripeReturnSyncDone = useRef(false);
  const stripeReturnApproved = useRef(false);
  const authRetryTimers = useRef<number[]>([]);
  const pollInFlightRef = useRef(false);
  const waitDeadlineTimers = useRef(new Map<string, number>());
  const syncInFlightRef = useRef(new Map<string, Promise<unknown>>());
  const pageMountedRef = useRef(true);

  const access = useBillingAccess();
  const subscription = useBillingSubscription({ enabled: canReadBilling });
  const usage = useBillingUsage({ enabled: canReadBilling });
  const entitlements = useBillingEntitlements({ enabled: canReadBilling });
  const arrears = useBillingArrears({ enabled: canReadBilling });
  const saasInvoices = useBillingSaasInvoices({ enabled: canReadBilling });
  const fiscalReceiver = useBillingFiscalReceiver({ enabled: canReadBilling });
  const bankTransfer = useBankTransfer({ enabled: canReadBilling });
  const transferNotices = useTransferNotices({ enabled: canReadBilling });
  const refetchTransferNotices = transferNotices.refetch;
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
  const hasNotFoundCharge =
    notFoundInvoices(arrearsData?.invoices ?? []).length > 0;
  /** Con un cargo no encontrado, estos avisos no invitan a transferir. */
  const cardRailOffText = hasNotFoundCharge
    ? copy.arrears.payCardRailOffNotFound
    : copy.arrears.payCardRailOff;
  const gatewayDownText = hasNotFoundCharge
    ? copy.paymentMethods.gatewayUnavailableNotFound
    : copy.paymentMethods.gatewayUnavailable;
  const arrearsRef = useRef(arrearsData);
  arrearsRef.current = arrearsData;
  const arrearsPollRefetch = useRef(arrears.refetch);
  const invoicesPollRefetch = useRef(saasInvoices.refetch);
  arrearsPollRefetch.current = arrears.refetch;
  invoicesPollRefetch.current = saasInvoices.refetch;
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

  const publishWaits = useCallback(() => {
    setWaitInvoiceIds([...waitsRef.current.keys()]);
  }, []);

  const persistStripeOk = useCallback((invoiceId: string) => {
    stripeJsOkIds.current.add(invoiceId);
    writeApprovedIds(stripeJsOkIds.current);
  }, []);

  const forgetStripeOk = useCallback((invoiceId: string) => {
    if (!stripeJsOkIds.current.delete(invoiceId)) return;
    writeApprovedIds(stripeJsOkIds.current);
  }, []);

  const clearWait = useCallback(
    (invoiceId: string) => {
      const timer = waitDeadlineTimers.current.get(invoiceId);
      if (timer != null) {
        window.clearTimeout(timer);
        waitDeadlineTimers.current.delete(invoiceId);
      }
      if (!waitsRef.current.delete(invoiceId)) return;
      publishWaits();
    },
    [publishWaits],
  );

  const startWait = useCallback(
    (
      ids: string[],
      mode: WaitMode,
      snapshots?: Map<
        string,
        { state: string | undefined; attemptedAt: string | null }
      >,
    ) => {
      const now = Date.now();
      pollStartedAt.current = pollStartedAt.current ?? now;
      rememberPaidWatch(ids);
      for (const id of ids) {
        const previous = waitsRef.current.get(id);
        const deadline =
          mode === "attempt" ? now + CARD_UPDATE_WAIT_MS : previous?.deadline ?? null;
        waitsRef.current.set(id, {
          mode,
          startedAt: previous?.startedAt ?? now,
          deadline,
          snapshot: snapshots?.get(id) ??
            previous?.snapshot ?? { state: undefined, attemptedAt: null },
        });
        if (mode === "attempt" && deadline != null) {
          const existingTimer = waitDeadlineTimers.current.get(id);
          if (existingTimer != null) window.clearTimeout(existingTimer);
          const timer = window.setTimeout(() => {
            waitDeadlineTimers.current.delete(id);
            const wait = waitsRef.current.get(id);
            if (!wait || wait.mode !== "attempt") return;
            clearWait(id);
            const open = (arrearsRef.current?.invoices ?? []).find(
              (invoice) => invoice.id === id,
            );
            if (!open || !isConfirmingCollection(open.collection)) {
              forgetPaidWatch(id);
            }
          }, Math.max(0, deadline - Date.now()));
          waitDeadlineTimers.current.set(id, timer);
        }
      }
      publishWaits();
    },
    [clearWait, forgetPaidWatch, publishWaits, rememberPaidWatch],
  );

  const applySyncOutcome = useCallback(
    async (invoiceId: string, periodKey: string | undefined) => {
      if (!pageMountedRef.current) return;
      const [arrearsResult, invoicesResult] = await Promise.all([
        arrears.refetch(),
        saasInvoices.refetch(),
      ]);
      if (!pageMountedRef.current) return arrearsResult.data;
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
        forgetStripeOk(invoiceId);
        forgetPaidWatch(invoiceId);
        clearWait(invoiceId);
        return arrearsResult.data;
      }
      const open = (arrearsResult.data?.invoices ?? []).find(
        (invoice) => invoice.id === invoiceId,
      );
      const waitMode = waitsRef.current.get(invoiceId)?.mode;
      const stripeOk = stripeJsOkIds.current.has(invoiceId);
      if (open?.collection?.state === "authentication") {
        if (stripeOk) {
          setLocalAuth(null);
          startWait([invoiceId], "auth_ok");
          if (!authOkRetryDone.current.has(invoiceId)) {
            authOkRetryDone.current.add(invoiceId);
            const timer = window.setTimeout(() => {
              if (!pageMountedRef.current) return;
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
          if (waitMode === "sync") clearWait(invoiceId);
        } else {
          setLocalAuth(null);
          if (waitMode === "sync") clearWait(invoiceId);
        }
      } else {
        setLocalAuth(null);
        if (waitMode === "sync" || waitMode === "auth_ok") {
          clearWait(invoiceId);
          if (open?.collection?.state !== "confirming") {
            forgetPaidWatch(invoiceId);
          }
        }
      }
      if (open?.collection?.state === "confirming") {
        pollStartedAt.current = Date.now();
        if (waitMode === "sync") clearWait(invoiceId);
      }
      void periodKey;
      return arrearsResult.data;
    },
    [
      arrears,
      clearWait,
      copy.arrears,
      forgetPaidWatch,
      forgetStripeOk,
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
      const existing = syncInFlightRef.current.get(invoiceId);
      if (existing) return existing;
      if (!pageMountedRef.current) return;
      openedSyncDone.current = true;
      const pending = (async () => {
        const sync = await syncPayment.mutateAsync(invoiceId);
        if (!pageMountedRef.current) return sync;
        const periodKey = arrearsData?.invoices.find((i) => i.id === invoiceId)
          ?.periodKey;
        await applySyncOutcome(invoiceId, periodKey);
        return sync;
      })().finally(() => {
        syncInFlightRef.current.delete(invoiceId);
      });
      syncInFlightRef.current.set(invoiceId, pending);
      return pending;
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
        return;
      }
      const data = await rereadCharge();
      if (!data) return;
      const open = data.invoices.find((invoice) => invoice.id === invoiceId);
      if (!open) return;
      if (isChargeUnderReview(open)) return;
      const state = open.collection?.state;
      if (state === "confirming" || state === "authentication") return;
      const view = resolveChargeNotice({
        arrears: data,
        canUpdate: canUpdateBilling,
        overlay: {
          ...overlay,
          waitInvoiceIds: (overlay.waitInvoiceIds ?? []).filter(
            (id) => id !== invoiceId,
          ),
        },
      });
      window.requestAnimationFrame(() => {
        noticeRef.current?.focus();
      });
      if (!view.banner) {
        toastError(copy.arrears.payFailed);
      }
    },
    [
      canUpdateBilling,
      copy.arrears.payFailed,
      overlay,
      rereadCharge,
      runPaymentSync,
      startWait,
      toastError,
    ],
  );

  const handlePayOrConfirm = useCallback(
    async (invoiceId: string) => {
      setPayingInvoiceId(invoiceId);
      setLocalAuth(null);
      forgetStripeOk(invoiceId);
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
              persistStripeOk(invoiceId);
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
          toastError(gatewayDownText);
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
        const reviewMessage = isApiError(error)
          ? error.code === "SAAS_CHARGE_TRANSFER_IN_REVIEW"
            ? copy.arrears.payTransferInReview
            : error.code === "SAAS_CHARGE_PAUSED"
              ? copy.arrears.payUnderReview
              : null
          : null;
        if (reviewMessage) {
          forgetPaidWatch(invoiceId);
          clearWait(invoiceId);
          toastError(reviewMessage);
          await Promise.all([rereadCharge(), refetchTransferNotices()]);
          window.requestAnimationFrame(() => {
            noticeRef.current?.focus();
          });
          return;
        }
        const data = await rereadCharge();
        if (isApiError(error) && error.code === "SAAS_CARD_RAIL_NOT_ENABLED") {
          toastError(cardRailOffText);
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
      clearWait,
      cardRailOffText,
      copy.arrears.payFailed,
      copy.arrears.payTransferInReview,
      copy.arrears.payUnderReview,
      gatewayDownText,
      forgetPaidWatch,
      forgetStripeOk,
      payInvoice,
      persistStripeOk,
      refetchTransferNotices,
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
    const redirectStatus = params.get("redirect_status");
    if (hasStripeReturn) {
      if (canUpdateBilling) {
        stripeReturnPending.current = true;
        if (redirectStatus === "succeeded") {
          stripeReturnApproved.current = true;
        }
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
    if (stripeReturnApproved.current) {
      persistStripeOk(target);
      startWait([target], "auth_ok");
    }
    void runPaymentSync(target)
      .then(() => {
        noticeRef.current?.focus();
      })
      .catch(() => {
        startWait([target], stripeReturnApproved.current ? "auth_ok" : "sync");
      });
  }, [
    arrearsData?.invoices,
    canUpdateBilling,
    location.pathname,
    location.search,
    navigate,
    persistStripeOk,
    rememberPaidWatch,
    runPaymentSync,
    startWait,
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

    let cancelled = false;
    let timeoutId = 0;
    const tick = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try {
        const waitingSync = [...waitsRef.current.entries()].find(
          ([, wait]) => wait.mode === "sync",
        )?.[0];
        if (waitingSync) {
          if (cancelled) return;
          try {
            await runPaymentSyncRef.current?.(waitingSync);
          } catch {
            if (cancelled) return;
            await arrearsPollRefetch.current();
            await invoicesPollRefetch.current();
          }
          return;
        }
        if (cancelled) return;
        await arrearsPollRefetch.current();
        if (cancelled) return;
        await invoicesPollRefetch.current();
      } finally {
        pollInFlightRef.current = false;
      }
    };
    const schedule = () => {
      if (cancelled) return;
      const elapsed = Date.now() - (pollStartedAt.current ?? Date.now());
      const wait = elapsed < 60_000 ? 3_000 : 30_000;
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        void tick().finally(() => {
          schedule();
        });
      }, wait);
    };
    schedule();
    const onVis = () => {
      if (!cancelled && document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [confirmingOpen, paidWatchTick, waitInvoiceIds]);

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
      forgetStripeOk(paid.id);
      clearWait(paid.id);
      setLocalAuth(null);
    }
  }, [
    clearWait,
    copy.arrears,
    forgetPaidWatch,
    forgetStripeOk,
    paidWatchTick,
    saasInvoices.data,
    toastSuccess,
  ]);

  useEffect(() => {
    for (const [id, wait] of [...waitsRef.current.entries()]) {
      const invoice = (arrearsData?.invoices ?? []).find((item) => item.id === id);
      if (invoice && isChargeUnderReview(invoice)) {
        clearWait(id);
        forgetPaidWatch(id);
        continue;
      }
      if (wait.mode === "attempt") {
        if (
          wait.deadline != null &&
          Date.now() >= wait.deadline
        ) {
          clearWait(id);
          if (!invoice || !isConfirmingCollection(invoice.collection)) {
            forgetPaidWatch(id);
          }
          continue;
        }
        if (!invoice) {
          clearWait(id);
          continue;
        }
        if (isConfirmingCollection(invoice.collection)) {
          clearWait(id);
          continue;
        }
        const attemptedAt = invoice.collection?.attemptedAt ?? null;
        if (attemptedAt && attemptedAt !== (wait.snapshot.attemptedAt ?? null)) {
          clearWait(id);
          if (!isConfirmingCollection(invoice.collection)) {
            forgetPaidWatch(id);
          }
        }
        continue;
      }
      if (wait.mode === "auth_ok") {
        if (!invoice || invoice.collection?.state !== "authentication") {
          clearWait(id);
          if (!invoice || invoice.collection?.state !== "confirming") {
            forgetPaidWatch(id);
          }
        }
      }
    }
  }, [arrearsData?.invoices, clearWait, forgetPaidWatch, waitInvoiceIds]);

  useEffect(() => {
    if (!arrearsData) return;
    for (const invoice of arrearsData.invoices) {
      if (
        invoice.collection?.state === "authentication" &&
        stripeJsOkIds.current.has(invoice.id) &&
        !waitsRef.current.has(invoice.id)
      ) {
        startWait([invoice.id], "auth_ok");
      }
    }
  }, [arrearsData, startWait]);

  useEffect(() => {
    if (
      bankOpen ||
      chargeView?.banner?.kind === "s4" ||
      chargeView?.banner?.kind === "s4b" ||
      chargeView?.banner?.kind === "bank"
    ) {
      setTransferDetailsOpen(false);
    }
  }, [bankOpen, chargeView?.banner?.kind]);

  useEffect(() => {
    pageMountedRef.current = true;
    const timers = authRetryTimers;
    const deadlineTimers = waitDeadlineTimers;
    return () => {
      pageMountedRef.current = false;
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current = [];
      deadlineTimers.current.forEach((timer) => window.clearTimeout(timer));
      deadlineTimers.current.clear();
    };
  }, []);

  const handleCardSaved = useCallback(async () => {
    setManageCardsOpen(false);
    const previous = arrears.data?.invoices ?? [];
    const result = await arrears.refetch();
    /** Lo avisado mientras la pantalla estaba abierta tampoco se cobra. */
    const underReviewIds = new Set(
      (result.data?.invoices ?? [])
        .filter(isChargeUnderReview)
        .map((invoice) => invoice.id),
    );
    const candidates = previous.filter(
      (invoice) =>
        isCardUpdateCandidate(invoice) && !underReviewIds.has(invoice.id),
    );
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
    const snapshots = new Map(
      candidates.map((invoice) => [
        invoice.id,
        {
          state: invoice.collection?.state,
          attemptedAt: invoice.collection?.attemptedAt ?? null,
        },
      ]),
    );
    startWait(
      candidates.map((invoice) => invoice.id),
      "attempt",
      snapshots,
    );
    const refreshed = result.data?.invoices ?? [];
    for (const candidate of candidates) {
      const next = refreshed.find((invoice) => invoice.id === candidate.id);
      if (!next) {
        clearWait(candidate.id);
        continue;
      }
      if (isConfirmingCollection(next.collection)) {
        clearWait(candidate.id);
        continue;
      }
      if (
        next.collection?.attemptedAt &&
        next.collection.attemptedAt !== candidate.collection?.attemptedAt
      ) {
        clearWait(candidate.id);
      }
    }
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
          {canExecuteInvoices && isWithoutPlanNotice(notice) ? (
            <BillingPendingStampsCard />
          ) : null}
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

  const notices = transferNotices.data?.notices ?? [];
  const arrearsFailed = arrears.isError && !arrearsData;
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
    isArrearsResolved: arrearsFailed
      ? !transferNotices.isLoading
      : !(arrears.isPending && arrears.fetchStatus !== "idle"),
    /** También con uno no encontrado: primero se corrige. */
    hasTransferUnderReview: arrearsFailed && notices.length > 0,
  });

  const withoutPlan = isWithoutPlanNotice(notice);

  const openInvoices = arrearsData?.invoices ?? [];
  const payable = payableInvoices(openInvoices);
  const unreported = unreportedInvoices(openInvoices);
  const someUnderReview = payable.length < openInvoices.length;
  const allUnderReview = someUnderReview && payable.length === 0;
  const graceDates = {
    /** «Tu pago venció» no habla de un cargo que ya se avisó. */
    oldestDueDate:
      unreported.length > 0 && unreported.length < openInvoices.length
        ? earliestDueDate(unreported)
        : arrearsData?.oldestDueDate,
    currentPeriodStart: sub?.currentPeriodStart,
  };
  const graceDeadline = resolveTenantGraceDeadline(graceDates);
  const graceStatus = resolveTenantGraceStatus(graceDates);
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

  const bankTransferSettled = bankTransfer.isFetched || bankTransfer.isError;
  const bankTransferReady = Boolean(
    bankTransfer.data?.configured &&
      bankTransfer.data.bankName &&
      bankTransfer.data.beneficiary &&
      bankTransfer.data.clabe,
  );
  const cardPaymentInFlight = Boolean(
    bankOpen ||
      chargeView?.banner?.kind === "s4" ||
      chargeView?.banner?.kind === "s4b" ||
      chargeView?.banner?.kind === "bank",
  );
  const showBankDetails =
    bankTransferReady &&
    bankTransferSettled &&
    !cardPaymentInFlight &&
    !allUnderReview;
  const noticeViews = resolveTransferNoticeViews({
    invoices: openInvoices,
    notices,
    withCard: cardRailEnabled && Boolean(cardRail?.hasSavedCard),
  });
  /** Tarjeta sin servicio: la tarjeta de pagos solo lleva los avisos. */
  const onlyNotices =
    noticeViews.length > 0 &&
    !outOfCardRail &&
    !(cardRailEnabled && stripeConfigured);
  const showPaymentMethods =
    (cardRailEnabled && stripeConfigured) ||
    (outOfCardRail && (hasOpenArrears || showBankDetails)) ||
    onlyNotices;
  const oldestCharge = oldestOpenCharge(payable);
  const notFound = notFoundInvoices(openInvoices);
  const chargedOnCardUpdate = notFound.filter(isCardUpdateCandidate);
  const noticesEnabled = transferNotices.data?.enabled === true;
  const showReportTransfer =
    canReportTransfer &&
    noticesEnabled &&
    unreported.length > 0 &&
    !cardPaymentInFlight;
  const openTransferSheet = (target: BillingTransferNotice | null) => {
    setTransferSheetNotice(target);
    setTransferSheetOpen(true);
  };
  const transferConcept = hasOpenArrears
    ? resolveTransferConcept(
        payable,
        user?.tenant?.name ?? "",
      )
    : null;
  const transferSavedCard = Boolean(cardRail && !cardRail.enabled && cardRail.hasSavedCard);
  const howYouPayDescription = (() => {
    if (onlyNotices) return "";
    if (cardPaymentInFlight) {
      return chargeView?.howYouPay.description;
    }
    if (outOfCardRail && allUnderReview) {
      return copy.paymentMethods.descriptionTransferReview;
    }
    /** Todo en revisión: tampoco se ofrece pagar por transferencia. */
    if (cardRailEnabled && (allUnderReview || notFound.length > 0)) {
      return copy.paymentMethods.descriptionConfirming;
    }
    /** Los datos quedan cerrados: antes de pagar se revisa el aviso. */
    if (outOfCardRail && notFound.length > 0) {
      return copy.paymentMethods.descriptionTransferReview;
    }
    if (outOfCardRail) {
      if (!bankTransferSettled) return "";
      if (showBankDetails) {
        return transferSavedCard
          ? copy.paymentMethods.descriptionTransferSaved
          : copy.paymentMethods.descriptionTransferReady;
      }
      return transferSavedCard
        ? copy.paymentMethods.descriptionTransferSaved
        : copy.paymentMethods.descriptionTransfer;
    }
    if (cardRailEnabled && !bankTransferSettled && !chargeView) {
      return copy.paymentMethods.description;
    }
    return chargeView?.howYouPay.description;
  })();
  const pinHowYouPayAfterArrears = showPaymentMethods && hasOpenArrears && outOfCardRail;

  const howYouPayCard = showPaymentMethods ? (
    <PaymentMethodsCard
      enabled={canReadBilling}
      onGatewayUnavailable={() => setStripeGatewayDown(true)}
      description={howYouPayDescription}
      hideCard={
        onlyNotices || (chargeView?.howYouPay.hideCard ?? outOfCardRail)
      }
      hideActions={
        onlyNotices || (chargeView?.howYouPay.hideActions ?? outOfCardRail)
      }
      cardNote={chargeView?.howYouPay.cardNote}
      saveHint={chargeView?.howYouPay.saveHint}
      manageOpen={manageCardsOpen}
      onManageOpenChange={setManageCardsOpen}
      onCardSaved={handleCardSaved}
      hasNotFoundCharge={hasNotFoundCharge}
      transferToggleOwnRow={
        noticesEnabled ||
        notices.length > 0 ||
        openInvoices.some((invoice) => invoice.transferNotice)
      }
      manageWarning={
        chargedOnCardUpdate.length > 0
          ? copy.transferNotice.cardChargesNotFound(
              chargeMonths(chargedOnCardUpdate),
              chargedOnCardUpdate.length > 1,
            )
          : null
      }
      allowWithoutStripe={outOfCardRail || onlyNotices}
      renderTransferNotices={
        noticeViews.length > 0
          ? (cardAction) => (
              <TransferNoticeStatus
                views={noticeViews}
                onCorrect={canCorrectTransfer ? openTransferSheet : undefined}
                cardAction={cardAction}
              />
            )
          : null
      }
      reportTransfer={
        showReportTransfer ? (
          <ReportTransfer onReport={() => openTransferSheet(null)} />
        ) : null
      }
      hideTransfer={cardPaymentInFlight || !showBankDetails || onlyNotices}
      transferDetails={
        showBankDetails && bankTransfer.data ? (
          <BankTransferDetails
            bankName={bankTransfer.data.bankName ?? ""}
            beneficiary={bankTransfer.data.beneficiary ?? ""}
            clabe={bankTransfer.data.clabe ?? ""}
            amountCents={
              !hasOpenArrears
                ? null
                : someUnderReview
                  ? sumAmountDueCents(payable)
                  : arrearsData?.totalOpenCents
            }
            concept={transferConcept}
            chargeCount={
              someUnderReview ? payable.length : (arrearsData?.openCount ?? 0)
            }
            receiptFolio={oldestCharge?.folio ?? null}
            showReceiptLine={
              !canReportTransfer ||
              !(noticesEnabled || transferNotices.isLoading)
            }
            notFoundNote={
              notFound.length > 0
                ? copy.transferNotice.notFound.included(
                    chargeMonths(notFound),
                    notFound.length > 1,
                  )
                : null
            }
          />
        ) : null
      }
      transferCollapsed={cardRailEnabled || notFound.length > 0}
      transferOpen={transferDetailsOpen}
      onTransferOpenChange={setTransferDetailsOpen}
      showTransferContact={
        outOfCardRail &&
        bankTransferSettled &&
        !showBankDetails &&
        !cardPaymentInFlight &&
        /** «Llegó otro monto» ya trae «Escribir a Boeltech». */
        !(
          allUnderReview &&
          noticeViews.some((view) => view.notice.status === "other_amount")
        )
      }
      transferContactPrompt={
        allUnderReview ? copy.transferNotice.problems : null
      }
    />
  ) : null;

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
              graceStatus={graceStatus}
              quotaPolicy={use?.quotaPolicy ?? sub?.quotaPolicy ?? ""}
              usersOverQuota={usersOverQuota}
              branchesOverQuota={branchesOverQuota}
            />

            {canExecuteInvoices && withoutPlan ? (
              <BillingPendingStampsCard />
            ) : null}

            {fiscalIncomplete ? (
              <AlertWithIcon
                variant="warning"
                className="[&>svg]:mt-0.5 [&>svg]:self-start [&>svg]:text-warning-soft-foreground"
                data-testid="billing-missing-fiscal"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <AlertTitle className="mb-0 text-sm font-semibold leading-5 tracking-normal text-foreground">
                      {fiscalNotice.title}
                    </AlertTitle>
                    <AlertDescription className="text-[13px] leading-5">
                      {fiscalNotice.description}
                    </AlertDescription>
                  </div>
                  {canUpdateBilling ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="min-h-11 shrink-0 sm:min-h-8 md:self-center"
                      onClick={() => setFiscalSheetOpen(true)}
                    >
                      {fiscalNotice.cta}
                    </Button>
                  ) : null}
                </div>
              </AlertWithIcon>
            ) : null}

            <div
              className={
                pinHowYouPayAfterArrears
                  ? "grid gap-4 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:grid-rows-[min-content_auto_1fr] xl:items-start"
                  : "grid gap-4 xl:grid-cols-[minmax(0,1fr)_18.75rem]"
              }
            >
              <div
                className={
                  pinHowYouPayAfterArrears
                    ? "contents"
                    : "min-w-0 space-y-6"
                }
              >
                {hasOpenArrears && arrearsData ? (
                  <div
                    className={
                      pinHowYouPayAfterArrears
                        ? "min-w-0 xl:col-start-1"
                        : undefined
                    }
                  >
                  <BillingArrearsCard
                    data={arrearsData}
                    isLoading={arrears.isLoading}
                    graceDeadlineLabel={graceDeadlineLabel}
                    graceStatus={graceStatus}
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
                    transferDetailsReady={showBankDetails}
                    transferDetailsSettled={bankTransferSettled}
                    canOperate={!withoutPlan}
                    transferNotices={notices}
                  />
                  </div>
                ) : null}

                {pinHowYouPayAfterArrears ? (
                  <div className="min-w-0 xl:col-start-2 xl:row-start-1 xl:row-span-2">
                    {howYouPayCard}
                  </div>
                ) : null}

                <div
                  className={
                    pinHowYouPayAfterArrears
                      ? "min-w-0 space-y-6 xl:col-start-1 xl:row-start-2 xl:row-span-2"
                      : "min-w-0 space-y-6"
                  }
                >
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
                  canOperate={!withoutPlan}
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
                        canOperate={!withoutPlan}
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
              </div>

              <aside
                className={
                  pinHowYouPayAfterArrears
                    ? "min-w-0 space-y-4 xl:col-start-2 xl:row-start-3 xl:sticky xl:top-4 xl:self-start"
                    : "min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start"
                }
              >
                {pinHowYouPayAfterArrears ? null : howYouPayCard}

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
            <TransferNoticeSheet
              open={transferSheetOpen}
              onOpenChange={setTransferSheetOpen}
              notice={transferSheetNotice}
              invoices={openInvoices}
              noticesEnabled={noticesEnabled}
            />
          </>
        )}
      </div>
    </SettingsPageShell>
  );
}
