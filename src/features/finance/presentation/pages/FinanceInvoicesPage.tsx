import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Download, FileText, Send } from "lucide-react";
import { useAuth } from "@features/auth";
import { isClientPortalRole } from "@shared/constants/roles";
import { usePermissions, useRole } from "@shared/permissions";
import { ROLES } from "@shared/constants/roles";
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
import { FinanceInvoicesListFilters } from "../components/FinanceInvoicesListFilters";
import {
  buildRegisterCollectionPath,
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
  FinanceInvoicePaymentMethodFilter,
} from "@features/finance/domain";
import {
  canOfferRetryStamp,
  parseStampUnconfirmed,
  resolveConsultPacFeedback,
  type ConsultPacResult,
  type InvoiceBillingScope,
} from "@features/invoicing/domain";
import {
  canShowInvoiceFromTripCta,
  describeConsultPacFeedback,
  describeStampUnconfirmed,
  invoiceBulkDownloadCopy,
  InvoiceBulkDownloadSheet,
  invoicingCopy,
  type DispatchDocumentItem,
} from "@features/invoicing";
import { useConsultPac, useStampInvoice } from "@features/invoicing/application";
import { invoicingApi } from "@features/invoicing/infrastructure";
import { useInvoiceableWorkbenchSummary } from "@features/trips/application";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AttentionRowActions,
  FinanceInvoiceListTable,
} from "../components/FinanceInvoiceListTable";
import { PortalInvoiceRowDownloads } from "../components/PortalInvoiceRowDownloads";
import { PortalClientPaymentsTable } from "../components/PortalClientPaymentsTable";
import { PortalInvoiceSummaryCards } from "../components/PortalInvoiceSummaryCards";
import { StampingReadinessAlert } from "../components/StampingReadinessAlert";
import { FinanceDispatchConfirmSheet } from "../components/FinanceDispatchConfirmSheet";
import { FINANCE_INVOICES_PAGE_SIZE } from "../config/financeInvoiceListConfig";
import {
  bucketToListFilters,
  DEFAULT_INVOICES_BUCKET,
  DEFAULT_INVOICES_CONSULTATION_BUCKET,
  resolveInvoicesWorkbenchBucket,
  type InvoicesWorkbenchBucketId,
} from "../config/invoicesWorkbenchConfig";
import {
  DEFAULT_PORTAL_INVOICE_PAYMENT_BUCKET,
  isPortalInvoicePaymentBucket,
  PORTAL_BUCKET_PAYMENT_STATUS_FILTER,
  type PortalInvoicePaymentBucketId,
} from "../config/portalInvoicesWorkbenchConfig";
import { financeCopy } from "../copy";
import { RouteTabsNav } from "@shared/ui/tabs/RouteTabsNav";
import { useInvoiceQueueFromState } from "../utils/invoiceQueueFrom";
import {
  mapInvoicesWorkbenchBuckets,
  type InvoicesTaskBucketCounts,
} from "../utils/mapInvoicesWorkbenchBuckets";
import {
  countPortalPaymentBuckets,
  mapPortalPaymentBuckets,
  matchesPortalPaymentBucket,
  portalBucketCountsFromServer,
} from "../utils/portalInvoicePaymentBuckets";
import {
  currentMonthKey,
  formatMonthLabel,
  formatMonthLongLabel,
  resolvePortalPeriodBounds,
  resolveStaffMonthBounds,
  type PortalPeriodId,
  type StaffMonthFilterId,
} from "../utils/invoiceListPeriod";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { SEND_ONCE, describeSendOnceError } from "@shared/api/sendOnce";

const DOWNLOAD_PARAM = "download";
const COBRO_PARAM = "cobro";
const TIPO_PARAM = "tipo";
const METHOD_PARAM = "metodo";
const MONTH_PARAM = "mes";
const PAGE_PARAM = "page";
const BUCKET_PARAM = "bucket";
const PORTAL_VIEW_PARAM = "view";
const PORTAL_PAYMENT_PARAM = "payment";
const PORTAL_PERIOD_PARAM = "periodo";

/** Tope de `limit` del listado (`invoicing.validation`: max 100). */
const ATTENTION_META_MAX_ROWS = 100;

const copy = financeCopy.invoices;
const portalPageCopy = financeCopy.page.portal;
const workbenchCopy = copy.workbench;

type CobroUiFilter = "all" | "pue" | "ppd" | "pue_sin_cobro";
type TipoUiFilter =
  | "all"
  | "primary_transport"
  | "accessory"
  | "false_trip"
  | "split_share";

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
              lastDispatch: null,
  }));
}

function parseTipo(raw: string | null): TipoUiFilter {
  if (
    raw === "primary_transport" ||
    raw === "accessory" ||
    raw === "false_trip" ||
    raw === "split_share"
  ) {
    return raw;
  }
  return "all";
}

function parseCobroUi(
  cobroParam: string | null,
  methodParam: string | null,
): CobroUiFilter {
  if (cobroParam === "pue_sin_cobro") return "pue_sin_cobro";
  if (methodParam === "PUE") return "pue";
  if (methodParam === "PPD") return "ppd";
  return "all";
}

function parsePortalPeriod(raw: string | null): PortalPeriodId {
  if (raw === "12m" || raw === "all") return raw;
  return "6m";
}

function parseStaffMonth(
  raw: string | null,
  defaultMonth: StaffMonthFilterId,
): StaffMonthFilterId {
  if (raw === "all") return "all";
  if (raw === "current") return "current";
  if (raw && /^\d{4}-\d{2}$/.test(raw)) return raw;
  return defaultMonth;
}

export function FinanceInvoicesPage() {
  const navigate = useNavigate();
  const { from: queueFrom } = useInvoiceQueueFromState();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const role = useRole();
  const isClientPortal = isClientPortalRole(user?.role);
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const hasFinanceRead = hasPermission("finance", "read");
  const canAdminManagerFiscal =
    role === ROLES.ADMIN || role === ROLES.MANAGER;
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
  const canExecuteInvoice = hasPermission("invoices", "execute");
  const canRegisterPayment = hasPermission("finance", "create");
  const [bulkSheetManualOpen, setBulkSheetManualOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDocuments, setConfirmDocuments] = useState<
    DispatchDocumentItem[]
  >([]);
  const [rowActionBusyId, setRowActionBusyId] = useState<string | null>(null);

  const downloadJobId = canBulkDownload
    ? searchParams.get(DOWNLOAD_PARAM)
    : null;
  const bulkSheetOpen = bulkSheetManualOpen || Boolean(downloadJobId);

  const tipoFilter = parseTipo(searchParams.get(TIPO_PARAM));
  const cobroUi = parseCobroUi(
    searchParams.get(COBRO_PARAM),
    searchParams.get(METHOD_PARAM),
  );
  const portalPeriod = parsePortalPeriod(
    searchParams.get(PORTAL_PERIOD_PARAM),
  );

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
      // A2: la paginación es del bucket → volver a la página 1.
      next.delete("page");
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

  const rawBucket = resolveInvoicesWorkbenchBucket(filters.filters.bucket);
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

  /**
   * W23 (P1-N2 residual · E18) — Facturas sin bucket y Vigentes abren con el
   * mes en curso, igual que el pipe (artboard: «Vigentes 48 · nov» / pie
   * «48 facturas · noviembre»). Canceladas es «historial»: sin mes por defecto.
   */
  const defaultStaffMonth: StaffMonthFilterId =
    activeBucket === "vigentes" || activeBucket === "all" ? "current" : "all";
  const staffMonth = parseStaffMonth(
    searchParams.get(MONTH_PARAM),
    defaultStaffMonth,
  );

  const bucketFilters = bucketToListFilters(activeBucket);
  const attentionMode =
    !isClientPortal &&
    showWorkbenchBuckets &&
    activeBucket === "requires_attention" &&
    cobroUi === "all";

  const staffPeriodBounds = resolveStaffMonthBounds(staffMonth);
  const portalPeriodBounds = resolvePortalPeriodBounds(portalPeriod);

  const paymentMethodFilter: FinanceInvoicePaymentMethodFilter | undefined =
    cobroUi === "pue" ? "PUE" : cobroUi === "ppd" ? "PPD" : undefined;

  const listFilters: FinanceInvoiceListFilters = isClientPortal
    ? {
        search: filters.search || undefined,
        page: filters.page,
        limit: FINANCE_INVOICES_PAGE_SIZE,
        excludeDrafts: true,
        portalPaymentStatus:
          PORTAL_BUCKET_PAYMENT_STATUS_FILTER[portalPaymentBucket],
        ...portalPeriodBounds,
      }
    : {
        search: filters.search || undefined,
        page: filters.page,
        limit: FINANCE_INVOICES_PAGE_SIZE,
        ...bucketFilters,
        ...(attentionMode ? { attention: true as const } : {}),
        ...(cobroUi === "pue_sin_cobro"
          ? { cobro: "pue_sin_cobro" as const }
          : {}),
        ...(paymentMethodFilter
          ? { paymentMethod: paymentMethodFilter }
          : {}),
        ...(tipoFilter !== "all"
          ? { billingScope: tipoFilter as InvoiceBillingScope }
          : {}),
        ...staffPeriodBounds,
      };

  const { data, isLoading, isError, error, refetch, isFetching } =
    useFinanceInvoicesList(listFilters);

  const countsFilters: FinanceInvoiceListFilters = {
    page: 1,
    limit: 1,
    includeBucketCounts: true,
  };
  const countsQ = useFinanceInvoicesList(countsFilters, {
    enabled: showWorkbenchBuckets,
  });

  /**
   * W17 / W23 — el conteo de Vigentes usa el mismo mes que la lista cuando la
   * lista es Vigentes o Facturas sin bucket (el API acota `bucket_counts` con
   * `date_from` / `date_to`); desde las colas de tarea, el mes en curso.
   * Las colas de tarea siguen sin mes.
   */
  const monthScopedBucketMonth: StaffMonthFilterId =
    activeBucket === "vigentes" || activeBucket === "all"
      ? staffMonth
      : "current";
  const monthScopedBucketKey =
    monthScopedBucketMonth === "all"
      ? null
      : monthScopedBucketMonth === "current"
        ? currentMonthKey()
        : monthScopedBucketMonth;
  const monthCountsQ = useFinanceInvoicesList(
    {
      page: 1,
      limit: 1,
      includeBucketCounts: true,
      ...resolveStaffMonthBounds(monthScopedBucketMonth),
    },
    { enabled: showWorkbenchBuckets && monthScopedBucketKey != null },
  );

  /**
   * W23 — Canceladas cuenta «historial» (sin mes). Solo si el usuario elige un
   * Mes dentro de Canceladas, el conteo se acota a ese mes (= lista).
   */
  const cancelledCountMonth: StaffMonthFilterId =
    activeBucket === "cancelled" ? staffMonth : "all";
  const cancelledMonthKey =
    cancelledCountMonth === "all"
      ? null
      : cancelledCountMonth === "current"
        ? currentMonthKey()
        : cancelledCountMonth;
  const cancelledMonthCountsQ = useFinanceInvoicesList(
    {
      page: 1,
      limit: 1,
      includeBucketCounts: true,
      ...resolveStaffMonthBounds(cancelledCountMonth),
    },
    { enabled: showWorkbenchBuckets && cancelledMonthKey != null },
  );

  const unsentMetaQ = useFinanceInvoicesList(
    {
      status: "stamped",
      emailDispatch: "unsent",
      page: 1,
      limit: FINANCE_INVOICES_PAGE_SIZE,
    },
    { enabled: showWorkbenchBuckets },
  );

  /**
   * E3 — meta de «Requieren atención» estable (mismo texto seleccionado o no):
   * los motivos salen de las filas reales del bucket, no de la vista abierta.
   */
  /**
   * W21 — los motivos salen de todo el bucket, no de la primera página: se
   * piden tantas filas como cuenta el bucket (tope del API: 100). El API no
   * da conteo por motivo; más de 100 filas en atención queda como límite
   * conocido (HB-T reportado).
   */
  const attentionTotal =
    countsQ.data?.meta?.bucketCounts?.requiresAttention ?? 0;
  const attentionMetaQ = useFinanceInvoicesList(
    {
      attention: true,
      page: 1,
      limit: Math.min(
        ATTENTION_META_MAX_ROWS,
        Math.max(FINANCE_INVOICES_PAGE_SIZE, attentionTotal),
      ),
    },
    {
      enabled: showWorkbenchBuckets && attentionTotal > 0,
    },
  );

  const invoiceableSummaryQ = useInvoiceableWorkbenchSummary(undefined, {
    enabled: canInvoiceFromTrip,
  });

  /** R3 — preferir clientId del perfil; fallback lista (API profile aún sin campo). */
  const portalClientId = useMemo(() => {
    const fromUser =
      user?.clientId && String(user.clientId).trim()
        ? String(user.clientId)
        : null;
    if (fromUser) return fromUser;
    const fromList = (data?.data ?? []).find((row) => row.clientId)?.clientId;
    return fromList ?? null;
  }, [user?.clientId, data?.data]);

  const portalPaymentsQ = useClientInvoicePayments(
    portalClientId,
    { page: filters.page, limit: FINANCE_INVOICES_PAGE_SIZE },
    {
      enabled:
        isClientPortal && portalView === "pagos" && Boolean(portalClientId),
    },
  );

  const queryClient = useQueryClient();

  const [consultResultsById, setConsultResultsById] = useState<
    Record<string, ConsultPacResult>
  >({});

  const { mutate: consultPacMutate } = useConsultPac({
    onSuccess: (result, invoiceId) => {
      setConsultResultsById((prev) => ({ ...prev, [invoiceId]: result }));
      const message = describeConsultPacFeedback(
        resolveConsultPacFeedback(result),
      );
      toast(
        message
          ? {
              variant: message.variant,
              title: message.title,
              description: message.description,
            }
          : { title: copy.attention.toasts.consultPacOk, variant: "success" },
      );
      void countsQ.refetch();
      void refetch();
      setRowActionBusyId(null);
    },
    onError: (err) => {
      toast({
        title: copy.attention.toasts.consultPacError,
        description: getErrorMessage(err),
        variant: "destructive",
      });
      setRowActionBusyId(null);
    },
  });

  const { mutate: retryStampMutate } = useStampInvoice({
    onSuccess: (_invoice, invoiceId) => {
      setConsultResultsById((prev) => {
        const { [invoiceId]: _removed, ...rest } = prev;
        return rest;
      });
      toast({
        title: copy.attention.toasts.retryStampOk,
        variant: "success",
      });
      void countsQ.refetch();
      void refetch();
      setRowActionBusyId(null);
    },
    onError: (err) => {
      const unconfirmed = parseStampUnconfirmed(err);
      if (unconfirmed) {
        const message = describeStampUnconfirmed(unconfirmed);
        toast({
          variant: message.variant,
          title: message.title,
          description: message.description,
        });
      } else {
        toast({
          ...describeSendOnceError(err, copy.attention.toasts.retryStampError),
          variant: "destructive",
        });
      }
      setRowActionBusyId(null);
    },
  });

  const resumeCancelMutation = useMutation({
    mutationFn: (id: string) =>
      invoicingApi.resumeSubstitutionCancel(id, {
        cancellationReason:
          invoicingCopy.detail.substitute.resumeCancelDefaultReason,
      }),
    ...SEND_ONCE,
    onSuccess: async () => {
      toast({
        title: copy.attention.toasts.resumeCancelOk,
        variant: "success",
      });
      await queryClient.invalidateQueries({ queryKey: ["finance"] });
      void countsQ.refetch();
      void refetch();
      setRowActionBusyId(null);
    },
    onError: (err: Error) => {
      toast({
        ...describeSendOnceError(err, copy.attention.toasts.resumeCancelError),
        variant: "destructive",
      });
      setRowActionBusyId(null);
    },
  });

  /**
   * A2 — con `meta.portal_bucket_counts` el API ya filtró y paginó el bucket
   * (`portal_payment_status`): la web no vuelve a filtrar ni cuenta la página.
   * Sin ese meta (API anterior) se conserva el cálculo local.
   */
  const serverPortalBucketCounts = isClientPortal
    ? data?.meta?.portalBucketCounts
    : undefined;

  const invoices = useMemo(() => {
    if (isClientPortal) {
      const rows = (data?.data ?? []).filter(
        (item) => item.status !== "draft" && item.status !== "stamping",
      );
      if (serverPortalBucketCounts) return rows;
      return rows.filter((item) =>
        matchesPortalPaymentBucket(item, portalPaymentBucket),
      );
    }
    if (activeBucket === "drafts") {
      return (data?.data ?? []).filter((item) => !item.lastStampError);
    }
    return data?.data ?? [];
  }, [
    isClientPortal,
    serverPortalBucketCounts,
    portalPaymentBucket,
    activeBucket,
    data?.data,
  ]);

  const portalAllInvoices = useMemo(() => {
    if (!isClientPortal || serverPortalBucketCounts) return [];
    return (data?.data ?? []).filter(
      (item) => item.status !== "draft" && item.status !== "stamping",
    );
  }, [isClientPortal, serverPortalBucketCounts, data?.data]);

  const portalBucketCounts = useMemo(
    () =>
      serverPortalBucketCounts
        ? portalBucketCountsFromServer(serverPortalBucketCounts)
        : countPortalPaymentBuckets(portalAllInvoices),
    [serverPortalBucketCounts, portalAllInvoices],
  );

  const listLoading =
    isClientPortal && portalView === "pagos"
      ? portalPaymentsQ.isLoading
      : isLoading;

  useQueryErrorToast({
    isError,
    error,
    title: copy.toasts.loadError,
  });

  const handleRefresh = useCallback(async () => {
    await Promise.all([
      refetch(),
      showWorkbenchBuckets ? countsQ.refetch() : Promise.resolve(),
      showWorkbenchBuckets && monthScopedBucketKey != null
        ? monthCountsQ.refetch()
        : Promise.resolve(),
      showWorkbenchBuckets && cancelledMonthKey != null
        ? cancelledMonthCountsQ.refetch()
        : Promise.resolve(),
      showWorkbenchBuckets ? unsentMetaQ.refetch() : Promise.resolve(),
    ]);
    toast({ title: copy.toasts.refreshed, variant: "success" });
  }, [
    refetch,
    countsQ,
    monthCountsQ,
    monthScopedBucketKey,
    cancelledMonthCountsQ,
    cancelledMonthKey,
    unsentMetaQ,
    showWorkbenchBuckets,
    toast,
  ]);

  /**
   * Un solo `setSearchParams` por gesto (RR7 no encadena updaters).
   * Siempre resetea `page=1` dentro del mismo updater.
   */
  const commitSearch = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          next.set(PAGE_PARAM, "1");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleBucketChange = useCallback(
    (bucket: InvoicesWorkbenchBucketId) => {
      setSelectedIds(new Set());
      commitSearch((next) => {
        if (bucket === DEFAULT_INVOICES_BUCKET) next.delete(BUCKET_PARAM);
        else next.set(BUCKET_PARAM, bucket);
        // Mes: reset a default del bucket (vigentes/canceladas = curso).
        next.delete(MONTH_PARAM);
      });
    },
    [commitSearch],
  );

  const handleCobroChange = useCallback(
    (value: CobroUiFilter) => {
      commitSearch((next) => {
        next.delete(COBRO_PARAM);
        next.delete(METHOD_PARAM);
        if (value === "pue_sin_cobro") next.set(COBRO_PARAM, "pue_sin_cobro");
        if (value === "pue") next.set(METHOD_PARAM, "PUE");
        if (value === "ppd") next.set(METHOD_PARAM, "PPD");
      });
    },
    [commitSearch],
  );

  const handleTipoChange = useCallback(
    (value: TipoUiFilter) => {
      commitSearch((next) => {
        if (value === "all") next.delete(TIPO_PARAM);
        else next.set(TIPO_PARAM, value);
      });
    },
    [commitSearch],
  );

  const handleMonthChange = useCallback(
    (value: string) => {
      commitSearch((next) => {
        if (value === defaultStaffMonth) next.delete(MONTH_PARAM);
        else next.set(MONTH_PARAM, value);
      });
    },
    [commitSearch, defaultStaffMonth],
  );

  const handlePortalPeriodChange = useCallback(
    (value: PortalPeriodId) => {
      commitSearch((next) => {
        if (value === "6m") next.delete(PORTAL_PERIOD_PARAM);
        else next.set(PORTAL_PERIOD_PARAM, value);
      });
    },
    [commitSearch],
  );

  const handleClearListFilters = useCallback(() => {
    // clearAll ya limpia search/bucket/tipo/cobro/metodo/mes/periodo/page
    // en un solo setSearchParams (respeta FINANCE_PRESERVED_URL_PARAMS).
    filters.clearAll();
  }, [filters]);

  const bucketCounts: InvoicesTaskBucketCounts = useMemo(() => {
    const counts = countsQ.data?.meta?.bucketCounts;
    // W17: Vigentes con el mes de la lista (si hay mes).
    const monthCounts =
      monthScopedBucketKey != null
        ? monthCountsQ.data?.meta?.bucketCounts
        : undefined;
    // W23: Canceladas = historial; con mes solo si se eligió dentro del bucket.
    const cancelledMonthCounts =
      cancelledMonthKey != null
        ? cancelledMonthCountsQ.data?.meta?.bucketCounts
        : undefined;
    if (counts) {
      return {
        requires_attention: counts.requiresAttention,
        drafts: counts.drafts,
        unsent: counts.unsent,
        vigentes: monthCounts?.vigentes ?? counts.vigentes,
        cancellation_pending: counts.cancellationPending,
        cancelled: cancelledMonthCounts?.cancelled ?? counts.cancelled,
      };
    }
    return {
      requires_attention: 0,
      drafts: 0,
      unsent: 0,
      vigentes: 0,
      cancellation_pending: 0,
      cancelled: 0,
    };
  }, [
    countsQ.data?.meta?.bucketCounts,
    monthCountsQ.data?.meta?.bucketCounts,
    monthScopedBucketKey,
    cancelledMonthCountsQ.data?.meta?.bucketCounts,
    cancelledMonthKey,
  ]);

  const monthScopedLabel =
    monthScopedBucketKey != null ? formatMonthLabel(monthScopedBucketKey) : null;
  const cancelledMonthLabel =
    cancelledMonthKey != null ? formatMonthLabel(cancelledMonthKey) : null;
  /** W23 — mes de la lista abierta (null = sin mes), para el pie y el vacío. */
  const listMonthKey =
    staffMonth === "all"
      ? null
      : staffMonth === "current"
        ? currentMonthKey()
        : staffMonth;

  const bucketMetaById = useMemo(() => {
    const metaParts = workbenchCopy.bucketMeta;
    const attentionRows = attentionMetaQ.data?.data ?? [];
    const reasons = new Set(
      attentionRows
        .map((row) => row.attentionReason)
        .filter(Boolean) as string[],
    );
    // Sin filas cargadas no inventamos partes: queda el subtítulo del copy.
    const attentionParts: string[] = [];
    if (reasons.has("stamp_failed")) {
      attentionParts.push(metaParts.attentionParts.stampFailed);
    }
    if (reasons.has("stamp_no_response")) {
      attentionParts.push(metaParts.attentionParts.stamping);
    }
    if (reasons.has("substitution_cancel_pending")) {
      attentionParts.push(metaParts.attentionParts.substitutionCancel);
    }
    if (reasons.has("pue_sin_cobro")) {
      attentionParts.push(metaParts.attentionParts.pue);
    }
    if (reasons.has("fiscal_attention")) {
      attentionParts.push(metaParts.attentionParts.fiscalAttention);
    }

    const unsentRows = unsentMetaQ.data?.data ?? [];
    const unsentTotal = bucketCounts.unsent;
    const unsentPageComplete =
      unsentTotal > 0 && unsentRows.length === unsentTotal;
    const unsentFailed = unsentRows.filter(
      (inv) => inv.autoDispatch?.lastItemStatus === "failed",
    ).length;
    let unsentMeta: string | undefined;
    if (unsentFailed > 0) {
      unsentMeta = metaParts.unsentFailed(unsentFailed);
      if (unsentPageComplete) {
        const pending = Math.max(0, unsentTotal - unsentFailed);
        if (pending > 0) {
          unsentMeta = `${unsentMeta} · ${metaParts.unsentPending(pending)}`;
        }
      }
    }

    const monthMeta =
      monthScopedLabel != null && monthCountsQ.data?.meta?.bucketCounts
        ? { text: metaParts.inMonth(monthScopedLabel), showWhenZero: true }
        : undefined;
    // W23: sin mes, Canceladas cae a su descripción «historial».
    const cancelledMeta =
      cancelledMonthLabel != null &&
      cancelledMonthCountsQ.data?.meta?.bucketCounts
        ? { text: metaParts.inMonth(cancelledMonthLabel), showWhenZero: true }
        : undefined;

    return {
      ...(monthMeta ? { vigentes: monthMeta } : {}),
      ...(cancelledMeta ? { cancelled: cancelledMeta } : {}),
      ...(attentionParts.length > 0
        ? {
            requires_attention: {
              text: attentionParts.join(" · "),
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
  }, [
    attentionMetaQ.data,
    unsentMetaQ.data,
    bucketCounts.unsent,
    monthScopedLabel,
    monthCountsQ.data?.meta?.bucketCounts,
    cancelledMonthLabel,
    cancelledMonthCountsQ.data?.meta?.bucketCounts,
  ]);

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

  const hasListCriteria =
    Boolean(filters.search.trim()) ||
    cobroUi !== "all" ||
    tipoFilter !== "all" ||
    (!isClientPortal && staffMonth !== defaultStaffMonth) ||
    (isClientPortal && portalPeriod !== "6m");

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

  const handleCorrect = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, {
        state: { from: queueFrom, openStampError: true },
      });
    },
    [navigate, queueFrom],
  );

  const handleConsultPac = useCallback(
    (id: string) => {
      if (!canExecuteInvoice) {
        handleView(id);
        return;
      }
      setRowActionBusyId(id);
      consultPacMutate(id);
    },
    [canExecuteInvoice, consultPacMutate, handleView],
  );

  const handleRetryStamp = useCallback(
    (id: string) => {
      if (!canExecuteInvoice) return;
      setRowActionBusyId(id);
      retryStampMutate(id);
    },
    [canExecuteInvoice, retryStampMutate],
  );

  const handleResumeCancel = useCallback(
    (id: string) => {
      if (!canAdminManagerFiscal) return;
      setRowActionBusyId(id);
      resumeCancelMutation.mutate(id);
    },
    [canAdminManagerFiscal, resumeCancelMutation],
  );

  const handleSubstitutePpd = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, {
        state: {
          from: queueFrom,
          openSubstitutePueToPpd: true,
        },
      });
    },
    [navigate, queueFrom],
  );

  const handleSubstitute = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, {
        state: {
          from: queueFrom,
          openSubstitute: true,
        },
      });
    },
    [navigate, queueFrom],
  );

  /** Q-5 — atención fiscal con cobros: abrir detalle en Cobros. */
  const handleViewPayments = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, {
        state: {
          from: queueFrom,
          openCobrosTab: true,
        },
      });
    },
    [navigate, queueFrom],
  );

  const handleRegisterPayment = useCallback(
    (invoice: FinanceInvoiceListItem) => {
      navigate(
        buildRegisterCollectionPath({
          channel: "with_invoice",
          invoiceId: invoice.id,
          receiverRfc: invoice.receiverRfc,
          from: queueFrom,
        }),
      );
    },
    [navigate, queueFrom],
  );

  const handleViewInvoice = useCallback(
    (id: string) => {
      navigate(`/invoices/${id}`, { state: { from: queueFrom } });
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
      if (activeBucket !== "requires_attention" && cobroUi !== "pue_sin_cobro") {
        return null;
      }
      return (
        <AttentionRowActions
          invoice={invoice}
          onCorrect={handleCorrect}
          onConsultPac={handleConsultPac}
          onResumeCancel={handleResumeCancel}
          onSubstitutePpd={handleSubstitutePpd}
          onSubstitute={handleSubstitute}
          onViewPayments={handleViewPayments}
          onRegisterPayment={handleRegisterPayment}
          onViewInvoice={handleViewInvoice}
          canRegisterPayment={canRegisterPayment}
          canSubstitute={canAdminManagerFiscal}
          canResumeCancel={canAdminManagerFiscal}
          busy={rowActionBusyId === invoice.id}
          offerRetryStamp={canOfferRetryStamp({
            result: consultResultsById[invoice.id],
            invoice,
            canExecute: canExecuteInvoice,
          })}
          onRetryStamp={handleRetryStamp}
        />
      );
    },
    [
      activeBucket,
      cobroUi,
      handleCorrect,
      handleConsultPac,
      handleRetryStamp,
      consultResultsById,
      canExecuteInvoice,
      handleResumeCancel,
      handleSubstitutePpd,
      handleSubstitute,
      handleViewPayments,
      handleRegisterPayment,
      handleViewInvoice,
      canRegisterPayment,
      canAdminManagerFiscal,
      rowActionBusyId,
    ],
  );

  const activeFilterChips = useMemo(() => {
    const chips = filters.activeChips.filter((chip) => chip.id !== "bucket");
    if (cobroUi === "pue_sin_cobro") {
      chips.push({
        id: "cobro",
        label: copy.cobro.chipPueSinCobro,
        onRemove: () => handleCobroChange("all"),
      });
    } else if (cobroUi === "pue") {
      chips.push({
        id: "cobro",
        label: copy.cobro.chipPue,
        onRemove: () => handleCobroChange("all"),
      });
    } else if (cobroUi === "ppd") {
      chips.push({
        id: "cobro",
        label: copy.cobro.chipPpd,
        onRemove: () => handleCobroChange("all"),
      });
    }
    if (tipoFilter !== "all") {
      const tipoLabel =
        tipoFilter === "primary_transport"
          ? copy.tipo.filterPrimary
          : tipoFilter === "accessory"
            ? copy.tipo.filterAccessory
            : tipoFilter === "false_trip"
              ? copy.tipo.filterFalseTrip
              : copy.tipo.filterSplitShare;
      chips.push({
        id: "tipo",
        label: copy.tipo.chip(tipoLabel),
        onRemove: () => handleTipoChange("all"),
      });
    }
    // P2-31: chip del mes junto a Filtros también con el mes en curso.
    if (!isClientPortal) {
      const monthLabel =
        staffMonth === "all"
          ? copy.month.filterAll
          : formatMonthLabel(
              staffMonth === "current" ? currentMonthKey() : staffMonth,
            );
      chips.push({
        id: "mes",
        label: copy.month.chip(monthLabel),
        onRemove: () =>
          handleMonthChange(
            staffMonth === defaultStaffMonth ? "all" : defaultStaffMonth,
          ),
      });
    }
    if (isClientPortal && portalPeriod !== "6m") {
      const periodLabel =
        portalPeriod === "12m"
          ? portalPageCopy.period.months12
          : portalPageCopy.period.all;
      chips.push({
        id: "periodo",
        label: portalPageCopy.period.chip(periodLabel),
        onRemove: () => handlePortalPeriodChange("6m"),
      });
    }
    return chips;
  }, [
    filters.activeChips,
    cobroUi,
    tipoFilter,
    isClientPortal,
    staffMonth,
    defaultStaffMonth,
    portalPeriod,
    handleCobroChange,
    handleTipoChange,
    handleMonthChange,
    handlePortalPeriodChange,
  ]);

  const pagination =
    isClientPortal && portalView === "pagos"
      ? portalPaymentsQ.data?.pagination
        ? {
            page: filters.page,
            totalPages: portalPaymentsQ.data.pagination.totalPages,
            total: portalPaymentsQ.data.pagination.total,
            limit:
              portalPaymentsQ.data.pagination.limit ??
              FINANCE_INVOICES_PAGE_SIZE,
          }
        : undefined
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
  const invoiceableCount = invoiceableSummaryQ.data?.total ?? 0;
  const currentMonth = currentMonthKey();

  /** X25 D3 — recortes del panel (no search ni bucket). */
  const staffPanelFilterCount =
    (tipoFilter !== "all" ? 1 : 0) +
    (showAmounts && cobroUi !== "all" ? 1 : 0) +
    (staffMonth !== defaultStaffMonth ? 1 : 0);

  const staffFilters = !isClientPortal ? (
    <FinanceInvoicesListFilters
      tipo={tipoFilter}
      cobro={cobroUi}
      monthValue={staffMonth === "current" ? currentMonth : staffMonth}
      currentMonthKey={currentMonth}
      activePanelFilterCount={staffPanelFilterCount}
      onTipoChange={handleTipoChange}
      onCobroChange={handleCobroChange}
      onMonthChange={handleMonthChange}
      showCobro={showAmounts}
    />
  ) : (
    <Select
      value={portalPeriod}
      onValueChange={(v) => handlePortalPeriodChange(parsePortalPeriod(v))}
    >
      <SelectTrigger
        className="h-9 w-[11.5rem]"
        aria-label={portalPageCopy.period.label}
      >
        <SelectValue placeholder={portalPageCopy.period.label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="6m">{portalPageCopy.period.months6}</SelectItem>
        <SelectItem value="12m">{portalPageCopy.period.months12}</SelectItem>
        <SelectItem value="all">{portalPageCopy.period.all}</SelectItem>
      </SelectContent>
    </Select>
  );

  return (
    <>
      <WorkbenchPageShell
        title={isClientPortal ? portalPageCopy.title : copy.title}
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
                    {workbenchCopy.goInvoiceableWithCount(invoiceableCount)}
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
            : showWorkbenchBuckets && countsQ.isLoading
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
          isRefreshing: isFetching,
          activeFilterChips,
          onClearFilters: handleClearListFilters,
          hasFilters: hasListCriteria,
          filters: staffFilters,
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
              return <PortalClientPaymentsTable payments={[]} isLoading />;
            }
            if (!portalClientId || payments.length === 0) {
              return (
                <EmptyState
                  icon={
                    <FileText className="h-10 w-10 text-muted-foreground" />
                  }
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

          const portalSummaryCards =
            isClientPortal && portalView === "facturas" ? (
              <PortalInvoiceSummaryCards
                summary={data?.meta?.portalSummary}
              />
            ) : null;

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
                {portalSummaryCards}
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
                <>
                  {portalSummaryCards}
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
                </>
              );
            }

            // W17 / W23: Facturas (sin bucket) / Vigentes / Canceladas vacías
            // solo por el mes (sin mes sí hay filas) → vacío del mes con salida
            // secundaria «Quitar filtro de mes».
            const unscopedCounts = countsQ.data?.meta?.bucketCounts;
            const unscopedBucketCount =
              activeBucket === "vigentes"
                ? (unscopedCounts?.vigentes ?? 0)
                : activeBucket === "cancelled"
                  ? (unscopedCounts?.cancelled ?? 0)
                  : activeBucket === "all"
                    ? (countsQ.data?.pagination?.total ?? 0)
                    : 0;
            const monthEmptyBucket =
              activeBucket === "vigentes" ||
              activeBucket === "cancelled" ||
              activeBucket === "all"
                ? activeBucket
                : null;
            const listMonthLabel =
              listMonthKey != null ? formatMonthLabel(listMonthKey) : null;
            if (
              monthEmptyBucket != null &&
              listMonthLabel != null &&
              unscopedBucketCount > 0 &&
              !filters.search.trim() &&
              cobroUi === "all" &&
              tipoFilter === "all"
            ) {
              return (
                <EmptyState
                  icon={
                    <FileText className="h-10 w-10 text-muted-foreground" />
                  }
                  title={copy.empty.byBucketInMonth[monthEmptyBucket](
                    listMonthLabel,
                  )}
                  description={copy.empty.inMonthDescription}
                  secondaryCta={{
                    label: copy.empty.clearMonth,
                    onClick: () => handleMonthChange("all"),
                    variant: "outline",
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
                  secondaryCta={{
                    label: copy.empty.clearFilters,
                    onClick: handleClearListFilters,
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
                description={copy.empty.allBuckets}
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

          // W15 / W16: la columna de acción solo existe en Requieren atención
          // (o con el filtro PUE sin cobro); en las demás colas no reserva ancho.
          const attentionLayout =
            !isClientPortal &&
            showTaskBuckets &&
            (activeBucket === "requires_attention" ||
              cobroUi === "pue_sin_cobro");

          return (
            <>
              {portalSummaryCards}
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
                    : attentionLayout
                      ? renderRowAction
                      : undefined
                }
                attentionLayout={attentionLayout}
              />
              {isClientPortal ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  {portalPageCopy.footerNote}
                </p>
              ) : data?.pagination ? (
                // W23 — pie «N facturas · {mes}» con el alcance real de la lista.
                <p
                  className="mt-3 text-xs text-muted-foreground"
                  data-testid="invoices-list-footer"
                >
                  {listMonthKey != null
                    ? copy.listFooter.inMonth(
                        data.pagination.total,
                        formatMonthLongLabel(listMonthKey),
                      )
                    : copy.listFooter.count(data.pagination.total)}
                </p>
              ) : null}
            </>
          );
        }}
        pagination={pagination}
        onPageChange={filters.setPage}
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
