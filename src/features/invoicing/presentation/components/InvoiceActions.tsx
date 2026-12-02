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

import { useEffect, useRef, useState } from "react";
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
import { parseInvoiceBillingScope, toInvoiceLike } from "@features/invoicing/domain";
import { useTrip } from "@features/trips/application";
import {
  describeStampApiError,
  useTripFiscalSheets,
} from "@features/trips/presentation/components/trip-fiscal";
import { shouldShowFalseTripCancelCfdiBanner } from "@features/trips/presentation/helpers/shouldShowFalseTripCancelCfdiBanner";
import { buildRegisterCollectionPath } from "@features/finance/application";
import { FinanceDispatchConfirmSheet } from "@features/finance/presentation/components";
import { CancelInvoiceDialog } from "./CancelInvoiceDialog";
import { ResumeSubstitutionCancelDialog } from "./ResumeSubstitutionCancelDialog";
import { SubstituteInvoiceSheet } from "./SubstituteInvoiceSheet";
import type {
  InvoiceStatus,
  Invoice,
  DispatchDocumentItem,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const actionsCopy = invoicingCopy.detail.actions;
const hintCopy = invoicingCopy.detail.hint;
const sendCopy = invoicingCopy.send;

// ============================================================================
// TYPES
// ============================================================================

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
   * Incrementar desde follow-through para abrir el formulario único de cobro
   * (misma precarga que la toolbar).
   */
  openPaymentRequestKey?: number;
  /**
   * Incrementar desde el banner de sustitución parcial para abrir
   * ResumeSubstitutionCancelDialog (reintento cancel original · solo paso 2).
   */
  openResumeCancelRequestKey?: number;
  /**
   * F3 FA9 — abrir Sustituir con defaults PUE→PPD.
   */
  substitutePueToPpd?: boolean;
  /**
   * Incrementar desde Qué sigue para abrir Sustituir con defaults PUE→PPD.
   */
  openSubstitutePueToPpdRequestKey?: number;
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
  openSubstituteRequestKey = 0,
  openCancelRequestKey = 0,
  openSendRequestKey = 0,
  openPaymentRequestKey = 0,
  openResumeCancelRequestKey = 0,
  substitutePueToPpd = false,
  openSubstitutePueToPpdRequestKey = 0,
}: InvoiceActionsProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const role = useRole();

  // ── Dialog states ─────────────────────────────────────────────────────────

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelBlockedDialogOpen, setCancelBlockedDialogOpen] = useState(false);
  const [substituteSheetOpen, setSubstituteSheetOpen] = useState(false);
  const [substitutePueToPpdActive, setSubstitutePueToPpdActive] =
    useState(false);
  const [resumeCancelDialogOpen, setResumeCancelDialogOpen] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const openSendDialogRef = useRef<() => void>(() => {});
  /** Snapshot frozen while payment/cancel/substitute overlays are open. */
  const [overlayInvoice, setOverlayInvoice] = useState<Invoice | null>(null);
  const lastBusyRef = useRef(false);
  const lastOpenResumeCancelKeyRef = useRef(0);
  const lastOpenSubstituteKeyRef = useRef(0);
  const lastOpenSubstitutePueKeyRef = useRef(0);
  const lastOpenCancelKeyRef = useRef(0);
  const lastOpenSendKeyRef = useRef(0);
  const lastOpenPaymentKeyRef = useRef(0);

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
  const isStampedLike =
    invoiceStatus === "stamped" || invoiceStatus === "cancellation_pending";

  const canShowRegisterPayment =
    Boolean(fullInvoice) &&
    canExecute &&
    canRegisterFinancialPayment(toInvoiceLike(fullInvoice!));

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

  const tripNeedsFiscalAttention =
    Boolean(linkedTrip?.requiresFiscalAttention) && !hideSubstitute;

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

  /** Eleva Sustituir fuera de «Más» cuando el viaje pide continuidad fiscal mid-trip. */
  const elevateSubstitutePrimary =
    variant === "buttons" &&
    tripNeedsFiscalAttention &&
    !hasActiveReplacement &&
    !parentCancelStillOpen &&
    (canShowSubstitute || showBlockedSubstitute);

  const canShowCancel =
    isStampedLike &&
    canExecute &&
    canAdminManagerFiscal &&
    isCancelEligible;

  const showBlockedCancel =
    isStampedLike &&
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
   * F3: resume-substitution-cancel solo paso 2 (stamped + activeReplacement).
   * cancellation_pending → Consultar en el SAT desde Qué sigue (sat-status).
   */
  const canShowResumeCancel =
    isStamped &&
    canExecute &&
    canAdminManagerFiscal &&
    hasActiveReplacement &&
    Boolean(fullInvoice);

  /** Eleva CTA de reclaim cuando hay sustitución parcial (A-73). */
  const elevateResumeCancelPrimary =
    variant === "buttons" && canShowResumeCancel;

  const isResumeCancelRequesting =
    fullInvoice?.satCancellationStatus === "requesting";
  const resumeCancelCtaLabel = hintCopy.substitutionCancelPendingCta;

  /** Q35 / fase B: deshabilitar Registrar cobro en Más (salvo path Sustituir). */
  const pueOverdueBlocksPayment =
    fullInvoice?.pueCollection?.phase === "overdue_unpaid";
  const paymentDisabledReason = pueOverdueBlocksPayment
    ? invoicingCopy.detail.puePhaseB.registerDisabledReason
    : null;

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

  const elevateFiscalPrimary =
    elevateSubstitutePrimary ||
    elevateCancelPrimary ||
    elevateResumeCancelPrimary;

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
    getStampErrorDescription: describeStampApiError,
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

  const openOverlayWithSnapshot = (
    invoice: Invoice,
    kind: "cancel" | "substitute",
    options?: { pueToPpd?: boolean },
  ) => {
    setOverlayInvoice(invoice);
    if (kind === "cancel") setCancelDialogOpen(true);
    if (kind === "substitute") {
      setSubstitutePueToPpdActive(
        Boolean(options?.pueToPpd || substitutePueToPpd),
      );
      setSubstituteSheetOpen(true);
    }
  };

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
    if (canShowResumeCancel && !isResumeCancelRequesting) {
      setResumeCancelDialogOpen(true);
    }
  }, [
    variant,
    openResumeCancelRequestKey,
    canShowResumeCancel,
    isResumeCancelRequesting,
  ]);

  useEffect(() => {
    if (variant !== "buttons") return;
    if (!openSubstituteRequestKey || openSubstituteRequestKey === lastOpenSubstituteKeyRef.current) {
      return;
    }
    lastOpenSubstituteKeyRef.current = openSubstituteRequestKey;
    if (canShowSubstitute && fullInvoice) {
      openOverlayWithSnapshot(fullInvoice, "substitute", {
        pueToPpd: substitutePueToPpd,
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
      openOverlayWithSnapshot(fullInvoice, "substitute", { pueToPpd: true });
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

  useEffect(() => {
    if (variant !== "buttons") return;
    if (
      !openPaymentRequestKey ||
      openPaymentRequestKey === lastOpenPaymentKeyRef.current
    ) {
      return;
    }
    lastOpenPaymentKeyRef.current = openPaymentRequestKey;
    if (canShowRegisterPayment && fullInvoice) {
      navigateToRegisterCollection(fullInvoice);
    }
  }, [variant, openPaymentRequestKey, canShowRegisterPayment, fullInvoice]);

  const folioCombined = `${invoiceSerie}-${invoiceFolio}`;

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: DROPDOWN MODE (para InvoiceTable / InvoiceCard)
  // ══════════════════════════════════════════════════════════════════════════

  if (variant === "dropdown") {
    return (
      <>
        <DropdownMenu>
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
  /** Con atención fiscal, Sustituir/Cancelar es la única primaria; pago pasa a secundaria. */
  const paymentIsSecondary = primaryIsPayment && elevateFiscalPrimary;
  const paymentIsPrimary = primaryIsPayment && !elevateFiscalPrimary;
  const hasDownloadMenu = canShowExport && Boolean(fullInvoice);
  const hasStampedXml =
    Boolean(fullInvoice) &&
    (fullInvoice!.hasStampedXml ?? Boolean(fullInvoice!.xmlContent));
  const hasTertiaryInMore =
    (isDraft && (canUpdate || canDelete)) ||
    showOwnedFiscalInactive ||
    (showBlockedSubstitute && !elevateSubstitutePrimary) ||
    (canShowSubstitute && Boolean(fullInvoice) && !elevateSubstitutePrimary) ||
    (showBlockedCancel && !elevateCancelPrimary) ||
    (canShowCancel && !elevateCancelPrimary);
  /** Enviar / Descargar / pago secundario viven en «Más» bajo lg. */
  const hasResponsiveOverflow =
    canShowSendByEmail ||
    showSendDisabledNotStamped ||
    hasDownloadMenu ||
    paymentIsSecondary;
  const hasMoreMenu = hasTertiaryInMore || hasResponsiveOverflow;

  const hasToolbar =
    primaryIsStamp ||
    paymentIsPrimary ||
    elevateSubstitutePrimary ||
    elevateCancelPrimary ||
    elevateResumeCancelPrimary ||
    hasMoreMenu;

  if (!hasToolbar) return null;

  const serieFolio = folioCombined;
  const moreHasMobileOverflow =
    paymentIsSecondary ||
    canShowSendByEmail ||
    showSendDisabledNotStamped ||
    hasDownloadMenu;
  const moreHasSubstituteItem =
    (showBlockedSubstitute ||
      (canShowSubstitute && Boolean(fullInvoice))) &&
    !elevateSubstitutePrimary;
  const moreHasCancelItem =
    (showBlockedCancel || canShowCancel) && !elevateCancelPrimary;
  const moreHasEditDraft = isDraft && canUpdate;
  const moreHasItemsBeforeCancel =
    moreHasMobileOverflow || moreHasEditDraft || moreHasSubstituteItem;
  /** Separador solo visible bajo 2xl si lo único arriba es overflow compacto. */
  const cancelSeparatorClassName =
    moreHasMobileOverflow && !moreHasEditDraft && !moreHasSubstituteItem
      ? "2xl:hidden"
      : undefined;

  return (
    <>
      <div className="flex max-w-full flex-nowrap items-center justify-end gap-2">
        {primaryIsStamp ? (
          <Button
            variant="default"
            size="sm"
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

        {elevateSubstitutePrimary && showBlockedSubstitute ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  variant="default"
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
            variant="default"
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
                  variant="destructive"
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
            variant="destructive"
            size="sm"
            onClick={() => openOverlayWithSnapshot(fullInvoice, "cancel")}
            disabled={isLoading}
          >
            <XCircle className="mr-2 h-4 w-4" />
            {actionsCopy.cancel}
          </Button>
        ) : null}

        {elevateResumeCancelPrimary && fullInvoice ? (
          isResumeCancelRequesting ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    variant="default"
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
              variant="default"
              size="sm"
              onClick={() => setResumeCancelDialogOpen(true)}
              disabled={isLoading || resumeCancelDialogOpen}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              {resumeCancelCtaLabel}
            </Button>
          )
        ) : null}

        {paymentIsPrimary && fullInvoice ? (
          paymentDisabledReason ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button variant="default" size="sm" disabled>
                    <DollarSign className="mr-2 h-4 w-4" />
                    {actionsCopy.registerPayment}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-left">
                {paymentDisabledReason}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="default"
              size="sm"
              onClick={() => navigateToRegisterCollection(fullInvoice)}
              disabled={isLoading}
            >
              <DollarSign className="mr-2 h-4 w-4" />
              {actionsCopy.registerPayment}
            </Button>
          )
        ) : null}

        {paymentIsSecondary && fullInvoice ? (
          paymentDisabledReason ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="hidden 2xl:inline-flex">
                  <Button variant="outline" size="sm" disabled>
                    <DollarSign className="mr-2 h-4 w-4" />
                    {actionsCopy.registerPayment}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-left">
                {paymentDisabledReason}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="hidden 2xl:inline-flex"
              onClick={() => navigateToRegisterCollection(fullInvoice)}
              disabled={isLoading}
            >
              <DollarSign className="mr-2 h-4 w-4" />
              {actionsCopy.registerPayment}
            </Button>
          )
        ) : null}

        {canShowSendByEmail ? (
          <Button
            variant="outline"
            size="sm"
            className="hidden 2xl:inline-flex"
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
              <span className="hidden 2xl:inline-flex">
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

        {hasDownloadMenu && fullInvoice ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="hidden gap-1 2xl:inline-flex"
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

        {hasMoreMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={
                  hasTertiaryInMore
                    ? "gap-1"
                    : "gap-1 2xl:hidden"
                }
                disabled={isLoading}
              >
                <MoreHorizontal className="h-4 w-4" />
                <span>{actionsCopy.moreActions}</span>
                <ChevronDown className="h-4 w-4 opacity-70" />
                <span className="sr-only">{actionsCopy.moreActionsSrOnly}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {paymentIsSecondary && fullInvoice ? (
                paymentDisabledReason ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block w-full 2xl:hidden">
                        <DropdownMenuItem disabled>
                          <DollarSign className="mr-2 h-4 w-4" />
                          {actionsCopy.registerPayment}
                        </DropdownMenuItem>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="left" className="max-w-xs text-left">
                      {paymentDisabledReason}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <DropdownMenuItem
                    className="2xl:hidden"
                    disabled={isLoading}
                    onSelect={() => navigateToRegisterCollection(fullInvoice)}
                  >
                    <DollarSign className="mr-2 h-4 w-4" />
                    {actionsCopy.registerPayment}
                  </DropdownMenuItem>
                )
              ) : null}

              {canShowSendByEmail ? (
                <DropdownMenuItem
                  className="2xl:hidden"
                  disabled={isLoading}
                  onSelect={() => setSendDialogOpen(true)}
                  data-help-anchor="send-enviar-factura"
                >
                  <Mail className="mr-2 h-4 w-4" />
                  {sendByEmailLabel}
                </DropdownMenuItem>
              ) : null}

              {showSendDisabledNotStamped ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block w-full 2xl:hidden">
                      <DropdownMenuItem disabled>
                        <Mail className="mr-2 h-4 w-4" />
                        {actionsCopy.sendByEmail}
                      </DropdownMenuItem>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-xs text-left">
                    {sendCopy.disabledNotStamped}
                  </TooltipContent>
                </Tooltip>
              ) : null}

              {hasDownloadMenu && fullInvoice ? (
                <>
                  <DropdownMenuItem
                    className="2xl:hidden"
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
                      className="2xl:hidden"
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
                </>
              ) : null}

              {moreHasEditDraft ? (
                <>
                  {moreHasMobileOverflow ? (
                    <DropdownMenuSeparator className="2xl:hidden" />
                  ) : null}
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

              {showBlockedSubstitute && !elevateSubstitutePrimary ? (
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

              {canShowSubstitute && fullInvoice && !elevateSubstitutePrimary ? (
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
                  {actionsCopy.substitute}
                </DropdownMenuItem>
              ) : null}

              {showBlockedCancel && !elevateCancelPrimary ? (
                <>
                  {moreHasItemsBeforeCancel ? (
                    <DropdownMenuSeparator
                      className={cancelSeparatorClassName}
                    />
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
                    <DropdownMenuSeparator
                      className={cancelSeparatorClassName}
                    />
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
          pueToPpd={substitutePueToPpdActive}
          onOpenChange={(open) => {
            if (!open) setSubstitutePueToPpdActive(false);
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
