import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { AlertCircle, FileText } from "lucide-react";
import { canRegisterFinancialPayment } from "@boeltech/cfdi-domain";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { DetailPageShell } from "@shared/ui/page-shells/DetailPageShell";
import { NotFoundState } from "@shared/ui/feedback-states";
import { usePermissions, useRole } from "@shared/permissions";
import { isClientPortalRole, ROLES } from "@shared/constants/roles";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { resolvePortalDueYmd } from "@shared/utils/portalInvoiceDue";
import { resolveDetailQueryErrorState } from "@shared/utils/resolveQueryErrorState";
import {
  MODULE_LIST_PATH_LABELS,
  resolveDetailCrumbs,
} from "@shared/utils/masterWayfinding";
import { useIncomingWayfinding } from "@shared/utils/listQueueFrom";
import { useToast } from "@shared/hooks";
import {
  useInvoice,
  useConsultPac,
  useConsultSatStatus,
  useDownloadCancellationReceipt,
  downloadCancellationReceiptFile,
  useCartaPorteReadiness,
  useStampingReadiness,
  useInvoiceSendRecipients,
} from "@features/invoicing/application";
import { StampingReadinessAlert } from "@features/finance/presentation/components/StampingReadinessAlert";
import {
  getInvoiceDisplayAmounts,
  hasVisibleStampError,
  parseInvoiceBillingScope,
  resolveConsultPacFeedback,
  resolveStampErrorOrigin,
  resolveStampPlanBlock,
  type Invoice,
} from "@features/invoicing/domain";
import { useTrip } from "@features/trips/application";
import { shouldShowFalseTripCancelCfdiBanner } from "@features/trips/presentation/helpers/shouldShowFalseTripCancelCfdiBanner";
import {
  InvoiceStatusBadge,
  InvoiceEmailDispatchBadge,
  InvoiceActions,
  InvoiceDetailHeaderSubtitle,
  InvoiceDetailAmountStrip,
  InvoiceDetailContextStrip,
  InvoiceDetailAmountsPanel,
  InvoiceBillingScopeBadge,
  resolveInvoiceBillingScope,
} from "../components";
import { InvoiceWhatNextAlert } from "../components/InvoiceWhatNextAlert";
import { InvoicePortalHeaderDownloads } from "../components/InvoicePortalHeaderDownloads";
import { InvoiceStampErrorPanel } from "../components/InvoiceStampErrorPanel";
import { InvoiceTimelineTab } from "../components/InvoiceTimelineTab";
import { InvoiceExpedienteTab } from "../components/InvoiceExpedienteTab";
import { InvoiceCobrosBlock } from "@widgets/invoice-cobros";
import { InvoiceDetailConceptsCard } from "../components/InvoiceDetailConceptsCard";
import { InvoiceDetailPaymentTermsCard } from "../components/InvoiceDetailFiscalLabels";
import { invoicingCopy } from "../copy/invoicingCopy";
import {
  resolveInvoiceWhatNext,
  type InvoiceWhatNextAction,
  type InvoiceWhatNextSendRecipients,
} from "../helpers/resolveInvoiceWhatNext";
import { describeConsultPacFeedback } from "../helpers/describeConsultPacFeedback";
import { satStatusToastDescription } from "../helpers/satStatusToast";
import {
  portalPaymentStatusBadgeVariant,
  resolveInvoicePortalStatusLabel,
} from "../utils/invoicePortalStatus";
import {
  resolveInvoiceAccessDeniedCopy,
  resolveInvoiceBackHref,
  resolveInvoiceWayfindingBackLabel,
} from "../utils/invoiceWayfinding";
import { buildRegisterCollectionPath } from "@features/finance/application";
import {
  closedPueDeadline,
  isCorrectedPueToCollect,
  isPuePartiallyPaid,
  pueDeadlineMonth,
  toInvoiceLike,
} from "@features/invoicing/domain";
import { InvoiceCobrosSection } from "../components/InvoiceCobrosSection";
import { InvoiceInternalNotesSheet } from "../components/InvoiceInternalNotesSheet";

const copy = invoicingCopy.detail;
/** Sin max-w propio: mismo techo que el listado (`LayoutShell` max-w-7xl). */
const DETAIL_SHELL_CLASS = "w-full p-4 sm:p-6";
const INVOICES_LIST_PATH = "/finance/invoices";
const INVOICES_MODULE_LABEL =
  MODULE_LIST_PATH_LABELS[INVOICES_LIST_PATH] ?? "Facturas";
const PORTAL_INVOICES_LABEL = "Mis facturas";

const TAB = {
  summary: "summary",
  cobros: "cobros",
  expediente: "expediente",
  historial: "historial",
} as const;

function invoiceBackHref(
  from: string | undefined,
  invoice: Invoice | undefined,
): string {
  return resolveInvoiceBackHref(from, {
    tripId: invoice?.trips?.[0]?.tripId,
  });
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const role = useRole();
  const isClientPortal = isClientPortalRole(role);
  const canAdminManagerFiscal =
    role === ROLES.ADMIN || role === ROLES.MANAGER;
  const canExecuteInvoice = hasPermission("invoices", "execute");
  const canEditInvoice = hasPermission("invoices", "update");
  const canCreatePayment = hasPermission("finance", "create");
  /**
   * F6 / X19 · L9: sin montos para despachador.
   * Condición = permiso (finance.read); invoices.execute cubre el mismo conjunto
   * staff en RBAC (admin/gerente/contador) y los mocks de suite.
   */
  const showAmounts =
    isClientPortal ||
    hasPermission("finance", "read") ||
    canExecuteInvoice;
  const incoming = useIncomingWayfinding();
  const fromState = incoming?.from ?? (location.state?.from as string | undefined);
  const fromLabel = incoming?.fromLabel;
  const [interactionBusy, setInteractionBusy] = useState(false);
  const [isStamping, setIsStamping] = useState(false);
  const [openSubstituteRequestKey, setOpenSubstituteRequestKey] = useState(0);
  const [substituteFocus, setSubstituteFocus] = useState<
    "cargo" | "amount" | null
  >(null);
  const [openSubstitutePueToPpdRequestKey, setOpenSubstitutePueToPpdRequestKey] =
    useState(0);
  const [openSubstituteRealFormRequestKey, setOpenSubstituteRealFormRequestKey] =
    useState(0);
  const [openCancelRequestKey, setOpenCancelRequestKey] = useState(0);
  const [openSendRequestKey, setOpenSendRequestKey] = useState(0);
  const [openResumeCancelRequestKey, setOpenResumeCancelRequestKey] =
    useState(0);
  const [internalNotesOpen, setInternalNotesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(TAB.summary);
  const deepLinkHandledRef = useRef(false);

  // R12 — deep links desde Requieren atención (state de navegación).
  useEffect(() => {
    const state = location.state as
      | {
          openSubstitute?: boolean;
          openSubstitutePueToPpd?: boolean;
          openSubstituteRealForm?: boolean;
          openStampError?: boolean;
          openResumeCancel?: boolean;
          openCobrosTab?: boolean;
          substituteFocus?: "cargo" | "amount";
        }
      | null
      | undefined;
    if (!state || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;
    if (state.openSubstituteRealForm) {
      setOpenSubstituteRealFormRequestKey((k) => k + 1);
    } else if (state.openSubstitutePueToPpd) {
      setOpenSubstitutePueToPpdRequestKey((k) => k + 1);
    } else if (state.openSubstitute) {
      if (state.substituteFocus === "cargo" || state.substituteFocus === "amount") {
        setSubstituteFocus(state.substituteFocus);
      }
      setOpenSubstituteRequestKey((k) => k + 1);
    }
    if (state.openResumeCancel) {
      setOpenResumeCancelRequestKey((k) => k + 1);
    }
    if (state.openStampError) {
      setActiveTab(TAB.summary);
    }
    if (state.openCobrosTab) {
      setActiveTab(TAB.cobros);
    }
  }, [location.state]);

  const {
    data: invoice,
    isLoading,
    isError,
    error,
    refetch,
  } = useInvoice(id ?? "", { pausePolling: interactionBusy });

  const { data: stampingReadiness } = useStampingReadiness({
    enabled:
      !isClientPortal &&
      Boolean(invoice) &&
      invoice?.status === "draft",
  });

  /** Misma revisión que «Antes de timbrar» al editar el borrador (HS-80). */
  const {
    data: cartaPorteReadiness,
    isLoading: isCheckingCartaPorte,
    isError: cartaPorteCheckFailed,
  } = useCartaPorteReadiness({
    invoiceId: invoice?.id ?? null,
    // Sin viajes no lleva Carta Porte y la API rechaza la consulta.
    enabled:
      !isClientPortal &&
      invoice?.status === "draft" &&
      invoice.trips.length > 0,
    recheckOnReturn: true,
  });

  /** D1/D4/D5 — destinatarios para decidir la rama «enviar» del Qué sigue. */
  const canEditClient = hasPermission("clients", "update");
  const sendRecipientsEnabled = Boolean(
    !isClientPortal &&
      canExecuteInvoice &&
      invoice &&
      invoice.status === "stamped" &&
      !invoice.dispatchSentAt,
  );
  const sendRecipientsQuery = useInvoiceSendRecipients(
    invoice?.id ?? "",
    sendRecipientsEnabled,
    { alwaysFresh: true },
  );
  const sendRecipientsForWhatNext: InvoiceWhatNextSendRecipients | null =
    !sendRecipientsEnabled
      ? null
      : sendRecipientsQuery.isError
        ? { status: "error", count: 0, isGlobal: false, clientId: null }
        : !sendRecipientsQuery.data
          ? { status: "loading", count: 0, isGlobal: false, clientId: null }
          : {
              status: "ready",
              count: sendRecipientsQuery.data.recipients.length,
              isGlobal: sendRecipientsQuery.data.isGlobalInvoice,
              clientId: sendRecipientsQuery.data.clientId,
            };
  /** D9 (pulido H-1): misma condición que la nota global del «Qué sigue». */
  const dispatchNotRequired =
    sendRecipientsForWhatNext?.status === "ready" &&
    sendRecipientsForWhatNext.isGlobal &&
    sendRecipientsForWhatNext.count === 0;

  const linkedPrimaryTrip = invoice?.trips.find(
    (trip) => parseInvoiceBillingScope(trip.billingScope) === "primary_transport",
  );
  const linkedTripRef = linkedPrimaryTrip ?? invoice?.trips[0];
  const linkedTripIdForFiscal = linkedTripRef?.tripId;
  const invoiceBillingScope = parseInvoiceBillingScope(
    linkedTripRef?.billingScope,
  );
  const { data: linkedTripForFiscal } = useTrip(linkedTripIdForFiscal ?? "", {
    enabled: Boolean(
      !isClientPortal &&
        invoice &&
        invoice.status === "stamped" &&
        linkedTripIdForFiscal,
    ),
  });

  const parentInvoiceIdForPartial = invoice?.parentInvoiceId ?? null;
  const { data: parentInvoiceForPartial } = useInvoice(
    parentInvoiceIdForPartial ?? "",
    {
      enabled: Boolean(
        !isClientPortal &&
          invoice &&
          invoice.status === "stamped" &&
          parentInvoiceIdForPartial,
      ),
    },
  );

  const replacementIsStamped =
    invoice?.activeReplacement?.status === "stamped";

  const showSubstitutionCancelPendingOriginal =
    !isClientPortal &&
    (invoice?.status === "stamped" ||
      invoice?.status === "cancellation_pending") &&
    replacementIsStamped;

  const showUnconfirmedReplacement =
    !isClientPortal &&
    invoice?.status === "stamped" &&
    invoice.activeReplacement != null &&
    invoice.activeReplacement.status !== "stamped";

  const showSubstitutionCancelPendingSubstitute =
    !isClientPortal &&
    Boolean(invoice?.parentInvoiceId) &&
    invoice?.status === "stamped" &&
    (parentInvoiceForPartial?.status === "stamped" ||
      parentInvoiceForPartial?.status === "cancellation_pending");

  const showSubstitutionCancelPending =
    showSubstitutionCancelPendingOriginal ||
    showSubstitutionCancelPendingSubstitute;

  const showFalseTripCancelCfdi =
    !isClientPortal &&
    invoice?.status === "stamped" &&
    invoiceBillingScope !== "false_trip" &&
    Boolean(linkedTripForFiscal?.invoicing) &&
    shouldShowFalseTripCancelCfdiBanner({
      operationalOutcome: linkedTripForFiscal!.operationalOutcome,
      requiresFiscalAttention: Boolean(
        linkedTripForFiscal!.requiresFiscalAttention,
      ),
      invoicing: linkedTripForFiscal!.invoicing,
    });

  const hasInvoiceRegisteredCobros =
    Boolean(invoice) &&
    ((invoice!.totalPaid ?? 0) > 0 || (invoice!.payments?.length ?? 0) > 0);

  const falseTripCancelBlockedByPayments =
    showFalseTripCancelCfdi &&
    hasInvoiceRegisteredCobros &&
    (invoice!.canCancelInvoice !== undefined
      ? !invoice!.canCancelInvoice
      : true);

  const linkedTripCancelled = linkedTripForFiscal?.status === "cancelled";

  const showPostCancelFiscalAttention =
    !isClientPortal &&
    invoice?.status === "stamped" &&
    Boolean(linkedTripForFiscal?.requiresFiscalAttention) &&
    linkedTripForFiscal?.operationalOutcome !== "false_trip" &&
    linkedTripCancelled;

  const postCancelCancelBlockedByPayments =
    showPostCancelFiscalAttention &&
    hasInvoiceRegisteredCobros &&
    (invoice!.canCancelInvoice !== undefined
      ? !invoice!.canCancelInvoice
      : true);

  const showTripFiscalAttention =
    !isClientPortal &&
    invoice?.status === "stamped" &&
    Boolean(linkedTripForFiscal?.requiresFiscalAttention) &&
    linkedTripForFiscal?.operationalOutcome !== "false_trip" &&
    !linkedTripCancelled &&
    !showSubstitutionCancelPending &&
    !showUnconfirmedReplacement;

  const fiscalAttentionTripIds = useMemo(() => {
    if (
      (!showTripFiscalAttention &&
        !showFalseTripCancelCfdi &&
        !showPostCancelFiscalAttention) ||
      !linkedTripIdForFiscal
    ) {
      return undefined;
    }
    return new Set([linkedTripIdForFiscal]);
  }, [
    showTripFiscalAttention,
    showFalseTripCancelCfdi,
    showPostCancelFiscalAttention,
    linkedTripIdForFiscal,
  ]);

  const {
    mutate: consultPac,
    isPending: consultingPac,
    data: consultPacResult,
  } = useConsultPac({
    onSuccess: (result) => {
      const message = describeConsultPacFeedback(
        resolveConsultPacFeedback(result),
      );
      if (message) {
        toast({
          variant: message.variant,
          title: message.title,
          description: message.description,
        });
        return;
      }
      toast({
        title: copy.whatNext.consultPacCta,
        description: result.pacMessage ?? undefined,
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: copy.whatNext.consultPacCta,
        description: getErrorMessage(err),
      });
    },
  });

  const { mutate: consultSat, isPending: consultingSat } = useConsultSatStatus({
    onSuccess: (result) => {
      toast({
        title: copy.expediente.satStatusHeading,
        description: satStatusToastDescription(result),
      });
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: copy.whatNext.consultSatCta,
        description: getErrorMessage(err),
      });
    },
  });

  const { mutate: downloadReceipt, isPending: downloadingReceipt } =
    useDownloadCancellationReceipt({
      onSuccess: (receipt) => {
        downloadCancellationReceiptFile(receipt);
        toast({ title: copy.expediente.receiptDownload });
      },
      onError: (err) => {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code?: string }).code ?? "")
            : "";
        const title =
          code === "PAC_UNAVAILABLE"
            ? copy.expediente.receiptErrorPacUnavailable
            : code === "RECEIPT_NOT_READY"
              ? copy.expediente.receiptErrorNotReady
              : code === "RECEIPT_MALFORMED"
                ? copy.expediente.receiptErrorMalformed
                : copy.expediente.receiptError;
        toast({
          variant: "destructive",
          title,
          description: getErrorMessage(err),
        });
      },
    });

  useEffect(() => {
    setInteractionBusy(consultingPac || consultingSat || downloadingReceipt);
  }, [consultingPac, consultingSat, downloadingReceipt]);

  const handleBack = () => {
    navigate(invoiceBackHref(fromState, invoice));
  };

  const invoiceCurrentLabel = invoice
    ? `${invoice.serie}-${invoice.folio}`
    : copy.header.title;
  const invoiceCrumbs = resolveDetailCrumbs({
    from: fromState,
    fromLabel,
    module: { listPath: INVOICES_LIST_PATH, label: INVOICES_MODULE_LABEL },
    current: { label: invoiceCurrentLabel, mono: true },
  });
  const portalBackHref = invoiceBackHref(fromState, invoice);
  const shellHeaderPlaceholder = isClientPortal
    ? {
        variant: "portal" as const,
        backHref: portalBackHref,
        backLabel: resolveInvoiceWayfindingBackLabel(portalBackHref, {
          isClientPortal: true,
        }),
        title: copy.header.title,
      }
    : {
        crumbs: invoiceCrumbs,
        title: copy.header.title,
      };

  const errorState = resolveDetailQueryErrorState({
    missingId: !id,
    isError,
    error,
    hasData: !!invoice,
  });

  const displayAmounts = useMemo(
    () => (invoice ? getInvoiceDisplayAmounts(invoice) : null),
    [invoice],
  );

  if (isLoading) {
    return (
      <DetailPageShell
        isLoading
        className={DETAIL_SHELL_CLASS}
        header={shellHeaderPlaceholder}
      />
    );
  }

  if (errorState === "serverError") {
    return (
      <div className={DETAIL_SHELL_CLASS}>
        <NotFoundState
          icon={<AlertCircle />}
          title={copy.serverError.title}
          description={
            error ? getErrorMessage(error) : copy.serverError.description
          }
          onBackClick={() => void refetch()}
          backLabel={copy.serverError.retry}
        />
      </div>
    );
  }

  if (errorState !== "ready" || !invoice || !displayAmounts) {
    const accessDenied = resolveInvoiceAccessDeniedCopy(isClientPortal);
    const notFoundConfig =
      errorState === "forbidden"
        ? {
            icon: <AlertCircle />,
            title: accessDenied.title,
            description: accessDenied.description,
            onBackClick: isClientPortal
              ? () => navigate(accessDenied.backHref)
              : handleBack,
            backLabel: accessDenied.backLabel,
          }
        : errorState === "missingId"
          ? {
              icon: <AlertCircle />,
              title: copy.missingId.title,
              description: copy.missingId.description,
              onBackClick: handleBack,
              backLabel: copy.notFound.backLabel,
            }
          : {
              icon: <AlertCircle />,
              title: copy.notFound.title,
              description: error ? getErrorMessage(error) : undefined,
              onBackClick: handleBack,
              backLabel: copy.notFound.backLabel,
            };

    return (
      <DetailPageShell
        isLoading={false}
        notFound
        notFoundConfig={notFoundConfig}
        className={DETAIL_SHELL_CLASS}
        header={shellHeaderPlaceholder}
      />
    );
  }

  /** F7 / CP4 — migas Mis facturas › folio (artboard Portal-Factura). */
  const staffOrPortalHeader = isClientPortal
    ? {
        crumbs: [
          { label: PORTAL_INVOICES_LABEL, href: INVOICES_LIST_PATH },
          {
            label: `${invoice.serie}-${invoice.folio}`,
            mono: true as const,
          },
        ],
      }
    : { crumbs: invoiceCrumbs };

  const whatNext = isClientPortal
    ? null
    : resolveInvoiceWhatNext({
        invoice,
        canExecute: canExecuteInvoice,
        canRegisterPayment: canCreatePayment,
        canAdminManagerFiscal,
        canEditDraft: canEditInvoice,
        showAmounts,
        showFalseTripCancel: showFalseTripCancelCfdi,
        falseTripCancelBlocked: falseTripCancelBlockedByPayments,
        showPostCancelCancel: showPostCancelFiscalAttention,
        postCancelCancelBlocked: postCancelCancelBlockedByPayments,
        showTripFiscalAttention,
        showSubstitutionCancelPendingOriginal,
        showSubstitutionCancelPendingSubstitute,
        stampingReadiness: stampingReadiness ?? null,
        cartaPorteReadiness: cartaPorteReadiness ?? null,
        cartaPorteCheck: isCheckingCartaPorte
          ? "checking"
          : cartaPorteCheckFailed
            ? "failed"
            : null,
        canResolveStampingBlock: role === ROLES.ADMIN,
        sendRecipients: sendRecipientsForWhatNext,
        canEditClient,
        consultPac:
          consultPacResult?.invoice.id === invoice.id
            ? resolveConsultPacFeedback(consultPacResult)
            : null,
      });

  /** D3 — al abrir la ficha o el viaje, regreso a esta factura por las migas. */
  const clientLinkState = {
    from: `/invoices/${invoice.id}`,
    fromLabel: `${invoice.serie}-${invoice.folio}`,
  };

  const handleWhatNextAction = (action: InvoiceWhatNextAction) => {
    switch (action) {
      case "stamp":
        if (whatNext?.stampDisabledReason) return;
        navigate(`/invoices/${invoice.id}/edit`);
        break;
      case "edit_draft":
        navigate(`/invoices/${invoice.id}/edit`);
        break;
      case "resolve_stamping":
        navigate(
          stampingReadiness &&
            resolveStampPlanBlock(stampingReadiness)?.isOnlyReason
            ? "/settings/subscription"
            : "/settings/billing",
        );
        break;
      case "consult_pac":
        consultPac(invoice.id);
        break;
      case "consult_sat":
        consultSat(invoice.id);
        break;
      case "resume_cancel":
        setOpenResumeCancelRequestKey((k) => k + 1);
        break;
      case "open_replacement":
        if (invoice.activeReplacement?.id) {
          navigate(`/invoices/${invoice.activeReplacement.id}`);
        }
        break;
      case "cancel":
        setOpenCancelRequestKey((k) => k + 1);
        break;
      case "substitute":
        if (whatNext?.substitutePueToPpd) {
          setOpenSubstitutePueToPpdRequestKey((k) => k + 1);
        } else {
          setOpenSubstituteRequestKey((k) => k + 1);
        }
        break;
      case "substitute_real_form":
        setOpenSubstituteRealFormRequestKey((k) => k + 1);
        break;
      case "register_payment":
        navigate(
          buildRegisterCollectionPath({
            channel: "with_invoice",
            invoiceId: invoice.id,
            receiverRfc: invoice.receiverRfc,
            from: `/invoices/${invoice.id}`,
          }),
        );
        break;
      case "view_payments":
        setActiveTab(TAB.cobros);
        break;
      case "send":
        setOpenSendRequestKey((k) => k + 1);
        break;
      case "open_client":
        if (whatNext?.clientId) {
          navigate(`/clients/${whatNext.clientId}`, { state: clientLinkState });
        }
        break;
      case "open_trip":
        if (whatNext?.tripId) {
          navigate(`/trips/${whatNext.tripId}`, { state: clientLinkState });
        }
        break;
      case "download_receipt":
        downloadReceipt(invoice.id);
        break;
      default:
        break;
    }
  };

  const cobrosCount = invoice.payments.length;
  const canShowCobros =
    isClientPortal ||
    invoice.payments.length > 0 ||
    (canCreatePayment &&
      canRegisterFinancialPayment(toInvoiceLike(invoice)));

  /** HS-51 — PUE sin cobros y con el plazo vencido. */
  const closedDeadline = isClientPortal ? null : closedPueDeadline(invoice);

  const portalPaymentStatus = invoice.portalPaymentStatus ?? null;
  const portalCancelRequested =
    isClientPortal &&
    (portalPaymentStatus === "cancelada" ||
      invoice.status === "cancellation_pending") &&
    invoice.satCancellationStatus === "pending_receiver";

  const portalAlerts = (() => {
    if (!isClientPortal) return null;
    if (portalCancelRequested) {
      return (
        <Alert variant="warning">
          <AlertTitle>{copy.hint.portalCancelRequestedTitle}</AlertTitle>
          <AlertDescription>
            <p>{copy.hint.portalCancelRequestedBody}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {copy.hint.portalCancelRequestedAction}
            </p>
          </AlertDescription>
        </Alert>
      );
    }
    if (portalPaymentStatus === "vencida") {
      const dueYmd = resolvePortalDueYmd(invoice);
      return (
        <Alert variant="warning">
          <AlertTitle>{copy.hint.portalOverdueTitle}</AlertTitle>
          <AlertDescription>
            {copy.hint.portalOverdueBody(
              dueYmd ? formatDate(dueYmd) : null,
              formatMxCurrency(invoice.balanceDue),
            )}
          </AlertDescription>
        </Alert>
      );
    }
    if (portalPaymentStatus === "pagada" && cobrosCount > 0) {
      return (
        <Alert variant="info">
          <AlertTitle>{copy.hint.portalPaidTitle}</AlertTitle>
          <AlertDescription>
            <p>{copy.hint.portalPaidBody(cobrosCount)}</p>
            <div className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveTab(TAB.cobros)}
              >
                {copy.hint.portalPaidAction}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      );
    }
    return null;
  })();

  const alerts =
    isClientPortal
      ? portalAlerts ?? undefined
      : !isClientPortal &&
          whatNext &&
          (whatNext.kind !== "none" || Boolean(whatNext.note))
        ? (
            <div className="space-y-2">
              <InvoiceWhatNextAlert
                whatNext={whatNext}
                busy={
                  isStamping ||
                  consultingPac ||
                  consultingSat ||
                  downloadingReceipt
                }
                onAction={handleWhatNextAction}
                clientLinkState={clientLinkState}
              />
              {whatNext.stampWarning && stampingReadiness ? (
                <StampingReadinessAlert
                  readiness={stampingReadiness}
                  compact
                />
              ) : null}
            </div>
          )
        : undefined;

  return (
    <>
    <DetailPageShell
      isLoading={false}
      className={DETAIL_SHELL_CLASS}
      header={{
        ...staffOrPortalHeader,
        title: (
          <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
            <span className="shrink-0">{`${invoice.serie}-${invoice.folio}`}</span>
            {isClientPortal ? (
              <Badge
                variant={portalPaymentStatusBadgeVariant(portalPaymentStatus)}
                tone="soft"
                className="text-xs font-normal"
              >
                {portalCancelRequested
                  ? copy.hint.portalCancelRequestedTitle
                  : resolveInvoicePortalStatusLabel(
                      invoice.status,
                      portalPaymentStatus,
                    )}
              </Badge>
            ) : (
              <InvoiceStatusBadge status={invoice.status} showIcon size="sm" />
            )}
            {/* Q-12: chip «No se timbró» con cualquier error visible (no transporte/conexión). */}
            {!isClientPortal &&
            invoice.status === "draft" &&
            hasVisibleStampError(invoice.lastStampError) ? (
              <Badge
                variant="destructive"
                tone="soft"
                className="text-xs font-normal"
              >
                {copy.stampError.notStampedChip}
              </Badge>
            ) : null}
            {isClientPortal ? null : (
              <InvoiceBillingScopeBadge
                scope={resolveInvoiceBillingScope(invoice.trips)}
              />
            )}
            {isClientPortal ? null : invoice.paymentMethod === "PUE" ? (
              <Badge variant="secondary" className="text-xs font-normal">
                Contado · PUE
              </Badge>
            ) : invoice.paymentMethod === "PPD" ? (
              <Badge variant="secondary" className="text-xs font-normal">
                Crédito · PPD
              </Badge>
            ) : null}
            {closedDeadline && invoice.status === "stamped" ? (
              <Badge
                variant="warning"
                tone="soft"
                className="text-xs font-normal"
              >
                {isCorrectedPueToCollect(invoice)
                  ? copy.pueCollection.chipMonthUnregistered(
                      pueDeadlineMonth(closedDeadline),
                    )
                  : copy.pueCollection.chipUnpaid}
              </Badge>
            ) : null}
            {isClientPortal ? null : (
              <InvoiceEmailDispatchBadge
                status={invoice.status}
                dispatchSentAt={invoice.dispatchSentAt}
                autoDispatchLastItemStatus={
                  invoice.autoDispatch?.lastItemStatus
                }
                mode="withDate"
              />
            )}
          </span>
        ),
        subtitle: (
          <InvoiceDetailHeaderSubtitle
            receiverName={invoice.receiverName}
            receiverRfc={invoice.receiverRfc}
            issuerName={invoice.issuerName}
            issuerRfc={invoice.issuerRfc}
            isClientPortal={isClientPortal}
          />
        ),
        actions: isClientPortal ? (
          <InvoicePortalHeaderDownloads
            invoiceId={invoice.id}
            serieFolio={`${invoice.serie}-${invoice.folio}`}
            hasXml={invoice.hasStampedXml ?? Boolean(invoice.xmlContent)}
          />
        ) : (
          <InvoiceActions
            variant="buttons"
            invoiceId={invoice.id}
            invoiceSerie={invoice.serie}
            invoiceFolio={invoice.folio}
            invoiceStatus={invoice.status}
            fullInvoice={invoice}
            onBusyChange={setInteractionBusy}
            onStampingChange={setIsStamping}
            stampDisabledReason={
              stampingReadiness?.canStamp === false
                ? copy.whatNext.stampDisabledReason
                : (whatNext?.stampDisabledReason ?? null)
            }
            openSubstituteRequestKey={openSubstituteRequestKey}
            openSubstitutePueToPpdRequestKey={openSubstitutePueToPpdRequestKey}
            openSubstituteRealFormRequestKey={openSubstituteRealFormRequestKey}
            openCancelRequestKey={openCancelRequestKey}
            openSendRequestKey={openSendRequestKey}
            openResumeCancelRequestKey={openResumeCancelRequestKey}
            substitutePueToPpd={Boolean(whatNext?.substitutePueToPpd)}
            substituteFocus={substituteFocus}
            omitSubstituteFromHeader={
              whatNext?.action === "substitute" &&
              whatNext.kind !== "pue_overdue_substitute"
            }
            consultPacResult={consultPacResult}
          />
        ),
      }}
      alerts={alerts}
      preStats={
        showAmounts ? (
          <InvoiceDetailAmountStrip
            invoice={invoice}
            isClientPortal={isClientPortal}
            dispatchNotRequired={dispatchNotRequired}
          />
        ) : null
      }
      tabs={{
        defaultValue: TAB.summary,
        value: activeTab,
        onValueChange: setActiveTab,
        items: [
          {
            value: TAB.summary,
            label: copy.tabs.summary,
            content: (
              <section className="space-y-4" aria-label={copy.section.billed}>
                {invoice.status === "draft" &&
                hasVisibleStampError(invoice.lastStampError) ? (
                  <InvoiceStampErrorPanel
                    error={invoice.lastStampError}
                    invoice={invoice}
                    // Q-12: el rechazo ya va en «Qué sigue»; sin banner duplicado.
                    hideBanner={whatNext?.kind === "stamp_error"}
                    // HS-45: con error de servicio o sin clasificar no hay nada que corregir.
                    onCorrectDraft={
                      ["sat", "app"].includes(
                        resolveStampErrorOrigin(invoice.lastStampError),
                      )
                        ? () => navigate(`/invoices/${invoice.id}/edit`)
                        : undefined
                    }
                    onCorrectReceptor={() =>
                      navigate(`/invoices/${invoice.id}/edit`, {
                        state: {
                          openReceiverFiscal: true,
                          focusReceiverField: "receiver_rfc",
                        },
                      })
                    }
                  />
                ) : null}

                {/* A1-9: Qué se cobró → Importes → Viaje vinculado → Datos de la factura */}
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(260px,300px)]">
                  <InvoiceDetailConceptsCard concepts={invoice.concepts} />
                  <InvoiceDetailAmountsPanel
                    invoice={invoice}
                    displayAmounts={displayAmounts}
                  />
                </div>

                <InvoiceDetailContextStrip
                  invoice={invoice}
                  fromPath={location.pathname}
                  isClientPortal={isClientPortal}
                  fiscalAttentionTripIds={fiscalAttentionTripIds}
                />

                <InvoiceDetailPaymentTermsCard invoice={invoice} />

                {isClientPortal ? (
                  invoice.customerNotes ? (
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <FileText
                            className="h-4 w-4 text-muted-foreground"
                            aria-hidden
                          />
                          {copy.section.portalNotes}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm whitespace-pre-wrap">
                          {invoice.customerNotes}
                        </p>
                      </CardContent>
                    </Card>
                  ) : null
                ) : (
                  <>
                    {invoice.customerNotes ? (
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="flex items-center gap-2 text-base">
                            <FileText
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden
                            />
                            {copy.section.customerNotes}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <p className="text-sm whitespace-pre-wrap">
                            {invoice.customerNotes}
                          </p>
                          {invoice.status !== "draft" ? (
                            <p className="text-xs text-muted-foreground">
                              {copy.notes.customerReadonlyHint}
                            </p>
                          ) : null}
                          {invoice.status !== "draft" ? (
                            <p className="text-xs text-muted-foreground">
                              {copy.notes.customerLockedBody}
                            </p>
                          ) : null}
                        </CardContent>
                      </Card>
                    ) : null}

                    {invoice.notes ||
                    (canEditInvoice &&
                      (invoice.status === "stamped" ||
                        invoice.status === "cancellation_pending")) ? (
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="flex items-center gap-2 text-base">
                            <FileText
                              className="h-4 w-4 text-muted-foreground"
                              aria-hidden
                            />
                            {copy.section.internalNotes}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {invoice.notes ? (
                            <p className="text-sm whitespace-pre-wrap">
                              {invoice.notes}
                            </p>
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              {copy.notes.internalEmpty}
                            </p>
                          )}
                          {canEditInvoice &&
                          (invoice.status === "stamped" ||
                            invoice.status === "cancellation_pending") ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setInternalNotesOpen(true)}
                            >
                              {invoice.notes
                                ? copy.notes.editInternal
                                : copy.notes.addInternal}
                            </Button>
                          ) : null}
                        </CardContent>
                      </Card>
                    ) : null}
                  </>
                )}

                {showSubstitutionCancelPendingSubstitute &&
                invoice.parentInvoiceId ? (
                  <p className="text-sm text-muted-foreground">
                    <Link
                      to={`/invoices/${invoice.parentInvoiceId}`}
                      state={{
                        from: location.pathname,
                        fromLabel: `${invoice.serie}-${invoice.folio}`,
                      }}
                      className="underline underline-offset-2"
                    >
                      {copy.hint.substitutionCancelPendingLinkOriginal}
                    </Link>
                  </p>
                ) : null}
              </section>
            ),
          },
          {
            value: TAB.cobros,
            label: isClientPortal ? copy.tabs.pagos : copy.tabs.cobros,
            count: cobrosCount > 0 ? cobrosCount : undefined,
            content: canShowCobros ? (
              isClientPortal ? (
                <InvoiceCobrosSection
                  invoice={invoice}
                  canRegister={false}
                  fromPath={location.pathname}
                />
              ) : (
                <InvoiceCobrosBlock
                  invoice={invoice}
                  canRegister={
                    canCreatePayment &&
                    canRegisterFinancialPayment(toInvoiceLike(invoice)) &&
                    !isPuePartiallyPaid(invoice)
                  }
                  fromPath={location.pathname}
                />
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                {copy.cobrosSection.empty}
              </p>
            ),
          },
          {
            value: TAB.expediente,
            label: isClientPortal
              ? copy.tabs.datosComprobante
              : copy.tabs.expediente,
            content: (
              <InvoiceExpedienteTab
                invoice={invoice}
                canConsultSat={canExecuteInvoice && !isClientPortal}
                isClientPortal={isClientPortal}
              />
            ),
          },
          ...(isClientPortal
            ? []
            : [
                {
                  value: TAB.historial,
                  label: copy.tabs.historial,
                  content: (
                    <section
                      className="space-y-3"
                      aria-label={copy.tabs.historial}
                    >
                      <h2 className="text-base font-medium">
                        {copy.tabs.historial}
                      </h2>
                      <InvoiceTimelineTab events={invoice.timeline} />
                    </section>
                  ),
                },
              ]),
        ],
      }}
      metadata={
        isClientPortal
          ? undefined
          : {
              createdAt: invoice.createdAt,
              updatedAt: invoice.updatedAt,
              createdBy:
                invoice.createdByName?.trim() ||
                invoice.createdBy?.trim() ||
                undefined,
              updatedBy: invoice.updatedByName?.trim() || undefined,
            }
      }
    />
    {!isClientPortal &&
    invoice &&
    internalNotesOpen &&
    (invoice.status === "stamped" ||
      invoice.status === "cancellation_pending") ? (
      <InvoiceInternalNotesSheet
        open={internalNotesOpen}
        onOpenChange={setInternalNotesOpen}
        invoiceId={invoice.id}
        initialNotes={invoice.notes}
      />
    ) : null}
    </>
  );
}

export default InvoiceDetailPage;
