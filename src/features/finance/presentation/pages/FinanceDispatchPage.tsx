/**
 * Workbench unificado de Envíos (facturas + comprobantes de pago REP).
 * Tabs: Por enviar · Enviados · Correo del periodo (A1-12 / A1-18).
 */

import { useCallback, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useDispatchDocuments, type DispatchDocumentItem } from "@features/invoicing";
import {
  useBillingDispatchRuns,
  useRefreshDispatchOnReturn,
} from "@features/finance/application";
import { Button } from "@shared/ui/button";
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import { usePermissions } from "@shared/permissions";
import {
  DEFAULT_DISPATCH_TAB,
  DISPATCH_DOCUMENT_KIND_PARAM,
  DISPATCH_PERIOD_NEEDS_ACTION_SCAN_LIMIT,
  DISPATCH_TAB_PARAM,
  parseDispatchDocumentKindFilter,
  parseDispatchWorkbenchTab,
  type DispatchWorkbenchTabId,
} from "../config/dispatchWorkbenchConfig";
import {
  FinanceDispatchConfirmSheet,
  type FinanceDispatchConfirmSheetMode,
} from "../components/FinanceDispatchConfirmSheet";
import { FinanceDispatchCreateRunDialog } from "../components/FinanceDispatchCreateRunDialog";
import { FinanceDispatchPendingPanel } from "../components/FinanceDispatchPendingPanel";
import { FinanceDispatchPeriodPanel } from "../components/FinanceDispatchPeriodPanel";
import { FinanceDispatchSentPanel } from "../components/FinanceDispatchSentPanel";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { countNeedsActionRuns } from "../utils/formatDispatchRunDocuments";
import { mapDispatchWorkbenchBuckets } from "../utils/mapDispatchWorkbenchBuckets";
import { useInvoiceQueueFromState } from "../utils/invoiceQueueFrom";

const copy = dispatchRunsCopy.workbench;

export function FinanceDispatchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { from: returnTo } = useInvoiceQueueFromState();
  const tabParam = searchParams.get(DISPATCH_TAB_PARAM);
  const documentKind = parseDispatchDocumentKindFilter(
    searchParams.get(DISPATCH_DOCUMENT_KIND_PARAM),
  );
  const { hasPermission } = usePermissions();
  /** P10 · criterio 16: «Agregar como cliente» arma el refresco al volver. */
  useRefreshDispatchOnReturn();
  const canExecute = hasPermission("invoices", "execute");
  const activeTab = parseDispatchWorkbenchTab(tabParam);
  const [pendingCountFromPanel, setPendingCountFromPanel] = useState(0);
  const [pendingFailedFromPanel, setPendingFailedFromPanel] = useState(0);
  const [sentCountFromPanel, setSentCountFromPanel] = useState(0);
  const [sentMonthLabel, setSentMonthLabel] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [createRunOpen, setCreateRunOpen] = useState(false);
  const [confirmMode, setConfirmMode] =
    useState<FinanceDispatchConfirmSheetMode>("send");
  const [confirmDocuments, setConfirmDocuments] = useState<
    DispatchDocumentItem[]
  >([]);
  /** Incrementa tras batch ok → Pending/Sent panel limpia selección. */
  const [selectionResetKey, setSelectionResetKey] = useState(0);

  const { data: pendingMeta } = useDispatchDocuments({
    bucket: "pending",
    documentKind,
    page: 1,
    limit: 1,
  });
  const pendingCount =
    pendingMeta?.pagination?.total ?? pendingCountFromPanel;

  const { data: pendingInvoicesMeta } = useDispatchDocuments({
    bucket: "pending",
    documentKind: "invoice",
    page: 1,
    limit: 1,
  });
  const { data: pendingRepsMeta } = useDispatchDocuments({
    bucket: "pending",
    documentKind: "rep",
    page: 1,
    limit: 1,
  });
  const pendingInvoiceCount =
    documentKind === "rep"
      ? 0
      : (pendingInvoicesMeta?.pagination?.total ?? 0);
  const pendingRepCount =
    documentKind === "invoice"
      ? 0
      : (pendingRepsMeta?.pagination?.total ?? 0);

  const { data: sentMeta } = useDispatchDocuments({
    bucket: "sent",
    documentKind,
    page: 1,
    limit: 1,
  });
  const sentCount = sentMeta?.pagination?.total ?? sentCountFromPanel;

  const { data: periodScan } = useBillingDispatchRuns({
    page: 1,
    limit: DISPATCH_PERIOD_NEEDS_ACTION_SCAN_LIMIT,
    excludeEmptyScheduled: true,
  });
  const periodNeedsActionCount = countNeedsActionRuns(periodScan?.data ?? []);

  const handleTabChange = useCallback(
    (tab: DispatchWorkbenchTabId) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (tab === DEFAULT_DISPATCH_TAB) {
            next.delete(DISPATCH_TAB_PARAM);
          } else {
            next.set(DISPATCH_TAB_PARAM, tab);
          }
          next.delete("dispatch_status");
          next.delete("billing_scheme_id");
          next.delete("search");
          next.delete("page");
          next.delete("dateFrom");
          next.delete("dateTo");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const requestSend = useCallback((selected: DispatchDocumentItem[]) => {
    if (selected.length === 0) return;
    setConfirmMode("send");
    setConfirmDocuments(selected);
    setConfirmOpen(true);
  }, []);

  const requestResend = useCallback((selected: DispatchDocumentItem[]) => {
    if (selected.length === 0) return;
    setConfirmMode("resend");
    setConfirmDocuments(selected);
    setConfirmOpen(true);
  }, []);

  const handleBatchComplete = useCallback(() => {
    setSelectionResetKey((key) => key + 1);
  }, []);

  const pendingMetaLabel = copy.bucketMeta.pending(
    pendingInvoiceCount,
    pendingRepCount,
    pendingFailedFromPanel,
  );

  const buckets = useMemo(
    () =>
      mapDispatchWorkbenchBuckets({
        activeTab,
        onTabChange: handleTabChange,
        pendingCount,
        pendingMeta: pendingMetaLabel,
        sentCount,
        sentMeta: sentMonthLabel
          ? copy.bucketMeta.sentMonth(sentMonthLabel)
          : undefined,
        periodNeedsActionCount,
      }),
    [
      activeTab,
      handleTabChange,
      pendingCount,
      pendingMetaLabel,
      sentCount,
      sentMonthLabel,
      periodNeedsActionCount,
    ],
  );

  /** Compat F6: ?tab=history → Correo del periodo. */
  if (tabParam === "history") {
    return <Navigate to="/finance/dispatch?tab=period" replace />;
  }

  return (
    <>
      <WorkbenchPageShell
        title={copy.title}
        description={copy.description}
        secondaryActions={
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link
              to={copy.relatedConfig.href}
              aria-label={copy.frequenciesAria}
            >
              {copy.frequenciesCta}
            </Link>
          </Button>
        }
        buckets={buckets}
        bucketsAriaLabel={copy.bucketsAriaLabel}
        renderContent={() => {
          if (activeTab === "sent") {
            return (
              <FinanceDispatchSentPanel
                requestResend={requestResend}
                onSentTotalChange={setSentCountFromPanel}
                onSentMonthLabelChange={setSentMonthLabel}
                selectionResetKey={selectionResetKey}
              />
            );
          }
          if (activeTab === "period") {
            return (
              <FinanceDispatchPeriodPanel
                embedded
                onArmPeriod={() => setCreateRunOpen(true)}
                canExecute={canExecute}
                returnTo={returnTo}
              />
            );
          }

          return (
            <FinanceDispatchPendingPanel
              requestSend={requestSend}
              onPendingTotalChange={setPendingCountFromPanel}
              onPendingFailedChange={setPendingFailedFromPanel}
              selectionResetKey={selectionResetKey}
            />
          );
        }}
      />

      <FinanceDispatchConfirmSheet
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) {
            setConfirmDocuments([]);
            setConfirmMode("send");
          }
        }}
        documents={confirmDocuments}
        mode={confirmMode}
        onBatchComplete={handleBatchComplete}
      />

      <FinanceDispatchCreateRunDialog
        open={createRunOpen}
        onOpenChange={setCreateRunOpen}
        alreadyOpenSource="workbench"
        returnTo={returnTo}
      />
    </>
  );
}
