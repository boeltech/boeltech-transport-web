import { useCallback, useEffect, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, Minus, StickyNote } from "lucide-react";
import {
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { usePermissions } from "@shared/permissions";
import { InvoiceFormPageShell } from "../components/InvoiceFormPageShell";
import { InvoiceCreateContextCards } from "../components/InvoiceCreateContextCards";
import { InvoiceCreateTripSubline } from "../components/InvoiceCreateTripSubline";
import { InvoiceFiscalComprobanteCard } from "../components/InvoiceFiscalComprobanteCard";
import { InvoiceReceiverEditSheet } from "../components/InvoiceReceiverEditSheet";
import type { InvoiceReceiverApplyMeta } from "../components/InvoiceReceiverEditSheet";
import { InvoiceBillingScopeBadge } from "../components/InvoiceBillingScopeBadge";
import { InvoiceBillingScopeBanner } from "../components/InvoiceBillingScopeBanner";
import { InvoiceCreateReadinessChecklist } from "../components/InvoiceCreateReadinessChecklist";
import { StampingReadinessAlert } from "@features/finance/presentation/components/StampingReadinessAlert";
import { InvoiceCreateStampRail } from "../components/InvoiceCreateStampRail";
import { InvoiceStampErrorPanel } from "../components/InvoiceStampErrorPanel";
import {
  canShowInvoiceFromTripCta,
  FINANCE_INVOICE_FROM_TRIP_CTA,
} from "../financeInvoiceFromTripCta";
import { getInvoiceCreateReadiness } from "../invoiceCreateReadiness";
import { invoicingCopy } from "../copy/invoicingCopy";
import { resolveTripReturnHrefFromInvoiceCreate } from "@features/trips/presentation/utils/tripWayfinding";
import { resolveInvoiceBackHref } from "../utils/invoiceWayfinding";
import { formatInvoiceDraftSavedLabel } from "../utils/formatInvoiceDraftSavedAt";
import { resolveInvoiceCreateTripCompletedAt } from "../utils/resolveInvoiceCreateTripCompletedAt";
import {
  MODULE_LIST_PATH_LABELS,
} from "@shared/utils/masterWayfinding";
import type { Crumb } from "@shared/ui/breadcrumbs";
import {
  defaultInvoiceFormValues,
  invoiceFormSchema,
  mapFormConceptToPayload,
  mapInvoiceConceptToFormInput,
  defaultFleteConceptFormLine,
  parseDraftInvoicePayload,
  inferRetentionRequired,
  INVOICE_RECEIVER_FIELD_NAMES,
  safeParseCreateInvoicePayload,
  type InvoiceFormValues,
  type InvoiceReceiverFormValues,
} from "../validation/invoiceFormSchema";
import { InvoiceConceptsEditor } from "../components/InvoiceConceptsEditor";
import { InvoiceAmountsSummaryPanel } from "../components/InvoiceAmountsSummaryPanel";
import { formatInvoiceApiErrorMessages } from "../validation/formatInvoiceApiErrors";
import { classifyGenericRfc } from "@boeltech/cfdi-domain";
import { AlertWithIcon } from "@shared/ui/alert";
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
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { FormSectionCard } from "@shared/ui/form-section-card";
import {
  FormValidationSummary,
  UnsavedChangesDialog,
} from "@shared/ui/form";
import { InvoiceNotesFormFields } from "../components/InvoiceNotesFormFields";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { useToast, useUnsavedChangesGuard } from "@shared/hooks";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import {
  armCartaPorteReadinessRefreshOnReturn,
  invalidateCartaPorteReadinessQueries,
  useCartaPorteReadiness,
  useCreateInvoice,
  useDeleteInvoice,
  useInvoice,
  useInvoicePrefill,
  useInvoiceReceiverClientType,
  useRefreshCartaPorteReadinessOnReturn,
  useStampInvoice,
  useStampingReadiness,
  useUpdateInvoice,
} from "@features/invoicing/application";
import { useTrip, useTripCargos, useTripRevenueSplit } from "@features/trips";
import {
  AmountFiscalCorrectionSheet,
  CargoFiscalCorrectionSheet,
  useTripFiscalSheets,
} from "@features/trips/presentation/components/trip-fiscal";
import { TripFleetSnapshotRefreshSheet } from "@features/trips/presentation/components/trip-fleet-snapshot";
import { useFleetCatalogLabels } from "@features/trips/presentation/components/trip-fleet-snapshot/useFleetCatalogLabels";
import { tripFiscalCopy } from "@features/trips/presentation/copy/tripFiscalCopy";
import { useVehicle } from "@features/vehicles";
import {
  buildCartaPorteFixTripHref,
  isServiceOnlyBillingScope,
  parseInvoiceBillingScope,
  resolveCartaPorteFixCorrectionKind,
  resolveCartaPorteIssueAction,
  resolveGenericReceiverAdjustment,
} from "@features/invoicing/domain";
import {
  invoiceCreateHydrationKey,
  shouldHydrateInvoiceCreate,
  shouldPreserveSeededInvoiceConcepts,
} from "./invoiceCreateHydration";
import {
  invoiceEditHydrationKey,
  shouldHydrateInvoiceEdit,
} from "./invoiceEditHydration";
import { resolveInvoiceEditPageGate } from "./invoiceEditPageGate";
import { isFalseTripPrefillBlockedError } from "../utils/falseTripCreatePrefillBlock";
import { findSplitShareLegAlreadyInvoiced } from "../utils/splitShareLegAlreadyInvoiced";

const copy = invoicingCopy;

const INVOICES_LIST_PATH = "/finance/invoices";
const INVOICEABLE_PATH = "/finance/invoiceable";
const INVOICES_MODULE_LABEL =
  MODULE_LIST_PATH_LABELS[INVOICES_LIST_PATH] ?? "Facturas";

/** Ancla para llevar la vista a los conceptos cuando el error no es de un campo. */
const CONCEPTS_SECTION_ID = "invoice-concepts-section";

type SubmitIntent = "draft" | "stamp";

function pickReceiverValues(values: InvoiceFormValues): InvoiceReceiverFormValues {
  return {
    receiver_rfc: values.receiver_rfc ?? "",
    receiver_name: values.receiver_name ?? "",
    receiver_tax_regime: values.receiver_tax_regime ?? "",
    receiver_postal_code: values.receiver_postal_code ?? "",
    cfdi_usage: values.cfdi_usage ?? "",
    payment_form: values.payment_form ?? "",
    payment_method: values.payment_method,
  };
}

function resolveGenericPostalCode(
  rfc: string | null | undefined,
  currentPostal: string | null | undefined,
  issueLocation: string | null | undefined,
): string {
  if (!classifyGenericRfc(rfc)) {
    return currentPostal ?? "";
  }
  const expedicion = issueLocation?.trim();
  return expedicion || currentPostal || "";
}

export function CreateInvoicePage() {
  const { id: invoiceId } = useParams<{ id: string }>();
  const isEditMode = Boolean(invoiceId);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const tripId = searchParams.get("trip_id") ?? "";
  /** Pantalla de origen; la envía quien navega aquí (hub, detalle de viaje). */
  const fromState = location.state?.from as string | undefined;
  const billingScope = parseInvoiceBillingScope(searchParams.get("scope"));
  const splitLegId = searchParams.get("leg_id");
  const attachCartaPorteFromQuery =
    searchParams.get("attach_carta_porte") === "1" ||
    searchParams.get("attach_carta_porte") === "true";
  const isAccessoryScope = billingScope === "accessory";
  const isFalseTripScope = billingScope === "false_trip";
  const isSplitShareScope = billingScope === "split_share";
  const isServiceOnlyScope = isServiceOnlyBillingScope(billingScope);
  const hasTripContext = Boolean(tripId);
  const isSplitShareMissingLegId =
    !isEditMode && isSplitShareScope && hasTripContext && !splitLegId?.trim();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canInvoiceFromTrip = canShowInvoiceFromTripCta(hasPermission);
  const canDeleteDraft = hasPermission("invoices", "delete");
  const canExecuteStamp = hasPermission("invoices", "execute");
  const submitIntentRef = useRef<SubmitIntent>("draft");
  const [activeSubmitIntent, setActiveSubmitIntent] =
    useState<SubmitIntent | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const shellBackHref =
    isEditMode && invoiceId
      ? `/invoices/${invoiceId}`
      : resolveInvoiceBackHref(fromState, {
          tripId: tripId || undefined,
        });

  /** Opción S: chevron del viaje → Por facturar (nunca `/invoices/new`). */
  const tripReturnFrom = resolveTripReturnHrefFromInvoiceCreate(fromState);

  const [showValidationSummary, setShowValidationSummary] = useState(false);
  const [apiErrorMessages, setApiErrorMessages] = useState<string[]>([]);
  const hydratedPrefillKeyRef = useRef<string | null>(null);
  const hydratedEditKeyRef = useRef<string | null>(null);
  /** F0 PAC: one-shot auto-open sheet receptor desde CTA rechazo (detalle). */
  const openedReceiverFromStampRef = useRef(false);
  const [cargoFiscalOpen, setCargoFiscalOpen] = useState(false);
  const [cargoFiscalIntent, setCargoFiscalIntent] = useState<"create" | "edit">(
    "create",
  );
  const [cargoFiscalId, setCargoFiscalId] = useState<string | null>(null);
  const [amountFiscalOpen, setAmountFiscalOpen] = useState(false);
  const [fleetRefreshOpen, setFleetRefreshOpen] = useState(false);

  const {
    data: prefill,
    isLoading: prefillLoading,
    isError: prefillIsError,
    error: prefillError,
  } = useInvoicePrefill(tripId, billingScope, splitLegId);
  const {
    data: tripContext,
    isLoading: isTripContextLoading,
    refetch: refetchTripContext,
  } = useTrip(tripId, {
    enabled: !isEditMode && hasTripContext,
  });
  const { data: stampingReadiness } = useStampingReadiness({
    enabled: true,
  });
  const stampingBlocked =
    stampingReadiness != null && stampingReadiness.canStamp === false;
  useRefreshCartaPorteReadinessOnReturn();
  const { data: revenueSplit, isLoading: isRevenueSplitLoading } =
    useTripRevenueSplit(tripId, {
      enabled: !isEditMode && isSplitShareScope && hasTripContext,
    });
  const alreadyInvoicedSplitLeg = findSplitShareLegAlreadyInvoiced(
    revenueSplit?.legs,
    splitLegId,
  );
  const isSplitShareLegAlreadyInvoiced =
    !isEditMode && isSplitShareScope && !!alreadyInvoicedSplitLeg;

  const isBlockedByActiveSplitWrongScope =
    !isEditMode &&
    !!tripContext?.invoicing.hasActiveSplit &&
    !isSplitShareScope &&
    !isAccessoryScope &&
    !isFalseTripScope;
  const cartaPorteAlreadyAttached =
    tripContext?.invoicing.cartaPorteAttached === true;
  /** Solo lectura: prefill/query del reparto; no toggle en esta pantalla (#37). */
  const attachCartaPorte = cartaPorteAlreadyAttached
    ? false
    : typeof prefill?.attachCartaPorte === "boolean"
      ? prefill.attachCartaPorte
      : attachCartaPorteFromQuery;
  const splitShareCopy = copy.splitShare;

  const {
    data: editableInvoice,
    isLoading: isLoadingEditableInvoice,
    isError: isEditableInvoiceError,
    error: editableInvoiceError,
    refetch: refetchEditableInvoice,
  } = useInvoice(invoiceId ?? "");

  /** H-4: InvoiceTripRef no trae actualArrival; se lee del viaje ligado. */
  const editLinkedTripId = editableInvoice?.trips[0]?.tripId ?? "";
  const { data: editTripForCompletedAt } = useTrip(editLinkedTripId, {
    enabled: isEditMode && Boolean(editLinkedTripId),
  });

  const { clientType: receiverClientType, isResolving: isResolvingReceiverClientType } =
    useInvoiceReceiverClientType(isEditMode ? editableInvoice : undefined);

  /** Receptor genérico cargado con régimen/uso que el SAT rechaza: el form se hidrata ya corregido. */
  const genericAdjustmentSource = isEditMode ? editableInvoice : prefill;
  const sourceGenericAdjustment = resolveGenericReceiverAdjustment({
    receiverRfc: genericAdjustmentSource?.receiverRfc,
    receiverTaxRegime: genericAdjustmentSource?.receiverTaxRegime,
    cfdiUsage: genericAdjustmentSource?.cfdiUsage ?? "S01",
  });
  const genericAdjustment =
    sourceGenericAdjustment && sourceGenericAdjustment.changes.length > 0
      ? sourceGenericAdjustment
      : null;

  const editBillingScope =
    editableInvoice?.trips[0]?.billingScope ?? "primary_transport";
  const formBillingScope = isEditMode ? editBillingScope : billingScope;
  const linkedTripIdForCartaPorte = isEditMode
    ? (editableInvoice?.trips[0]?.tripId ?? null)
    : tripId || null;
  const { data: cartaPorteReadiness } = useCartaPorteReadiness({
    tripId: isEditMode ? null : tripId || null,
    invoiceId: isEditMode ? (invoiceId ?? null) : null,
    billingScope: isEditMode ? null : billingScope,
    attachCartaPorte:
      isEditMode || !isSplitShareScope ? null : attachCartaPorte,
    enabled: isEditMode
      ? Boolean(invoiceId) && editableInvoice?.status === "draft"
      : Boolean(tripId),
  });
  const cartaPorteBlocksStamp =
    cartaPorteReadiness?.applies === true &&
    cartaPorteReadiness.ready === false;

  const handleCartaPorteFiscalFixSuccess = useCallback(() => {
    invalidateCartaPorteReadinessQueries(queryClient, "active");
  }, [queryClient]);

  /** A1-F1b — sheet fiscal apply-now (mismo hook que InvoiceActions; sin auto-retimbrar). */
  const fiscalSheets = useTripFiscalSheets({
    trip: !isEditMode ? tripContext : undefined,
    invoiceTripRefs: isEditMode ? (editableInvoice?.trips ?? []) : [],
    enableAutoRestamp: false,
    onFiscalFixSuccess: handleCartaPorteFiscalFixSuccess,
  });

  const openFiscalFixSheet = fiscalSheets.openFixSheet;
  const canRefreshFleet = hasPermission("trips_fleet_snapshot", "execute");
  const { data: cartaPorteTrip } = useTrip(linkedTripIdForCartaPorte ?? "", {
    enabled:
      Boolean(linkedTripIdForCartaPorte) &&
      (cargoFiscalOpen || amountFiscalOpen || fleetRefreshOpen),
  });
  const { data: cartaPorteCargos = [] } = useTripCargos(
    linkedTripIdForCartaPorte ?? "",
    {
      enabled:
        Boolean(linkedTripIdForCartaPorte) &&
        (cargoFiscalOpen || amountFiscalOpen),
    },
  );
  // K-12: capacidad/unidad reales al corregir carga desde alta/borrador.
  const { data: cartaPorteVehicle } = useVehicle(
    cartaPorteTrip?.vehicleId ?? "",
    {
      enabled: cargoFiscalOpen && Boolean(cartaPorteTrip?.vehicleId),
    },
  );
  const fleetCatalogLabels = useFleetCatalogLabels(
    fleetRefreshOpen && Boolean(cartaPorteTrip),
  );

  const handleFixCartaPorte = useCallback(() => {
    if (!linkedTripIdForCartaPorte) return;
    const firstIssue = cartaPorteReadiness?.issues[0];
    const action = resolveCartaPorteIssueAction(firstIssue);
    if (action === "fix_stop_fiscal") {
      const stopId = firstIssue?.target.id;
      if (!stopId) return;
      openFiscalFixSheet(stopId, {
        correctionKind: resolveCartaPorteFixCorrectionKind(firstIssue?.code),
        submitLabel: tripFiscalCopy.fixSheet.submitSave,
      });
      return;
    }
    if (action === "form_cargo_fiscal") {
      const cargoId = firstIssue?.target.id ?? null;
      setCargoFiscalIntent(cargoId ? "edit" : "create");
      setCargoFiscalId(cargoId);
      setCargoFiscalOpen(true);
      return;
    }
    if (action === "form_amount_fiscal") {
      setAmountFiscalOpen(true);
      return;
    }
    if (action === "form_fleet_fiscal") {
      if (canRefreshFleet) {
        setFleetRefreshOpen(true);
        return;
      }
      armCartaPorteReadinessRefreshOnReturn();
      navigate(`/trips/${linkedTripIdForCartaPorte}?tab=overview`, {
        state: {
          from: isEditMode
            ? `/invoices/${invoiceId}/edit`
            : tripReturnFrom,
        },
      });
      return;
    }
    if (action === null) return;
    armCartaPorteReadinessRefreshOnReturn();
    navigate(
      buildCartaPorteFixTripHref(
        linkedTripIdForCartaPorte,
        firstIssue?.target.kind ?? null,
      ),
      {
        state: {
          from: isEditMode
            ? `/invoices/${invoiceId}/edit`
            : tripReturnFrom,
        },
      },
    );
  }, [
    canRefreshFleet,
    cartaPorteReadiness?.issues,
    invoiceId,
    isEditMode,
    linkedTripIdForCartaPorte,
    navigate,
    openFiscalFixSheet,
    tripReturnFrom,
  ]);

  const prefillErrorMessage = prefillError ? getErrorMessage(prefillError) : "";
  const prefillErrorCode = isApiError(prefillError) ? prefillError.code : undefined;
  const isAlreadyInvoicedByError =
    !isEditMode &&
    !isServiceOnlyScope &&
    prefillIsError &&
    (prefillErrorCode === "TRIP_ALREADY_INVOICED" ||
      /ya\s+(est[aá]\s+)?(vinculad[oa]|facturad[oa])|factura\s+activa\s+vinculad[oa]|trip_already_invoiced|already\s+invoiced/i.test(
        prefillErrorMessage,
      ));
  const isAccessoryBlockedByError =
    !isEditMode &&
    isAccessoryScope &&
    prefillIsError &&
    (prefillErrorCode === "TRIP_PRIMARY_INVOICE_REQUIRED" ||
      /factura\s+primaria|primary\s+invoice\s+required|trip_primary_invoice_required/i.test(
        prefillErrorMessage,
      ));
  const isFalseTripBlockedByError =
    !isEditMode &&
    isFalseTripScope &&
    prefillIsError &&
    isFalseTripPrefillBlockedError(prefillErrorCode, prefillErrorMessage);
  const isBlockedByTripContext =
    !isEditMode &&
    !!tripContext &&
    (isFalseTripScope
      ? !tripContext.invoicing.canGenerateFalseTripInvoice
      : isSplitShareScope
        ? !tripContext.invoicing.canGenerateSplitShareInvoice
        : isAccessoryScope
          ? !tripContext.invoicing.canGenerateAccessoryInvoice
          : !tripContext.invoicing.canGenerateInvoice);
  const linkedInvoiceId = tripContext?.invoicing.invoiceId ?? null;
  const linkedInvoiceFolio = tripContext?.invoicing.invoiceFolio ?? null;
  const blockedReason =
    tripContext?.invoicing.blockReason ??
    (isAlreadyInvoicedByError || isAccessoryBlockedByError || isFalseTripBlockedByError
      ? prefillErrorMessage
      : null) ??
    (isAccessoryScope
      ? "Este viaje no tiene factura de flete activa; primero genera la factura principal."
      : "Este viaje ya tiene una factura activa y no se puede facturar nuevamente.");
  const isCreateBlocked =
    isBlockedByTripContext ||
    isAlreadyInvoicedByError ||
    isAccessoryBlockedByError ||
    isFalseTripBlockedByError ||
    isSplitShareLegAlreadyInvoiced;

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema as never) as Resolver<InvoiceFormValues>,
    defaultValues: defaultInvoiceFormValues(),
    mode: "onChange",
  });

  const { control } = form;
  const formIsDirty = form.formState.isDirty;
  const { blocker, allowLeave, resetAllowLeave } = useUnsavedChangesGuard({
    isDirty: formIsDirty,
    enabled: true,
  });

  const receiverName = useWatch({ control: form.control, name: "receiver_name" });
  const receiverRfc = useWatch({ control: form.control, name: "receiver_rfc" });
  const total = useWatch({ control: form.control, name: "total" }) ?? 0;
  const retentionRequired = useWatch({ control: form.control, name: "retention_required" }) ?? false;
  const watchedConcepts = useWatch({ control: form.control, name: "concepts" });
  const watchedReceiverTaxRegime = useWatch({
    control: form.control,
    name: "receiver_tax_regime",
  });
  const watchedReceiverPostalCode = useWatch({
    control: form.control,
    name: "receiver_postal_code",
  });
  const watchedCfdiUsage = useWatch({ control: form.control, name: "cfdi_usage" });
  const watchedPaymentForm = useWatch({ control: form.control, name: "payment_form" });
  const watchedPaymentMethod = useWatch({
    control: form.control,
    name: "payment_method",
  });
  const watchedPropagateReceiver = useWatch({
    control: form.control,
    name: "propagate_receiver_to_client",
  });
  const taxRate = isEditMode
    ? (editableInvoice?.concepts.find((line) => line.conceptType === "flete")
        ?.ivaRate ??
      editableInvoice?.concepts[0]?.ivaRate ??
      0.16)
    : (prefill?.taxRate ?? 0.16);

  const readiness = getInvoiceCreateReadiness({
    receiver_name: receiverName ?? "",
    receiver_rfc: receiverRfc ?? "",
    receiver_tax_regime: watchedReceiverTaxRegime ?? "",
    receiver_postal_code: watchedReceiverPostalCode ?? "",
    cfdi_usage: watchedCfdiUsage ?? "",
    payment_form: watchedPaymentForm ?? "",
    payment_method: watchedPaymentMethod ?? "PUE",
    concepts: watchedConcepts ?? [],
    total,
  });

  const [receiverSheetOpen, setReceiverSheetOpen] = useState(false);
  const [receiverSheetFocus, setReceiverSheetFocus] =
    useState<keyof InvoiceReceiverFormValues | undefined>(undefined);
  const [receiverSheetValidate, setReceiverSheetValidate] = useState(false);
  const [receiverSheetValues, setReceiverSheetValues] =
    useState<InvoiceReceiverFormValues>(() => pickReceiverValues(defaultInvoiceFormValues()));

  const openReceiverSheet = useCallback(
    (options?: {
      focusField?: keyof InvoiceReceiverFormValues;
      validateOnOpen?: boolean;
    }) => {
      setReceiverSheetValues(pickReceiverValues(form.getValues()));
      setReceiverSheetFocus(options?.focusField);
      setReceiverSheetValidate(options?.validateOnOpen ?? false);
      setReceiverSheetOpen(true);
    },
    [form],
  );

  const issueLocationForReceiver = isEditMode
    ? (editableInvoice?.issueLocation ?? null)
    : (prefill?.issueLocation ?? null);

  const applyReceiverValues = (
    values: InvoiceReceiverFormValues,
    meta: InvoiceReceiverApplyMeta,
  ) => {
    const options = { shouldDirty: true, shouldValidate: true } as const;
    const postal = resolveGenericPostalCode(
      values.receiver_rfc,
      values.receiver_postal_code,
      issueLocationForReceiver,
    );
    form.setValue("receiver_name", values.receiver_name, options);
    form.setValue("receiver_rfc", values.receiver_rfc, options);
    form.setValue("receiver_tax_regime", values.receiver_tax_regime, options);
    form.setValue("receiver_postal_code", postal, options);
    form.setValue("cfdi_usage", values.cfdi_usage, options);
    form.setValue("payment_form", values.payment_form, options);
    form.setValue("payment_method", values.payment_method, options);
    form.setValue(
      "propagate_receiver_to_client",
      meta.propagateReceiverToClient,
      options,
    );

    const clientTypeForRetention = isEditMode
      ? receiverClientType
      : (prefill?.clientType ?? null);
    const nextRetentionRequired = inferRetentionRequired({
      clientType: clientTypeForRetention,
      receiverRfc: values.receiver_rfc,
      retainedTax: form.getValues("retained_tax"),
      concepts: form.getValues("concepts"),
    });
    form.setValue("retention_required", nextRetentionRequired, options);
    form.setValue("apply_retained_tax", nextRetentionRequired, options);
  };

  /** Lleva al usuario al primer campo inválido, incluso si vive en el sheet fiscal. */
  const handleInvalidSubmit = (errors: FieldErrors<InvoiceFormValues>) => {
    setShowValidationSummary(true);

    const receiverField = INVOICE_RECEIVER_FIELD_NAMES.find((name) => errors[name]);
    if (receiverField) {
      openReceiverSheet({ focusField: receiverField, validateOnOpen: true });
      return;
    }

    const focusableField = (["discount", "notes", "customer_notes"] as const).find(
      (name) => errors[name],
    );
    if (focusableField) {
      form.setFocus(focusableField);
      return;
    }

    if (errors.concepts) {
      document.getElementById(CONCEPTS_SECTION_ID)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };

  useEffect(() => {
    if (!isEditMode && prefillIsError && prefillError && !isAlreadyInvoicedByError && !isAccessoryBlockedByError && !isFalseTripBlockedByError) {
      toast({
        variant: "destructive",
        title: copy.create.prefillErrorToast,
        description: getErrorMessage(prefillError),
      });
    }
  }, [prefillIsError, prefillError, isEditMode, isAlreadyInvoicedByError, isAccessoryBlockedByError, isFalseTripBlockedByError]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isEditMode && isEditableInvoiceError && editableInvoiceError) {
      toast({
        variant: "destructive",
        title: copy.edit.loadErrorToast,
        description: getErrorMessage(editableInvoiceError),
      });
    }
  }, [isEditMode, isEditableInvoiceError, editableInvoiceError]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isEditMode && tripId) {
      form.setValue("trip_ids", [tripId]);
    }
  }, [tripId, isEditMode, form]);

  useEffect(() => {
    if (!isEditMode && prefill) {
      if (
        !shouldHydrateInvoiceCreate(
          hydratedPrefillKeyRef.current,
          tripId,
          billingScope,
          { formIsDirty: form.formState.isDirty, legId: splitLegId },
        )
      ) {
        return;
      }
      const preserveConcepts = shouldPreserveSeededInvoiceConcepts(
        hydratedPrefillKeyRef.current,
        tripId,
        billingScope,
        splitLegId,
      );
      hydratedPrefillKeyRef.current = invoiceCreateHydrationKey(
        tripId,
        billingScope,
        splitLegId,
      );
      const personaMoral = prefill.clientType === "company";
      const resolvedTaxRate = prefill.taxRate ?? 0.16;
      const suggested =
        prefill.suggestedConcepts.length > 0
          ? prefill.suggestedConcepts.map(mapInvoiceConceptToFormInput)
          : [];
      const seededConcepts = isServiceOnlyScope
        ? suggested
        : suggested.length > 0
          ? suggested
          : [
              defaultFleteConceptFormLine(prefill.subtotal ?? 0, {
                taxRate: resolvedTaxRate,
                retencionAplica: personaMoral,
              }),
            ];
      const prefillGeneric = resolveGenericReceiverAdjustment({
        receiverRfc: prefill.receiverRfc,
        receiverTaxRegime: prefill.receiverTaxRegime,
        cfdiUsage: prefill.cfdiUsage ?? "S01",
      });
      const receiverRfc = prefill.receiverRfc ?? "";
      form.reset({
        trip_ids: tripId ? [tripId] : [],
        receiver_rfc: receiverRfc,
        receiver_name: prefill.receiverName ?? "",
        cfdi_usage: prefillGeneric?.cfdiUsage ?? prefill.cfdiUsage ?? "S01",
        receiver_tax_regime:
          prefillGeneric?.receiverTaxRegime ?? prefill.receiverTaxRegime ?? "",
        receiver_postal_code: resolveGenericPostalCode(
          receiverRfc,
          prefill.receiverPostalCode,
          prefill.issueLocation,
        ),
        // X24: API ya prefill según payment_terms (crédito→PPD/99; contado→PUE+forma).
        payment_form: prefill.paymentForm ?? "99",
        payment_method: prefill.paymentMethod as "PUE" | "PPD",
        currency: "MXN",
        subtotal: prefill.subtotal ?? 0,
        discount: 0,
        apply_retained_tax: personaMoral,
        retention_required: personaMoral,
        concepts: preserveConcepts
          ? form.getValues("concepts")
          : seededConcepts,
        total_tax: prefill.totalTax ?? 0,
        retained_tax: prefill.retainedTax ?? 0,
        total: prefill.total ?? 0,
        notes: "",
        customer_notes: "",
        stamp: false,
        propagate_receiver_to_client: false,
      });
    }
  }, [prefill, form, isEditMode, tripId, isServiceOnlyScope, billingScope]);

  useEffect(() => {
    if (!isEditMode || !editableInvoice) return;
    if (isResolvingReceiverClientType) return;
    if (
      !shouldHydrateInvoiceEdit(
        hydratedEditKeyRef.current,
        editableInvoice.id,
        { formIsDirty: form.formState.isDirty },
      )
    ) {
      return;
    }

    const retentionRequiredForEdit = inferRetentionRequired({
      clientType: receiverClientType,
      retainedTax: editableInvoice.retainedTax,
      receiverRfc: editableInvoice.receiverRfc,
      concepts: editableInvoice.concepts,
    });

    hydratedEditKeyRef.current = invoiceEditHydrationKey(editableInvoice.id);
    const editGeneric = resolveGenericReceiverAdjustment({
      receiverRfc: editableInvoice.receiverRfc,
      receiverTaxRegime: editableInvoice.receiverTaxRegime,
      cfdiUsage: editableInvoice.cfdiUsage ?? "S01",
    });
    const receiverRfc = editableInvoice.receiverRfc ?? "";
    form.reset({
      receiver_rfc: receiverRfc,
      receiver_name: editableInvoice.receiverName ?? "",
      cfdi_usage: editGeneric?.cfdiUsage ?? editableInvoice.cfdiUsage ?? "S01",
      receiver_tax_regime:
        editGeneric?.receiverTaxRegime ?? editableInvoice.receiverTaxRegime ?? "",
      receiver_postal_code: resolveGenericPostalCode(
        receiverRfc,
        editableInvoice.receiverPostalCode,
        editableInvoice.issueLocation,
      ),
      payment_form: editableInvoice.paymentForm ?? "99",
      payment_method: (editableInvoice.paymentMethod ?? "PUE") as "PUE" | "PPD",
      currency: "MXN",
      subtotal: editableInvoice.subtotal ?? 0,
      discount:
        editableInvoice.discount != null && editableInvoice.discount > 0
          ? editableInvoice.discount
          : 0,
      apply_retained_tax:
        retentionRequiredForEdit || (editableInvoice.retainedTax ?? 0) > 0,
      retention_required: retentionRequiredForEdit,
      concepts:
        editableInvoice.concepts.length > 0
          ? editableInvoice.concepts.map(mapInvoiceConceptToFormInput)
          : defaultInvoiceFormValues().concepts,
      total_tax: editableInvoice.totalTax ?? 0,
      retained_tax: editableInvoice.retainedTax ?? 0,
      total: editableInvoice.total ?? 0,
      notes: editableInvoice.notes ?? "",
      customer_notes: editableInvoice.customerNotes ?? "",
      stamp: false,
      propagate_receiver_to_client: false,
    });
  }, [
    isEditMode,
    editableInvoice,
    form,
    receiverClientType,
    isResolvingReceiverClientType,
  ]);

  // F0 deseable (PRD D5): CTA «Corregir receptor» desde detalle → edit con sheet + focus RFC.
  useEffect(() => {
    if (!isEditMode || !editableInvoice) return;
    if (openedReceiverFromStampRef.current) return;
    if (
      hydratedEditKeyRef.current !==
      invoiceEditHydrationKey(editableInvoice.id)
    ) {
      return;
    }

    const navState = location.state as
      | {
          openReceiverFiscal?: boolean;
          focusReceiverField?: keyof InvoiceReceiverFormValues;
          from?: string;
        }
      | null
      | undefined;
    if (!navState?.openReceiverFiscal) return;

    openedReceiverFromStampRef.current = true;
    const focusField = navState.focusReceiverField ?? "receiver_rfc";
    const from = navState.from;
    const pathname = location.pathname;
    // Diferir setState del sheet (evita react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      openReceiverSheet({ focusField });
      navigate(pathname, {
        replace: true,
        state: from ? { from } : undefined,
      });
    });
  }, [
    isEditMode,
    editableInvoice,
    location.pathname,
    location.state,
    navigate,
    openReceiverSheet,
  ]);

  // Moneda fija temporal: el sistema solo soporta MXN.
  useEffect(() => {
    form.setValue("currency", "MXN", { shouldValidate: false });
  }, [form]);

  const handleMutationError = (title: string, err: unknown) => {
    const messages = formatInvoiceApiErrorMessages(err);
    setApiErrorMessages(messages);
    setShowValidationSummary(messages.length > 0);
    toast({
      variant: "destructive",
      title,
      description: messages[0] ?? getErrorMessage(err),
    });
  };

  const navigateToInvoiceDetail = (id: string) => {
    const postFrom = isEditMode
      ? `/invoices/${id}/edit`
      : resolveInvoiceBackHref(fromState, { tripId: tripId || undefined });
    allowLeave();
    navigate(`/invoices/${id}`, { state: { from: postFrom } });
  };

  const recoverDraftAfterStampFailure = async (err: unknown) => {
    const messages = formatInvoiceApiErrorMessages(err);
    setApiErrorMessages(messages);
    setShowValidationSummary(messages.length > 0);
    toast({
      variant: "destructive",
      title: copy.create.stampErrorToast,
      description: messages[0] ?? copy.create.stampErrorDraftSaved,
    });

    if (isEditMode && invoiceId) {
      navigateToInvoiceDetail(invoiceId);
      return;
    }

    if (!tripId) return;
    const refreshed = await refetchTripContext();
    const draftId = refreshed.data?.invoicing.invoiceId;
    if (draftId) {
      navigateToInvoiceDetail(draftId);
    }
  };

  const { mutate, isPending } = useCreateInvoice({
    onSuccess: (invoice) => {
      const stamped = submitIntentRef.current === "stamp";
      setActiveSubmitIntent(null);
      toast({
        title: stamped
          ? copy.create.stampSuccessToast
          : copy.create.draftSuccessToast,
      });
      navigateToInvoiceDetail(invoice.id);
    },
    onError: (err) => {
      setActiveSubmitIntent(null);
      resetAllowLeave();
      if (submitIntentRef.current === "stamp") {
        void recoverDraftAfterStampFailure(err);
        return;
      }
      handleMutationError(copy.create.errorToast, err);
    },
  });

  const { mutate: stampInvoice, isPending: isStamping } = useStampInvoice({
    onSuccess: (invoice) => {
      setActiveSubmitIntent(null);
      toast({ title: copy.create.stampSuccessToast });
      navigateToInvoiceDetail(invoice.id);
    },
    onError: (err) => {
      setActiveSubmitIntent(null);
      resetAllowLeave();
      void recoverDraftAfterStampFailure(err);
    },
  });

  const { mutate: updateInvoice, isPending: isUpdating } = useUpdateInvoice({
    onSuccess: (invoice) => {
      if (submitIntentRef.current === "stamp") {
        stampInvoice(invoice.id);
        return;
      }
      setActiveSubmitIntent(null);
      toast({ title: copy.edit.successToast });
      navigateToInvoiceDetail(invoice.id);
    },
    onError: (err) => {
      setActiveSubmitIntent(null);
      resetAllowLeave();
      handleMutationError(copy.edit.errorToast, err);
    },
  });

  const { mutate: deleteInvoice, isPending: isDeleting } = useDeleteInvoice({
    onSuccess: () => {
      setActiveSubmitIntent(null);
      toast({ title: copy.edit.deleteSuccessToast });
      allowLeave();
      navigate(INVOICEABLE_PATH);
    },
    onError: (err) => {
      setActiveSubmitIntent(null);
      resetAllowLeave();
      handleMutationError(copy.edit.errorToast, err);
    },
  });

  const handleDiscardChanges = () => {
    form.reset();
  };

  const handleCancelNavigate = () => {
    if (formIsDirty) {
      // El guard bloquea; forzar salida intencional vía allowLeave.
      allowLeave();
    }
    navigate(shellBackHref);
  };

  const onSubmit = (values: InvoiceFormValues) => {
    setApiErrorMessages([]);
    const intent = submitIntentRef.current;
    const wantStamp = intent === "stamp";

    if (wantStamp && stampingBlocked) {
      toast({
        variant: "destructive",
        title: copy.createReadiness.blockedTitle,
        description: copy.createReadiness.blockedBody,
      });
      return;
    }

    if (wantStamp && cartaPorteBlocksStamp) {
      toast({
        variant: "destructive",
        title: copy.createReadiness.blockedTitle,
        description: copy.checklist.cartaPorteStampDisabled,
      });
      return;
    }

    if (isEditMode) {
      if (!invoiceId) return;
      const payload = parseDraftInvoicePayload(values);
      const postal = resolveGenericPostalCode(
        payload.receiver_rfc,
        payload.receiver_postal_code,
        issueLocationForReceiver,
      );
      updateInvoice({
        id: invoiceId,
        payload: {
          receiverRfc: payload.receiver_rfc,
          receiverName: payload.receiver_name,
          cfdiUsage: payload.cfdi_usage,
          receiverTaxRegime: payload.receiver_tax_regime,
          receiverPostalCode: postal,
          paymentForm: payload.payment_form,
          paymentMethod: payload.payment_method,
          currency: "MXN",
          subtotal: payload.subtotal,
          discount: payload.discount,
          totalTax: payload.total_tax,
          retainedTax: payload.retained_tax,
          total: payload.total,
          concepts: payload.concepts?.map(mapFormConceptToPayload),
          notes: payload.notes || null,
          customerNotes: payload.customer_notes || null,
          propagateReceiverToClient: payload.propagate_receiver_to_client === true,
        },
      });
      return;
    }

    if (!hasTripContext) {
      toast({
        variant: "destructive",
        title: copy.create.tripRequiredToast,
        description: copy.create.tripRequiredDescription,
      });
      return;
    }

    const parsed = safeParseCreateInvoicePayload(values, tripId, billingScope, {
      splitLegId: isSplitShareScope ? splitLegId : undefined,
      attachCartaPorte: isSplitShareScope ? attachCartaPorte : undefined,
    });
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => issue.message);
      setApiErrorMessages(messages);
      setShowValidationSummary(true);
      const tripIdsMissing = parsed.error.issues.some((issue) =>
        issue.path.includes("trip_ids"),
      );
      toast({
        variant: "destructive",
        title: tripIdsMissing
          ? copy.create.tripRequiredToast
          : copy.validation.formSummary,
        description:
          messages[0] ??
          (tripIdsMissing ? copy.create.tripRequiredDescription : undefined),
      });
      return;
    }
    const payload = parsed.data;
    const postal = resolveGenericPostalCode(
      payload.receiver_rfc,
      payload.receiver_postal_code,
      issueLocationForReceiver,
    );

    mutate({
      tripIds: payload.trip_ids,
      billingScope: payload.billing_scope ?? billingScope,
      splitLegId: isSplitShareScope ? (splitLegId ?? undefined) : undefined,
      attachCartaPorte: isSplitShareScope ? attachCartaPorte : undefined,
      receiverRfc: payload.receiver_rfc,
      receiverName: payload.receiver_name,
      cfdiUsage: payload.cfdi_usage,
      receiverTaxRegime: payload.receiver_tax_regime,
      receiverPostalCode: postal,
      paymentForm: payload.payment_form,
      paymentMethod: payload.payment_method,
      currency: "MXN",
      subtotal: payload.subtotal,
      discount: payload.discount,
      totalTax: payload.total_tax,
      retainedTax: payload.retained_tax,
      total: payload.total,
      concepts: payload.concepts?.map(mapFormConceptToPayload),
      notes: payload.notes || undefined,
      customerNotes: payload.customer_notes || undefined,
      stamp: wantStamp,
      propagateReceiverToClient: payload.propagate_receiver_to_client === true,
    });
  };

  const requestSubmitWithIntent = (intent: SubmitIntent) => {
    submitIntentRef.current = intent;
    setActiveSubmitIntent(intent);
    void form.handleSubmit(
      (values) => {
        setShowValidationSummary(false);
        onSubmit(values);
      },
      (errors) => {
        setActiveSubmitIntent(null);
        handleInvalidSubmit(errors);
      },
    )();
  };

  const isBusy = isPending || isUpdating || isStamping || isDeleting;
  const stampButtonLabel =
    isBusy && activeSubmitIntent === "stamp"
      ? copy.create.stampingSubmit
      : copy.create.stampSubmit;
  const draftButtonLabel =
    isBusy && activeSubmitIntent === "draft"
      ? copy.label.saving
      : isEditMode
        ? copy.edit.submit
        : copy.create.draftSubmit;

  const shellTitle = isEditMode
    ? editableInvoice
      ? copy.edit.titleWithFolio(editableInvoice.serie, editableInvoice.folio)
      : copy.edit.title
    : isFalseTripScope
      ? copy.create.titleFalseTrip
      : isSplitShareScope
        ? copy.create.titleSplitShare
        : isAccessoryScope
          ? copy.create.titleAccessory
          : copy.create.title;

  const shellCrumbs: readonly Crumb[] = isEditMode
    ? [
        { label: INVOICES_MODULE_LABEL, to: INVOICES_LIST_PATH },
        {
          label: editableInvoice
            ? `${editableInvoice.serie}-${editableInvoice.folio}`
            : copy.edit.title,
        },
      ]
    : [
        { label: copy.create.crumbsInvoiceable, to: INVOICEABLE_PATH },
        { label: copy.create.crumbsCurrent },
      ];

  const tripSublineTrip = isEditMode
    ? editableInvoice?.trips[0]
    : null;
  const shellSubtitle = (
    <InvoiceCreateTripSubline
      tripId={
        isEditMode
          ? tripSublineTrip?.tripId
          : tripContext?.id || prefill?.tripId || tripId
      }
      tripCode={
        isEditMode
          ? tripSublineTrip?.tripCode
          : tripContext?.tripCode || prefill?.tripCode
      }
      originCity={
        isEditMode
          ? tripSublineTrip?.originCity
          : tripContext?.originCity
      }
      destinationCity={
        isEditMode
          ? tripSublineTrip?.destinationCity
          : tripContext?.destinationCity
      }
      completedAt={resolveInvoiceCreateTripCompletedAt({
        mode: isEditMode ? "edit" : "create",
        createActualArrival: tripContext?.actualArrival,
        editActualArrival: editTripForCompletedAt?.actualArrival,
      })}
      tripReturnFrom={isEditMode ? undefined : tripReturnFrom}
    />
  );

  const shellTitleAddon = isEditMode ? (
    <Badge variant="neutral" tone="soft">
      {copy.edit.draftBadge}
    </Badge>
  ) : null;

  /** A1-F2: el tipo va en el título; badge de alcance solo si no es flete primario. */
  const shellTrailing =
    formBillingScope !== "primary_transport" ? (
      <InvoiceBillingScopeBadge scope={formBillingScope} />
    ) : null;

  const draftSavedLabel =
    isEditMode && editableInvoice
      ? formatInvoiceDraftSavedLabel({
          updatedAt: editableInvoice.updatedAt,
          userName:
            editableInvoice.updatedByName?.trim() ||
            editableInvoice.createdByName?.trim() ||
            null,
        })
      : null;

  const linkedTripCodeForDelete =
    editableInvoice?.trips[0]?.tripCode?.trim() || null;

  const hasTripPrefill = !isEditMode && Boolean(prefill);
  const conceptsSectionDescription =
    hasTripPrefill
      ? undefined
      : formBillingScope === "false_trip"
        ? copy.concepts.sectionDescriptionFalseTrip
        : formBillingScope === "split_share"
          ? copy.concepts.sectionDescriptionSplitShare
          : isServiceOnlyBillingScope(formBillingScope)
            ? copy.concepts.sectionDescriptionAccessory
            : copy.concepts.sectionDescription;

  const fieldErrorMessages = collectFieldErrorMessages(form.formState.errors);
  const validationSummaryMessages = [...fieldErrorMessages, ...apiErrorMessages];
  const validationSummaryTitle =
    apiErrorMessages.length > 0
      ? copy.validation.fiscalSummary
      : copy.validation.formSummary;

  const isCreateContextLoading =
    !isEditMode &&
    hasTripContext &&
    !isCreateBlocked &&
    (isTripContextLoading ||
      prefillLoading ||
      (isSplitShareScope && isRevenueSplitLoading));

  const editPageGate = isEditMode
    ? resolveInvoiceEditPageGate({
        isLoading: isLoadingEditableInvoice,
        isError: isEditableInvoiceError,
        error: editableInvoiceError,
        invoice: editableInvoice,
      })
    : null;

  if (editPageGate?.kind === "loading") {
    return (
      <InvoiceFormPageShell
        isLoading
        crumbs={shellCrumbs}
        title={shellTitle}
      />
    );
  }

  if (editPageGate?.kind === "loadError") {
    const isForbidden = editPageGate.errorState === "forbidden";
    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={copy.edit.title}
        subtitle={copy.edit.loadErrorToast}
      >
        <Card>
          <CardHeader>
            <CardTitle>
              {isForbidden
                ? copy.edit.loadErrorForbiddenTitle
                : copy.edit.loadErrorTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {isForbidden
                ? copy.edit.loadErrorForbiddenBody
                : editableInvoiceError
                  ? getErrorMessage(editableInvoiceError)
                  : copy.edit.loadErrorBody}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() => void refetchEditableInvoice()}
              >
                {copy.edit.loadErrorRetry}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/finance/invoices")}
              >
                {copy.edit.backToFinance}
              </Button>
            </div>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  if (editPageGate?.kind === "notEditable") {
    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={copy.edit.title}
        subtitle={copy.edit.notEditableHint}
      >
        <Card>
          <CardHeader>
            <CardTitle>{copy.edit.notEditableTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{copy.edit.notEditableBody}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/finance/invoices")}
            >
              {copy.edit.backToFinance}
            </Button>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  if (!isEditMode && !hasTripContext) {
    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={shellTitle}
        subtitle={FINANCE_INVOICE_FROM_TRIP_CTA.emptyDescription}
      >
        <Card>
          <CardHeader>
            <CardTitle>{copy.empty.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{copy.empty.body}</p>
            <div className="flex flex-wrap gap-3">
              {canInvoiceFromTrip ? (
                <Button
                  type="button"
                  onClick={() =>
                    navigate(FINANCE_INVOICE_FROM_TRIP_CTA.invoiceablePath)
                  }
                >
                  {FINANCE_INVOICE_FROM_TRIP_CTA.label}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/finance/invoices")}
              >
                {copy.empty.backToFinance}
              </Button>
            </div>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  if (isCreateContextLoading) {
    return (
      <InvoiceFormPageShell
        isLoading
        crumbs={shellCrumbs}
        title={shellTitle}
      />
    );
  }

  if (!isEditMode && isSplitShareMissingLegId) {
    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={shellTitle}
        subtitle={copy.create.blockedSubtitleSplitShare}
      >
        <Card>
          <CardHeader>
            <CardTitle>{splitShareCopy.missingLegIdTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InvoiceBillingScopeBanner scope="split_share" notThisOnly />
            <p className="text-sm text-muted-foreground">
              {splitShareCopy.missingLegIdBody}
            </p>
            <Button
              type="button"
              onClick={() =>
                navigate(`/trips/${tripId}`, {
                  state: { from: tripReturnFrom },
                })
              }
            >
              {splitShareCopy.viewTripInvoicing}
            </Button>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  if (!isEditMode && isSplitShareLegAlreadyInvoiced && alreadyInvoicedSplitLeg) {
    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={shellTitle}
        subtitle={copy.create.blockedSubtitleSplitShare}
      >
        <Card>
          <CardHeader>
            <CardTitle>{splitShareCopy.alreadyInvoicedTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InvoiceBillingScopeBanner scope="split_share" notThisOnly />
            <p className="text-sm text-muted-foreground">
              {splitShareCopy.alreadyInvoicedBody}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() =>
                  navigate(`/invoices/${alreadyInvoicedSplitLeg.invoiceId}`)
                }
              >
                {splitShareCopy.viewExistingInvoice}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  navigate(`/trips/${tripId}`, {
                    state: { from: tripReturnFrom },
                  })
                }
              >
                {splitShareCopy.viewTripInvoicing}
              </Button>
            </div>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  if (!isEditMode && isCreateBlocked) {
    const blockedByOperationSat =
      isBlockedByTripContext &&
      !isAlreadyInvoicedByError &&
      !isAccessoryBlockedByError &&
      !isFalseTripBlockedByError &&
      !linkedInvoiceId &&
      !!tripContext?.invoicing.blockReason;
    const blockedTitle = isBlockedByActiveSplitWrongScope
      ? copy.blocked.titleSplitShare
      : isFalseTripScope
      ? copy.blocked.titleFalseTrip
      : isAccessoryScope
        ? copy.blocked.titleAccessory
        : blockedByOperationSat
          ? copy.blocked.titleNotReady
          : copy.blocked.title;

    const blockedBody = isBlockedByActiveSplitWrongScope
      ? copy.blocked.bodySplitShare
      : blockedReason;

    return (
      <InvoiceFormPageShell
        crumbs={shellCrumbs}
        title={shellTitle}
        subtitle={
          isBlockedByActiveSplitWrongScope
            ? copy.create.blockedSubtitleSplitShare
            : isFalseTripScope
            ? copy.create.blockedSubtitleFalseTrip
            : isAccessoryScope
              ? copy.create.blockedSubtitleAccessory
              : copy.create.blockedSubtitle
        }
      >
        <Card>
          <CardHeader>
            <CardTitle>{blockedTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <InvoiceBillingScopeBanner scope={billingScope} notThisOnly />
            <p className="text-sm text-muted-foreground">{blockedBody}</p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() =>
                  isBlockedByActiveSplitWrongScope && tripId
                    ? navigate(`/trips/${tripId}`, {
                        state: { from: tripReturnFrom },
                      })
                    : navigate(shellBackHref)
                }
              >
                {isBlockedByActiveSplitWrongScope
                  ? splitShareCopy.viewTripInvoicing
                  : copy.blocked.backToTrip}
              </Button>
              {tripId && /ruta|paradas|coordenadas|distancias|carta\s+porte/i.test(blockedReason) ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    navigate(`/trips/${tripId}?tab=route`, {
                      state: { from: tripReturnFrom },
                    })
                  }
                >
                  {copy.blocked.goToRouteTab}
                </Button>
              ) : null}
              {tripId && /carga|mercanc/i.test(blockedReason) ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    navigate(`/trips/${tripId}?tab=cargo`, {
                      state: { from: tripReturnFrom },
                    })
                  }
                >
                  {copy.blocked.goToCargoTab}
                </Button>
              ) : null}
              {linkedInvoiceId && !isBlockedByActiveSplitWrongScope ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/invoices/${linkedInvoiceId}`)}
                >
                  {copy.blocked.viewInvoice(linkedInvoiceFolio)}
                </Button>
              ) : !isBlockedByActiveSplitWrongScope ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/finance/invoices")}
                >
                  {copy.blocked.goFinance}
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </InvoiceFormPageShell>
    );
  }

  return (
    <InvoiceFormPageShell
      crumbs={shellCrumbs}
      title={shellTitle}
      titleAddon={shellTitleAddon}
      subtitle={shellSubtitle}
      trailing={shellTrailing}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // Enter en el form = primaria FA5 (Timbrar).
          requestSubmitWithIntent("stamp");
        }}
        className="space-y-6"
      >
        {stampingBlocked ? (
          <AlertWithIcon variant="destructive">
            <div className="space-y-2">
              <p className="font-medium">{copy.createReadiness.blockedTitle}</p>
              <p className="text-sm">{copy.createReadiness.blockedBody}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate("/settings/billing")}
              >
                {copy.createReadiness.goBilling}
              </Button>
            </div>
          </AlertWithIcon>
        ) : stampingReadiness ? (
          // W18 (P1-N3): FA11 «avisa sin bloquear» arriba de Nueva factura
          // (timbres pocos / agotados, sello por vencer, modo de prueba).
          <StampingReadinessAlert readiness={stampingReadiness} />
        ) : null}

        {isEditMode && editableInvoice?.lastStampError ? (
          <InvoiceStampErrorPanel
            error={editableInvoice.lastStampError}
            onCorrectDraft={() => openReceiverSheet()}
            onCorrectReceptor={() =>
              openReceiverSheet({ focusField: "receiver_rfc" })
            }
          />
        ) : null}

        <InvoiceCreateContextCards
          mode={isEditMode ? "edit" : "create"}
          prefill={prefill}
          tripId={tripId}
          invoice={editableInvoice}
          receiverName={receiverName}
          receiverRfc={receiverRfc}
          total={total}
          tripReturnFrom={isEditMode ? undefined : tripReturnFrom}
          sharePercent={isSplitShareScope ? prefill?.sharePercent : undefined}
          splitLegsInvoiced={
            isSplitShareScope
              ? tripContext?.invoicing.splitLegsInvoiced
              : undefined
          }
          splitLegsTotal={
            isSplitShareScope ? tripContext?.invoicing.splitLegsTotal : undefined
          }
          attachCartaPorte={
            isSplitShareScope && !isEditMode ? attachCartaPorte : undefined
          }
          showCartaPorte={isSplitShareScope && !isEditMode}
          cartaPorteAlreadyAttached={cartaPorteAlreadyAttached}
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:items-start">
          <div className="order-2 space-y-6 lg:order-1">
            <FormSectionCard
              title={copy.section.concepts}
              description={conceptsSectionDescription}
              icon={<ClipboardList className="h-4 w-4" />}
              contentClassName="pt-0"
            >
              <div id={CONCEPTS_SECTION_ID}>
                <InvoiceConceptsEditor
                  control={control}
                  setValue={form.setValue}
                  taxRate={taxRate}
                  tripBaseRate={
                    isServiceOnlyBillingScope(formBillingScope)
                      ? undefined
                      : (tripContext?.costs?.baseRate ?? prefill?.subtotal)
                  }
                  retentionRequired={retentionRequired}
                  billingScope={formBillingScope}
                  showDiscount
                />
              </div>
            </FormSectionCard>

            {genericAdjustment && classifyGenericRfc(receiverRfc) ? (
              <AlertWithIcon variant="info">
                {copy.genericReceiver.editAdjusted(
                  genericAdjustment.kind,
                  genericAdjustment.changes.map((change) =>
                    change.field === "receiver_tax_regime"
                      ? copy.genericReceiver.changeTaxRegime(
                          change.from || "—",
                          change.to,
                        )
                      : copy.genericReceiver.changeCfdiUsage(
                          change.from || "—",
                          change.to,
                        ),
                  ),
                )}
              </AlertWithIcon>
            ) : null}

            <InvoiceFiscalComprobanteCard
              control={control}
              onEdit={() => openReceiverSheet()}
              receiverReady={readiness.receiverOk}
            />

            <FormSectionCard
              title={copy.section.notes}
              description={copy.label.notesSectionDescription}
              icon={<StickyNote className="h-4 w-4" />}
              contentClassName="pt-0"
            >
              <InvoiceNotesFormFields control={control} idPrefix="create-invoice" />
            </FormSectionCard>
          </div>

          <aside className="order-1 space-y-4 lg:sticky lg:top-20 lg:order-2 lg:self-start">
            {/* Q-9: Importes primero en el riel (artboard Nueva). */}
            <InvoiceAmountsSummaryPanel
              control={control}
              className="w-full"
              hideTotal={false}
            />

            <InvoiceCreateReadinessChecklist
              readiness={readiness}
              stampingReadiness={stampingReadiness}
              cartaPorteReadiness={cartaPorteReadiness}
              onFixReceiver={() => openReceiverSheet()}
              onFixConcepts={() => {
                document.getElementById(CONCEPTS_SECTION_ID)?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
              }}
              onFixCartaPorte={
                linkedTripIdForCartaPorte ? handleFixCartaPorte : undefined
              }
            />
            {fiscalSheets.sheets}
            {linkedTripIdForCartaPorte && cartaPorteTrip ? (
              <>
                <CargoFiscalCorrectionSheet
                  mode="apply-now"
                  intent={cargoFiscalIntent}
                  tripId={linkedTripIdForCartaPorte}
                  tripCode={cartaPorteTrip.tripCode}
                  expectedUpdatedAt={
                    typeof cartaPorteTrip.updatedAt === "string"
                      ? cartaPorteTrip.updatedAt
                      : cartaPorteTrip.updatedAt.toISOString()
                  }
                  stops={cartaPorteTrip.stops ?? []}
                  cargo={
                    cargoFiscalId
                      ? (cartaPorteCargos.find((c) => c.id === cargoFiscalId) ??
                        null)
                      : null
                  }
                  // K-12: peso sin canceladas/devueltas; resaltar faltantes de readiness.
                  otherCargosWeightKg={cartaPorteCargos
                    .filter(
                      (c) =>
                        c.id !== cargoFiscalId &&
                        c.status !== "cancelled" &&
                        c.status !== "returned",
                    )
                    .reduce((sum, c) => sum + (c.weightInKg ?? 0), 0)}
                  vehicleCapacityKg={
                    cartaPorteVehicle?.capacities?.loadCapacity != null
                      ? cartaPorteVehicle.capacities.loadCapacity * 1000
                      : null
                  }
                  vehicleUnitNumber={cartaPorteVehicle?.unitNumber ?? null}
                  highlightMissing={cargoFiscalOpen}
                  open={cargoFiscalOpen}
                  onOpenChange={setCargoFiscalOpen}
                  onSuccess={handleCartaPorteFiscalFixSuccess}
                />
                <AmountFiscalCorrectionSheet
                  tripId={linkedTripIdForCartaPorte}
                  tripCode={cartaPorteTrip.tripCode}
                  currentBaseRate={cartaPorteTrip.costs?.baseRate ?? 0}
                  expectedUpdatedAt={
                    typeof cartaPorteTrip.updatedAt === "string"
                      ? cartaPorteTrip.updatedAt
                      : cartaPorteTrip.updatedAt.toISOString()
                  }
                  draftInvoice={
                    isEditMode && editableInvoice?.status === "draft"
                      ? editableInvoice
                      : null
                  }
                  open={amountFiscalOpen}
                  onOpenChange={setAmountFiscalOpen}
                  onSuccess={handleCartaPorteFiscalFixSuccess}
                />
                <TripFleetSnapshotRefreshSheet
                  trip={cartaPorteTrip}
                  labels={fleetCatalogLabels}
                  open={fleetRefreshOpen}
                  onOpenChange={(open) => {
                    setFleetRefreshOpen(open);
                    if (!open) handleCartaPorteFiscalFixSuccess();
                  }}
                />
              </>
            ) : null}

            <InvoiceCreateStampRail
              tripCode={
                isEditMode
                  ? editableInvoice?.trips[0]?.tripCode
                  : (tripContext?.tripCode ?? prefill?.tripCode)
              }
            />
          </aside>
        </div>

        {/* A1-F2: barra inferior — alta vs borrador (artboards Nueva / EditarBorrador). */}
        <div className="sticky bottom-0 z-10 space-y-3 border-t bg-card/95 px-4 py-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-5">
          {showValidationSummary && validationSummaryMessages.length > 0 ? (
            <FormValidationSummary
              title={validationSummaryTitle}
              messages={validationSummaryMessages}
              className="mb-0 max-h-40 overflow-y-auto"
            />
          ) : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-3">
            {isEditMode ? (
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                {canDeleteDraft && editableInvoice ? (
                  <button
                    type="button"
                    className="text-sm text-destructive underline-offset-4 hover:underline disabled:opacity-50"
                    disabled={isBusy}
                    onClick={() => setDeleteDialogOpen(true)}
                  >
                    {copy.edit.deleteDraft}
                  </button>
                ) : null}
                {draftSavedLabel ? (
                  <span className="text-xs text-muted-foreground">
                    {draftSavedLabel}
                  </span>
                ) : null}
              </div>
            ) : (
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm text-muted-foreground">
                  {copy.amountsPanel.totalLabel}{" "}
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatMxCurrency(total)}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {copy.create.submitHint(prefill?.serie ?? "")}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row sm:flex-wrap sm:items-center">
              {isEditMode && formIsDirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={handleDiscardChanges}
                >
                  {copy.edit.discardChanges}
                </Button>
              ) : !isEditMode ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={handleCancelNavigate}
                >
                  {copy.label.cancel}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => requestSubmitWithIntent("draft")}
              >
                {draftButtonLabel}
              </Button>
              {canExecuteStamp ? (
                <div className="flex flex-col items-stretch gap-1 sm:items-end">
                  <Button
                    type="button"
                    disabled={
                      isBusy || stampingBlocked || cartaPorteBlocksStamp
                    }
                    onClick={() => requestSubmitWithIntent("stamp")}
                  >
                    {stampButtonLabel}
                  </Button>
                  {cartaPorteBlocksStamp ? (
                    <p className="text-xs text-muted-foreground">
                      {copy.checklist.cartaPorteStampDisabled}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </form>

      <InvoiceReceiverEditSheet
        open={receiverSheetOpen}
        onOpenChange={setReceiverSheetOpen}
        values={receiverSheetValues}
        onApply={applyReceiverValues}
        validateOnOpen={receiverSheetValidate}
        focusField={receiverSheetFocus}
        showPropagateToClient
        propagateReceiverToClient={watchedPropagateReceiver === true}
        issueLocation={issueLocationForReceiver}
      />

      <UnsavedChangesDialog blocker={blocker} />

      {isEditMode && editableInvoice ? (
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {copy.edit.deleteTitle(
                  editableInvoice.serie,
                  editableInvoice.folio,
                )}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {copy.edit.deleteBody}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="space-y-2 text-sm">
              {linkedTripCodeForDelete ? (
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-success"
                    aria-hidden
                  />
                  <span>
                    {copy.edit.deleteReturnsToInvoiceable(
                      linkedTripCodeForDelete,
                    )}
                  </span>
                </li>
              ) : null}
              <li className="flex items-start gap-2 text-muted-foreground">
                <Minus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{copy.edit.deleteCannotUndo}</span>
              </li>
            </ul>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                {copy.label.cancel}
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive hover:bg-destructive/90"
                disabled={isDeleting}
                onClick={() => deleteInvoice(editableInvoice.id)}
              >
                {copy.edit.deleteConfirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </InvoiceFormPageShell>
  );
}
