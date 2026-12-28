import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Button } from "@shared/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import {
  FormValidationSummary,
  RHFTextareaField,
} from "@shared/ui/form";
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
import type { Invoice } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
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
  /** F3 FA9 — defaults PPD · 99 cuando PUE→PPD. */
  pueToPpd?: boolean;
  /** C2 — abre Cargas o Conceptos al montar. */
  focusSection?: "cargo" | "amount" | null;
}

interface FormProps {
  invoice: Invoice;
  onOpenChange: (open: boolean) => void;
  pueToPpd?: boolean;
  focusSection?: "cargo" | "amount" | null;
}

function SubstituteInvoiceSheetForm({
  invoice,
  onOpenChange,
  pueToPpd = false,
  focusSection = null,
}: FormProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { clientType: receiverClientType, isResolving: isResolvingReceiverClientType } =
    useInvoiceReceiverClientType(invoice);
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
      pueToPpd,
    }),
    mode: "onChange",
  });

  const { control, setValue, formState, reset } = form;
  const receiverClientTypeSyncedRef = useRef(false);

  useEffect(() => {
    receiverClientTypeSyncedRef.current = false;
  }, [invoice.id]);

  useEffect(() => {
    if (isResolvingReceiverClientType || receiverClientTypeSyncedRef.current) {
      return;
    }
    receiverClientTypeSyncedRef.current = true;
    reset(
      defaultSubstituteInvoiceSheetValues(invoice, {
        clientType: receiverClientType,
        pueToPpd,
      }),
    );
  }, [
    invoice,
    receiverClientType,
    isResolvingReceiverClientType,
    pueToPpd,
    reset,
  ]);
  const { dirtyFields } = formState;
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
          pueToPpd,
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
            pueToPpd,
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
    },
  );

  const isSubmitBlocked =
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

  return (
    <>
      <SheetHeader className={SUBSTITUTION_SHEET_HEADER_CLASS}>
        <div className="flex items-center gap-1 pr-8">
          {/* Q-8: título con folio + cliente; hint sin auto-foco al abrir. */}
          <SheetTitle>
            {copy.titleWithContext(invoice.serie, invoice.folio, clientName)}
          </SheetTitle>
          <span className="inline-flex" tabIndex={-1}>
            <HintIcon label={copy.satCodesHintLabel}>
              {copy.satCodesHint}
            </HintIcon>
          </span>
        </div>
        <SheetDescription className="sr-only">
          {copy.contextLine(invoice.serie, invoice.folio, clientName)}
        </SheetDescription>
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

          <RHFTextareaField
            control={control}
            name="cancellationReason"
            label={copy.cancellationReasonLabel}
            description={copy.cancellationReasonDescription}
            required
            placeholder={copy.cancellationReasonPlaceholder}
            rows={3}
          />

          <section className="space-y-3 rounded-lg border bg-card p-4">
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

          {showValidationSummary && summaryMessages.length > 0 ? (
            <FormValidationSummary
              title={summaryTitle}
              messages={summaryMessages}
            />
          ) : null}
        </div>

        <SheetFooter className={SUBSTITUTION_SHEET_FOOTER_CLASS}>
          <Button
            type="button"
            variant="outline"
            className={SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS}
            disabled={isPending || isSubmittingTrips || isResumingCancel}
            onClick={() => onOpenChange(false)}
          >
            {copy.close}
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
                : copy.confirmWithFolio(invoice.serie, invoice.folio)}
          </Button>
        </SheetFooter>
      </form>
    </>
  );
}

export function SubstituteInvoiceSheet({
  invoice,
  open,
  onOpenChange,
  pueToPpd = false,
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
              key={`${invoice.id}:${pueToPpd ? "pue-ppd" : "default"}:${focusSection ?? "none"}`}
              invoice={invoice}
              onOpenChange={onOpenChange}
              pueToPpd={pueToPpd}
              focusSection={focusSection}
            />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
