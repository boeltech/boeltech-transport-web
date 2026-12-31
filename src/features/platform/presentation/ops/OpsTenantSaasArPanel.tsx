import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { useToast } from "@shared/hooks";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { saasCfdiColumnCell } from "@shared/saas-cfdi";
import {
  isSaasStripeNotConfiguredError,
  isStripePublishableConfigured,
} from "@features/billing";
import type { PlatformSaasInvoice } from "../../domain/entities";
import {
  useIssueSaasInvoiceDraft,
  usePlatformArChargeRun,
  usePlatformArCloseRun,
  usePlatformTenantPaymentMethods,
  usePlatformTenantSaasInvoices,
} from "../../application/hooks/usePlatformSaasAr";
import { useSendSaasChargeNotice } from "../../application/hooks/usePlatformCollections";
import { platformApi } from "../../infrastructure/platformApi";
import { platformCopy } from "../copy/platformCopy";
import { formatBillingPeriodKey } from "../utils/platformBillingFormatters";
import {
  getLastClosedMexicoCityPeriodKey,
  isClosedBillingPeriodKey,
  isPeriodKeyInLastMonths,
  isValidBillingPeriodKey,
  resolveClosedPeriodKeyForCloseRun,
} from "../utils/billingPeriod";
import { formatDate } from "@shared/utils/dateUtils";
import { isPausedByRejection } from "../../domain/externalComplements";
import { hidesCardCharge } from "./chargeActions";
import { OpsChargeFlags } from "./OpsChargeFlags";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { chargeBlockText } from "./opsChargeDetailCopy";
import { chargeDetailHref } from "./chargeDetailHref";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsChargeSaasInvoiceStripeSheet } from "./OpsChargeSaasInvoiceStripeSheet";
import {
  OpsVoidSaasInvoiceSheet,
  type OpsVoidSaasInvoiceSuccess,
} from "./OpsVoidSaasInvoiceSheet";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import { resolveAutoChargeChip } from "../utils/autoChargeChip";
import { OpsArRowActions } from "./OpsArRowActions";
import {
  OpsArStatusCluster,
  OpsMoneyAmount,
  OpsMoneyTable,
  OpsMoneyTableBody,
  OpsMoneyTableCell,
  OpsMoneyTableHead,
  OpsMoneyTableHeader,
  OpsMoneyTableRow,
} from "./patterns/OpsMoneyTable";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsInput } from "./ui/OpsInput";
import { OpsAlert } from "./ui/OpsAlert";
import {
  chargeNoticeSentToast,
  collectionCell,
  formatCollectionsCents,
  formatCollectionsNoticeAt,
  formatCollectionsNoticeDay,
  noticeWaitActive,
  opsCollectionsCopy,
} from "./opsCollectionsCopy";
import { failureReasonLabel, isReservedCardFailure } from "./opsTodayCopy";

interface OpsTenantSaasArPanelProps {
  tenantId: string;
  /** Cuenta del cliente. `null` = no tiene, y sin ella no se puede registrar el pago. */
  accountId?: string | null;
  tenantLabel?: string;
  canMutate: boolean;
  canExport?: boolean;
}

function lastPaymentMethodLabel(invoice: PlatformSaasInvoice): string {
  if (invoice.status !== "paid" && invoice.status !== "void") {
    return "—";
  }
  const method = invoice.lastPayment?.method;
  if (!method) return "—";
  return platformCopy.ar.markPaid.methods[method] ?? "—";
}

function invoiceHasCollectionNotes(invoice: PlatformSaasInvoice): boolean {
  const collection = invoice.collection;
  const reversals = invoice.reversals ?? [];
  const state = collection?.state;
  const showStateNote = Boolean(state && state !== "none");
  return (
    showStateNote || reversals.length > 0 || Boolean(collection?.lastNoticeAt)
  );
}

function InvoiceCollectionNotes({ invoice }: { invoice: PlatformSaasInvoice }) {
  const collection = invoice.collection;
  const reversals = invoice.reversals ?? [];
  const state = collection?.state;
  const showStateNote = Boolean(state && state !== "none");
  if (!invoiceHasCollectionNotes(invoice)) return null;
  const how =
    invoice.status === "open" && collection && showStateNote
      ? collectionCell({
          ...invoice,
          folio: null,
          account: null,
          productCode: "tlamx",
          concept: { periodKey: invoice.periodKey, planCode: invoice.planCode, motrices: null, addons: [] },
          collection,
          nextAction: null,
          cfdi: null,
          tenantName: "",
          subdomain: "",
          subscriptionStatus: null,
        })
      : null;
  const noticeAlreadyInNote = Boolean(how?.note?.includes("avisado "));
  return (
    <div className="mt-1 space-y-0.5" data-testid="ops-ar-collection-notes">
      {how?.note ? (
        <p className="m-0 ops-type-caption ops-text-muted whitespace-nowrap">{how.note}</p>
      ) : null}
      {collection?.lastNoticeAt && !noticeAlreadyInNote ? (
        <p className="m-0 ops-type-caption ops-text-muted whitespace-nowrap">
          avisado {formatCollectionsNoticeAt(collection.lastNoticeAt)}
        </p>
      ) : null}
      {isReservedCardFailure(collection?.failureReasonKey) ? (
        <p className="m-0 ops-type-caption ops-text-muted">{opsCollectionsCopy.notice.reservedCard}</p>
      ) : null}
      {reversals.map((reversal) => (
        <p key={`${reversal.kind}-${reversal.at}`} className="m-0 ops-type-caption ops-text-muted">
          {reversal.kind === "refund" ? "Devolución" : "Contracargo"} · {formatCollectionsCents(reversal.amountCents)} ·{" "}
          {formatCollectionsNoticeDay(reversal.at)}
          {reversal.reason ? ` · ${failureReasonLabel(reversal.reason, reversal.reason)}` : ""}
          {` · ${
            reversal.kind === "refund"
              ? reversal.status === "open"
                ? "en trámite"
                : "hecho"
              : reversal.status === "open"
                ? "abierto"
                : reversal.status === "won"
                  ? "ganado"
                  : reversal.status === "lost"
                    ? "perdido"
                    : "hecho"
          }`}
          {reversal.evidenceDueAt ? ` · evidencia antes del ${formatCollectionsNoticeDay(reversal.evidenceDueAt)}` : ""}
        </p>
      ))}
      {reversals.length > 0 ? (
        <p className="m-0 ops-type-caption ops-text-muted">{opsCollectionsCopy.notice.managedInStripe}</p>
      ) : null}
    </div>
  );
}

/** Hub Cobranza Money — panel SaaS AR del tenant. */
export function OpsTenantSaasArPanel({
  tenantId,
  accountId,
  tenantLabel,
  canMutate,
  canExport = true,
}: OpsTenantSaasArPanelProps) {
  const copy = platformCopy.ar;
  const { toast } = useToast();
  const lastClosed = getLastClosedMexicoCityPeriodKey();
  const [closePeriodKey, setClosePeriodKey] = useState(lastClosed);
  const { data: invoices = [], isLoading } =
    usePlatformTenantSaasInvoices(tenantId);
  const closePeriodForRun = resolveClosedPeriodKeyForCloseRun(closePeriodKey);
  const closeRunQuery = usePlatformArCloseRun({
    periodKey: closePeriodForRun,
    tenantId,
    include: "all",
    page: 1,
    pageSize: 25,
  });
  const chargeRunQuery = usePlatformArChargeRun({
    tenantId,
    page: 1,
    pageSize: 25,
  });
  const chargeAttempts = chargeRunQuery.data?.data.latestAttempts ?? [];
  const chargeRunItems = chargeRunQuery.data?.data.items ?? [];
  const closeRunItem = closeRunQuery.data?.data.items[0] ?? null;
  const isPolicySkip = closeRunItem?.skipGroup === "policy";
  const hasNonVoidForPeriod = invoices.some(
    (invoice) =>
      invoice.periodKey === closePeriodForRun && invoice.status !== "void",
  );
  const showIssueCta =
    canMutate &&
    !closeRunQuery.isLoading &&
    !isPolicySkip &&
    !hasNonVoidForPeriod &&
    !closeRunItem?.nonVoidInvoiceId &&
    (closeRunItem
      ? closeRunItem.canIssueOverride && closeRunItem.hasFrozenAmount
      : true);
  const viewArHref =
    closeRunItem?.skipGroup === "actionable"
      ? `/platform/billing/ar?view=exceptions&tenant_id=${tenantId}`
      : `/platform/billing/ar?tenant_id=${tenantId}&view=all`;

  const stripeConfigured = isStripePublishableConfigured();
  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const canUseStripe = canMutate && stripeConfigured && !stripeGatewayDown;

  const paymentMethods = usePlatformTenantPaymentMethods(tenantId, {
    enabled: canUseStripe,
  });

  useEffect(() => {
    if (
      paymentMethods.isError &&
      isSaasStripeNotConfiguredError(paymentMethods.error)
    ) {
      setStripeGatewayDown(true);
    }
  }, [paymentMethods.isError, paymentMethods.error]);

  const defaultPm = useMemo(() => {
    const items = paymentMethods.data ?? [];
    return items.find((pm) => pm.isDefault) ?? null;
  }, [paymentMethods.data]);

  const hasDefaultPaymentMethod = Boolean(defaultPm);

  const [issueOpen, setIssueOpen] = useState(false);
  const [issuePeriodOverride, setIssuePeriodOverride] = useState<string | null>(
    null,
  );
  const [issueAfterVoid, setIssueAfterVoid] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [payInvoice, setPayInvoice] = useState<PlatformSaasInvoice | null>(
    null,
  );
  const [chargeInvoice, setChargeInvoice] =
    useState<PlatformSaasInvoice | null>(null);
  const [cfdiInvoice, setCfdiInvoice] = useState<PlatformSaasInvoice | null>(
    null,
  );
  const [voidInvoice, setVoidInvoice] = useState<PlatformSaasInvoice | null>(
    null,
  );
  const [issuingDraftId, setIssuingDraftId] = useState<string | null>(null);
  const [noticingId, setNoticingId] = useState<string | null>(null);
  const sendNotice = useSendSaasChargeNotice();

  const issueDraftMutation = useIssueSaasInvoiceDraft({
    onSuccess: () => {
      toast({
        title: copy.actions.issueDraftSuccess,
        variant: "success",
      });
      setIssuingDraftId(null);
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, copy.actions.issueDraftError),
        variant: "error",
      });
      setIssuingDraftId(null);
    },
  });

  const openCount = useMemo(
    () => invoices.filter((i) => i.status === "open").length,
    [invoices],
  );
  const visibleInvoices = useMemo(
    () =>
      invoices.filter(
        (invoice) =>
          invoice.status === "open" ||
          invoice.status === "draft" ||
          isPeriodKeyInLastMonths(invoice.periodKey, 12),
      ),
    [invoices],
  );

  const handleVoided = (result: OpsVoidSaasInvoiceSuccess) => {
    if (!result.followThroughReissue) return;
    setIssuePeriodOverride(result.periodKey);
    setIssueAfterVoid(true);
    setIssueOpen(true);
  };

  const handleIssueDraft = (invoice: PlatformSaasInvoice) => {
    setIssuingDraftId(invoice.id);
    issueDraftMutation.mutate({
      tenantId: invoice.tenantId,
      invoiceId: invoice.id,
    });
  };

  const handleRequestNewCard = async (invoice: PlatformSaasInvoice) => {
    setNoticingId(invoice.id);
    try {
      const result = await sendNotice.mutateAsync({
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
      });
      toast({
        title: chargeNoticeSentToast(result),
        variant: "success",
      });
    } catch (error) {
      const code = isApiError(error) ? error.code : undefined;
      if (code === "SAAS_CHARGE_NOTICE_NOT_NEEDED") {
        toast({ title: opsCollectionsCopy.notice.notNeeded, variant: "error" });
      } else if (code === "SAAS_CHARGE_NOTICE_NO_RECIPIENTS") {
        toast({ title: opsCollectionsCopy.notice.noRecipients, variant: "error" });
      } else if (code === "SAAS_CHARGE_NOTICE_RATE_LIMIT") {
        toast({
          title:
            isApiError(error) &&
            (typeof error.details?.next_allowed_at === "string" ||
              typeof error.details?.manual_notice_next_allowed_at === "string")
              ? opsCollectionsCopy.notice.wait(
                  String(
                    error.details.next_allowed_at ??
                      error.details.manual_notice_next_allowed_at,
                  ),
                )
              : opsCollectionsCopy.notice.failed,
          variant: "error",
        });
      } else {
        toast({ title: opsCollectionsCopy.notice.failed, variant: "error" });
      }
    } finally {
      setNoticingId(null);
    }
  };

  const handleExportClose = async () => {
    const periodKey = closePeriodKey.trim();
    if (!isValidBillingPeriodKey(periodKey)) {
      toast({
        title: copy.card.exportCloseError,
        description: copy.card.exportCloseInvalidPeriod,
        variant: "destructive",
      });
      return;
    }
    if (!isClosedBillingPeriodKey(periodKey)) {
      toast({
        title: copy.card.exportCloseError,
        description: copy.card.exportCloseNotClosed,
        variant: "destructive",
      });
      return;
    }
    setExporting(true);
    try {
      await platformApi.downloadTenantReconciliationCsv(tenantId, periodKey);
      toast({ title: copy.card.exportCloseSuccess, variant: "success" });
    } catch (error) {
      toast({
        title: copy.card.exportCloseError,
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div id="tenant-saas-ar" data-testid="ops-tenant-saas-ar" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h2 className="ops-panel-title">{copy.card.title}</h2>
            <p className="ops-panel-description">{copy.card.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {openCount > 0 ? (
                <OpsBadge tone="warn">{copy.card.openBadge(openCount)}</OpsBadge>
              ) : null}
              {canUseStripe ? (
                paymentMethods.isLoading ? (
                  <OpsBadge tone="muted">{copy.card.cardLoading}</OpsBadge>
                ) : hasDefaultPaymentMethod && defaultPm?.last4 ? (
                  <OpsBadge tone="muted">
                    {copy.card.cardOnFile(defaultPm.last4)}
                  </OpsBadge>
                ) : (
                  <OpsBadge tone="muted">{copy.card.cardMissing}</OpsBadge>
                )
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <OpsButton variant="ghost" size="sm" asChild>
              <Link to={viewArHref}>{copy.card.viewAll}</Link>
            </OpsButton>
            {showIssueCta ? (
              <OpsButton
                size="sm"
                variant="primary"
                onClick={() => {
                  setIssuePeriodOverride(null);
                  setIssueAfterVoid(false);
                  setIssueOpen(true);
                }}
              >
                {copy.actions.issue}
              </OpsButton>
            ) : null}
          </div>
        </div>

        {closeRunItem ? (
          <OpsAlert
            tone={isPolicySkip ? "notice" : "warn"}
            title={
              isPolicySkip
                ? copy.card.skipBannerPolicy
                : copy.card.skipBannerTitle
            }
            data-testid="ops-ar-skip-banner"
          >
            <p className="m-0 ops-text-muted">
              {copy.skipReasons[closeRunItem.skipReason]}
            </p>
          </OpsAlert>
        ) : null}

        {canExport ? (
          <div className="ops-hairline ops-rounded px-3 py-3 space-y-2">
            <div>
              <p className="ops-type-caption font-medium ops-text">
                {copy.card.closeExportTitle}
              </p>
              <p className="mt-0.5 ops-type-caption ops-text-muted">
                {copy.card.closeExportDescription}
              </p>
            </div>
            <div className="ops-money-toolbar">
              <div className="ops-money-filter-field">
                <label
                  className="ops-label"
                  htmlFor={`ops-close-period-${tenantId}`}
                >
                  {copy.card.closePeriodLabel}
                </label>
                <OpsInput
                  id={`ops-close-period-${tenantId}`}
                  className="w-[130px]"
                  placeholder={copy.card.closePeriodPlaceholder}
                  value={closePeriodKey}
                  onChange={(e) => setClosePeriodKey(e.target.value)}
                />
              </div>
              <OpsButton
                type="button"
                variant="ghost"
                size="sm"
                disabled={exporting}
                onClick={() => void handleExportClose()}
              >
                <Download className="h-3.5 w-3.5" />
                {copy.card.exportClose}
              </OpsButton>
            </div>
          </div>
        ) : null}

        {canUseStripe &&
        !paymentMethods.isLoading &&
        !hasDefaultPaymentMethod &&
        openCount > 0 ? (
          <p className="ops-type-caption ops-text-muted">
            {copy.card.chargeNeedsCard}
          </p>
        ) : null}

        {isLoading ? (
          <OpsEmptyState variant="loading" title={copy.card.loading} panel />
        ) : visibleInvoices.length === 0 ? (
          <OpsEmptyState
            title={copy.card.emptyTitle}
            description={copy.card.empty}
          />
        ) : (
          <OpsMoneyTable>
            <OpsMoneyTableHeader>
              <OpsMoneyTableRow>
                <OpsMoneyTableHead>{copy.columns.period}</OpsMoneyTableHead>
                <OpsMoneyTableHead>{copy.columns.status}</OpsMoneyTableHead>
                <OpsMoneyTableHead>{copy.columns.invoice}</OpsMoneyTableHead>
                <OpsMoneyTableHead amount>{copy.columns.total}</OpsMoneyTableHead>
                <OpsMoneyTableHead>
                  {copy.columns.dueAndOverdue}
                </OpsMoneyTableHead>
                <OpsMoneyTableHead>{copy.columns.method}</OpsMoneyTableHead>
                {canMutate ? (
                  <OpsMoneyTableHead>{copy.columns.actions}</OpsMoneyTableHead>
                ) : null}
              </OpsMoneyTableRow>
            </OpsMoneyTableHeader>
            <OpsMoneyTableBody>
              {visibleInvoices.map((invoice) => {
                const isDueStatus =
                  invoice.status === "open" || invoice.status === "draft";
                const isOverdue = isDueStatus && invoice.daysOverdue > 0;
                const invoiceCell = invoice.externalCreditInvoice
                  ? opsExternalComplementCopy.externalCredit
                  : saasCfdiColumnCell(invoice.cfdi, "console");
                const showCharge =
                  canUseStripe &&
                  hasDefaultPaymentMethod &&
                  invoice.status === "open" &&
                  !isPausedByRejection(invoice.cardPause) &&
                  !hidesCardCharge(invoice.collection);
                const showRequestNewCard =
                  canMutate &&
                  invoice.status === "open" &&
                  !isPausedByRejection(invoice.cardPause) &&
                  invoice.collection?.state === "new_card";
                const noticeWaiting = noticeWaitActive(
                  invoice.collection?.manualNoticeNextAllowedAt,
                );
                const requestNewCardLabel = opsCollectionsCopy.notice.request_new_card;
                return (
                  <OpsMoneyTableRow
                    key={invoice.id}
                    data-ops-tick={isOverdue ? "warn" : undefined}
                  >
                    <OpsMoneyTableCell>
                      <Link
                        to={chargeDetailHref(invoice.tenantId, invoice.id)}
                        className="ops-text whitespace-nowrap no-underline hover:underline"
                      >
                        {formatBillingPeriodKey(invoice.periodKey)}
                      </Link>
                    </OpsMoneyTableCell>
                    <OpsMoneyTableCell>
                      <OpsArStatusCluster
                        status={invoice.status}
                        origin={invoice.origin}
                        chargeKind={resolveAutoChargeChip({
                          invoiceId: invoice.id,
                          latestAttempts: chargeAttempts,
                          runItems: chargeRunItems,
                        })}
                      />
                    </OpsMoneyTableCell>
                    <OpsMoneyTableCell>
                      <span data-testid="ops-ar-invoice-status">
                        {invoiceCell.label}
                      </span>
                      {invoiceCell.note ? (
                        <span className="block ops-type-caption ops-text-muted">
                          {invoiceCell.note}
                        </span>
                      ) : null}
                    </OpsMoneyTableCell>
                    <OpsMoneyTableCell>
                      <OpsMoneyAmount cents={invoice.totalCents} />
                    </OpsMoneyTableCell>
                    <OpsMoneyTableCell>
                      {invoice.status === "paid" ? (
                        <span>
                          {copy.card.paidCaption}{" "}
                          {invoice.paidAt ? formatDate(invoice.paidAt) : "—"}
                        </span>
                      ) : invoice.status === "void" ? (
                        <span>—</span>
                      ) : (
                        <span className="whitespace-nowrap">
                          {invoice.dueDate
                            ? formatDate(invoice.dueDate)
                            : "—"}
                        </span>
                      )}
                      <OpsChargeFlags invoice={invoice} />
                    </OpsMoneyTableCell>
                    <OpsMoneyTableCell className="py-2">
                      {lastPaymentMethodLabel(invoice) === "—" &&
                      invoiceHasCollectionNotes(invoice)
                        ? null
                        : lastPaymentMethodLabel(invoice)}
                      <InvoiceCollectionNotes invoice={invoice} />
                    </OpsMoneyTableCell>
                    {canMutate ? (
                      <OpsMoneyTableCell>
                        {invoice.status === "draft" ? (
                          <OpsArRowActions
                            isDraft
                            onIssueDraft={() => handleIssueDraft(invoice)}
                            issueDraftPending={
                              issuingDraftId === invoice.id &&
                              issueDraftMutation.isPending
                            }
                            onVoid={() => setVoidInvoice(invoice)}
                          />
                        ) : invoice.status === "open" ? (
                          <div className="flex flex-nowrap items-center gap-1">
                            {showRequestNewCard &&
                            noticeWaiting &&
                            invoice.collection?.manualNoticeNextAllowedAt ? (
                              <span
                                className="ops-type-caption ops-text-muted inline-block text-right leading-tight"
                                data-testid="ops-notice-wait"
                              >
                                <span className="block whitespace-nowrap">siguiente aviso:</span>
                                <span className="block whitespace-nowrap">
                                  {formatCollectionsNoticeAt(
                                    invoice.collection.manualNoticeNextAllowedAt,
                                  )}
                                </span>
                              </span>
                            ) : null}
                            <OpsArRowActions
                              canChargeStripe={showCharge}
                              canRequestNewCard={
                                showRequestNewCard && !noticeWaiting
                              }
                              requestNewCardLabel={requestNewCardLabel}
                              requestNewCardDisabled={noticingId === invoice.id}
                              onCharge={() => setChargeInvoice(invoice)}
                              onRequestNewCard={() =>
                                void handleRequestNewCard(invoice)
                              }
                              onMarkPaid={
                                accountId === null ? undefined : () => setPayInvoice(invoice)
                              }
                              onVoid={() => setVoidInvoice(invoice)}
                            />
                            {accountId === null ? (
                              <span
                                className="ops-type-caption ops-text-muted min-w-[10rem]"
                                data-testid="ops-pay-needs-account"
                              >
                                {chargeBlockText("register_payment", "no_account")}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </OpsMoneyTableCell>
                    ) : null}
                  </OpsMoneyTableRow>
                );
              })}
            </OpsMoneyTableBody>
          </OpsMoneyTable>
        )}
      </div>

      <OpsIssueSaasInvoiceSheet
        tenantId={tenantId}
        tenantLabel={tenantLabel}
        open={issueOpen}
        onOpenChange={(open) => {
          setIssueOpen(open);
          if (!open) {
            setIssuePeriodOverride(null);
            setIssueAfterVoid(false);
          }
        }}
        defaultPeriodKey={
          issuePeriodOverride ??
          (isValidBillingPeriodKey(closePeriodKey.trim()) &&
          isClosedBillingPeriodKey(closePeriodKey.trim())
            ? closePeriodKey.trim()
            : lastClosed)
        }
        afterVoid={issueAfterVoid}
      />
      <OpsRegisterPaymentSheet
        accountId={accountId ?? null}
        accountLabel={tenantLabel}
        tenantId={tenantId}
        invoiceIds={payInvoice ? [payInvoice.id] : null}
        open={!!payInvoice}
        onOpenChange={(open) => {
          if (!open) setPayInvoice(null);
        }}
      />
      <OpsChargeSaasInvoiceStripeSheet
        invoice={chargeInvoice}
        open={!!chargeInvoice}
        onOpenChange={(open) => {
          if (!open) setChargeInvoice(null);
        }}
        onGatewayUnavailable={() => setStripeGatewayDown(true)}
      />
      <OpsVoidSaasInvoiceSheet
        invoice={voidInvoice}
        accountLabel={tenantLabel ?? null}
        open={!!voidInvoice}
        onOpenChange={(open) => {
          if (!open) setVoidInvoice(null);
        }}
        onVoided={handleVoided}
        onOpenInvoice={setCfdiInvoice}
      />
      {cfdiInvoice ? (
        <OpsSaasCfdiSheet
          tenantId={cfdiInvoice.tenantId}
          invoiceId={cfdiInvoice.id}
          accountId={accountId ?? null}
          folio={null}
          open
          onOpenChange={(open) => {
            if (!open) setCfdiInvoice(null);
          }}
        />
      ) : null}
    </>
  );
}
