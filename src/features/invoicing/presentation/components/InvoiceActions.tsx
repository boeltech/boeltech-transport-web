/**
 * InvoiceActions
 * Clean Architecture - Presentation Layer (Components)
 *
 * Acciones disponibles para una factura individual.
 * Soporta dos modos de uso:
 *
 * 1. dropdown (para InvoiceTable / InvoiceCard — lista):
 *    <InvoiceActions invoiceId={id} invoiceStatus="draft" onView={...} onDelete={...} />
 *
 * 2. buttons (para InvoiceDetailPage):
 *    <InvoiceActions variant="buttons" invoiceId={id} invoiceStatus="stamped" fullInvoice={invoice} />
 *
 * Ubicación: src/features/invoicing/presentation/components/InvoiceActions.tsx
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@shared/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@shared/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { usePermissions, useRole } from "@shared/permissions";
import { ROLES } from "@shared/constants/roles";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  UNCONFIRMED_REQUEST_COPY,
  isUnconfirmedRequest,
} from "@shared/api/sendOnce";
import {
  MoreHorizontal,
  Eye,
  Pencil,
  Trash2,
  Stamp,
  DollarSign,
  XCircle,
  Loader2,
  RefreshCw,
  Download,
  FileCode,
  Mail,
  ChevronDown,
} from "lucide-react";
import { canRegisterFinancialPayment } from "@boeltech/cfdi-domain";
import {
  useDeleteInvoice,
  useInvoice,
  useOpenInvoicePdf,
  useDownloadInvoiceXml,
} from "@features/invoicing/application";
import {
  canOfferRetryStamp,
  closedPueDeadline,
  isPuePartiallyPaid,
  parseInvoiceBillingScope,
  pueDeadlineMonth,
  toInvoiceLike,
  type ConsultPacResult,
} from "@features/invoicing/domain";
import { useTrip } from "@features/trips/application";
import {
  describeStampApiError,
  useTripFiscalSheets,
} from "@features/trips/presentation/components/trip-fiscal";
import { shouldShowFalseTripCancelCfdiBanner } from "@features/trips/presentation/helpers/shouldShowFalseTripCancelCfdiBanner";
import { buildRegisterCollectionPath } from "@features/finance/application";
import { FinanceDispatchConfirmSheet } from "@features/finance/presentation/components";
import { DraftDeleteRateNotice } from "./DraftDeleteRateNotice";
import { CancelInvoiceDialog } from "./CancelInvoiceDialog";
import { ResumeSubstitutionCancelDialog } from "./ResumeSubstitutionCancelDialog";
import { SubstituteInvoiceSheet } from "./SubstituteInvoiceSheet";
import type {
  InvoiceStatus,
  Invoice,
  DispatchDocumentItem,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { SubstituteInvoiceMode } from "../validation/substitutionCorrectionsSchema";
import {
  canOfferResendFromPending,
  hasCancellationSatSubState,
} from "../helpers/pendingCancellationResend";

const actionsCopy = invoicingCopy.detail.actions;
const hintCopy = invoicingCopy.detail.hint;
const sendCopy = invoicingCopy.send;

// ============================================================================
// TYPES
// ============================================================================

/*
 * HS-43: los menús van con `modal={false}`. El modo modal bloquea el
 * desplazamiento y, si la página desborda en celular, el menú queda fuera de vista.
 */

const describeStampError = (error: unknown): string =>
  isUnconfirmedRequest(error)
    ? UNCONFIRMED_REQUEST_COPY.description
    : describeStampApiError(error);

interface InvoiceActionsProps {
  /** Variante de visualización: dropdown (default) o buttons */
  variant?: "dropdown" | "buttons";
  invoiceId: string;
  invoiceSerie: string;
  invoiceFolio: number;
  invoiceStatus: InvoiceStatus;
  /**
   * Objeto Invoice completo — requerido en variant="buttons" para
   * navegar al formulario único de cobro con precarga.
   */
  fullInvoice?: Invoice;
  /** Callback para ver detalles (dropdown mode) */
  onView?: (id: string) => void;
  /** Callback para eliminar (dropdown mode — el padre confirma o delega aquí) */
  onDelete?: (id: string) => void;
  /** Callback tras acción exitosa en buttons mode */
  onActionComplete?: () => void;
  /**
   * Notifica cuando hay overlay o flujo de timbrado activo (pausar poll del detalle).
   */
  onBusyChange?: (busy: boolean) => void;
  /** Solo el timbrado en curso: apaga el botón de «Qué sigue». */
  onStampingChange?: (stamping: boolean) => void;
  /** La revisión previa no deja timbrar: apaga «Timbrar» y dice por qué. */
  stampDisabledReason?: string | null;
  /**
   * Incrementar desde el banner de atención fiscal (ADR-0093) para abrir
   * SubstituteInvoiceSheet cuando la acción está permitida.
   */
  openSubstituteRequestKey?: number;
  /**
   * Incrementar desde el banner de cancelar flete en viaje en falso (ADR-0079 /
   * web #34) para abrir CancelInvoiceDialog cuando la acción está permitida.
   */
  openCancelRequestKey?: number;
  /**
   * Incrementar desde follow-through / auto-dispatch failed para abrir
   * el mismo Dialog de envío que la toolbar.
   */
  openSendRequestKey?: number;
  /**
   * Incrementar desde el banner de sustitución parcial para abrir
   * ResumeSubstitutionCancelDialog (reintento cancel original · solo paso 2).
   */
  openResumeCancelRequestKey?: number;
  /**
   * F3 — «Qué sigue» sugiere PUE→PPD: Sustituir abre en PPD · 99 si la entrada no pide otro modo.
   */
  substitutePueToPpd?: boolean;
  /**
   * Incrementar desde Qué sigue para abrir Sustituir con defaults PUE→PPD.
   */
  openSubstitutePueToPpdRequestKey?: number;
  /** HS-51 — incrementar para abrir Sustituir en PUE con la forma vacía. */
  openSubstituteRealFormRequestKey?: number;
  /**
   * A1-10 — cuando «Qué sigue» ya es Sustituir, no repetir en el header ni en Más.
   */
  omitSubstituteFromHeader?: boolean;
  /** C2 — foco al abrir Sustituir desde el viaje (cargas / flete). */
  substituteFocus?: "cargo" | "amount" | null;
  /**
   * M2-0 — última consulta al PAC de esta factura; solo con `can_retry_stamp`
   * y `invoices.execute` se ofrece «Reintentar timbrado».
   */
  consultPacResult?: ConsultPacResult | null;
}

export function InvoiceActions({
  variant = "dropdown",
  invoiceId,
  invoiceSerie,
  invoiceFolio,
  invoiceStatus,
  fullInvoice,
  onView,
  onDelete,
  onActionComplete,
  onBusyChange,
  onStampingChange,
  stampDisabledReason = null,
  openSubstituteRequestKey = 0,
  openCancelRequestKey = 0,
  openSendRequestKey = 0,
  openResumeCancelRequestKey = 0,
  substitutePueToPpd = false,
  openSubstitutePueToPpdRequestKey = 0,
  openSubstituteRealFormRequestKey = 0,
  omitSubstituteFromHeader = false,
  substituteFocus = null,
  consultPacResult = null,
}: InvoiceActionsProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const role = useRole();

  // ── Dialog states ─────────────────────────────────────────────────────────

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelBlockedDialogOpen, setCancelBlockedDialogOpen] = useState(false);
  const [substituteSheetOpen, setSubstituteSheetOpen] = useState(false);
  const [substituteMode, setSubstituteMode] =
    useState<SubstituteInvoiceMode>("default");
  const [resumeCancelDialogOpen, setResumeCancelDialogOpen] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const openSendDialogRef = useRef<() => void>(() => {});
  /** Snapshot frozen while payment/cancel/substitute overlays are open. */
  const [overlayInvoice, setOverlayInvoice] = useState<Invoice | null>(null);
  const lastBusyRef = useRef(false);
  const lastOpenResumeCancelKeyRef = useRef(0);
  const lastOpenSubstituteKeyRef = useRef(0);
  const lastOpenSubstitutePueKeyRef = useRef(0);
  const lastOpenSubstituteRealFormKeyRef = useRef(0);
  const lastOpenCancelKeyRef = useRef(0);
  const lastOpenSendKeyRef = useRef(0);

  // ── Mutations (solo usadas en variant="buttons") ──────────────────────────

  const { mutate: deleteInvoice, isPending: deleting } = useDeleteInvoice({
    onSuccess: () => {
      toast({ title: "Borrador eliminado" });
      navigate("/finance/invoices");
    },
    onError: (err) =>
      toast({
        variant: "destructive",
        title: "Error al eliminar",
        description: getErrorMessage(err),
      }),
  });

  const { mutate: openPdf, isPending: openingPdf } = useOpenInvoicePdf({
    onError: (err) =>
      toast({
        variant: "destructive",
        title: actionsCopy.pdfError,
        description: getErrorMessage(err),
      }),
  });

  const { mutate: downloadXml, isPending: downloadingXml } =
    useDownloadInvoiceXml({
      onError: (err) =>
        toast({
          variant: "destructive",
          title: actionsCopy.xmlError,
          description: getErrorMessage(err),
        }),
    });

  // ── Permissions ───────────────────────────────────────────────────────────

  const canCreate = hasPermission("invoices", "create");
  const canUpdate = hasPermission("invoices", "update");
  const canDelete = hasPermission("invoices", "delete");
  const canExecute = hasPermission("invoices", "execute");
  // Lockstep with API: GET pdf/xml require invoices.read (no separate export).
  const canExport = hasPermission("invoices", "read");
  const canReadFinanceCobros = hasPermission("finance", "read");
  const canAdminManagerFiscal =
    role === ROLES.ADMIN || role === ROLES.MANAGER;

  const isDraft = invoiceStatus === "draft";
  const isStamped = invoiceStatus === "stamped";
  const showRetryStamp =
    variant === "buttons" &&
    canOfferRetryStamp({
      result: consultPacResult,
      invoice: { id: invoiceId, status: invoiceStatus },
      canExecute,
    });
  // Q-13: Cancelada también ofrece Descargar (XML/PDF del CFDI cancelado).
  const isStampedLike =
    invoiceStatus === "stamped" ||
    invoiceStatus === "cancellation_pending" ||
    invoiceStatus === "cancelled";
  /**
   * `cancellation_pending` con sub-estado SAT: reenviar solo si el receptor
   * rechazó y el API lo permite. Sin sub-estado (API previa) = como antes.
   */
  const pendingResendFromWeb =
    invoiceStatus === "cancellation_pending" &&
    Boolean(fullInvoice) &&
    canOfferResendFromPending(fullInvoice!);
  const cancelAvailableForStatus =
    isStamped ||
    (invoiceStatus === "cancellation_pending" &&
      (!fullInvoice ||
        !hasCancellationSatSubState(fullInvoice) ||
        pendingResendFromWeb));

  const canShowRegisterPayment =
    Boolean(fullInvoice) &&
    hasPermission("finance", "create") &&
    canRegisterFinancialPayment(toInvoiceLike(fullInvoice!)) &&
    !isPuePartiallyPaid(fullInvoice!);

  const linkedTripId = fullInvoice?.trips[0]?.tripId;
  const linkedBillingScope = parseInvoiceBillingScope(
    fullInvoice?.trips[0]?.billingScope,
  );
  /** Flete principal o CFDI de desplazamiento en falso — ambos pueden pedir gate trip. */
  const isFreightLinkedInvoice =
    linkedBillingScope === "primary_transport" ||
    linkedBillingScope === "false_trip";
  const { data: linkedTrip } = useTrip(linkedTripId ?? "", {
    enabled: Boolean(isStamped && isFreightLinkedInvoice && linkedTripId),
  });
  const parentInvoiceId = fullInvoice?.parentInvoiceId ?? null;
  const { data: parentInvoiceForPartial } = useInvoice(parentInvoiceId ?? "", {
    enabled: Boolean(
      variant === "buttons" &&
        isStamped &&
        parentInvoiceId &&
        canAdminManagerFiscal,
    ),
  });
  /** Original aún vigente: no elevar Sustituir en la sustituta (parcial). */
  const parentCancelStillOpen =
    Boolean(parentInvoiceId) &&
    (parentInvoiceForPartial?.status === "stamped" ||
      parentInvoiceForPartial?.status === "cancellation_pending");
  const hasActiveReplacement = Boolean(fullInvoice?.activeReplacement);
  const replacementIsStamped =
    fullInvoice?.activeReplacement?.status === "stamped";
  /**
   * Viaje en falso + CFDI de flete CP: camino es Cancelar (ADR-0079), no Sustituir 04.
   * CFDI mismo scope `false_trip`: no ocultar por outcome — respeta canSubstituteInvoice.
   */
  const hideSubstituteForFalseTrip =
    linkedTrip?.operationalOutcome === "false_trip" &&
    linkedBillingScope === "primary_transport";
  /** Post-cancel: no empujar / no mostrar Sustituir; el camino es Cancelar. */
  const hideSubstituteForPostCancel = linkedTrip?.status === "cancelled";
  /** Parcial: no re-sustituir; el camino es resume cancel del original. */
  const hideSubstituteForPartial =
    hasActiveReplacement || parentCancelStillOpen;
  const hideSubstitute =
    hideSubstituteForFalseTrip ||
    hideSubstituteForPostCancel ||
    hideSubstituteForPartial;

  const needsFalseTripCancel =
    linkedBillingScope === "primary_transport" &&
    Boolean(linkedTrip?.invoicing) &&
    shouldShowFalseTripCancelCfdiBanner({
      operationalOutcome: linkedTrip!.operationalOutcome,
      requiresFiscalAttention: Boolean(linkedTrip!.requiresFiscalAttention),
      invoicing: linkedTrip!.invoicing,
    });

  const needsPostCancelCancel =
    Boolean(linkedTrip?.requiresFiscalAttention) &&
    linkedTrip?.status === "cancelled" &&
    linkedTrip?.operationalOutcome !== "false_trip";

  const canShowSubstitute =
    isStamped &&
    Boolean(fullInvoice?.canSubstituteInvoice) &&
    canExecute &&
    canAdminManagerFiscal &&
    !hideSubstitute;

  const hasRegisteredCobros =
    Boolean(fullInvoice) &&
    ((fullInvoice!.totalPaid ?? 0) > 0 || (fullInvoice!.payments?.length ?? 0) > 0);

  /**
   * Prefer API flag; if absent (mocks viejos), bloquear cuando ya hay cobros.
   */
  const isCancelEligible =
    fullInvoice?.canCancelInvoice !== undefined
      ? fullInvoice.canCancelInvoice
      : !hasRegisteredCobros;

  const showBlockedSubstitute =
    isStamped &&
    canExecute &&
    canAdminManagerFiscal &&
    !hideSubstitute &&
    Boolean(fullInvoice) &&
    !fullInvoice!.canSubstituteInvoice &&
    hasRegisteredCobros;

  /**
   * A1-10 / artboard Detalle: la acción principal vive solo en «Qué sigue».
   * No elevar Sustituir en el header (Descargar · Enviar/Reenviar · Más).
   */
  const elevateSubstitutePrimary = false;
  const hideSubstituteInHeader =
    omitSubstituteFromHeader || elevateSubstitutePrimary;

  const canShowCancel =
    cancelAvailableForStatus &&
    canExecute &&
    canAdminManagerFiscal &&
    isCancelEligible;

  const showBlockedCancel =
    cancelAvailableForStatus &&
    canExecute &&
    canAdminManagerFiscal &&
    Boolean(fullInvoice) &&
    !isCancelEligible &&
    hasRegisteredCobros;

  /**
   * F6 / RL2 — Contador: Sustituir·Cancelar no se ocultan; inactivos con dueño.
   * Sin inventar permiso: solo UI.
   */
  const showOwnedFiscalInactive =
    variant === "buttons" &&
    canExecute &&
    !canAdminManagerFiscal &&
    isStampedLike &&
    Boolean(fullInvoice) &&
    !hideSubstitute;

  /** Eleva Cancelar cuando false_trip o post-cancel piden cancelar el flete (no Sustituir). */
  const elevateCancelPrimary =
    variant === "buttons" &&
    (needsFalseTripCancel || needsPostCancelCancel) &&
    (canShowCancel || showBlockedCancel);

  /**
   * F3: resume-substitution-cancel solo paso 2 (stamped + hijo timbrado).
   * T-4: hijo en `stamping` no es cancelación fallida.
   * cancellation_pending → Consultar en el SAT desde Qué sigue (sat-status),
   * salvo rechazo del receptor con reenvío permitido (mismo folio).
   */
  const canShowResumeCancel =
    (isStamped || pendingResendFromWeb) &&
    canExecute &&
    canAdminManagerFiscal &&
    replacementIsStamped &&
    Boolean(fullInvoice);

  /** Eleva CTA de reclaim cuando hay sustitución parcial (A-73). */
  const elevateResumeCancelPrimary =
    variant === "buttons" && canShowResumeCancel;

  const isResumeCancelBlocked =
    fullInvoice?.satCancellationStatus === "requesting" &&
    fullInvoice.cancellationReclaimAllowed !== true;
  const resumeCancelCtaLabel = hintCopy.substitutionCancelPendingCta;

  /** HS-51 — PUE sin cobros con el mes cerrado: las opciones de «Más» lo dicen. */
  const closedDeadline = fullInvoice ? closedPueDeadline(fullInvoice) : null;
  const registerPaymentLabel = closedDeadline
    ? invoicingCopy.detail.pueCollection.registerMonthCta(
        pueDeadlineMonth(closedDeadline),
      )
    : actionsCopy.registerPayment;

  const openCancelBlockedFeedback = () => {
    setCancelBlockedDialogOpen(true);
    toast({
      variant: "destructive",
      title: actionsCopy.cancelBlockedTitle,
      description: actionsCopy.cancelBlocked,
    });
  };

  const scrollToInvoicePayments = () => {
    document
      .getElementById("invoice-payments")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const canShowExport = Boolean(fullInvoice) && isStampedLike && canExport;

  const canShowSendByEmail = isStamped && canExecute;
  /** F3: visible solo timbrada; si no hay permiso de execute no aparece. */
  const showSendDisabledNotStamped =
    variant === "buttons" && canExecute && !isStamped;
  const alreadySentByEmail = Boolean(fullInvoice?.dispatchSentAt);
  const sendByEmailLabel = alreadySentByEmail
    ? actionsCopy.resendByEmail
    : actionsCopy.sendByEmail;

  const fiscal = useTripFiscalSheets({
    invoiceTripRefs: fullInvoice?.trips ?? [],
    enableAutoRestamp: variant === "buttons",
    onStampSuccess: onActionComplete,
    onStampSuccessToast:
      variant === "buttons" && canShowSendByEmail
        ? () => {
            toast({
              variant: "success",
              title: sendCopy.stampSuccessTitle,
              action: {
                label: sendCopy.stampSuccessAction,
                onClick: () => openSendDialogRef.current(),
              },
            });
          }
        : undefined,
    getStampErrorDescription: describeStampError,
    invoiceReceiver: fullInvoice ?? null,
  });

  openSendDialogRef.current = () => setSendDialogOpen(true);

  const isLoading =
    deleting || fiscal.isStampBusy || openingPdf || downloadingXml;

  const navigateToRegisterCollection = (invoice: Invoice) => {
    navigate(
      buildRegisterCollectionPath({
        channel: "with_invoice",
        invoiceId: invoice.id,
        receiverRfc: invoice.receiverRfc,
        from: `/invoices/${invoice.id}`,
      }),
    );
  };

  const openOverlayWithSnapshot = useCallback((
    invoice: Invoice,
    kind: "cancel" | "substitute",
    options?: { mode?: SubstituteInvoiceMode },
  ) => {
    setOverlayInvoice(invoice);
    if (kind === "cancel") setCancelDialogOpen(true);
    if (kind === "substitute") {
      setSubstituteMode(
        options?.mode ?? (substitutePueToPpd ? "pue_to_ppd" : "default"),
      );
      setSubstituteSheetOpen(true);
    }
  }, [substitutePueToPpd]);

  const handleOverlayOpenChange = (
    kind: "cancel" | "substitute",
    open: boolean,
  ) => {
    if (kind === "cancel") setCancelDialogOpen(open);
    if (kind === "substitute") setSubstituteSheetOpen(open);
    if (!open) {
      setOverlayInvoice(null);
      onActionComplete?.();
    }
  };

  useEffect(() => {
    onStampingChange?.(fiscal.isStampBusy);
  }, [onStampingChange, fiscal.isStampBusy]);

  useEffect(() => {
    if (variant !== "buttons" || !onBusyChange) return;
    const busy =
      cancelDialogOpen ||
      substituteSheetOpen ||
      resumeCancelDialogOpen ||
      sendDialogOpen ||
      fiscal.isStampBusy;
    if (lastBusyRef.current === busy) return;
    lastBusyRef.current = busy;
    onBusyChange(busy);
  }, [
    variant,
    onBusyChange,
    cancelDialogOpen,
    substituteSheetOpen,
    resumeCancelDialogOpen,
    sendDialogOpen,
    fiscal.isStampBusy,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (
      !openResumeCancelRequestKey ||
      openResumeCancelRequestKey === lastOpenResumeCancelKeyRef.current
    ) {
      return;
    }
    lastOpenResumeCancelKeyRef.current = openResumeCancelRequestKey;
    if (canShowResumeCancel && !isResumeCancelBlocked) {
      setResumeCancelDialogOpen(true);
    }
  }, [
    variant,
    openResumeCancelRequestKey,
    canShowResumeCancel,
    isResumeCancelBlocked,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (!openSubstituteRequestKey || openSubstituteRequestKey === lastOpenSubstituteKeyRef.current) {
      return;
    }
    lastOpenSubstituteKeyRef.current = openSubstituteRequestKey;
    if (canShowSubstitute && fullInvoice) {
      openOverlayWithSnapshot(fullInvoice, "substitute");
      return;
    }
    if (showBlockedSubstitute) {
      toast({
        variant: "destructive",
        title: actionsCopy.substituteBlockedTitle,
        description: actionsCopy.substituteBlocked,
      });
    }
  }, [
    variant,
    openSubstituteRequestKey,
    canShowSubstitute,
    showBlockedSubstitute,
    fullInvoice,
    substitutePueToPpd,
    toast,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (
      !openSubstitutePueToPpdRequestKey ||
      openSubstitutePueToPpdRequestKey === lastOpenSubstitutePueKeyRef.current
    ) {
      return;
    }
    lastOpenSubstitutePueKeyRef.current = openSubstitutePueToPpdRequestKey;
    if (canShowSubstitute && fullInvoice) {
      openOverlayWithSnapshot(fullInvoice, "substitute", {
        mode: "pue_to_ppd",
      });
      return;
    }
    if (showBlockedSubstitute) {
      toast({
        variant: "destructive",
        title: actionsCopy.substituteBlockedTitle,
        description: actionsCopy.substituteBlocked,
      });
    }
  }, [
    variant,
    openSubstitutePueToPpdRequestKey,
    canShowSubstitute,
    showBlockedSubstitute,
    fullInvoice,
    toast,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (
      !openSubstituteRealFormRequestKey ||
      openSubstituteRealFormRequestKey ===
        lastOpenSubstituteRealFormKeyRef.current
    ) {
      return;
    }
    lastOpenSubstituteRealFormKeyRef.current = openSubstituteRealFormRequestKey;
    if (canShowSubstitute && fullInvoice) {
      openOverlayWithSnapshot(fullInvoice, "substitute", {
        mode: "pue_real_form",
      });
      return;
    }
    if (showBlockedSubstitute) {
      toast({
        variant: "destructive",
        title: actionsCopy.substituteBlockedTitle,
        description: actionsCopy.substituteBlocked,
      });
    }
  }, [
    variant,
    openSubstituteRealFormRequestKey,
    openOverlayWithSnapshot,
    canShowSubstitute,
    showBlockedSubstitute,
    fullInvoice,
    toast,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (!openCancelRequestKey || openCancelRequestKey === lastOpenCancelKeyRef.current) {
      return;
    }
    lastOpenCancelKeyRef.current = openCancelRequestKey;
    if (canShowCancel && fullInvoice) {
      openOverlayWithSnapshot(fullInvoice, "cancel");
      return;
    }
    if (showBlockedCancel) {
      openCancelBlockedFeedback();
    }
  }, [
    variant,
    openCancelRequestKey,
    canShowCancel,
    showBlockedCancel,
    fullInvoice,
    toast,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (!openSendRequestKey || openSendRequestKey === lastOpenSendKeyRef.current) {
      return;
    }
    lastOpenSendKeyRef.current = openSendRequestKey;
    if (canShowSendByEmail) {
      setSendDialogOpen(true);
    }
  }, [variant, openSendRequestKey, canShowSendByEmail]);

  const folioCombined = `${invoiceSerie}-${invoiceFolio}`;

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: DROPDOWN MODE (para InvoiceTable / InvoiceCard)
  // ══════════════════════════════════════════════════════════════════════════

  if (variant === "dropdown") {
    return (
      <>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Abrir menú de acciones</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {onView && (
              <DropdownMenuItem onClick={() => onView(invoiceId)}>
                <Eye className="mr-2 h-4 w-4" />
                Ver detalles
              </DropdownMenuItem>
            )}

            {isDraft && canUpdate && (
              <DropdownMenuItem onClick={() => navigate(`/invoices/${invoiceId}/edit`)}>
                <Pencil className="mr-2 h-4 w-4" />
                Editar borrador
              </DropdownMenuItem>
            )}

            {isDraft && canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    if (onDelete) {
                      onDelete(invoiceId);
                    } else {
                      setDeleteDialogOpen(true);
                    }
                  }}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  {actionsCopy.deleteDraft}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Delete dialog (usado cuando no se pasa onDelete externo) */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar este borrador?</AlertDialogTitle>
              <AlertDialogDescription>
                La factura <strong>{folioCombined}</strong> será eliminada
                permanentemente. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <DraftDeleteRateNotice invoiceId={invoiceId} />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteInvoice(invoiceId)}
                className="bg-destructive hover:bg-destructive/90"
              >
                {deleting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Eliminar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: BUTTONS MODE (para InvoiceDetailPage)
  // ══════════════════════════════════════════════════════════════════════════

  const primaryIsStamp = isDraft && canCreate && canExecute;
  const primaryIsPayment = canShowRegisterPayment && Boolean(fullInvoice);
  /**
   * FA6 (`Operate-Facturacion-Detalle` / `-Estados`): el encabezado es igual en
   * todos los estados (Descargar ▾ · Enviar · Más); la única acción sólida vive
   * en «Qué sigue». Registrar cobro queda en «Más».
   */
  const paymentIsSecondary = primaryIsPayment;
  const hasDownloadMenu = canShowExport && Boolean(fullInvoice);
  const hasStampedXml =
    Boolean(fullInvoice) &&
    (fullInvoice!.hasStampedXml ?? Boolean(fullInvoice!.xmlContent));
  const hasTertiaryInMore =
    (isDraft && (canUpdate || canDelete)) ||
    showOwnedFiscalInactive ||
    (showBlockedSubstitute && !hideSubstituteInHeader) ||
    (canShowSubstitute && Boolean(fullInvoice) && !hideSubstituteInHeader) ||
    (showBlockedCancel && !elevateCancelPrimary) ||
    (canShowCancel && !elevateCancelPrimary);
  const hasMoreMenu = hasTertiaryInMore || paymentIsSecondary;

  const hasToolbar =
    primaryIsStamp ||
    showRetryStamp ||
    elevateCancelPrimary ||
    elevateResumeCancelPrimary ||
    canShowSendByEmail ||
    showSendDisabledNotStamped ||
    hasDownloadMenu ||
    hasMoreMenu;

  if (!hasToolbar) return null;

  const serieFolio = folioCombined;
  /** El toque que cierra «Más» no debe timbrar (el menú ya no bloquea la página). */
  const stampButtonClass = moreMenuOpen ? "pointer-events-none" : undefined;
  const moreHasMobileOverflow = paymentIsSecondary;
  const moreHasSubstituteItem =
    (showBlockedSubstitute ||
      (canShowSubstitute && Boolean(fullInvoice))) &&
    !hideSubstituteInHeader;
  const moreHasCancelItem =
    (showBlockedCancel || canShowCancel) && !elevateCancelPrimary;
  const moreHasEditDraft = isDraft && canUpdate;
  const moreHasItemsBeforeCancel =
    moreHasMobileOverflow || moreHasEditDraft || moreHasSubstituteItem;

  const registerPaymentItem =
    paymentIsSecondary && fullInvoice ? (
      <DropdownMenuItem
        disabled={isLoading}
        onSelect={() => navigateToRegisterCollection(fullInvoice)}
      >
        <DollarSign className="mr-2 h-4 w-4" />
        {registerPaymentLabel}
      </DropdownMenuItem>
    ) : null;

  return (
    <>
      <div className="flex max-w-full flex-wrap items-center justify-end gap-2 xl:flex-nowrap">
        {primaryIsStamp && stampDisabledReason ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  aria-label={`${actionsCopy.stamp}: ${stampDisabledReason}`}
                >
                  <Stamp className="mr-2 h-4 w-4" />
                  {actionsCopy.stamp}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-left">
              {stampDisabledReason}
            </TooltipContent>
          </Tooltip>
        ) : primaryIsStamp ? (
          <Button
            variant="outline"
            size="sm"
            className={stampButtonClass}
            onClick={() => void fiscal.requestStamp(invoiceId)}
            disabled={isLoading}
          >
            {fiscal.isStampBusy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Stamp className="mr-2 h-4 w-4" />
            )}
            {fiscal.isStamping ? actionsCopy.stamping : actionsCopy.stamp}
          </Button>
        ) : null}

        {showRetryStamp ? (
          <Button
            variant="outline"
            size="sm"
            className={stampButtonClass}
            onClick={() => fiscal.retryStamp(invoiceId)}
            disabled={isLoading}
          >
            {fiscal.isStamping ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Stamp className="mr-2 h-4 w-4" />
            )}
            {fiscal.isStamping ? actionsCopy.stamping : actionsCopy.retryStamp}
          </Button>
        ) : null}

        {elevateSubstitutePrimary && showBlockedSubstitute ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  aria-label={actionsCopy.substituteBlockedTitle}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  {actionsCopy.substitute}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-left">
              {actionsCopy.substituteBlocked}
            </TooltipContent>
          </Tooltip>
        ) : null}

        {elevateSubstitutePrimary && canShowSubstitute && fullInvoice ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => openOverlayWithSnapshot(fullInvoice, "substitute")}
            disabled={isLoading}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            {actionsCopy.substitute}
          </Button>
        ) : null}

        {elevateCancelPrimary && showBlockedCancel ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  aria-label={actionsCopy.cancelBlockedTitle}
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  {actionsCopy.cancel}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-left">
              {actionsCopy.cancelBlocked}
            </TooltipContent>
          </Tooltip>
        ) : null}

        {elevateCancelPrimary && canShowCancel && fullInvoice ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => openOverlayWithSnapshot(fullInvoice, "cancel")}
            disabled={isLoading}
          >
            <XCircle className="mr-2 h-4 w-4" />
            {actionsCopy.cancel}
          </Button>
        ) : null}

        {elevateResumeCancelPrimary && fullInvoice ? (
          isResumeCancelBlocked ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled
                    aria-label={
                      hintCopy.substitutionCancelPendingRequestingHelper
                    }
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    {resumeCancelCtaLabel}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-left">
                {hintCopy.substitutionCancelPendingRequestingHelper}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResumeCancelDialogOpen(true)}
              disabled={isLoading || resumeCancelDialogOpen}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              {resumeCancelCtaLabel}
            </Button>
          )
        ) : null}

        {hasDownloadMenu && fullInvoice ? (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1"
                disabled={isLoading}
              >
                {openingPdf || downloadingXml ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {openingPdf
                  ? actionsCopy.downloadGenerating
                  : actionsCopy.downloadMenu}
                <ChevronDown className="h-4 w-4 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                disabled={isLoading || openingPdf}
                onSelect={() =>
                  openPdf({
                    id: fullInvoice.id,
                    serieFolio,
                  })
                }
              >
                {openingPdf ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                {invoicingCopy.detail.header.pdf}
              </DropdownMenuItem>
              {hasStampedXml ? (
                <DropdownMenuItem
                  disabled={isLoading || downloadingXml}
                  onSelect={() =>
                    downloadXml({
                      id: fullInvoice.id,
                      serieFolio,
                    })
                  }
                >
                  {downloadingXml ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileCode className="mr-2 h-4 w-4" />
                  )}
                  {invoicingCopy.detail.header.xml}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {canShowSendByEmail ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSendDialogOpen(true)}
            disabled={isLoading}
            data-help-anchor="send-enviar-factura"
          >
            <Mail className="mr-2 h-4 w-4" />
            {sendByEmailLabel}
          </Button>
        ) : null}

        {showSendDisabledNotStamped ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button variant="outline" size="sm" disabled>
                  <Mail className="mr-2 h-4 w-4" />
                  {actionsCopy.sendByEmail}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-left">
              {sendCopy.disabledNotStamped}
            </TooltipContent>
          </Tooltip>
        ) : null}

        {hasMoreMenu ? (
          <DropdownMenu
            modal={false}
            open={moreMenuOpen}
            onOpenChange={setMoreMenuOpen}
          >
            {/* HS-43: siempre abre; durante un timbrado se apagan sus opciones. */}
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1">
                <MoreHorizontal className="h-4 w-4" />
                <span>{actionsCopy.moreActions}</span>
                <ChevronDown className="h-4 w-4 opacity-70" />
                <span className="sr-only">{actionsCopy.moreActionsSrOnly}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {closedDeadline ? null : registerPaymentItem}

              {moreHasEditDraft ? (
                <>
                  {moreHasMobileOverflow ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem
                    onSelect={() => navigate(`/invoices/${invoiceId}/edit`)}
                    disabled={isLoading}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    {actionsCopy.editDraft}
                  </DropdownMenuItem>
                </>
              ) : null}

              {showOwnedFiscalInactive ? (
                <DropdownMenuItem
                  disabled
                  aria-label={`${actionsCopy.substituteCancelOwned}. ${actionsCopy.ownerHintAdminManager}`}
                  className="flex flex-col items-start gap-0.5 opacity-60"
                >
                  <span className="inline-flex items-center">
                    <RefreshCw className="mr-2 h-4 w-4" />
                    {actionsCopy.substituteCancelOwned}
                  </span>
                  <span className="pl-6 text-xs text-muted-foreground">
                    {actionsCopy.ownerHintAdminManager}
                  </span>
                </DropdownMenuItem>
              ) : null}

              {showBlockedSubstitute && !hideSubstituteInHeader ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block w-full">
                      <DropdownMenuItem
                        disabled
                        aria-label={actionsCopy.substituteBlockedTitle}
                        className="w-full"
                      >
                        <RefreshCw className="mr-2 h-4 w-4" />
                        {actionsCopy.substitute}
                      </DropdownMenuItem>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-xs text-left">
                    {actionsCopy.substituteBlocked}
                  </TooltipContent>
                </Tooltip>
              ) : null}

              {canShowSubstitute && fullInvoice && !hideSubstituteInHeader ? (
                <DropdownMenuItem
                  disabled={isLoading}
                  onSelect={() => {
                    // Diferir apertura tras cerrar el menú (sheet-from-menu-focus).
                    setTimeout(
                      () => openOverlayWithSnapshot(fullInvoice, "substitute"),
                      0,
                    );
                  }}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  {closedDeadline
                    ? invoicingCopy.detail.whatNext.pueOverdueCta
                    : actionsCopy.substitute}
                </DropdownMenuItem>
              ) : null}

              {closedDeadline ? registerPaymentItem : null}

              {showBlockedCancel && !elevateCancelPrimary ? (
                <>
                  {moreHasItemsBeforeCancel ? (
                    <DropdownMenuSeparator />
                  ) : null}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block w-full">
                        <DropdownMenuItem
                          disabled
                          aria-label={actionsCopy.cancelBlockedTitle}
                          className="w-full text-destructive focus:text-destructive focus:bg-destructive/10"
                        >
                          <XCircle className="mr-2 h-4 w-4" />
                          {actionsCopy.cancel}
                        </DropdownMenuItem>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="left" className="max-w-xs text-left">
                      {actionsCopy.cancelBlocked}
                    </TooltipContent>
                  </Tooltip>
                </>
              ) : null}

              {canShowCancel && !elevateCancelPrimary ? (
                <>
                  {moreHasItemsBeforeCancel ? (
                    <DropdownMenuSeparator />
                  ) : null}
                  <DropdownMenuItem
                    disabled={isLoading}
                    onSelect={() => {
                      if (fullInvoice) {
                        openOverlayWithSnapshot(fullInvoice, "cancel");
                      }
                    }}
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    {actionsCopy.cancel}
                  </DropdownMenuItem>
                </>
              ) : null}

              {isDraft && canDelete ? (
                <>
                  {moreHasEditDraft ||
                  moreHasSubstituteItem ||
                  moreHasCancelItem ? (
                    <DropdownMenuSeparator />
                  ) : null}
                  <DropdownMenuItem
                    disabled={isLoading || deleting}
                    onSelect={() => setDeleteDialogOpen(true)}
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                  >
                    {deleting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="mr-2 h-4 w-4" />
                    )}
                    {actionsCopy.deleteDraft}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* DIALOGS                                                                */}
      {/* ══════════════════════════════════════════════════════════════════════ */}

      {/* Delete confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este borrador?</AlertDialogTitle>
            <AlertDialogDescription>
              La factura <strong>{folioCombined}</strong> será eliminada
              permanentemente. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <DraftDeleteRateNotice invoiceId={invoiceId} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteInvoice(invoiceId)}
              className="bg-destructive hover:bg-destructive/90"
            >
              {deleting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel dialog — solo camino elegible (sin cobros). */}
      {overlayInvoice && cancelDialogOpen && canShowCancel ? (
        <CancelInvoiceDialog
          invoiceId={invoiceId}
          open={cancelDialogOpen}
          defaultCancellationCode={
            hideSubstitute ? "03" : undefined
          }
          hasRegisteredPayments={hasRegisteredCobros}
          contextLine={`${overlayInvoice.receiverName} · ${overlayInvoice.serie}-${overlayInvoice.folio}`}
          onRequestSubstitute={() => {
            handleOverlayOpenChange("cancel", false);
            if (overlayInvoice) {
              openOverlayWithSnapshot(overlayInvoice, "substitute");
            }
          }}
          onOpenChange={(open) => handleOverlayOpenChange("cancel", open)}
        />
      ) : null}

      {/* Hard-block cancel con cobros (PD1 / PD7) */}
      <AlertDialog
        open={cancelBlockedDialogOpen}
        onOpenChange={setCancelBlockedDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {actionsCopy.cancelBlockedTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {actionsCopy.cancelBlocked}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel>
              {actionsCopy.cancelBlockedDismiss}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setCancelBlockedDialogOpen(false);
                scrollToInvoicePayments();
              }}
            >
              {actionsCopy.cancelBlockedViewPayments}
            </AlertDialogAction>
            {canReadFinanceCobros ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCancelBlockedDialogOpen(false);
                  navigate("/finance/payments");
                }}
              >
                {actionsCopy.cancelBlockedGoToCobros}
              </Button>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Substitute stamped invoice (SAT 01) */}
      {overlayInvoice && substituteSheetOpen && (
        <SubstituteInvoiceSheet
          invoice={overlayInvoice}
          open={substituteSheetOpen}
          mode={substituteMode}
          focusSection={substituteFocus}
          onRegisterCollection={() =>
            navigateToRegisterCollection(overlayInvoice)
          }
          onOpenChange={(open) => {
            if (!open) setSubstituteMode("default");
            handleOverlayOpenChange("substitute", open);
          }}
        />
      )}

      {canShowResumeCancel && fullInvoice ? (
        <ResumeSubstitutionCancelDialog
          invoiceId={invoiceId}
          open={resumeCancelDialogOpen}
          onOpenChange={setResumeCancelDialogOpen}
          defaultReason={fullInvoice.cancellationReason}
          mode="resume"
        />
      ) : null}

      {variant === "buttons" && canShowSendByEmail && fullInvoice ? (
        <FinanceDispatchConfirmSheet
          open={sendDialogOpen}
          onOpenChange={setSendDialogOpen}
          mode={alreadySentByEmail ? "resend" : "send"}
          documents={[
            {
              documentKind: "invoice",
              id: fullInvoice.id,
              clientId: null,
              clientName: fullInvoice.receiverName,
              receiverRfc: fullInvoice.receiverRfc,
              folioLabel: `${fullInvoice.serie}-${fullInvoice.folio}`,
              amount: fullInvoice.total,
              currency: fullInvoice.currency || "MXN",
              stampedAt: fullInvoice.stampedAt ?? fullInvoice.issuedAt,
              dispatchSentAt: fullInvoice.dispatchSentAt,
              groupKey: `rfc:${fullInvoice.receiverRfc.trim().toUpperCase()}`,
              relatedInvoices: [],
              howItSends: "confirm",
              billingSchemeId: null,
              billingSchemeName: null,
              nextCutAt: null,
              lastDispatchError: null,
              lastDispatch: null,
            } satisfies DispatchDocumentItem,
          ]}
          onBatchComplete={() => {
            onActionComplete?.();
          }}
        />
      ) : null}

      {fiscal.sheets}
    </>
  );
}

export default InvoiceActions;
