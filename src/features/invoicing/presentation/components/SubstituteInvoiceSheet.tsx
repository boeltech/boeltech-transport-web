import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import {
  FormFieldShell,
  FormValidationSummary,
  getFieldErrorAriaProps,
  RHFTextareaField,
} from "@shared/ui/form";
import { UnsavedChangesDialog } from "@shared/ui/form/UnsavedChangesDialog";
import { FormaPagoSelect } from "@features/catalogs/presentation/components";
import { buildRegisterCollectionPath } from "@features/finance/application";
import { usePermissions } from "@shared/permissions";
import { formatDayMonth } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { HintIcon } from "@shared/ui/hint-icon";
import { InvoiceNotesFormFields } from "./InvoiceNotesFormFields";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import {
  useSubstituteStampedInvoice,
  useResumeSubstitutionCancel,
  prefetchInvoiceLinkedTrips,
  buildStopsByIdFromCache,
  buildTripsByIdFromCache,
  findMissingTripCorrectionStopIds,
  useInvoiceLinkedTripsLoading,
  useInvoiceReceiverClientType,
  invoiceQueryKeys,
} from "@features/invoicing/application";
import { useOverlayMutationFeedback, useToast } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
} from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { resolveCancelMutationError } from "../helpers/resolveCancelMutationError";
import {
  closedPueDeadline,
  isCorrectedPueToCollect,
  PAYMENT_FORM_TO_BE_DEFINED,
  pueDeadlineMonth,
  type Invoice,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { PueSubstitutionDiff, PueSubstitutionSteps } from "./PueSubstitutionSummary";
import { SubstitutionAmountCorrectionsSection } from "./SubstitutionAmountCorrectionsSection";
import { SubstitutionConceptsSection } from "./SubstitutionConceptsSection";
import { SubstitutionCorrectionsSection } from "./SubstitutionCorrectionsSection";
import { SubstitutionTripCorrectionsSection } from "./SubstitutionTripCorrectionsSection";
import { SubstitutionTripAssignmentSection } from "./SubstitutionTripAssignmentSection";
import {
  SUBSTITUTION_SHEET_BODY_CLASS,
  SUBSTITUTION_SHEET_CONTENT_CLASS,
  SUBSTITUTION_SHEET_FOOTER_CLASS,
  SUBSTITUTION_SHEET_HEADER_CLASS,
  SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS,
} from "./substitutionSheetLayout";
import {
  buildSubstitutionCorrectionsDiff,
  defaultSubstituteInvoiceSheetValues,
  hasSubstitutionAmountDirtyFields,
  invoiceHasConcepts,
  isRealPaymentFormMissing,
  type SubstituteInvoiceMode,
  type SubstitutionCorrectionsDirtyFields,
  substituteInvoiceSheetSchema,
  type SubstituteInvoiceSheetValues,
  type TripCorrectionFormEntry,
} from "../validation/substitutionCorrectionsSchema";
import {
  formatSubstitutionPreflightMessage,
  runSubstitutionStopsPreflight,
} from "../helpers/substitutionStopRfcPreflight";

const copy = invoicingCopy.detail.substitute;
const swapCopy = copy.pueSwap;
const pueCopy = invoicingCopy.detail.pueCollection;
const REAL_FORM_FIELD_ID = "substitute_real_payment_form";

/** A1-16 — conteo de cambios que captura el usuario (sin precarga del drift). */
function countSubstitutionCorrections(
  dirty: SubstitutionCorrectionsDirtyFields | undefined,
  tripCorrectionCount: number,
): number {
  if (!dirty) return tripCorrectionCount > 0 ? tripCorrectionCount : 0;
  let count = 0;
  if (dirty.receiver_rfc) count += 1;
  if (dirty.receiver_name) count += 1;
  if (dirty.receiver_tax_regime) count += 1;
  if (dirty.receiver_postal_code) count += 1;
  if (dirty.cfdi_usage) count += 1;
  if (dirty.payment_form) count += 1;
  if (dirty.payment_method) count += 1;
  if (dirty.subtotal || dirty.discount || dirty.total_tax || dirty.retained_tax) {
    count += 1;
  }
  if (dirty.concepts) count += 1;
  if (tripCorrectionCount > 0) count += tripCorrectionCount;
  return count;
}

function substitutionCancelFailedDescription(
  pacCode: unknown,
  uuid: string | null,
): string {
  if (pacCode === "207") return copy.cancelFailedFolioNotAccepted(uuid);
  if (pacCode === "708") return copy.cancelFailedNoSatConnection;
  return copy.cancelFailedDescription(uuid);
}

interface Props {
  invoice: Invoice;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Valores con que abre; ver `SubstituteInvoiceMode`. */
  mode?: SubstituteInvoiceMode;
  /** C2 — abre Cargas o Conceptos al montar. */
  focusSection?: "cargo" | "amount" | null;
}

interface FormProps {
  invoice: Invoice;
  onOpenChange: (open: boolean) => void;
  mode?: SubstituteInvoiceMode;
  focusSection?: "cargo" | "amount" | null;
}

function SubstituteInvoiceSheetForm({
  invoice,
  onOpenChange,
  mode: requestedMode = "default",
  focusSection = null,
}: FormProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { clientType: receiverClientType, isResolving: isResolvingReceiverClientType } =
    useInvoiceReceiverClientType(invoice);
  const { hasPermission } = usePermissions();
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [correctionsOpen, setCorrectionsOpen] = useState(focusSection !== null);
  const correctionsRef = useRef<HTMLElement>(null);
  const [showValidationSummary, setShowValidationSummary] = useState(false);
  const [preflightMessages, setPreflightMessages] = useState<string[]>([]);
  const [isSubmittingTrips, setIsSubmittingTrips] = useState(false);
  const [cancelFailedRecovery, setCancelFailedRecovery] = useState<{
    uuid: string | null;
  } | null>(null);
  const [stampUnconfirmed, setStampUnconfirmed] = useState<{
    replacementInvoiceId: string | null;
  } | null>(null);
  const [canResumeSubstitution, setCanResumeSubstitution] = useState(false);
  const [errorAlertTitle, setErrorAlertTitle] = useState<string>(copy.errorTitle);
  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      errorTitle: copy.errorTitle,
      seeInlineCopy: copy.errorSeeInline,
      toast,
    });

  const linkedTripIds = invoice.trips.map((trip) => trip.tripId);
  const isTripsLoading = useInvoiceLinkedTripsLoading(linkedTripIds, true);

  const form = useForm<SubstituteInvoiceSheetValues, unknown, SubstituteInvoiceSheetValues>({
    resolver: zodResolver(
      substituteInvoiceSheetSchema as Parameters<typeof zodResolver>[0],
    ) as unknown as Resolver<SubstituteInvoiceSheetValues>,
    defaultValues: defaultSubstituteInvoiceSheetValues(invoice, {
      clientType: receiverClientType,
      mode: requestedMode,
    }),
    mode: "onChange",
  });

  const { control, setValue, getValues, formState, reset } = form;
  const receiverClientTypeSyncedRef = useRef(false);

  useEffect(() => {
    receiverClientTypeSyncedRef.current = false;
  }, [invoice.id]);

  useEffect(() => {
    if (isResolvingReceiverClientType || receiverClientTypeSyncedRef.current) {
      return;
    }
    receiverClientTypeSyncedRef.current = true;
    // El modo activo pudo cambiar con el enlace del panel antes de que llegara el tipo de cliente.
    const active = getValues();
    reset(
      defaultSubstituteInvoiceSheetValues(invoice, {
        clientType: receiverClientType,
        mode: active.mode,
      }),
    );
    if (active.mode === "pue_real_form" && active.payment_form) {
      setValue("payment_form", active.payment_form, { shouldDirty: true });
    }
  }, [
    invoice,
    receiverClientType,
    isResolvingReceiverClientType,
    getValues,
    setValue,
    reset,
  ]);

  const activeMode = useWatch({ control, name: "mode" }) ?? "default";
  const paymentMethod = useWatch({ control, name: "payment_method" });
  const paymentForm = useWatch({ control, name: "payment_form" });
  const replacesWithPue =
    activeMode === "pue_real_form" && paymentMethod === "PUE";
  const realFormMissing = isRealPaymentFormMissing({
    mode: activeMode,
    payment_method: paymentMethod,
    payment_form: paymentForm,
  });

  // Si en este modo cambia a crédito, la forma vuelve a «99»: es la que lleva una PPD.
  useEffect(() => {
    if (activeMode !== "pue_real_form" || paymentMethod !== "PPD") return;
    setValue("payment_form", PAYMENT_FORM_TO_BE_DEFINED, {
      shouldDirty: true,
      shouldValidate: true,
    });
  }, [activeMode, paymentMethod, setValue]);

  /** Solo cambia método y forma: lo demás que se capturó se conserva. */
  const switchToRealForm = () => {
    setValue("mode", "pue_real_form");
    setValue("payment_method", "PUE", { shouldDirty: true });
    setValue("payment_form", "", { shouldDirty: true });
  };

  const leaveToRegisterCollection = () => {
    onOpenChange(false);
    navigate(
      buildRegisterCollectionPath({
        channel: "with_invoice",
        invoiceId: invoice.id,
        receiverRfc: invoice.receiverRfc,
        from: `/invoices/${invoice.id}`,
      }),
    );
  };
  // Se lee al pintar: RHF solo lo mantiene al día si el render lo usa.
  const { dirtyFields, isDirty } = formState;
  const tripCorrections = useWatch({ control, name: "trip_corrections" }) ?? [];

  const upsertTripCorrection = (entry: TripCorrectionFormEntry) => {
    const next = [
      ...tripCorrections.filter((item) => {
        if (item.trip_id !== entry.trip_id) return true;
        if (entry.driver_id || entry.vehicle_id) {
          return !(item.driver_id || item.vehicle_id);
        }
        if (entry.stop_id && item.stop_id === entry.stop_id) {
          if (entry.address_id || entry.stop_address) {
            return !(item.address_id || item.stop_address);
          }
          return !item.rfc_remitente_destinatario;
        }
        return true;
      }),
      entry,
    ];
    setValue("trip_corrections", next, { shouldDirty: true });
  };
  const substitutionDirtyFields =
    dirtyFields as SubstitutionCorrectionsDirtyFields;
  const amountsEdited = hasSubstitutionAmountDirtyFields(substitutionDirtyFields);
  const correctionChangeCount = countSubstitutionCorrections(
    substitutionDirtyFields,
    tripCorrections.length,
  );
  const hasConcepts = invoiceHasConcepts(invoice);
  const retentionRequired = useWatch({ control, name: "retention_required" }) ?? false;
  const conceptsTaxRate =
    invoice.concepts?.find((line) => line.conceptType === "flete")?.ivaRate ??
    invoice.concepts?.[0]?.ivaRate ??
    0.16;

  /**
   * GET con hijo timbrado → recuperación de cancelación (banner persistente).
   * Hijo no timbrado (p. ej. `stamping`) no se trata como cancelación fallida.
   */
  useEffect(() => {
    if (invoice.activeReplacement == null) {
      return;
    }
    if (invoice.activeReplacement.status === "stamped") {
      if (cancelFailedRecovery != null) return;
      setCanResumeSubstitution(false);
      setStampUnconfirmed(null);
      setCancelFailedRecovery({
        uuid: invoice.activeReplacement.cfdiUuid,
      });
      setErrorAlertTitle(copy.cancelFailedTitle);
      showOverlayError(
        copy.cancelFailedDescription(invoice.activeReplacement.cfdiUuid),
      );
      return;
    }
    if (stampUnconfirmed != null) return;
    setCancelFailedRecovery(null);
    setCanResumeSubstitution(false);
    setStampUnconfirmed({
      replacementInvoiceId: invoice.activeReplacement.id,
    });
    setErrorAlertTitle(copy.stampUnconfirmedTitle);
    showOverlayError(copy.stampUnconfirmedBody);
    // Solo al montar / cambiar el summary del GET; no re-disparar por recovery local.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recovery gate intencional
  }, [invoice.activeReplacement, showOverlayError]);

  const { mutate, isPending } = useSubstituteStampedInvoice(invoice.id, {
    onSuccess: (data) => {
      setCancelFailedRecovery(null);
      setStampUnconfirmed(null);
      setCanResumeSubstitution(false);
      toast({
        title: copy.successTitle,
        description: copy.successDescription(
          data.replacement.serie,
          data.replacement.folio,
        ),
      });
      form.reset(
        defaultSubstituteInvoiceSheetValues(invoice, {
          clientType: receiverClientType,
          mode: requestedMode,
        }),
      );
      onOpenChange(false);
    },
    onError: (err) => {
      if (isApiError(err) && err.code === "SUBSTITUTION_CANCEL_FAILED") {
        const uuid =
          typeof err.details?.replacement_cfdi_uuid === "string"
            ? err.details.replacement_cfdi_uuid
            : null;
        setStampUnconfirmed(null);
        setCanResumeSubstitution(false);
        setCancelFailedRecovery({ uuid });
        setErrorAlertTitle(copy.cancelFailedTitle);
        showOverlayError(
          substitutionCancelFailedDescription(err.details?.pac_code, uuid),
        );
        void queryClient.invalidateQueries({
          queryKey: invoiceQueryKeys.detail(invoice.id),
        });
        void queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
        return;
      }
      if (isApiError(err) && err.code === "SUBSTITUTION_STAMP_UNCONFIRMED") {
        const replacementInvoiceId =
          typeof err.details?.replacement_invoice_id === "string"
            ? err.details.replacement_invoice_id
            : null;
        setCancelFailedRecovery(null);
        setCanResumeSubstitution(false);
        setStampUnconfirmed({ replacementInvoiceId });
        setErrorAlertTitle(copy.stampUnconfirmedTitle);
        showOverlayError(copy.stampUnconfirmedBody);
        void queryClient.invalidateQueries({
          queryKey: invoiceQueryKeys.detail(invoice.id),
        });
        void queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.lists() });
        return;
      }
      if (isApiError(err) && err.code === "SUBSTITUTION_ALREADY_HAS_REPLACEMENT") {
        const replacementStatus =
          typeof err.details?.replacement_status === "string"
            ? err.details.replacement_status
            : null;
        const replacementInvoiceId =
          typeof err.details?.replacement_invoice_id === "string"
            ? err.details.replacement_invoice_id
            : null;
        if (replacementStatus === "stamped") {
          const uuid =
            typeof err.details?.replacement_cfdi_uuid === "string"
              ? err.details.replacement_cfdi_uuid
              : null;
          setStampUnconfirmed(null);
          setCanResumeSubstitution(false);
          setCancelFailedRecovery({ uuid });
          setErrorAlertTitle(copy.cancelFailedTitle);
          showOverlayError(copy.cancelFailedDescription(uuid));
        } else {
          setCancelFailedRecovery(null);
          setCanResumeSubstitution(false);
          setStampUnconfirmed({ replacementInvoiceId });
          setErrorAlertTitle(copy.alreadyHasReplacementTitle);
          showOverlayError(copy.alreadyHasReplacementBody);
        }
        void queryClient.invalidateQueries({
          queryKey: invoiceQueryKeys.detail(invoice.id),
        });
        return;
      }
      if (isApiError(err) && err.code === "SUBSTITUTION_IN_PROGRESS") {
        const replacementInvoiceId =
          typeof err.details?.replacement_invoice_id === "string"
            ? err.details.replacement_invoice_id
            : null;
        setCancelFailedRecovery(null);
        setErrorAlertTitle(copy.substitutionInProgressTitle);
        if (replacementInvoiceId) {
          setCanResumeSubstitution(false);
          setStampUnconfirmed({ replacementInvoiceId });
          showOverlayError(copy.alreadyHasReplacementBody);
        } else {
          setStampUnconfirmed(null);
          setCanResumeSubstitution(true);
          showOverlayError(copy.substitutionInProgressBody);
        }
        void queryClient.invalidateQueries({
          queryKey: invoiceQueryKeys.detail(invoice.id),
        });
        return;
      }
      setCancelFailedRecovery(null);
      setStampUnconfirmed(null);
      setCanResumeSubstitution(false);
      const feedback = describeSendOnceError(err, copy.errorTitle);
      setErrorAlertTitle(feedback.title);
      showOverlayError(feedback.description);
    },
  });

  const { mutate: resumeCancel, isPending: isResumingCancel } =
    useResumeSubstitutionCancel(invoice.id, {
      onSuccess: () => {
        setCancelFailedRecovery(null);
        setStampUnconfirmed(null);
        setCanResumeSubstitution(false);
        setErrorAlertTitle(copy.errorTitle);
        toast({
          title: copy.resumeCancelSuccessTitle,
          description: copy.resumeCancelSuccessDescription,
        });
        form.reset(
          defaultSubstituteInvoiceSheetValues(invoice, {
            clientType: receiverClientType,
            mode: requestedMode,
          }),
        );
        onOpenChange(false);
      },
      onError: (err) => {
        const mapped = resolveCancelMutationError(err);
        setErrorAlertTitle(mapped.title);
        showOverlayError(mapped.body);
      },
    });

  const handleFormSubmit = form.handleSubmit(
    async (values) => {
      setShowValidationSummary(false);
      setPreflightMessages([]);
      clearOverlayError();
      setCancelFailedRecovery(null);
      setStampUnconfirmed(null);
      setCanResumeSubstitution(false);
      setErrorAlertTitle(copy.errorTitle);

      let stopsById = buildStopsByIdFromCache(queryClient, linkedTripIds);
      let tripsById = buildTripsByIdFromCache(queryClient, linkedTripIds);

      if (values.trip_corrections.length > 0) {
        setIsSubmittingTrips(true);
        try {
          await prefetchInvoiceLinkedTrips(queryClient, linkedTripIds);
          stopsById = buildStopsByIdFromCache(queryClient, linkedTripIds);
          tripsById = buildTripsByIdFromCache(queryClient, linkedTripIds);
          const missingStopIds = findMissingTripCorrectionStopIds(
            values.trip_corrections,
            stopsById,
          );
          if (missingStopIds.length > 0) {
            toast({
              variant: "destructive",
              title: copy.tripsStopLoadErrorTitle,
              description: copy.tripsStopLoadErrorDescription,
            });
            return;
          }
        } catch (err) {
          showOverlayError(getErrorMessage(err));
          return;
        } finally {
          setIsSubmittingTrips(false);
        }
      }

      const preflight = runSubstitutionStopsPreflight(stopsById, values.trip_corrections);
      if (!preflight.ready) {
        const messages = formatSubstitutionPreflightMessage(preflight, {
          missing: copy.preflight.reasonMissing,
          invalid: copy.preflight.reasonInvalid,
        });
        setPreflightMessages(messages);
        setShowValidationSummary(true);
        setCorrectionsOpen(true);
        return;
      }

      const corrections = buildSubstitutionCorrectionsDiff(
        invoice,
        values,
        stopsById,
        tripsById,
        substitutionDirtyFields,
      );
      mutate({
        cancellationReason: values.cancellationReason.trim(),
        notes: values.notes?.trim() || undefined,
        customerNotes: values.customer_notes?.trim() || undefined,
        corrections,
      });
    },
    () => {
      setShowValidationSummary(true);
      // Lo que falta puede estar en una corrección que no está a la vista.
      setCorrectionsOpen(true);
    },
  );

  const isSubmitBlocked =
    realFormMissing ||
    isPending ||
    isSubmittingTrips ||
    isResumingCancel ||
    cancelFailedRecovery != null ||
    stampUnconfirmed != null ||
    canResumeSubstitution ||
    (linkedTripIds.length > 0 && isTripsLoading);

  const validationMessages = collectFieldErrorMessages(form.formState.errors);
  const summaryMessages = [...validationMessages, ...preflightMessages];
  const summaryTitle =
    preflightMessages.length > 0 && validationMessages.length === 0
      ? copy.preflight.summaryTitle
      : copy.validationSummary;
  const clientName = invoice.receiverName?.trim() || "—";

  const closedDeadline = closedPueDeadline(invoice);
  const folio = `${invoice.serie}-${invoice.folio}`;
  /** HS-51 — PUE sin cobros que pasa a PPD o a otra PUE: panel con «Qué cambia». */
  const pueSwapMethod =
    invoice.paymentMethod === "PUE" &&
    invoice.totalPaid <= 0.009 &&
    (activeMode !== "default" || closedDeadline !== null)
      ? paymentMethod
      : null;
  const newTotal = useWatch({ control, name: "total" }) ?? invoice.total;
  const otherChangeCount =
    correctionChangeCount -
    (substitutionDirtyFields.payment_form ? 1 : 0) -
    (substitutionDirtyFields.payment_method ? 1 : 0);

  const showCorrections = () => {
    setCorrectionsOpen(true);
    // Tras pintar: la sección estaba oculta.
    requestAnimationFrame(() => {
      correctionsRef.current?.scrollIntoView?.({ block: "start" });
      correctionsRef.current?.focus({ preventScroll: true });
    });
  };

  const pueWarning = ((): {
    body: string;
    link?: { label: string; onClick: () => void };
  } | null => {
    if (invoice.paymentMethod !== "PUE" || invoice.totalPaid > 0.009) return null;
    // Con una sustitución ya empezada, el aviso que manda es el de arriba.
    if (cancelFailedRecovery || stampUnconfirmed || canResumeSubstitution) {
      return null;
    }
    if (replacesWithPue) {
      return closedDeadline
        ? { body: copy.pueRealFormDeadlineWarning(formatDayMonth(closedDeadline)) }
        : null;
    }
    const pue = invoice.pueCollection;
    const deadline =
      pue && "deadline" in pue && pue.deadline
        ? formatDayMonth(pue.deadline)
        : null;
    if (invoice.paymentForm === PAYMENT_FORM_TO_BE_DEFINED) {
      return {
        body: pueCopy.realFormBody(deadline, closedDeadline !== null),
        link: { label: pueCopy.realFormCta, onClick: switchToRealForm },
      };
    }
    return {
      body: copy.pueWarningPaid(deadline),
      link: hasPermission("finance", "create")
        ? {
            label: closedDeadline
              ? pueCopy.registerMonthCta(pueDeadlineMonth(closedDeadline))
              : pueCopy.registerCta,
            onClick: () => {
              if (isDirty) setConfirmLeaveOpen(true);
              else leaveToRegisterCollection();
            },
          }
        : undefined,
    };
  })();

  return (
    <>
      <SheetHeader
        className={SUBSTITUTION_SHEET_HEADER_CLASS}
        data-pue-swap={pueSwapMethod ? "" : undefined}
      >
        {pueSwapMethod ? (
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {swapCopy.eyebrow}
          </p>
        ) : null}
        <div className="flex items-center gap-1 pr-8">
          {/* Q-8: título con folio + cliente; hint sin auto-foco al abrir. */}
          <SheetTitle>
            {pueSwapMethod === "PUE"
              ? copy.pueRealFormTitle(invoice.serie, invoice.folio)
              : pueSwapMethod === "PPD"
                ? swapCopy.ppdTitle(folio)
                : copy.titleWithContext(invoice.serie, invoice.folio, clientName)}
          </SheetTitle>
          {pueSwapMethod ? null : (
            <span className="inline-flex" tabIndex={-1}>
              <HintIcon label={copy.satCodesHintLabel}>
                {copy.satCodesHint}
              </HintIcon>
            </span>
          )}
        </div>
        {pueSwapMethod ? (
          <SheetDescription>
            {clientName} ·{" "}
            <span className="font-mono">{invoice.receiverRfc}</span> ·{" "}
            {formatMxCurrency(invoice.total)}
          </SheetDescription>
        ) : (
          <SheetDescription className="sr-only">
            {copy.contextLine(invoice.serie, invoice.folio, clientName)}
          </SheetDescription>
        )}
      </SheetHeader>

      <form
        onSubmit={handleFormSubmit}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className={SUBSTITUTION_SHEET_BODY_CLASS}>
          {submissionError ? (
            <Alert
              variant={
                stampUnconfirmed || canResumeSubstitution
                  ? "warning"
                  : "destructive"
              }
            >
              <AlertTitle>{errorAlertTitle}</AlertTitle>
              <AlertDescription className="select-text whitespace-pre-wrap break-words">
                {submissionError}
              </AlertDescription>
              {cancelFailedRecovery ? (
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isResumingCancel}
                    onClick={() => {
                      const reason = form.getValues("cancellationReason")?.trim();
                      if (!reason) {
                        setShowValidationSummary(true);
                        showOverlayError(copy.cancellationReasonLabel);
                        return;
                      }
                      resumeCancel({ cancellationReason: reason });
                    }}
                  >
                    {isResumingCancel
                      ? copy.resumeCancelProcessing
                      : copy.resumeCancel}
                  </Button>
                </div>
              ) : null}
              {stampUnconfirmed?.replacementInvoiceId ? (
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                      navigate(
                        `/invoices/${stampUnconfirmed.replacementInvoiceId}`,
                      );
                    }}
                  >
                    {copy.stampUnconfirmedCta}
                  </Button>
                </div>
              ) : null}
              {canResumeSubstitution ? (
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isPending || isSubmittingTrips}
                    onClick={() => {
                      void handleFormSubmit();
                    }}
                  >
                    {isPending || isSubmittingTrips
                      ? copy.processing
                      : copy.substitutionInProgressResume}
                  </Button>
                </div>
              ) : null}
            </Alert>
          ) : null}

          {pueWarning ? (
            <Alert variant="warning">
              <AlertTitle>{copy.pueWarningTitle}</AlertTitle>
              <AlertDescription className="break-words">
                {pueWarning.body}
              </AlertDescription>
              {pueWarning.link ? (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="mt-1 h-auto whitespace-normal p-0 text-left text-inherit underline"
                  disabled={isPending || isSubmittingTrips}
                  onClick={pueWarning.link.onClick}
                >
                  {pueWarning.link.label}
                </Button>
              ) : null}
            </Alert>
          ) : null}

          {replacesWithPue ? (
            <>
              <p className="rounded-lg border bg-card p-4 text-sm">
                {copy.pueRealFormIntro}
              </p>
              <Controller
                control={control}
                name="payment_form"
                render={({ field, fieldState }) => (
                  <FormFieldShell
                    fieldId={REAL_FORM_FIELD_ID}
                    label={copy.pueRealFormLabel}
                    required
                    description={copy.pueRealFormHint}
                    errorMessage={fieldState.error?.message}
                  >
                    <FormaPagoSelect
                      triggerId={REAL_FORM_FIELD_ID}
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder={copy.pueRealFormPlaceholder}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(
                        REAL_FORM_FIELD_ID,
                        fieldState.error?.message,
                      )}
                    />
                  </FormFieldShell>
                )}
              />
            </>
          ) : null}

          {pueSwapMethod === "PPD" && closedDeadline ? (
            <p className="rounded-lg border border-warning bg-card p-4 text-sm">
              {isCorrectedPueToCollect(invoice)
                ? swapCopy.ppdIntroCorrected(folio)
                : swapCopy.ppdIntro(
                    folio,
                    formatDayMonth(invoice.issuedAt),
                    pueDeadlineMonth(closedDeadline),
                  )}
            </p>
          ) : null}

          {pueSwapMethod ? (
            <PueSubstitutionDiff
              invoice={invoice}
              newMethod={pueSwapMethod}
              newForm={paymentForm}
              newTotal={newTotal}
              otherChanges={
                otherChangeCount > 0
                  ? copy.correctionsCount(otherChangeCount)
                  : null
              }
              onCorrectMore={showCorrections}
              disabled={isPending || isSubmittingTrips}
            />
          ) : (
            <section className="space-y-3 rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{copy.introTitle}</h3>
                <span className="text-xs text-muted-foreground">
                  {copy.introRelationBadge}
                </span>
              </div>
              <ol className="list-none space-y-3 text-sm">
                <li className="flex gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums"
                    aria-hidden
                  >
                    1
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium">{copy.introStepEmit}</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums"
                    aria-hidden
                  >
                    2
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium">
                      {copy.introStepCancel(invoice.serie, invoice.folio)}
                    </p>
                  </div>
                </li>
              </ol>
              <p className="text-xs text-muted-foreground">{copy.introFootnote}</p>
            </section>
          )}

          <RHFTextareaField
            control={control}
            name="cancellationReason"
            label={copy.cancellationReasonLabel}
            description={copy.cancellationReasonDescription}
            required
            placeholder={copy.cancellationReasonPlaceholder}
            rows={3}
          />

          {/* Montadas aunque no se vean: conservan lo capturado y sus cálculos. */}
          <div
            className="space-y-4"
            hidden={pueSwapMethod !== null && !correctionsOpen}
          >
            <section
              ref={correctionsRef}
              tabIndex={-1}
              className="space-y-3 rounded-lg border bg-card p-4 focus-visible:outline-none"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">
                    {copy.optionalSectionHeading}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {copy.optionalSectionHint}
                  </p>
                </div>
                {correctionChangeCount > 0 ? (
                  <span className="rounded-md bg-info-soft px-2 py-0.5 text-xs font-medium text-info-soft-foreground">
                    {copy.correctionsCount(correctionChangeCount)}
                  </span>
                ) : null}
              </div>

              <SubstitutionCorrectionsSection control={control} />

              {hasConcepts ? (
                <SubstitutionConceptsSection
                  control={control}
                  setValue={setValue}
                  taxRate={conceptsTaxRate}
                  retentionRequired={retentionRequired}
                  defaultOpen={focusSection === "amount"}
                />
              ) : (
                <SubstitutionAmountCorrectionsSection
                  control={control}
                  setValue={setValue}
                  invoiceRetainedTax={invoice.retainedTax ?? 0}
                  hasTripCorrections={tripCorrections.length > 0}
                  enableAutoSync={amountsEdited}
                  retentionRequired={retentionRequired}
                  defaultOpen={focusSection === "amount"}
                />
              )}

              <SubstitutionTripAssignmentSection
                invoice={invoice}
                tripCorrections={tripCorrections}
                onSaveCorrection={upsertTripCorrection}
                sheetOpen
              />

              <SubstitutionTripCorrectionsSection
                invoice={invoice}
                control={control}
                setValue={setValue}
                sheetOpen
                focusCargos={focusSection === "cargo"}
              />
            </section>

            <InvoiceNotesFormFields
              control={control}
              idPrefix="substitute-invoice"
              notesRows={2}
              customerNotesRows={2}
            />
          </div>

          {pueSwapMethod ? (
            <PueSubstitutionSteps
              folio={folio}
              newMethod={pueSwapMethod}
              newTotal={newTotal}
            />
          ) : (
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <span className="shrink-0 text-success" aria-hidden>
                  ✓
                </span>
                <span>{copy.confirmFooterHintYes}</span>
              </li>
              <li className="flex gap-2">
                <span className="shrink-0 text-warning" aria-hidden>
                  !
                </span>
                <span>{copy.confirmFooterHintPart}</span>
              </li>
              <li className="flex gap-2">
                <span className="shrink-0" aria-hidden>
                  –
                </span>
                <span>{copy.confirmFooterHintNo}</span>
              </li>
            </ul>
          )}

          {showValidationSummary && summaryMessages.length > 0 ? (
            <FormValidationSummary
              title={summaryTitle}
              messages={summaryMessages}
            />
          ) : null}
        </div>

        <SheetFooter
          className={cn(
            SUBSTITUTION_SHEET_FOOTER_CLASS,
            pueSwapMethod && "flex-col-reverse",
          )}
        >
          <Button
            type="button"
            variant="outline"
            className={SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS}
            disabled={isPending || isSubmittingTrips || isResumingCancel}
            onClick={() => onOpenChange(false)}
          >
            {pueSwapMethod ? swapCopy.close : copy.close}
          </Button>
          <Button
            type="submit"
            className={SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS}
            disabled={isSubmitBlocked}
          >
            {isPending || isSubmittingTrips
              ? copy.processing
              : isTripsLoading
                ? copy.confirmLoadingTrips
                : pueSwapMethod === "PUE"
                  ? copy.pueRealFormConfirm(invoice.serie, invoice.folio)
                  : pueSwapMethod === "PPD"
                    ? swapCopy.ppdConfirm(folio)
                    : copy.confirmWithFolio(invoice.serie, invoice.folio)}
          </Button>
        </SheetFooter>
      </form>

      <UnsavedChangesDialog
        open={confirmLeaveOpen}
        onDismiss={() => setConfirmLeaveOpen(false)}
        onConfirm={leaveToRegisterCollection}
      />
    </>
  );
}

export function SubstituteInvoiceSheet({
  invoice,
  open,
  onOpenChange,
  mode = "default",
  focusSection = null,
}: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={SUBSTITUTION_SHEET_CONTENT_CLASS}
        // Sheet desde DropdownMenu "Más": Radix dispara onFocusOutside antes de
        // que el foco entre al panel; sin preventDefault se cierra al instante.
        // Ver .cursor/rules/sheet-from-menu-focus.mdc
        onFocusOutside={(e) => e.preventDefault()}
        // Q-8: no auto-enfocar el HintIcon del título (tapa «Qué va a pasar»).
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {open ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <SubstituteInvoiceSheetForm
              key={`${invoice.id}:${mode}:${focusSection ?? "none"}`}
              invoice={invoice}
              onOpenChange={onOpenChange}
              mode={mode}
              focusSection={focusSection}
            />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
