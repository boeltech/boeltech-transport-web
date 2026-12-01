import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Download, FileText, Plus, Send } from "lucide-react";
import { useAuth } from "@features/auth";
import { isClientPortalRole } from "@shared/constants/roles";
import { usePermissions } from "@shared/permissions";
import { InvoiceableTripPickerSheet } from "@features/trips";
import { useQueryErrorToast, useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import {
  FINANCE_DISPATCH_PATH,
  FINANCE_INVOICEABLE_PATH,
  isFinanceAnalyticsEnabled,
  useClientInvoicePayments,
  useFinanceInvoicesList,
  useFinanceListingFilters,
} from "@features/finance/application";
import type {
  FinanceInvoiceListFilters,
  FinanceInvoiceListItem,
} from "@features/finance/domain";
import {
  AttentionRowActions,
  FinanceInvoiceListTable,
} from "../components/FinanceInvoiceListTable";
import { PortalInvoiceRowDownloads } from "../components/PortalInvoiceRowDownloads";
import { PortalClientPaymentsTable } from "../components/PortalClientPaymentsTable";
import { StampingReadinessAlert } from "../components/StampingReadinessAlert";
import { FinanceDispatchConfirmSheet } from "../components/FinanceDispatchConfirmSheet";
import { FINANCE_INVOICES_PAGE_SIZE } from "../config/financeInvoiceListConfig";
import {
  bucketToListFilters,
  DEFAULT_INVOICES_BUCKET,
  DEFAULT_INVOICES_CONSULTATION_BUCKET,
  isInvoicesWorkbenchBucket,
  type InvoicesWorkbenchBucketId,
} from "../config/invoicesWorkbenchConfig";
import {
  DEFAULT_PORTAL_INVOICE_PAYMENT_BUCKET,
  isPortalInvoicePaymentBucket,
  type PortalInvoicePaymentBucketId,
} from "../config/portalInvoicesWorkbenchConfig";
import { financeCopy } from "../copy";
import {
  canShowInvoiceFromTripCta,
  InvoiceBulkDownloadSheet,
  invoiceBulkDownloadCopy,
  type DispatchDocumentItem,
} from "@features/invoicing";
import type { TripListItem } from "@features/trips/domain";
import { RouteTabsNav } from "@shared/ui/tabs/RouteTabsNav";
import { resolveFinanceInvoicesTabTripTarget } from "../utils/financeInvoiceFromTripCta";
import { useInvoiceQueueFromState } from "../utils/invoiceQueueFrom";
import {
  mapInvoicesWorkbenchBuckets,
  type InvoicesTaskBucketCounts,
} from "../utils/mapInvoicesWorkbenchBuckets";
import {
  countPortalPaymentBuckets,
  mapPortalPaymentBuckets,
  matchesPortalPaymentBucket,
} from "../utils/portalInvoicePaymentBuckets";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { isApiError } from "@shared/api/interceptors/error-handler";

const DOWNLOAD_PARAM = "download";
const COBRO_PARAM = "cobro";
const PORTAL_VIEW_PARAM = "view";
const PORTAL_PAYMENT_PARAM = "payment";
const PORTAL_LIST_LIMIT = 100;

const copy = financeCopy.invoices;
const portalPageCopy = financeCopy.page.portal;
const workbenchCopy = copy.workbench;
const newInvoiceCta = copy.newInvoiceCta;

function toDispatchDocuments(
  invoices: FinanceInvoiceListItem[],
): DispatchDocumentItem[] {
  return invoices.map((invoice) => ({
    documentKind: "invoice" as const,
    id: invoice.id,
    clientId: null,
    clientName: invoice.receiverName,
    receiverRfc: invoice.receiverRfc,
    folioLabel: `${invoice.serie}-${invoice.folio}`,
    amount: invoice.total,
    currency: "MXN",
    stampedAt: invoice.issuedAt,
    dispatchSentAt: invoice.dispatchSentAt,
    groupKey: `rfc:${invoice.receiverRfc.trim().toUpperCase()}`,
    relatedInvoices: [],
    howItSends: "confirm" as const,
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
  }));
}

export function FinanceInvoicesPage() {
  const navigate = useNavigate();
  const { from: queueFrom } = useInvoiceQueueFromState();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const isClientPortal = isClientPortalRole(user?.role);
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const hasFinanceRead = hasPermission("finance", "read");
  /**
   * F6 / X19: montos staff solo con finance.read (L9).
   * F7 / CP: portal sí ve Total · Por pagar (artboard MisFacturas).
   */
  const showAmounts = isClientPortal || hasFinanceRead;
  /**
   * Task buckets (Requieren atención · Sin enviar) = finance.read.
   * Consulta (despachador): Borradores · Vigentes · En cancelación · Canceladas.
   */
  const showTaskBuckets = isFinanceAnalyticsEnabled({
    isClientPortal,
    hasFinanceRead,
  });
  const showConsultationBuckets = !isClientPortal && !hasFinanceRead;
  const showWorkbenchBuckets = showTaskBuckets || showConsultationBuckets;
  const bucketVariant = showTaskBuckets ? "task" : "consultation";
  const canInvoiceFromTrip =
    !isClientPortal && canShowInvoiceFromTripCta(hasPermission);
  const canBulkDownload =
    !isClientPortal && hasPermission("invoices", "execute");
  const canSend = !isClientPortal && hasPermission("invoices", "execute");
  const canOpenDispatch = canSend;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bulkSheetManualOpen, setBulkSheetManualOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDocuments, setConfirmDocuments] = useState<
    DispatchDocumentItem[]
  >([]);

  const downloadJobId = canBulkDownload
    ? searchParams.get(DOWNLOAD_PARAM)
    : null;
  const bulkSheetOpen = bulkSheetManualOpen || Boolean(downloadJobId);
  const cobroFilter =
    searchParams.get(COBRO_PARAM) === "pue_sin_cobro"
      ? ("pue_sin_cobro" as const)
      : undefined;

  /** F7 — Mis facturas | Pagos */
  const portalView =
    isClientPortal && searchParams.get(PORTAL_VIEW_PARAM) === "pagos"
      ? ("pagos" as const)
      : ("facturas" as const);
  const rawPortalPayment = searchParams.get(PORTAL_PAYMENT_PARAM);
  const portalPaymentBucket: PortalInvoicePaymentBucketId =
    isPortalInvoicePaymentBucket(rawPortalPayment)
      ? rawPortalPayment
      : DEFAULT_PORTAL_INVOICE_PAYMENT_BUCKET;

  const setPortalPaymentBucket = useCallback(
    (bucket: PortalInvoicePaymentBucketId) => {
      const next = new URLSearchParams(searchParams);
      next.set(PORTAL_PAYMENT_PARAM, bucket);
      next.delete(PORTAL_VIEW_PARAM);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleBulkSheetOpenChange = useCallback(
    (open: boolean) => {
      setBulkSheetManualOpen(open);
      if (!open && searchParams.has(DOWNLOAD_PARAM)) {
        const next = new URLSearchParams(searchParams);
        next.delete(DOWNLOAD_PARAM);
        setSearchParams(next, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  const filters = useFinanceListingFilters<"bucket">({
    filters: { bucket: {} },
    chipLabels: {
      bucket: (value) =>
        workbenchCopy.bucketLabels[
          value as Exclude<InvoicesWorkbenchBucketId, "all">
        ] ?? value,
    },
  });

  const rawBucket = isInvoicesWorkbenchBucket(filters.filters.bucket)
    ? filters.filters.bucket
    : null;
  const activeBucket: InvoicesWorkbenchBucketId = (() => {
    if (showConsultationBuckets) {
      if (
        rawBucket === "requires_attention" ||
        rawBucket === "unsent" ||
        rawBucket == null ||
        rawBucket === "all"
      ) {
        return DEFAULT_INVOICES_CONSULTATION_BUCKET;
      }
      return rawBucket;
    }
    return rawBucket ?? DEFAULT_INVOICES_BUCKET;
  })();

  const bucketFilters = bucketToListFilters(activeBucket);
  const listFilters: FinanceInvoiceListFilters = isClientPortal
    ? {
        search: filters.search || undefined,
        page: 1,
        limit: PORTAL_LIST_LIMIT,
        excludeDrafts: true,
      }
    : {
        search: filters.search || undefined,
        page: filters.page,
        limit: FINANCE_INVOICES_PAGE_SIZE,
        ...bucketFilters,
        cobro: cobroFilter ?? bucketFilters.cobro,
      };

  const attentionMode =
    !isClientPortal &&
    showWorkbenchBuckets &&
    activeBucket === "requires_attention" &&
    !cobroFilter;

  /** Portal: list siempre activa (clientId para tab Pagos + exclude_drafts). */
  const { data, isLoading, isError, error, refetch, isFetching } =
    useFinanceInvoicesList(listFilters, {
      enabled: !attentionMode,
    });

  const portalClientId = useMemo(() => {
    const fromList = (data?.data ?? []).find((row) => row.clientId)?.clientId;
    return fromList ?? null;
  }, [data?.data]);

  const portalPaymentsQ = useClientInvoicePayments(
    portalClientId,
    { page: 1, limit: PORTAL_LIST_LIMIT },
    { enabled: isClientPortal && portalView === "pagos" && Boolean(portalClientId) },
  );

  const stampingQ = useFinanceInvoicesList(
    {
      status: "stamping",
      search: filters.search || undefined,
      page: 1,
      limit: FINANCE_INVOICES_PAGE_SIZE,
    },
    { enabled: attentionMode || showWorkbenchBuckets },
  );
  const pueQ = useFinanceInvoicesList(
    {
      cobro: "pue_sin_cobro",
      search: filters.search || undefined,
      page: 1,
      limit: FINANCE_INVOICES_PAGE_SIZE,
    },
    { enabled: attentionMode || showWorkbenchBuckets },
  );
  const draftQ = useFinanceInvoicesList(
    {
      status: "draft",
      search: filters.search || undefined,
      page: 1,
      limit: FINANCE_INVOICES_PAGE_SIZE,
    },
    { enabled: attentionMode || showWorkbenchBuckets },
  );
  const unsentQ = useFinanceInvoicesList(
    {
      status: "stamped",
      emailDispatch: "unsent",
      page: 1,
      limit: FINANCE_INVOICES_PAGE_SIZE,
    },
    { enabled: showWorkbenchBuckets },
  );
  const stampedQ = useFinanceInvoicesList(
    { status: "stamped", page: 1, limit: 1 },
    { enabled: showWorkbenchBuckets },
  );
  const cancelPendingQ = useFinanceInvoicesList(
    { status: "cancellation_pending", page: 1, limit: 1 },
    { enabled: showWorkbenchBuckets },
  );
  const cancelledQ = useFinanceInvoicesList(
    { status: "cancelled", page: 1, limit: 1 },
    { enabled: showWorkbenchBuckets },
  );

  const attentionInvoices = useMemo(() => {
    if (!attentionMode) return [];
    const byId = new Map<string, FinanceInvoiceListItem>();
    for (const item of stampingQ.data?.data ?? []) byId.set(item.id, item);
    for (const item of pueQ.data?.data ?? []) byId.set(item.id, item);
    for (const item of draftQ.data?.data ?? []) {
      if (item.lastStampError) byId.set(item.id, item);
    }
    return Array.from(byId.values());
  }, [
    attentionMode,
    stampingQ.data?.data,
    pueQ.data?.data,
    draftQ.data?.data,
  ]);

  const invoices = useMemo(() => {
    if (isClientPortal) {
      const rows = (data?.data ?? []).filter(
        (item) => item.status !== "draft" && item.status !== "stamping",
      );
      return rows.filter((item) =>
        matchesPortalPaymentBucket(item, portalPaymentBucket),
      );
    }
    if (attentionMode) return attentionInvoices;
    if (activeBucket === "drafts") {
      return (data?.data ?? []).filter((item) => !item.lastStampError);
    }
    return data?.data ?? [];
  }, [
    isClientPortal,
    portalPaymentBucket,
    attentionMode,
    attentionInvoices,
    activeBucket,
    data?.data,
  ]);

  const portalAllInvoices = useMemo(() => {
    if (!isClientPortal) return [];
    return (data?.data ?? []).filter(
      (item) => item.status !== "draft" && item.status !== "stamping",
    );
  }, [isClientPortal, data?.data]);

  const portalBucketCounts = useMemo(
    () => countPortalPaymentBuckets(portalAllInvoices),
    [portalAllInvoices],
  );

  const listLoading = attentionMode
    ? stampingQ.isLoading || pueQ.isLoading || draftQ.isLoading
    : isClientPortal && portalView === "pagos"
      ? portalPaymentsQ.isLoading
      : isLoading;

  useQueryErrorToast({
    isError: attentionMode
      ? stampingQ.isError || pueQ.isError || draftQ.isError
      : isError,
    error: attentionMode
      ? stampingQ.error ?? pueQ.error ?? draftQ.error
      : error,
    title: copy.toasts.loadError,
  });

  const handleRefresh = useCallback(async () => {
    if (attentionMode) {
      await Promise.all([
        stampingQ.refetch(),
        pueQ.refetch(),
        draftQ.refetch(),
      ]);
    } else {
      await refetch();
    }
    toast({ title: copy.toasts.refreshed, variant: "success" });
  }, [attentionMode, stampingQ, pueQ, draftQ, refetch, toast]);

  const handleBucketChange = useCallback(
    (bucket: InvoicesWorkbenchBucketId) => {
      setSelectedIds(new Set());
      filters.setFilter(
        "bucket",
        bucket === DEFAULT_INVOICES_BUCKET ? "" : bucket,
      );
    },
    [filters],
  );

  const handleCobroChange = useCallback(
    (value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === "pue_sin_cobro") {
            next.set(COBRO_PARAM, "pue_sin_cobro");
          } else {
            next.delete(COBRO_PARAM);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const bucketCounts: InvoicesTaskBucketCounts = useMemo(() => {
    const stampFailedDrafts = (draftQ.data?.data ?? []).filter(
      (d) => d.lastStampError,
    ).length;
    const attention =
      (stampingQ.data?.pagination?.total ?? 0) +
      (pueQ.data?.pagination?.total ?? 0) +
      stampFailedDrafts;
    const draftsTotal = Math.max(
      0,
      (draftQ.data?.pagination?.total ?? 0) - stampFailedDrafts,
    );
    return {
      requires_attention: attention,
      drafts: draftsTotal,
      unsent: unsentQ.data?.pagination?.total ?? 0,
      vigentes: stampedQ.data?.pagination?.total ?? 0,
      cancellation_pending: cancelPendingQ.data?.pagination?.total ?? 0,
      cancelled: cancelledQ.data?.pagination?.total ?? 0,
    };
  }, [
    stampingQ.data,
    pueQ.data,
    draftQ.data,
    unsentQ.data,
    stampedQ.data,
    cancelPendingQ.data,
    cancelledQ.data,
  ]);

  /** P1.3 — meta viva solo con señales/sumas honestas del contrato o página completa. */
  const bucketMetaById = useMemo(() => {
    const metaParts = workbenchCopy.bucketMeta;
    const stampFailedDrafts = (draftQ.data?.data ?? []).filter(
      (d) => Boolean(d.lastStampError),
    );
    const stampingTotal = stampingQ.data?.pagination?.total ?? 0;
    const pueTotal = pueQ.data?.pagination?.total ?? 0;
    const attentionParts: string[] = [];
    if (stampFailedDrafts.length > 0) {
      attentionParts.push(metaParts.attentionParts.stampFailed);
    }
    if (stampingTotal > 0) {
      attentionParts.push(metaParts.attentionParts.stamping);
    }
    if (pueTotal > 0) {
      attentionParts.push(metaParts.attentionParts.pue);
    }

    const draftRows = draftQ.data?.data ?? [];
    const draftApiTotal = draftQ.data?.pagination?.total ?? 0;
    const draftsPageComplete =
      draftApiTotal > 0 && draftRows.length === draftApiTotal;
    const cleanDrafts = draftRows.filter((d) => !d.lastStampError);
    const draftsAmount =
      draftsPageComplete && cleanDrafts.length > 0
        ? cleanDrafts.reduce((sum, inv) => sum + inv.total, 0)
        : null;

    const unsentRows = unsentQ.data?.data ?? [];
    const unsentTotal = bucketCounts.unsent;
    const unsentPageComplete =
      unsentTotal > 0 && unsentRows.length === unsentTotal;
    const unsentFailed = unsentRows.filter(
      (inv) => inv.autoDispatch?.lastItemStatus === "failed",
    ).length;
    let unsentMeta: string | undefined;
    if (unsentFailed > 0) {
      // Señal real en la página cargada; el remanente solo si la página es completa.
      unsentMeta = metaParts.unsentFailed(unsentFailed);
      if (unsentPageComplete) {
        const pending = Math.max(0, unsentTotal - unsentFailed);
        if (pending > 0) {
          unsentMeta = `${unsentMeta} · ${metaParts.unsentPending(pending)}`;
        }
      }
    }

    return {
      ...(attentionParts.length > 0
        ? {
            requires_attention: {
              text: attentionParts.join(" · "),
            },
          }
        : {}),
      ...(draftsAmount != null
        ? {
            drafts: {
              text: formatMxCurrency(draftsAmount),
              mono: true,
            },
          }
        : {}),
      ...(unsentMeta
        ? {
            unsent: {
              text: unsentMeta,
            },
          }
        : {}),
    };
  }, [draftQ.data, stampingQ.data, pueQ.data, unsentQ.data, bucketCounts.unsent]);

  const buckets = useMemo(() => {
    if (isClientPortal) {
      if (portalView !== "facturas") return [];
      return mapPortalPaymentBuckets({
        counts: portalBucketCounts,
        activeBucket: portalPaymentBucket,
        onBucketChange: setPortalPaymentBucket,
      });
    }
    if (!showWorkbenchBuckets) return [];
    return mapInvoicesWorkbenchBuckets({
      counts: bucketCounts,
      activeBucket,
      onBucketChange: handleBucketChange,
      variant: bucketVariant,
      metaByBucket: bucketMetaById,
    });
  }, [
    isClientPortal,
    portalView,
    portalBucketCounts,
    portalPaymentBucket,
    setPortalPaymentBucket,
    showWorkbenchBuckets,
    bucketCounts,
    activeBucket,
    handleBucketChange,
    bucketVariant,
    bucketMetaById,
  ]);

  /** Búsqueda / chips — el bucket solo no cuenta como «filtros actuales» (P1.2). */
  const hasListCriteria =
    Boolean(filters.search.trim()) || Boolean(cobroFilter);

  const portalUnlinked =
    isClientPortal &&
    isError &&
    isApiError(error) &&
    (error.code === "INVOICE_SCOPE_LINK_REQUIRED" ||
      error.code === "INVOICE_ACCESS_DENIED");

  const handleView = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, {
        state: { from: queueFrom },
      });
    },
    [navigate, queueFrom],
  );

  const handleTripSelected = useCallback(
    (trip: TripListItem) => {
      navigate(resolveFinanceInvoicesTabTripTarget(trip), {
        state: { from: queueFrom },
      });
    },
    [navigate, queueFrom],
  );

  const handleToggleSelect = useCallback(
    (invoice: FinanceInvoiceListItem, checked: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (checked) next.add(invoice.id);
        else next.delete(invoice.id);
        return next;
      });
    },
    [],
  );

  const selectedInvoices = useMemo(
    () => invoices.filter((inv) => selectedIds.has(inv.id)),
    [invoices, selectedIds],
  );

  const selectionTotal = useMemo(
    () => selectedInvoices.reduce((sum, inv) => sum + inv.total, 0),
    [selectedInvoices],
  );

  const handleSendSelected = useCallback(() => {
    if (selectedInvoices.length === 0) return;
    setConfirmDocuments(toDispatchDocuments(selectedInvoices));
    setConfirmOpen(true);
  }, [selectedInvoices]);

  const renderRowAction = useCallback(
    (invoice: FinanceInvoiceListItem) => {
      if (activeBucket !== "requires_attention" && !cobroFilter) return null;
      return (
        <AttentionRowActions
          invoice={invoice}
          onCorrect={handleView}
          onConsultPac={handleView}
          onSubstitutePpd={handleView}
        />
      );
    },
    [activeBucket, cobroFilter, handleView],
  );

  const cobroChip =
    cobroFilter === "pue_sin_cobro"
      ? [
          {
            id: "cobro",
            label: copy.cobro.chipPueSinCobro,
            onRemove: () => handleCobroChange("all"),
          },
        ]
      : [];

  const pagination = attentionMode
    ? {
        page: 1,
        totalPages: 1,
        total: attentionInvoices.length,
        limit: FINANCE_INVOICES_PAGE_SIZE,
      }
    : isClientPortal
      ? undefined
      : data?.pagination
        ? {
            page: filters.page,
            totalPages: data.pagination.totalPages,
            total: data.pagination.total,
            limit: data.pagination.limit ?? FINANCE_INVOICES_PAGE_SIZE,
          }
        : undefined;

  const portalFacturasHref = "/finance/invoices";
  const portalPagosHref = `/finance/invoices?${PORTAL_VIEW_PARAM}=pagos`;

  return (
    <>
      <WorkbenchPageShell
        title={
          isClientPortal ? portalPageCopy.title : copy.title
        }
        description={
          isClientPortal
            ? portalPageCopy.subtitle
            : showConsultationBuckets
              ? copy.descriptionConsultation
              : copy.description
        }
        beforeAwareness={
          isClientPortal ? (
            <RouteTabsNav
              aria-label="Mis facturas"
              items={[
                {
                  id: "facturas",
                  to: portalFacturasHref,
                  label: portalPageCopy.invoicesTab,
                  end: true,
                },
                {
                  id: "pagos",
                  to: portalPagosHref,
                  label: portalPageCopy.paymentsTab,
                },
              ]}
              isItemActive={(_pathname, item) =>
                item.id === "pagos"
                  ? portalView === "pagos"
                  : portalView === "facturas"
              }
            />
          ) : showTaskBuckets ? (
            <StampingReadinessAlert />
          ) : undefined
        }
        primaryAction={{
          label: newInvoiceCta.label,
          icon: <Plus className="h-4 w-4" />,
          onClick: () => setPickerOpen(true),
          visible: canInvoiceFromTrip,
        }}
        secondaryActions={
          !isClientPortal &&
          (canBulkDownload || canOpenDispatch || canInvoiceFromTrip) ? (
            <div className="flex flex-wrap items-center gap-2">
              {canBulkDownload ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkSheetManualOpen(true)}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {invoiceBulkDownloadCopy.actionButton}
                </Button>
              ) : null}
              {canOpenDispatch ? (
                <Button asChild type="button" variant="ghost" size="sm">
                  <Link to={FINANCE_DISPATCH_PATH}>
                    <Send className="mr-2 h-4 w-4" />
                    {workbenchCopy.goDispatch}
                  </Link>
                </Button>
              ) : null}
              {canInvoiceFromTrip ? (
                <Button asChild type="button" variant="outline" size="sm">
                  <Link to={FINANCE_INVOICEABLE_PATH}>
                    {workbenchCopy.relatedConfig.label}
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
        buckets={buckets}
        bucketsAriaLabel={
          isClientPortal
            ? portalPageCopy.paymentBucketsAriaLabel
            : workbenchCopy.bucketsAriaLabel
        }
        bucketsLoading={
          isClientPortal
            ? portalView === "facturas" && isLoading
            : showWorkbenchBuckets &&
              (stampingQ.isLoading ||
                draftQ.isLoading ||
                unsentQ.isLoading ||
                stampedQ.isLoading)
        }
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder: isClientPortal
              ? copy.searchPlaceholderClient
              : copy.searchPlaceholder,
            ariaLabel: isClientPortal
              ? copy.searchAriaLabelClient
              : copy.searchAriaLabel,
            className: "sm:w-auto sm:min-w-[20rem] sm:max-w-xl sm:flex-1",
          },
          onRefresh: handleRefresh,
          isRefreshing: attentionMode
            ? stampingQ.isFetching || pueQ.isFetching || draftQ.isFetching
            : isFetching,
          activeFilterChips: [
            ...filters.activeChips.filter((chip) => chip.id !== "bucket"),
            ...cobroChip,
          ],
          onClearFilters: () => {
            filters.clearAll();
            handleCobroChange("all");
          },
          hasFilters: hasListCriteria,
          filters:
            !isClientPortal && showAmounts ? (
              <Select
                value={cobroFilter ?? "all"}
                onValueChange={handleCobroChange}
              >
                <SelectTrigger
                  className="h-9 w-[11.5rem]"
                  aria-label={copy.cobro.filterLabel}
                >
                  <SelectValue placeholder={copy.cobro.filterLabel} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{copy.cobro.filterAll}</SelectItem>
                  <SelectItem value="pue_sin_cobro">
                    {copy.cobro.filterPueSinCobro}
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : undefined,
        }}
        renderContent={() => {
          if (isClientPortal && portalUnlinked) {
            return (
              <EmptyState
                icon={<FileText className="h-10 w-10 text-muted-foreground" />}
                title={portalPageCopy.unlinkedTitle}
                description={portalPageCopy.unlinkedBody}
              />
            );
          }

          if (isClientPortal && portalView === "pagos") {
            const payments = portalPaymentsQ.data?.data ?? [];
            if (listLoading) {
              return (
                <PortalClientPaymentsTable payments={[]} isLoading />
              );
            }
            if (!portalClientId || payments.length === 0) {
              return (
                <EmptyState
                  icon={<FileText className="h-10 w-10 text-muted-foreground" />}
                  title={portalPageCopy.paymentsEmptyTitle}
                  description={portalPageCopy.paymentsEmptyBody}
                />
              );
            }
            return (
              <PortalClientPaymentsTable
                payments={payments}
                isLoading={false}
              />
            );
          }

          const batchBar =
            canSend &&
            activeBucket === "unsent" &&
            selectedInvoices.length > 0 ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {copy.batchSend.selected(selectedInvoices.length)}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatMxCurrency(selectionTotal)}
                  </span>
                  <span className="text-muted-foreground">
                    · {copy.batchSend.hint}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    {copy.batchSend.clear}
                  </Button>
                  <Button type="button" size="sm" onClick={handleSendSelected}>
                    {copy.batchSend.send}
                  </Button>
                </div>
              </div>
            ) : null;

          if (listLoading) {
            return (
              <>
                {batchBar}
                <FinanceInvoiceListTable
                  invoices={[]}
                  isLoading
                  onView={handleView}
                  isClientPortal={isClientPortal}
                  showAmounts={showAmounts}
                />
              </>
            );
          }

          if (invoices.length === 0) {
            if (isClientPortal) {
              return (
                <EmptyState
                  icon={
                    <FileText className="h-10 w-10 text-muted-foreground" />
                  }
                  title={portalPageCopy.emptyTitle}
                  description={portalPageCopy.emptyBody}
                  cta={{
                    label: portalPageCopy.emptyTripsCta,
                    onClick: () => navigate("/trips"),
                  }}
                />
              );
            }

            if (hasListCriteria) {
              return (
                <EmptyState
                  icon={
                    <FileText className="h-10 w-10 text-muted-foreground" />
                  }
                  title={copy.empty.title}
                  description={copy.empty.withFilters}
                  cta={
                    canInvoiceFromTrip
                      ? {
                          label: newInvoiceCta.label,
                          icon: <Plus className="h-4 w-4" />,
                          onClick: () => setPickerOpen(true),
                        }
                      : undefined
                  }
                  secondaryCta={{
                    label: copy.empty.clearFilters,
                    onClick: () => {
                      filters.clearAll();
                      handleCobroChange("all");
                    },
                    variant: "outline",
                  }}
                />
              );
            }

            const bucketEmpty =
              activeBucket !== "all"
                ? copy.empty.byBucket[
                    activeBucket as Exclude<InvoicesWorkbenchBucketId, "all">
                  ]
                : null;

            if (bucketEmpty) {
              return (
                <EmptyState
                  icon={
                    <FileText className="h-10 w-10 text-muted-foreground" />
                  }
                  title={bucketEmpty.title}
                  description={bucketEmpty.description}
                  cta={
                    canInvoiceFromTrip
                      ? {
                          label: workbenchCopy.goInvoiceableEmpty,
                          onClick: () => navigate(FINANCE_INVOICEABLE_PATH),
                        }
                      : undefined
                  }
                />
              );
            }

            return (
              <EmptyState
                icon={<FileText className="h-10 w-10 text-muted-foreground" />}
                title={copy.empty.title}
                description={newInvoiceCta.emptyDescription}
                cta={
                  canInvoiceFromTrip
                    ? {
                        label: newInvoiceCta.label,
                        icon: <Plus className="h-4 w-4" />,
                        onClick: () => setPickerOpen(true),
                      }
                    : undefined
                }
              />
            );
          }

          return (
            <>
              {batchBar}
              <FinanceInvoiceListTable
                invoices={invoices}
                isLoading={false}
                onView={handleView}
                isClientPortal={isClientPortal}
                showAmounts={showAmounts}
                selectionEnabled={canSend && activeBucket === "unsent"}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                renderRowAction={
                  isClientPortal
                    ? (invoice) => (
                        <PortalInvoiceRowDownloads
                          invoiceId={invoice.id}
                          serieFolio={`${invoice.serie}-${invoice.folio}`}
                        />
                      )
                    : showTaskBuckets
                      ? renderRowAction
                      : undefined
                }
              />
              {isClientPortal ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  {portalPageCopy.footerNote}
                </p>
              ) : null}
            </>
          );
        }}
        pagination={pagination}
        onPageChange={attentionMode ? undefined : filters.setPage}
        relatedConfig={
          canInvoiceFromTrip
            ? {
                label: workbenchCopy.relatedConfig.label,
                href: FINANCE_INVOICEABLE_PATH,
                description: workbenchCopy.relatedConfig.description,
              }
            : undefined
        }
      />
      {canInvoiceFromTrip ? (
        <InvoiceableTripPickerSheet
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onSelect={handleTripSelected}
        />
      ) : null}
      {canBulkDownload ? (
        <InvoiceBulkDownloadSheet
          open={bulkSheetOpen}
          onOpenChange={handleBulkSheetOpenChange}
          initialJobId={downloadJobId}
        />
      ) : null}
      {canSend ? (
        <FinanceDispatchConfirmSheet
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          documents={confirmDocuments}
          onBatchComplete={() => {
            setSelectedIds(new Set());
            void handleRefresh();
          }}
        />
      ) : null}
    </>
  );
}
