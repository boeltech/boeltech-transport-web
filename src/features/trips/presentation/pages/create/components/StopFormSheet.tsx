/**
 * StopFormSheet - Sheet lateral para agregar/editar paradas
 * Clean Architecture - Presentation Layer
 *
 * Validación (excepción documentada vs form-validation-ux «zodResolver»):
 * - No usa `zodResolver`/`tripStopSchema` en el Sheet del detalle.
 * - Gate UX: `getMissingRequiredFields` + errores manuales RHF.
 * - SoT al guardar: `validateTripStopAddressComplete` → bridge
 *   `validateTripStopInlineAddress` + fiscal del paquete
 *   (`requireFiscal: false` cuando `keepBillingCollapsed`, ADR-0078).
 * - `tripStopSchema` sigue siendo el contrato del wizard/RouteStep; no
 *   duplicar reglas SAT aquí.
 *
 * Patrón UI: Sheet lateral derecho con secciones en `FormSectionCard`.
 * Tab Ruta: siempre `variant="sheet"`.
 *
 * Ubicación: src/features/trips/presentation/pages/create/components/StopFormSheet.tsx
 */

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { isGenericRfc, isCartaPorteListBadgeReady } from "@boeltech/cfdi-domain";
import { useForm, useFormState, useWatch, Controller } from "react-hook-form";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Switch } from "@shared/ui/switch";
import {
  AddressGeocodingSectionContent,
  AddressGeocodingSectionTitle,
  EntityAddressForm,
  resolveGeolocationPanelMode,
  setFormCoordinates,
  type EntityAddressFormSection,
} from "@shared/ui/address-input";
import { ADDRESS_FORM_COPY } from "@shared/ui/address-input/addressFormCopy";
import {
  MapPin,
  AlertCircle,
  Building2,
  Phone,
  ScrollText,
  ChevronDown,
} from "lucide-react";
import {
  FormFieldShell,
  FormValidationSummary,
  RHFTextField,
  RHFTextareaField,
  DateTimeField,
  getFieldErrorAriaProps,
  TRIP_SCHEDULE_DEFAULT_TIME,
} from "@shared/ui/form";
import { FormSectionCard } from "@shared/ui/form-section-card";
import { DetailAlertCard } from "@shared/ui/data-display/DetailAlertCard";
import {
  StopFormSheetCategorySection,
  StopFormSheetAddressOriginSection,
  StopFormPlaceCard,
} from "./stop-form";
import {
  STOP_APPOINTMENT_FROM_ID,
  STOP_APPOINTMENT_TO_ID,
  StopAppointmentReviewCard,
  StopAppointmentSection,
} from "./stop-form/StopAppointmentSection";
import { ScrollHintArea } from "./stop-form/ScrollHintArea";
import {
  appointmentFromFormValues,
  isAppointmentToInvalid,
} from "../../../helpers/stopAppointmentDisplay";
import {
  contactFoldSummary,
  counterpartyFoldSummary,
  counterpartyMissingAtStamp,
  notesFoldSummary,
} from "./stop-form/stopFormFlatSummaries";
import { OptionalFolds } from "@shared/ui/optional-folds";
import { Badge } from "@shared/ui/badge";
import { LOCATION_FIELD_COPY } from "@shared/ui/location";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@shared/ui/collapsible";
import { cn } from "@shared/lib/utils/cn";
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
import AddressInput from "@shared/ui/address-input/AddressInput";
import { useToast, useOverlayMutationFeedback } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
  isAxiosError,
} from "@shared/api/interceptors/error-handler";
import { usePermissions } from "@shared/permissions";

import { isStopFormFieldValidationError } from "./stopFormFieldValidationError";

import { useActiveClients } from "@features/clients/application/hooks/useClients";
import { useClientAddress } from "@features/clients/application/hooks/useClientAddresses";
import { useCreateClientAddress } from "@features/clients/application/hooks/useCreateClientAddress";
import { useUpdateClientAddress } from "@features/clients/application/hooks/useUpdateClientAddress";
import type { AddressSearchListItem } from "@shared/ui/address-picker/types";
import {
  synthesizeSearchItemFromLocationValue,
  type LocationValue,
} from "@shared/ui/location";
import { ownerTypesForRouteSlot } from "@features/trips/presentation/components/trip-route/routeAddressPickerOwnerTypes";
import { Checkbox } from "@shared/ui/checkbox";

import type { TripStopFormValues } from "./validation";
import { stopHasUnifiedAddressId } from "./validation";
import {
  type StopFormData,
  type StopDialogFormValues,
  type StopAddressPrefillRef,
  getEmptyStopDialogValues,
  tripStopToDialogValues,
  mergeDialogWithClientCatalog,
  resolveRemitenteFiscalFromClientAddress,
  addressSearchItemToDialogSlice,
  applyAddressPickerClearSlice,
  locationValueToDialogSlice,
  buildStopPrefillRefFromSearchItem,
  clientAddressCatalogHydrationSlice,
  shouldShowPrefillMissingGeolocationNotice,
} from "./stopDialogAddressMapper";
import {
  detachStopFromClientCatalog,
  canOfferClientAddressCreate,
  canOfferClientAddressWriteBack,
  resolveClientAddressFormContextForCatalog,
  shouldDefaultSaveNewAddressToClient,
  stopDialogDiffersFromClientCatalog,
  stopDialogToClientAddressCreateDto,
  stopDialogToClientAddressFormData,
  stopDialogToClientAddressUpdateDto,
} from "./stopClientAddressWriteBack";
import {
  resolveUnifiedCatalogId,
  submitStopThenCreateCatalog,
  withUnifiedCatalogIds,
} from "./stopFormPersistCatalog";
import { isUnifiedAddressId } from "@features/trips/domain";
import { validateClientAddressFormComplete } from "@features/clients/presentation/validation/clientAddressSchema";
import {
  fiscalMissingLabelToFieldName,
  getTripStopFiscalMissingLabels,
  shouldExpandStopBillingOnValidation,
  validateTripStopAddressComplete,
} from "../validation/tripStopAddressValidation";
import { LOCATION_CAPTURE_LABELS } from "./wizardCopy";
import { wizardCopy } from "../../../copy";

const stopForm = wizardCopy.route.stopForm;
import {
  RFC_PUBLICO_GENERAL,
  getDeliveryFiscalCopy,
  getPrimaryFiscalSectionCopy,
  publicGeneralRfcNotice,
  resolveStopFiscalUiContext,
  stopRfcNotClientOrCompanyNotice,
  ubicacionRfcSatNotice,
  type CfdiDocumentIntent,
} from "./stopDialogFiscalCopy";
import { PartnerSnapshotPicker } from "@features/partners";
// Separator removed — escala mixta usa bloques separados en el desplegable

function isTripChangeDialogPendingError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error != null &&
    "code" in error &&
    (error as { code?: string }).code === "TRIP_CHANGE_DIALOG_PENDING"
  );
}

export type {
  StopCategory,
  StopFormData,
  StopDialogFormValues,
} from "./stopDialogAddressMapper";

// ============================================================================
// TYPES
// ============================================================================

export interface StopFormSubmitMeta {
  /** Solo cambió la cita: se guarda aparte, sin tocar la ruta. */
  onlyAppointmentChanged?: true;
}

export type StopFormPlace = {
  locationName: string;
  latitude: number | null;
  longitude: number | null;
};

export interface StopFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    data: StopFormData,
    meta?: StopFormSubmitMeta,
  ) => void | Promise<void>;
  initialData?: StopFormData;
  mode?: "create" | "edit";
  /** Intención CFDI elegida en el paso 1 — orienta copy de esta parada. */
  cfdiDocumentIntent?: CfdiDocumentIntent;
  /** Cliente contratante del viaje (paso 1) — fallback fiscal cuando la precarga no es de ese cliente. */
  tripContractingClientId?: string;
  /** Sucursal de origen operativa del viaje — aviso si difiere de la sucursal precargada. */
  originBranchId?: string;
  /** Detalle ADR-0078: deja el bloque de empresa colapsado aunque falten datos SAT. */
  keepBillingCollapsed?: boolean;
  /**
   * Destino exige hora estimada. Default `true` (tab Ruta / wizard).
   * Planear retorno pasa `false`: la ETA es opcional y no entra al contador.
   */
  requireDestinationEstimatedArrival?: boolean;
  /**
   * Contar nombre/país/estado/CP aunque haya `addressId` unificado.
   * Default `false` (tab Ruta / wizard). Planear retorno lo enciende (D9).
   */
  requireOperableDomicileDespiteAddressId?: boolean;
  /** Título del sheet (detalle: Completar domicilio). */
  heading?: string;
  /** Descripción del sheet; si falta, se usa copy del wizard por categoría. */
  description?: string;
  /**
   * Superficie del formulario. Tab Ruta (detalle) y wizard: `"sheet"`.
   * `"inline"` queda solo por compatibilidad; no usarlo en tab Ruta.
   */
  variant?: "sheet" | "inline";
  /** True mientras el caller persiste (p. ej. replace-stops); deshabilita Guardar. */
  isPending?: boolean;
  /**
   * Alta F9b — sin LocationSheet ADR-0092 en el origen de dirección.
   * Default `"sheet"` conserva wizard / otros flujos.
   */
  selectionConfirm?: "sheet" | "immediate";
  /** CTA primario (alta: «Usar como origen/destino»). Default: Guardar parada. */
  primaryActionLabel?: string;
  /**
   * Caja de consecuencias bajo el footer (alta Confirmar).
   * Si es función, recibe campos vivos del form (nombre/pin) — F9i D-EP-7.
   */
  consequences?:
    | ReactNode
    | ((live: {
        locationName: string;
        latitude: number | null;
        longitude: number | null;
        street?: string | null;
        postalCode?: string | null;
        satCountryCode?: string | null;
        satStateCode?: string | null;
        satMunicipalityCode?: string | null;
        exteriorNumber?: string | null;
        isDirty?: boolean;
      }) => ReactNode);
  /** `flat`: la caja va al final del cuerpo, bajo el lugar o fija sobre los botones. */
  consequencesPlacement?: "body" | "place" | "footer";
  /** `flat`: contenido fijo sobre los botones (p. ej. una pregunta). */
  footerNotice?: ReactNode;
  /** `flat`: mientras tenga texto, el botón espera y lo muestra. */
  waitingLabel?: string | null;
  /** Avisa el nombre y el punto que tiene el formulario. */
  onPlaceChange?: (place: StopFormPlace) => void;
  /** Si true, el padre ya pintó título/stepper (panel único). */
  hideChromeHeader?: boolean;
  /**
   * `cards` (default) = wizard / variant sheet.
   * `flat` = anatomía de ubicaciones en el tab Ruta.
   */
  anatomy?: "cards" | "flat";
  /** Tab Ruta Confirmar: «Cambiar» de la tarjeta vuelve a Buscar. */
  onChangeLocation?: (
    appointment: Pick<StopFormData, "appointmentFrom" | "appointmentTo">,
  ) => void;
  /** Quien no recibe la cita de la API tampoco la captura. */
  showAppointment?: boolean;
  /** La llegada ya está registrada: la cita solo se lee. */
  appointmentLocked?: boolean;
  /** Se eligió otro lugar en Buscar para una parada que ya existía. */
  addressReplaced?: boolean;
  /**
   * Fallo de guardado cuando el sheet sigue abierto (p. ej. diálogo del motor).
   * El Alert vive en el cuerpo; el padre no dispara toast.
   */
  submitError?: string | null;
}

function stopUbicacionRfcDescription(rfc: string | null | undefined) {
  const satNotice = isGenericRfc(rfc) ? null : ubicacionRfcSatNotice();
  return (
    <>
      {satNotice ? <span className="block">{satNotice}</span> : null}
      <span className="block">{stopRfcNotClientOrCompanyNotice()}</span>
    </>
  );
}

const STOP_OPERATION_OPTIONS = [
  { value: "pickup" as const, label: stopForm.operation.pickup, icon: MapPin, color: "text-info" },
  {
    value: "delivery" as const,
    label: stopForm.operation.delivery,
    icon: MapPin,
    color: "text-warning",
  },
];

/**
 * Mapea cada label de campo faltante al nombre del campo RHF correspondiente
 * (cuando aplique). Devuelve `null` para mensajes sin control 1:1 (categorías,
 * operaciones, dirección SAT, geolocalización, distancia); esos siguen apareciendo
 * en el `FormValidationSummary` al final del formulario.
 */
function missingLabelToFieldName(
  missing: string,
): keyof StopDialogFormValues | null {
  switch (missing) {
    case stopForm.label.locationName:
      return "locationName";
    case LOCATION_CAPTURE_LABELS.country:
      return "satCountryCode";
    case LOCATION_CAPTURE_LABELS.state:
      return "satStateCode";
    case LOCATION_CAPTURE_LABELS.postalCode:
      return "postalCode";
    case stopForm.validation.geolocation:
      // En el contexto `trip_stop` (SoT: matriz-reglas-cp31-por-capas.md) lat/lng son
      // obligatorias; `AddressInput` ya muestra error inline en ambos campos cuando
      // `profileUx.requireCoordinates` es true. Aquí mapeamos a `latitude`; el handler
      // también setea error en `longitude` para resaltar ambos controles.
      return "latitude";
    case stopForm.validation.estimatedArrival:
      return "estimatedArrival";
    default:
      return fiscalMissingLabelToFieldName(missing);
  }
}

/** Lista cerrada de campos RHF que `handlePrimaryFooterAction` administra al marcar
 * errores. Se limpian primero para evitar mensajes obsoletos en re-submits. */
const STOP_MANAGED_FIELD_ERRORS: readonly (keyof StopDialogFormValues)[] = [
  "locationName",
  "satCountryCode",
  "satStateCode",
  "postalCode",
  "latitude",
  "longitude",
  "estimatedArrival",
  "appointmentFrom",
  "appointmentTo",
  "rfcRemitenteDestinatario",
  "nombreRemitenteDestinatario",
  "deliveryRfcRemitenteDestinatario",
  "deliveryNombreRemitenteDestinatario",
];

/** Lo que hace que un domicilio sea otro; el nombre y el pin no cuentan. */
const ADDRESS_IDENTITY_FIELDS = [
  "street",
  "exteriorNumber",
  "postalCode",
  "satMunicipalityCode",
  "satStateCode",
] as const satisfies readonly (keyof StopFormData)[];

function addressSignature(
  stop: Partial<Record<(typeof ADDRESS_IDENTITY_FIELDS)[number], string>> | undefined,
): string {
  return ADDRESS_IDENTITY_FIELDS.map((key) => stop?.[key]?.trim() ?? "").join("|");
}

function isDirtyValue(value: unknown): boolean {
  return Array.isArray(value) ? value.some(isDirtyValue) : Boolean(value);
}

// ============================================================================
// COMPONENT
// ============================================================================

export function StopFormSheet({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  mode = "create",
  cfdiDocumentIntent = "ingreso",
  tripContractingClientId,
  originBranchId,
  keepBillingCollapsed = false,
  requireDestinationEstimatedArrival = true,
  requireOperableDomicileDespiteAddressId = false,
  heading,
  description,
  variant = "sheet",
  isPending = false,
  selectionConfirm = "sheet",
  primaryActionLabel,
  consequences = null,
  consequencesPlacement = "body",
  footerNotice = null,
  waitingLabel = null,
  onPlaceChange,
  hideChromeHeader = false,
  anatomy = "cards",
  onChangeLocation,
  showAppointment = true,
  appointmentLocked = false,
  addressReplaced = false,
  submitError = null,
}: StopFormSheetProps) {
  const isFlat = anatomy === "flat";
  const [attemptedSubmitValidation, setAttemptedSubmitValidation] = useState(false);
  const validationAlertRef = useRef<HTMLDivElement | null>(null);
  const [useAddressFiscalData, setUseAddressFiscalData] = useState(true);
  const [selectedPrefillItem, setSelectedPrefillItem] =
    useState<AddressSearchListItem | null>(null);
  const [prefillCatalogRef, setPrefillCatalogRef] =
    useState<StopAddressPrefillRef | null>(null);
  const [inlineSatError, setInlineSatError] = useState<string | null>(null);
  const [clientAddressPersistDialogOpen, setClientAddressPersistDialogOpen] =
    useState(false);
  const [pendingStopSubmit, setPendingStopSubmit] = useState<{
    merged: StopFormData;
    formValues: StopDialogFormValues;
  } | null>(null);
  const [isPersistingClientAddress, setIsPersistingClientAddress] = useState(false);
  const [saveNewAddressToClient, setSaveNewAddressToClient] = useState(false);
  const { toast } = useToast();
  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      errorTitle: stopForm.toast.saveErrorTitle,
      seeInlineCopy: stopForm.toast.saveErrorSeeInline,
      toast,
    });
  const { hasPermission } = usePermissions();
  const canUpdateClientAddress = hasPermission("clients", "update");
  const hasInitializedFiscalModeRef = useRef(false);
  const wasDialogOpenRef = useRef(false);
  const lastSyncedCatalogIdRef = useRef<string | null>(null);
  const saveToClientDefaultAppliedRef = useRef(false);
  /** Idempotencia: UUID creado en esta apertura del sheet tras PUT OK. */
  const sessionCreatedCatalogIdRef = useRef<string | null>(null);

  const form = useForm<StopDialogFormValues>({
    defaultValues: getEmptyStopDialogValues(),
    mode: "onChange",
  });

  const { control, reset, setValue, getValues, handleSubmit, setError, clearErrors, trigger } =
    form;
  const { errors, isSubmitting, isDirty, dirtyFields, defaultValues } =
    useFormState({ control });
  const dirtyNames = Object.entries(dirtyFields)
    .filter(([, value]) => isDirtyValue(value))
    .map(([name]) => name);
  const onlyAppointmentChanged =
    mode === "edit" &&
    !addressReplaced &&
    dirtyNames.length > 0 &&
    dirtyNames.every(
      (name) => name === "appointmentFrom" || name === "appointmentTo",
    );
  /** Domicilio para el que la persona ya dijo «Conservar cita». */
  const [appointmentKeptFor, setAppointmentKeptFor] = useState<string | null>(
    null,
  );
  const [flatOpenFold, setFlatOpenFold] = useState<string | null>(null);
  const [flatSaveFailed, setFlatSaveFailed] = useState(false);
  const [flatSaveBody, setFlatSaveBody] = useState<string | null>(null);
  const flatBodyRef = useRef<HTMLDivElement | null>(null);
  const saveErrorAlertRef = useRef<HTMLDivElement | null>(null);
  const fiscalRequired = !keepBillingCollapsed;
  const saveDisabled = isPending || isSubmitting;

  const clientId = useWatch({ control, name: "clientId" }) ?? "";
  const clientAddressId = useWatch({ control, name: "clientAddressId" }) ?? "";

  const catalogClientId =
    prefillCatalogRef?.ownerType === "client"
      ? prefillCatalogRef.ownerId
      : clientAddressId
        ? clientId
        : "";
  const catalogAddressId =
    prefillCatalogRef?.ownerType === "client"
      ? prefillCatalogRef.catalogAddressId
      : clientAddressId;

  const { data: clients = [] } = useActiveClients();
  const { data: selectedAddressFull } = useClientAddress(
    catalogClientId,
    catalogAddressId,
  );
  const writeBackAddressMutation = useUpdateClientAddress();
  const createClientAddressMutation = useCreateClientAddress();
  const selectedAddress = selectedAddressFull ?? undefined;

  const createClientId =
    (tripContractingClientId && tripContractingClientId !== "no-client"
      ? tripContractingClientId
      : clientId) || "";
  const canCreateClientAddress = canOfferClientAddressCreate(
    canUpdateClientAddress,
    createClientId,
  );
  const hasCatalogAddressLink = Boolean(
    resolveUnifiedCatalogId(
      sessionCreatedCatalogIdRef.current,
      catalogAddressId,
      prefillCatalogRef?.catalogAddressId,
      selectedPrefillItem?.ownerType === "client"
        ? selectedPrefillItem.id
        : null,
      clientAddressId,
    ),
  );
  const sourceIsMapOrCreate =
    !hasCatalogAddressLink &&
    (selectedPrefillItem == null ||
      selectedPrefillItem.ownerType == null ||
      !isUnifiedAddressId(selectedPrefillItem.id));
  const showSaveToClientCheckbox =
    mode === "create" && !hasCatalogAddressLink && Boolean(createClientId);

  const clientFiscalFallback = useMemo(() => {
    const resolveClient = (id: string) => {
      const c = clients.find((item) => item.id === id);
      if (!c) return null;
      return { taxId: c.taxId, legalName: c.legalName };
    };

    if (prefillCatalogRef?.ownerId) {
      return resolveClient(prefillCatalogRef.ownerId);
    }
    if (clientId) {
      return resolveClient(clientId);
    }
    if (tripContractingClientId && tripContractingClientId !== "no-client") {
      return resolveClient(tripContractingClientId);
    }
    return null;
  }, [clientId, clients, prefillCatalogRef?.ownerId, tripContractingClientId]);

  const stopCategory =
    useWatch({ control, name: "stopCategory" }) ??
    initialData?.stopCategory;

  const defaultOwnerTypes = useMemo(
    () => ownerTypesForRouteSlot(stopCategory ?? "waypoint"),
    [stopCategory],
  );

  // Al abrir el diálogo: hidratar desde initialData (cada apertura, no solo el primer mount)
  useEffect(() => {
    if (!open) {
      wasDialogOpenRef.current = false;
      lastSyncedCatalogIdRef.current = null;
      saveToClientDefaultAppliedRef.current = false;
      sessionCreatedCatalogIdRef.current = null;
      setSaveNewAddressToClient(false);
      return;
    }
    if (wasDialogOpenRef.current) return;
    wasDialogOpenRef.current = true;

    const next = initialData
      ? tripStopToDialogValues({
          ...initialData,
          stopType: initialData.stopType || [],
        })
      : getEmptyStopDialogValues();

    reset(next);
    queueMicrotask(() => {
      setSelectedPrefillItem(null);
      setPrefillCatalogRef(null);
      setUseAddressFiscalData(true);
      clearOverlayError();
    });
    hasInitializedFiscalModeRef.current = false;
    lastSyncedCatalogIdRef.current = null;
    saveToClientDefaultAppliedRef.current = false;
  }, [open, initialData, reset, clearOverlayError]);

  // D61 — default «Guardar en cliente» para mapa/nuevo cuando hay permiso.
  useEffect(() => {
    if (!open || saveToClientDefaultAppliedRef.current) return;
    if (!showSaveToClientCheckbox) return;
    saveToClientDefaultAppliedRef.current = true;
    setSaveNewAddressToClient(
      shouldDefaultSaveNewAddressToClient({
        canCreate: canCreateClientAddress,
        hasCatalogAddressId: hasCatalogAddressLink,
        sourceIsMapOrCreate,
      }),
    );
  }, [
    open,
    showSaveToClientCheckbox,
    canCreateClientAddress,
    hasCatalogAddressLink,
    sourceIsMapOrCreate,
  ]);

  // En modo edición, si la parada ya tenía override manual de RFC/Nombre
  useEffect(() => {
    if (
      !open ||
      mode !== "edit" ||
      !catalogAddressId ||
      !selectedAddress ||
      hasInitializedFiscalModeRef.current
    ) {
      return;
    }

    const normalizeRfc = (value?: string | null) =>
      (value ?? "")
        .trim()
        .toUpperCase();
    const normalizeName = (value?: string | null) =>
      (value ?? "")
        .trim()
        .toLowerCase();

    const currentRfc = normalizeRfc(getValues("rfcRemitenteDestinatario"));
    const currentName = normalizeName(getValues("nombreRemitenteDestinatario"));
    const catalogFiscal = resolveRemitenteFiscalFromClientAddress(
      selectedAddress,
      clientFiscalFallback,
    );
    const addressRfc = normalizeRfc(catalogFiscal.rfcRemitenteDestinatario);
    const addressName = normalizeName(catalogFiscal.nombreRemitenteDestinatario);

    const hasCurrentValues = Boolean(currentRfc || currentName);
    const matchesAddressData =
      (!addressRfc || currentRfc === addressRfc) &&
      (!addressName || currentName === addressName);

    queueMicrotask(() =>
      setUseAddressFiscalData(!hasCurrentValues || matchesAddressData),
    );
    hasInitializedFiscalModeRef.current = true;
  }, [
    catalogAddressId,
    clientFiscalFallback,
    getValues,
    mode,
    open,
    selectedAddress,
  ]);

  // Sincronizar RFC/Nombre desde catálogo cuando aplica
  useEffect(() => {
    if (mode === "edit" && !hasInitializedFiscalModeRef.current) {
      return;
    }
    if (!useAddressFiscalData || !catalogAddressId || !selectedAddress) {
      return;
    }

    const fiscal = resolveRemitenteFiscalFromClientAddress(
      selectedAddress,
      clientFiscalFallback,
    );
    setValue("rfcRemitenteDestinatario", fiscal.rfcRemitenteDestinatario, {
      shouldValidate: true,
    });
    setValue("nombreRemitenteDestinatario", fiscal.nombreRemitenteDestinatario, {
      shouldValidate: true,
    });
  }, [
    catalogAddressId,
    clientFiscalFallback,
    mode,
    selectedAddress,
    setValue,
    useAddressFiscalData,
  ]);

  // Detalle de catálogo tras picker (ADR-0053): localidad, interior, contacto, etc.
  useEffect(() => {
    if (
      !catalogAddressId ||
      !selectedAddress ||
      !prefillCatalogRef ||
      prefillCatalogRef.ownerType !== "client"
    ) {
      if (!clientAddressId || !selectedAddress) {
        lastSyncedCatalogIdRef.current = null;
      }
      return;
    }
    if (lastSyncedCatalogIdRef.current === selectedAddress.id) return;
    lastSyncedCatalogIdRef.current = selectedAddress.id;

    const hydration = clientAddressCatalogHydrationSlice(selectedAddress);
    (Object.keys(hydration) as (keyof typeof hydration)[]).forEach((key) => {
      const val = hydration[key];
      if (val !== undefined) {
        setValue(key, val as never, { shouldValidate: true });
      }
    });
  }, [catalogAddressId, clientAddressId, prefillCatalogRef, selectedAddress, setValue]);

  const watched = useWatch({ control });
  const noticeSatStateCode = watched?.satStateCode ?? "";
  const noticeSatMunicipalityCode = watched?.satMunicipalityCode ?? "";
  const noticePostalCode = watched?.postalCode ?? "";

  const displayStop = useMemo(
    () =>
      mergeDialogWithClientCatalog(
        (watched ?? getEmptyStopDialogValues()) as StopDialogFormValues,
        selectedAddress,
        useAddressFiscalData,
        clientFiscalFallback,
        selectedPrefillItem ? prefillCatalogRef : null,
      ),
    [
      clientFiscalFallback,
      prefillCatalogRef,
      selectedPrefillItem,
      watched,
      selectedAddress,
      useAddressFiscalData,
    ],
  );

  const applyDialogSlice = useCallback(
    (slice: Partial<StopDialogFormValues>) => {
      (Object.keys(slice) as (keyof typeof slice)[]).forEach((key) => {
        const val = slice[key];
        if (val !== undefined) {
          setValue(key, val as never, { shouldDirty: true, shouldValidate: true });
        }
      });
    },
    [setValue],
  );

  const handlePrefillSelect = useCallback(
    (item: AddressSearchListItem) => {
      hasInitializedFiscalModeRef.current = false;
      lastSyncedCatalogIdRef.current = null;
      setSelectedPrefillItem(item);
      setPrefillCatalogRef(buildStopPrefillRefFromSearchItem(item));
      applyDialogSlice(addressSearchItemToDialogSlice(item));
      setUseAddressFiscalData(item.ownerType === "client");

      if (item.ownerType === "branch" && getValues("stopCategory") === "origin") {
        const currentTypes = getValues("stopType") || [];
        if (!currentTypes.includes("pickup")) {
          setValue("stopType", [...currentTypes, "pickup"], {
            shouldDirty: true,
            shouldValidate: true,
          });
        }
      }
    },
    [applyDialogSlice, getValues, setValue],
  );

  const handleLocationDraft = useCallback(
    (value: LocationValue) => {
      hasInitializedFiscalModeRef.current = false;
      lastSyncedCatalogIdRef.current = null;
      // Keep card display via synthetic item; no catalog FK / write-back ref.
      setSelectedPrefillItem(synthesizeSearchItemFromLocationValue(value));
      setPrefillCatalogRef(null);
      setUseAddressFiscalData(false);
      applyDialogSlice(locationValueToDialogSlice(value));
    },
    [applyDialogSlice],
  );

  const handlePrefillClear = useCallback(() => {
    setSelectedPrefillItem(null);
    setPrefillCatalogRef(null);
    hasInitializedFiscalModeRef.current = false;
    lastSyncedCatalogIdRef.current = null;
    setUseAddressFiscalData(false);
    applyDialogSlice(applyAddressPickerClearSlice());
  }, [applyDialogSlice]);

  const handleOperationToggle = useCallback(
    (operation: TripStopFormValues["stopType"][number]) => {
      const currentTypes = getValues("stopType") || [];
      let newTypes: typeof currentTypes;
      if (currentTypes.includes(operation)) {
        newTypes = currentTypes.filter((t) => t !== operation);
      } else {
        newTypes = [...currentTypes, operation];
      }
      setValue("stopType", newTypes, { shouldDirty: true, shouldValidate: true });
    },
    [getValues, setValue],
  );

  const resetDialogUiState = useCallback(() => {
    setAttemptedSubmitValidation(false);
    setInlineSatError(null);
    setFlatSaveFailed(false);
    setFlatSaveBody(null);
  }, []);

  const isTransportSaveError = (error: unknown): boolean => {
    if (isApiError(error)) {
      return error.isServerError() || error.isNetworkError || error.isTimeout;
    }
    if (isAxiosError(error)) {
      const status = error.response?.status;
      return status == null || status >= 500;
    }
    return false;
  };

  const reportStopSaveError = useCallback(
    (error: unknown) => {
      if (isFlat) {
        setFlatSaveFailed(true);
        setFlatSaveBody(
          isTransportSaveError(error)
            ? stopForm.flat.saveFailedBody
            : getErrorMessage(error),
        );
        return;
      }
      showOverlayError(getErrorMessage(error));
    },
    [isFlat, showOverlayError],
  );

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) resetDialogUiState();
      onOpenChange(nextOpen);
    },
    [onOpenChange, resetDialogUiState],
  );

  const closeDialog = useCallback(() => {
    resetDialogUiState();
    onOpenChange(false);
  }, [onOpenChange, resetDialogUiState]);

  /** La cita vive en un plegable: se abre antes de llevar ahí a la persona. */
  const revealAppointment = useCallback((field: "from" | "to") => {
    setFlatOpenFold("contact");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const target = document.getElementById(
          field === "from" ? STOP_APPOINTMENT_FROM_ID : STOP_APPOINTMENT_TO_ID,
        );
        target?.scrollIntoView?.({ behavior: "smooth", block: "center" });
        target?.focus({ preventScroll: true });
      });
    });
  }, []);

  const submitStop = useCallback(
    async (payload: StopFormData) => {
      await (onlyAppointmentChanged
        ? onSubmit(payload, { onlyAppointmentChanged })
        : onSubmit(payload));
    },
    [onSubmit, onlyAppointmentChanged],
  );

  const applyStopFieldErrors = useCallback(
    (fieldErrors: Record<string, string>) => {
      for (const [key, message] of Object.entries(fieldErrors)) {
        setError(key as keyof StopDialogFormValues, {
          type: "manual",
          message,
        });
      }
      if (fieldErrors.appointmentFrom || fieldErrors.appointmentTo) {
        revealAppointment(fieldErrors.appointmentFrom ? "from" : "to");
      }
    },
    [revealAppointment, setError],
  );

  const completeStopSubmit = useCallback(
    async (payload: StopFormData) => {
      clearOverlayError();
      try {
        await submitStop(payload);
        closeDialog();
      } catch (error) {
        // F9g — validación de campo (p. ej. ETA ≤ salida): inline, sin Alert/toast.
        if (isStopFormFieldValidationError(error)) {
          applyStopFieldErrors(error.fieldErrors);
          return;
        }
        // Motor: el diálogo «Al confirmar» quedó abierto; conservar captura.
        if (isTripChangeDialogPendingError(error)) {
          return;
        }
        reportStopSaveError(error);
        throw error;
      }
    },
    [
      applyStopFieldErrors,
      clearOverlayError,
      closeDialog,
      reportStopSaveError,
      submitStop,
    ],
  );

  const submitDialog = handleSubmit(async (values) => {
    const merged = mergeDialogWithClientCatalog(
      values,
      selectedAddress,
      useAddressFiscalData,
      clientFiscalFallback,
      selectedPrefillItem ? prefillCatalogRef : null,
    );

    if (onlyAppointmentChanged) {
      // No toca el domicilio: ni se valida ni se ofrece guardarlo en el cliente.
      await completeStopSubmit(merged).catch(() => undefined);
      return;
    }

    const validation = await validateTripStopAddressComplete(
      merged as unknown as Record<string, unknown>,
      { requireCoordinates: true, requireFiscal: !keepBillingCollapsed },
    );
    if (!validation.ok) {
      applyStopFieldErrors(validation.fieldErrors);
      const satKeys = [
        "satCountryCode",
        "satStateCode",
        "satMunicipalityCode",
        "postalCode",
        "latitude",
        "longitude",
      ];
      const hasSatFieldError = satKeys.some((k) => validation.fieldErrors[k]);
      setInlineSatError(
        hasSatFieldError
          ? (validation.errors[0]?.message ??
              stopForm.validation.satFieldsFallback)
          : null,
      );
      setAttemptedSubmitValidation(true);
      return;
    }
    setInlineSatError(null);

    const shouldAskSnapshotPersistChoice =
      prefillCatalogRef != null &&
      selectedAddress != null &&
      stopDialogDiffersFromClientCatalog(values, selectedAddress);

    const shouldAskLegacyPersistChoice =
      prefillCatalogRef == null &&
      selectedPrefillItem == null &&
      Boolean(merged.clientId) &&
      stopHasUnifiedAddressId(merged) &&
      selectedAddress != null &&
      stopDialogDiffersFromClientCatalog(values, selectedAddress);

    if (
      (shouldAskSnapshotPersistChoice || shouldAskLegacyPersistChoice) &&
      canOfferClientAddressWriteBack(selectedAddress, canUpdateClientAddress)
    ) {
      setPendingStopSubmit({ merged, formValues: values });
      setClientAddressPersistDialogOpen(true);
      return;
    }

    // Opción A: PUT/buffer primero; catálogo solo si persist OK + checkbox.
    const existingCatalogId =
      resolveUnifiedCatalogId(
        sessionCreatedCatalogIdRef.current,
        merged.sourceAddressId,
        merged.clientAddressId,
        catalogAddressId,
        prefillCatalogRef?.catalogAddressId,
      ) ?? null;
    const wantsCreateAfterPersist =
      saveNewAddressToClient &&
      canCreateClientAddress &&
      !existingCatalogId &&
      Boolean(createClientId);

    clearOverlayError();
    setIsPersistingClientAddress(wantsCreateAfterPersist);
    try {
      const result = await submitStopThenCreateCatalog({
        payload: merged,
        sessionCreatedId: sessionCreatedCatalogIdRef.current,
        wantsCreate: wantsCreateAfterPersist,
        createClientId,
        onSubmit: submitStop,
        createCatalog: async () => {
          const created = await createClientAddressMutation.mutateAsync({
            clientId: createClientId,
            data: stopDialogToClientAddressCreateDto(values),
          });
          return { id: created.id };
        },
      });

      if (result.sessionCreatedId) {
        sessionCreatedCatalogIdRef.current = result.sessionCreatedId;
        if (result.created) {
          const linked = withUnifiedCatalogIds(
            merged,
            result.sessionCreatedId,
            createClientId,
          );
          setValue("clientAddressId", linked.clientAddressId ?? "");
          setValue("sourceAddressId", linked.sourceAddressId ?? "");
          setValue("addressId", linked.addressId ?? "");
        }
      }
      if (result.createError) {
        toast({
          title: stopForm.saveToClient.createFailedTitle,
          description: stopForm.saveToClient.createFailedBody,
          variant: "destructive",
        });
      }
      closeDialog();
    } catch (error) {
      if (isStopFormFieldValidationError(error)) {
        applyStopFieldErrors(error.fieldErrors);
        return;
      }
      if (isTripChangeDialogPendingError(error)) {
        return;
      }
      reportStopSaveError(error);
    } finally {
      setIsPersistingClientAddress(false);
    }
  });

  const resetClientAddressPersistDialog = useCallback(() => {
    setClientAddressPersistDialogOpen(false);
    setPendingStopSubmit(null);
    setIsPersistingClientAddress(false);
  }, []);

  const handlePersistClientAddress = useCallback(async () => {
    if (!pendingStopSubmit) return;
    const persistClientId =
      prefillCatalogRef?.ownerId ?? pendingStopSubmit.merged.clientId;
    if (!persistClientId || !selectedAddress) return;

    setIsPersistingClientAddress(true);
    try {
      const formData = stopDialogToClientAddressFormData(
        pendingStopSubmit.formValues,
        selectedAddress,
      );
      const clientValidation = await validateClientAddressFormComplete(formData, {
        context: resolveClientAddressFormContextForCatalog(selectedAddress),
        intent: "update",
        requireCoordinates: false,
      });
      if (!clientValidation.ok) {
        applyStopFieldErrors(clientValidation.fieldErrors);
        setAttemptedSubmitValidation(true);
        resetClientAddressPersistDialog();
        toast({
          title: stopForm.toast.persistFailedTitle,
          description: stopForm.toast.persistFailedBody,
          variant: "destructive",
        });
        return;
      }

      await writeBackAddressMutation.mutateAsync({
        clientId: persistClientId,
        addressId: selectedAddress.id,
        data: stopDialogToClientAddressUpdateDto(
          pendingStopSubmit.formValues,
          selectedAddress,
        ),
      });

      const payload = pendingStopSubmit.merged;
      resetClientAddressPersistDialog();
      try {
        await completeStopSubmit(payload);
      } catch {
        // Feedback: Alert inline + toast breve (useOverlayMutationFeedback).
      }
    } catch {
      toast({
        title: stopForm.toast.persistErrorTitle,
        description: stopForm.toast.persistErrorBody,
        variant: "destructive",
      });
      resetClientAddressPersistDialog();
    }
  }, [
    applyStopFieldErrors,
    completeStopSubmit,
    pendingStopSubmit,
    prefillCatalogRef?.ownerId,
    resetClientAddressPersistDialog,
    selectedAddress,
    toast,
    writeBackAddressMutation,
  ]);

  const handleUseAddressForStopOnly = useCallback(() => {
    if (!pendingStopSubmit) return;
    void completeStopSubmit(
      detachStopFromClientCatalog(pendingStopSubmit.merged),
    ).catch(() => {
      // Feedback: Alert inline + toast breve (useOverlayMutationFeedback).
    });
    resetClientAddressPersistDialog();
  }, [completeStopSubmit, pendingStopSubmit, resetClientAddressPersistDialog]);

  const getAvailableOperations = () => {
    const cat = displayStop.stopCategory;
    if (!cat) return [];
    switch (cat) {
      case "origin":
        return STOP_OPERATION_OPTIONS.filter((opt) => opt.value === "pickup");
      case "destination":
        return STOP_OPERATION_OPTIONS.filter((opt) => opt.value === "delivery");
      case "waypoint":
        return STOP_OPERATION_OPTIONS;
      default:
        return [];
    }
  };

  const getMissingRequiredFields = useCallback((): string[] => {
    const missing: string[] = [];
    const d = displayStop;

    if (!d.stopCategory) {
      missing.push(stopForm.validation.missingField);
      return missing;
    }

    if (
      d.stopCategory === "waypoint" &&
      !(d.stopType?.includes("pickup") || d.stopType?.includes("delivery"))
    ) {
      missing.push(stopForm.validation.waypointOperation);
    }

    // Recorte D9 solo con la prop: el atajo de addressId sigue igual por default.
    if (
      !stopHasUnifiedAddressId(d) ||
      requireOperableDomicileDespiteAddressId
    ) {
      if (!d.locationName?.trim()) missing.push(stopForm.label.locationName);
      if (!d.satCountryCode?.trim()) missing.push(LOCATION_CAPTURE_LABELS.country);
      if (!d.satStateCode?.trim()) missing.push(LOCATION_CAPTURE_LABELS.state);
      if (!/^\d{5}$/.test(d.postalCode?.trim() ?? "")) {
        missing.push(LOCATION_CAPTURE_LABELS.postalCode);
      }
    }

    if (
      d.stopCategory === "destination" &&
      requireOperableDomicileDespiteAddressId &&
      !d.stopType?.includes("delivery")
    ) {
      missing.push(stopForm.operation.delivery);
    }

    if (
      requireDestinationEstimatedArrival &&
      d.stopCategory === "destination" &&
      !d.estimatedArrival
    ) {
      missing.push(stopForm.validation.estimatedArrival);
    }

    if (d.latitude == null || d.longitude == null) {
      missing.push(stopForm.validation.geolocation);
    }

    if (!keepBillingCollapsed) {
      missing.push(...getTripStopFiscalMissingLabels(d));
    }

    return missing;
  }, [
    displayStop,
    keepBillingCollapsed,
    requireDestinationEstimatedArrival,
    requireOperableDomicileDespiteAddressId,
  ]);

  const missingRequiredFields = useMemo(
    () => getMissingRequiredFields(),
    [getMissingRequiredFields],
  );

  const validationActive =
    attemptedSubmitValidation && missingRequiredFields.length > 0;

  const expandBillingForErrors = shouldExpandStopBillingOnValidation({
    attemptedSubmit: attemptedSubmitValidation,
    missingLabels: missingRequiredFields,
    hasFiscalFieldError: Boolean(
      errors.rfcRemitenteDestinatario ||
        errors.nombreRemitenteDestinatario ||
        errors.deliveryRfcRemitenteDestinatario ||
        errors.deliveryNombreRemitenteDestinatario,
    ),
  });

  const requiredFieldMessage = useCallback((label: string) => {
    if (!isFlat) return stopForm.validation.fieldRequired(label);
    if (label === LOCATION_CAPTURE_LABELS.postalCode) {
      return stopForm.flat.postalRequired;
    }
    if (label === stopForm.validation.geolocation) {
      return stopForm.flat.mapRequired;
    }
    return stopForm.validation.fieldRequired(label);
  }, [isFlat]);

  const handlePrimaryFooterAction = useCallback(() => {
    clearErrors(STOP_MANAGED_FIELD_ERRORS as unknown as Parameters<typeof clearErrors>[0]);
    clearOverlayError();
    setFlatSaveFailed(false);
    setFlatSaveBody(null);

    if (
      isAppointmentToInvalid({
        appointmentFrom: getValues("appointmentFrom"),
        appointmentTo: getValues("appointmentTo"),
      })
    ) {
      revealAppointment("to");
      return;
    }

    const missing = onlyAppointmentChanged ? [] : getMissingRequiredFields();
    if (missing.length > 0) {
      setAttemptedSubmitValidation(true);
      for (const label of missing) {
        const fieldName = missingLabelToFieldName(label);
        if (!fieldName) continue;
        setError(fieldName, { type: "manual", message: requiredFieldMessage(label) });
      }
      if (missing.includes(stopForm.validation.geolocation)) {
        setError("longitude", {
          type: "manual",
          message: requiredFieldMessage(stopForm.validation.geolocation),
        });
      }
      return;
    }
    setAttemptedSubmitValidation(false);
    void submitDialog();
  }, [
    clearErrors,
    clearOverlayError,
    getMissingRequiredFields,
    getValues,
    onlyAppointmentChanged,
    requiredFieldMessage,
    revealAppointment,
    setError,
    submitDialog,
  ]);

  const placeName = displayStop.locationName ?? "";
  const placeLatitude = displayStop.latitude ?? null;
  const placeLongitude = displayStop.longitude ?? null;
  useEffect(() => {
    onPlaceChange?.({
      locationName: placeName,
      latitude: placeLatitude,
      longitude: placeLongitude,
    });
  }, [onPlaceChange, placeName, placeLatitude, placeLongitude]);

  useEffect(() => {
    if (!validationActive && !inlineSatError) return;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        validationAlertRef.current?.scrollIntoView({
          behavior: "smooth",
          block: isFlat ? "start" : "nearest",
        });
        if (!isFlat) return;
        const firstInvalid = flatBodyRef.current?.querySelector<HTMLElement>(
          "[aria-invalid='true'], [data-invalid='true']",
        );
        firstInvalid?.focus({ preventScroll: true });
      });
    });
    return () => cancelAnimationFrame(id);
  }, [validationActive, inlineSatError, isFlat]);

  const flatSaveAlertVisible =
    isFlat && (flatSaveFailed || Boolean(submitError?.trim()));
  const flatSaveAlertBody =
    flatSaveBody?.trim() ||
    submitError?.trim() ||
    stopForm.flat.saveFailedBody;

  useEffect(() => {
    if (!flatSaveAlertVisible) return;
    const id = requestAnimationFrame(() => {
      saveErrorAlertRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(id);
  }, [flatSaveAlertVisible]);

  useEffect(() => {
    if (!open || !isFlat) return;
    const id = requestAnimationFrame(() => {
      document.getElementById("stop-locationName")?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [open, isFlat, initialData?.id]);

  const showWaypointArrivalWarning =
    displayStop.stopCategory === "waypoint" && !displayStop.estimatedArrival;

  const hasAddressPrefill =
    selectedPrefillItem != null ||
    prefillCatalogRef != null ||
    Boolean(displayStop.clientAddressId);
  /** Solo datos fiscales opcionales desde catálogo; domicilio y geo siempre editables con prefill. */
  const isFiscalDataLocked =
    ((prefillCatalogRef?.ownerType === "client" ||
      Boolean(displayStop.clientAddressId)) &&
      useAddressFiscalData);
  const showMissingGeolocationNotice = shouldShowPrefillMissingGeolocationNotice({
    hasAddressPrefill,
    latitude: displayStop.latitude,
    longitude: displayStop.longitude,
  });

  const isBranchOriginPrefill =
    selectedPrefillItem?.ownerType === "branch" &&
    displayStop.stopCategory === "origin";
  const showBranchOriginMismatch =
    isBranchOriginPrefill &&
    Boolean(originBranchId?.trim()) &&
    selectedPrefillItem?.ownerId !== originBranchId?.trim();
  const geolocationPanelMode = resolveGeolocationPanelMode({
    isOriginStop:
      displayStop.stopCategory === "origin" ||
      Boolean(displayStop.stopType?.includes("origin")),
  });

  const fiscalUiContext = useMemo(
    () =>
      resolveStopFiscalUiContext(
        displayStop.stopCategory,
        displayStop.stopType as import("@features/trips/domain").StopTypeValue[],
      ),
    [displayStop.stopCategory, displayStop.stopType],
  );

  const sheetTitle = useMemo(() => {
    if (heading) return heading;
    const cat = displayStop.stopCategory;
    if (cat === "origin") {
      return mode === "edit" ? stopForm.title.originEdit : stopForm.title.originCreate;
    }
    if (cat === "destination") {
      return mode === "edit"
        ? stopForm.title.destinationEdit
        : stopForm.title.destinationCreate;
    }
    if (cat === "waypoint") {
      return mode === "edit"
        ? stopForm.title.waypointEdit
        : stopForm.title.waypointCreate;
    }
    return mode === "edit" ? stopForm.title.edit : stopForm.title.create;
  }, [displayStop.stopCategory, heading, mode]);

  const sheetDescription = useMemo(() => {
    if (description) return description;
    const cat = displayStop.stopCategory;
    if (cat === "origin") return stopForm.description.origin;
    if (cat === "destination") return stopForm.description.destination;
    if (cat === "waypoint") return stopForm.description.waypoint;
    return stopForm.description.fallback;
  }, [description, displayStop.stopCategory]);

  const counterpartySectionTitle = useMemo(() => {
    switch (fiscalUiContext) {
      case "origin":
        return stopForm.section.counterparty.origin;
      case "destination":
        return stopForm.section.counterparty.destination;
      case "waypoint_pickup_only":
        return stopForm.section.counterparty.waypointPickup;
      case "waypoint_delivery_only":
        return stopForm.section.counterparty.waypointDelivery;
      case "waypoint_pickup_and_delivery":
        return stopForm.section.counterparty.waypointBoth;
      case "waypoint_pending_operation":
        return stopForm.section.counterparty.waypointPending;
      default:
        return stopForm.section.counterparty.fallback;
    }
  }, [fiscalUiContext]);

  const [billingOpen, setBillingOpen] = useState(false);
  const billingTriggerClassName = cn(
    "h-auto w-full justify-between px-0 text-sm font-medium",
    expandBillingForErrors && "text-destructive",
  );
  const billingCollapsedHint =
    !billingOpen && expandBillingForErrors ? (
      <p className="text-xs text-destructive">
        {stopForm.hint.billingCollapsedErrors}
      </p>
    ) : keepBillingCollapsed && !billingOpen ? (
      <p className="text-xs text-muted-foreground">
        {stopForm.hint.billingOptional}
      </p>
    ) : null;

  useEffect(() => {
    if (open) {
      setBillingOpen(!keepBillingCollapsed);
    }
  }, [open, initialData?.id, keepBillingCollapsed]);

  useEffect(() => {
    if (expandBillingForErrors) {
      setBillingOpen(true);
    }
  }, [expandBillingForErrors]);

  const primaryFiscalCopy = useMemo(
    () => getPrimaryFiscalSectionCopy(fiscalUiContext, cfdiDocumentIntent),
    [cfdiDocumentIntent, fiscalUiContext],
  );

  const deliveryFiscalCopy = useMemo(() => getDeliveryFiscalCopy(), []);

  const watchedPrimaryRfc =
    useWatch({ control, name: "rfcRemitenteDestinatario" }) ?? "";
  const watchedDeliveryRfc =
    useWatch({ control, name: "deliveryRfcRemitenteDestinatario" }) ?? "";

  const showPublicGeneralWarningPrimary =
    watchedPrimaryRfc.trim().toUpperCase() === RFC_PUBLICO_GENERAL;
  const waypointHasPickup =
    displayStop.stopCategory === "waypoint" &&
    Boolean(displayStop.stopType?.includes("pickup"));
  const waypointHasDelivery =
    displayStop.stopCategory === "waypoint" &&
    Boolean(displayStop.stopType?.includes("delivery"));

  const showPublicGeneralWarningDelivery =
    displayStop.stopCategory === "waypoint" &&
    displayStop.stopType?.includes("delivery") &&
    (displayStop.stopType?.includes("pickup")
      ? watchedDeliveryRfc.trim().toUpperCase() === RFC_PUBLICO_GENERAL
      : watchedPrimaryRfc.trim().toUpperCase() === RFC_PUBLICO_GENERAL);

  useEffect(() => {
    if (displayStop.stopCategory !== "waypoint") return;
    const hasPickup = Boolean(displayStop.stopType?.includes("pickup"));
    const hasDelivery = Boolean(displayStop.stopType?.includes("delivery"));
    // Los campos secundarios de descarga solo viven en escala mixta (carga + descarga).
    if (hasPickup && hasDelivery) return;
    const deliveryRfc = (getValues("deliveryRfcRemitenteDestinatario") ?? "").trim();
    const deliveryName = (getValues("deliveryNombreRemitenteDestinatario") ?? "").trim();
    const deliveryPartnerId = (getValues("destinatarioPartnerId") ?? "").trim();
    if (!deliveryRfc && !deliveryName && !deliveryPartnerId) return;
    setValue("deliveryRfcRemitenteDestinatario", "");
    setValue("deliveryNombreRemitenteDestinatario", "");
    setValue("destinatarioPartnerId", "");
  }, [displayStop.stopCategory, displayStop.stopType, getValues, setValue]);

  const addressInputVariant = "carta-porte" as const;

  const appointmentSection = showAppointment ? (
    <StopAppointmentSection
      control={control}
      setValue={setValue}
      isOrigin={displayStop.stopCategory === "origin"}
      locked={appointmentLocked}
    />
  ) : null;

  const currentAddress = addressSignature(watched);
  const appointmentReview =
    showAppointment &&
    !appointmentLocked &&
    mode === "edit" &&
    Boolean(initialData?.appointmentFrom) &&
    (addressReplaced || currentAddress !== addressSignature(defaultValues)) &&
    appointmentKeptFor !== currentAddress ? (
      <StopAppointmentReviewCard
        control={control}
        setValue={setValue}
        onKeep={() => setAppointmentKeptFor(currentAddress)}
      />
    ) : null;

  const preAddressSections: EntityAddressFormSection[] = [
    {
      id: "stop-location-context",
      title: stopForm.section.locationName,
      icon: <MapPin className="h-4 w-4" />,
      content: (
        <Controller
          name="locationName"
          control={control}
          render={({ field, fieldState }) => {
            const fieldId = "stop-locationName";
            const errorMessage = fieldState.error?.message;
            return (
              <FormFieldShell
                fieldId={fieldId}
                label={stopForm.label.locationName}
                required
                errorMessage={errorMessage}
              >
                <Input
                  id={fieldId}
                  placeholder={stopForm.placeholder.locationName}
                  error={Boolean(fieldState.error)}
                  {...field}
                  value={field.value ?? ""}
                  {...getFieldErrorAriaProps(fieldId, errorMessage)}
                />
              </FormFieldShell>
            );
          }}
        />
      ),
    },
  ];

  const stopGeoInlineExtras = (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">
          <AddressGeocodingSectionTitle required />
        </p>
      </div>
      <AddressGeocodingSectionContent
        required
        geolocationRequired
        density="compact"
        address={{
          locationName: displayStop.locationName,
          street: displayStop.street,
          exteriorNumber: displayStop.exteriorNumber,
          interiorNumber: displayStop.interiorNumber,
          postalCode: displayStop.postalCode,
          satMunicipalityCode: displayStop.satMunicipalityCode,
          satStateCode: displayStop.satStateCode,
          satCountryCode: displayStop.satCountryCode,
        }}
        latitude={displayStop.latitude}
        longitude={displayStop.longitude}
        onCoordinatesChange={(coords) => {
          void setFormCoordinates(setValue, trigger, coords);
        }}
        panelMode={geolocationPanelMode}
      />
    </div>
  );

  const postAddressSections: EntityAddressFormSection[] = [];

  const entityAddressForm = (
    <EntityAddressForm
      asForm={false}
      className="space-y-4"
      formContext="tripStop"
      addressVariant={addressInputVariant}
      infoMessage={ADDRESS_FORM_COPY.tripStop.globalInfoMessage}
      satStateCode={noticeSatStateCode}
      satMunicipalityCode={noticeSatMunicipalityCode}
      postalCode={noticePostalCode}
      showGlobalNotice={!hasAddressPrefill}
      locationSectionTitle={stopForm.section.domicile}
      preAddressSections={preAddressSections}
      addressInputSection={
        <AddressInput<StopDialogFormValues>
          variant={addressInputVariant}
          formContext="tripStop"
          control={control}
          setValue={setValue}
          namePrefix=""
          layout="compact"
          showLatLng={false}
          hideInformativeAlerts={hasAddressPrefill}
        />
      }
      addressInlineExtras={stopGeoInlineExtras}
      postAddressSections={postAddressSections}
    />
  );

  const formBody = (
    <>
          <StopFormSheetCategorySection
            displayStop={displayStop}
            getAvailableOperations={getAvailableOperations}
            onOperationToggle={handleOperationToggle}
            anatomy={anatomy}
          />

          <p className="text-sm font-semibold text-foreground">
            {stopForm.section.location}
          </p>

          <StopFormSheetAddressOriginSection
            selectedPrefill={selectedPrefillItem}
            onPrefillSelect={handlePrefillSelect}
            onLocationDraft={handleLocationDraft}
            onPrefillClear={handlePrefillClear}
            defaultOwnerTypes={defaultOwnerTypes}
            clientId={
              tripContractingClientId && tripContractingClientId !== "no-client"
                ? tripContractingClientId
                : clientId || null
            }
            selectionConfirm={selectionConfirm}
            anatomy={anatomy}
          />
          {appointmentReview}

          {isBranchOriginPrefill ? (
            <DetailAlertCard
              severity="info"
              icon={<Building2 className="h-4 w-4" />}
              title={stopForm.alert.branchCrossDockTitle}
              items={[{ text: stopForm.alert.branchCrossDockBody }]}
            />
          ) : null}

          {showBranchOriginMismatch ? (
            <DetailAlertCard
              severity="warning"
              icon={<AlertCircle className="h-4 w-4" />}
              title={stopForm.alert.branchOriginMismatchTitle}
              items={[{ text: stopForm.alert.branchOriginMismatch }]}
            />
          ) : null}

          {showMissingGeolocationNotice ? (
            <Alert variant="warning">
              <AlertTitle>{stopForm.alert.missingGeolocationTitle}</AlertTitle>
              <AlertDescription>
                {stopForm.alert.missingGeolocationBody}
              </AlertDescription>
            </Alert>
          ) : null}

          {entityAddressForm}

          <FormSectionCard
            title={counterpartySectionTitle}
            icon={<ScrollText className="h-4 w-4" />}
            contentClassName="space-y-4"
          >
            <p className="text-xs text-muted-foreground">
              {primaryFiscalCopy.sectionHint || primaryFiscalCopy.sectionTitle}
            </p>

            {(showPublicGeneralWarningPrimary || showPublicGeneralWarningDelivery) && (
              <p className="flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{publicGeneralRfcNotice()}</span>
              </p>
            )}

            {hasAddressPrefill && (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="useAddressFiscalData" className="cursor-pointer text-sm">
                  {stopForm.label.useAddressFiscalData}
                </Label>
                <Switch
                  id="useAddressFiscalData"
                  checked={useAddressFiscalData}
                  onCheckedChange={setUseAddressFiscalData}
                />
              </div>
            )}

            {displayStop.stopCategory !== "waypoint" ? (
              <div className="space-y-4">
                <PartnerSnapshotPicker
                  disabled={isFiscalDataLocked}
                  variant={
                    displayStop.stopCategory === "destination"
                      ? "destinatario"
                      : "remitente"
                  }
                  triggerLabel={
                    displayStop.stopCategory === "destination"
                      ? stopForm.label.searchWhoReceives
                      : stopForm.label.searchWhoDelivers
                  }
                  onPartnerApplied={(p) => {
                    setValue("remitentePartnerId", p.id, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setValue("rfcRemitenteDestinatario", p.taxId, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setValue("nombreRemitenteDestinatario", p.legalName, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }}
                />
                <Collapsible open={billingOpen} onOpenChange={setBillingOpen}>
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={billingTriggerClassName}
                    >
                      {stopForm.section.billingDetails}
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 transition-transform",
                          billingOpen && "rotate-180",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  {billingCollapsedHint}
                  <CollapsibleContent className="space-y-4 pt-2">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Controller
                        name="rfcRemitenteDestinatario"
                        control={control}
                        render={({ field, fieldState }) => {
                          const fieldId = "stop-rfcRemitenteDestinatario";
                          const errorMessage = fieldState.error?.message;
                          return (
                            <FormFieldShell
                              fieldId={fieldId}
                              label={primaryFiscalCopy.rfcLabel}
                              required={fiscalRequired}
                              errorMessage={errorMessage}
                              description={stopUbicacionRfcDescription(field.value)}
                            >
                              <Input
                                id={fieldId}
                                placeholder={primaryFiscalCopy.rfcPlaceholder}
                                className="uppercase"
                                maxLength={13}
                                disabled={isFiscalDataLocked}
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) =>
                                  field.onChange(e.target.value.toUpperCase())
                                }
                                error={Boolean(fieldState.error)}
                                {...getFieldErrorAriaProps(fieldId, errorMessage)}
                              />
                            </FormFieldShell>
                          );
                        }}
                      />
                      <RHFTextField
                        control={control}
                        name="nombreRemitenteDestinatario"
                        fieldId="stop-nombreRemitenteDestinatario"
                        label={stopForm.label.legalName}
                        required={fiscalRequired}
                        placeholder={primaryFiscalCopy.nombrePlaceholder}
                        disabled={isFiscalDataLocked}
                      />
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            ) : !waypointHasPickup && !waypointHasDelivery ? (
              <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {stopForm.hint.counterpartyNeedsOperation}
              </p>
            ) : (
              <div className="space-y-4">
                {waypointHasPickup ? (
                  <div className="space-y-2">
                    {waypointHasDelivery ? (
                      <p className="text-sm font-medium">
                        {stopForm.label.roleDelivers}
                      </p>
                    ) : null}
                    <PartnerSnapshotPicker
                      disabled={isFiscalDataLocked}
                      variant="remitente"
                      triggerLabel={stopForm.label.searchWhoDelivers}
                      onPartnerApplied={(p) => {
                        setValue("remitentePartnerId", p.id, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        setValue("rfcRemitenteDestinatario", p.taxId, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        setValue("nombreRemitenteDestinatario", p.legalName, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                    />
                  </div>
                ) : null}

                {waypointHasDelivery ? (
                  <div className="space-y-2">
                    {waypointHasPickup ? (
                      <p className="text-sm font-medium">
                        {stopForm.label.roleReceives}
                      </p>
                    ) : null}
                    <PartnerSnapshotPicker
                      disabled={waypointHasPickup ? false : isFiscalDataLocked}
                      variant="destinatario"
                      triggerLabel={stopForm.label.searchWhoReceives}
                      onPartnerApplied={(p) => {
                        if (waypointHasPickup) {
                          setValue("destinatarioPartnerId", p.id, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue("deliveryRfcRemitenteDestinatario", p.taxId, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue(
                            "deliveryNombreRemitenteDestinatario",
                            p.legalName,
                            {
                              shouldDirty: true,
                              shouldValidate: true,
                            },
                          );
                        } else {
                          setValue("remitentePartnerId", p.id, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue("rfcRemitenteDestinatario", p.taxId, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue("nombreRemitenteDestinatario", p.legalName, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }
                      }}
                    />
                  </div>
                ) : null}

                <Collapsible open={billingOpen} onOpenChange={setBillingOpen}>
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={billingTriggerClassName}
                    >
                      {stopForm.section.billingDetails}
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 transition-transform",
                          billingOpen && "rotate-180",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  {billingCollapsedHint}
                  <CollapsibleContent className="space-y-4 pt-2">
                    {waypointHasPickup ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Controller
                          name="rfcRemitenteDestinatario"
                          control={control}
                          render={({ field, fieldState }) => {
                            const fieldId = "stop-rfcRemitenteDestinatario";
                            const errorMessage = fieldState.error?.message;
                            return (
                              <FormFieldShell
                                fieldId={fieldId}
                                label={primaryFiscalCopy.rfcLabel}
                                required={fiscalRequired}
                                errorMessage={errorMessage}
                                description={stopUbicacionRfcDescription(field.value)}
                              >
                                <Input
                                  id={fieldId}
                                  placeholder={primaryFiscalCopy.rfcPlaceholder}
                                  className="uppercase"
                                  maxLength={13}
                                  disabled={isFiscalDataLocked}
                                  {...field}
                                  value={field.value ?? ""}
                                  onChange={(e) =>
                                    field.onChange(e.target.value.toUpperCase())
                                  }
                                  error={Boolean(fieldState.error)}
                                  {...getFieldErrorAriaProps(fieldId, errorMessage)}
                                />
                              </FormFieldShell>
                            );
                          }}
                        />
                        <RHFTextField
                          control={control}
                          name="nombreRemitenteDestinatario"
                          fieldId="stop-nombreRemitenteDestinatario"
                          label={stopForm.label.legalName}
                          required={fiscalRequired}
                          placeholder={primaryFiscalCopy.nombrePlaceholder}
                          disabled={isFiscalDataLocked}
                        />
                      </div>
                    ) : null}

                    {waypointHasDelivery ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {(() => {
                          const isDualField = waypointHasPickup;
                          const rfcName = isDualField
                            ? ("deliveryRfcRemitenteDestinatario" as const)
                            : ("rfcRemitenteDestinatario" as const);
                          const nombreName = isDualField
                            ? ("deliveryNombreRemitenteDestinatario" as const)
                            : ("nombreRemitenteDestinatario" as const);
                          const rfcLabel = isDualField
                            ? deliveryFiscalCopy.rfcLabel
                            : primaryFiscalCopy.rfcLabel;
                          const rfcPlaceholder = isDualField
                            ? deliveryFiscalCopy.rfcPlaceholder
                            : primaryFiscalCopy.rfcPlaceholder;
                          const nombreLabel = isDualField
                            ? stopForm.label.legalNameDelivery
                            : stopForm.label.legalName;
                          const nombrePlaceholder = isDualField
                            ? deliveryFiscalCopy.nombrePlaceholder
                            : primaryFiscalCopy.nombrePlaceholder;
                          const fieldsDisabled = isDualField
                            ? false
                            : isFiscalDataLocked;
                          const rfcFieldId = `stop-${rfcName}`;
                          const nombreFieldId = `stop-${nombreName}`;
                          return (
                            <>
                              <Controller
                                name={rfcName}
                                control={control}
                                render={({ field, fieldState }) => {
                                  const errorMessage = fieldState.error?.message;
                                  return (
                                    <FormFieldShell
                                      fieldId={rfcFieldId}
                                      label={rfcLabel}
                                      required={fiscalRequired}
                                      errorMessage={errorMessage}
                                      description={stopUbicacionRfcDescription(
                                        field.value,
                                      )}
                                    >
                                      <Input
                                        id={rfcFieldId}
                                        placeholder={rfcPlaceholder}
                                        className="uppercase"
                                        maxLength={13}
                                        disabled={fieldsDisabled}
                                        {...field}
                                        value={field.value ?? ""}
                                        onChange={(e) =>
                                          field.onChange(
                                            e.target.value.toUpperCase(),
                                          )
                                        }
                                        error={Boolean(fieldState.error)}
                                        {...getFieldErrorAriaProps(
                                          rfcFieldId,
                                          errorMessage,
                                        )}
                                      />
                                    </FormFieldShell>
                                  );
                                }}
                              />
                              <RHFTextField
                                control={control}
                                name={nombreName}
                                fieldId={nombreFieldId}
                                label={nombreLabel}
                                required={fiscalRequired}
                                placeholder={nombrePlaceholder}
                                disabled={fieldsDisabled}
                              />
                            </>
                          );
                        })()}
                      </div>
                    ) : null}
                  </CollapsibleContent>
                </Collapsible>
              </div>
            )}
          </FormSectionCard>

          <FormSectionCard
            title={stopForm.section.contactPlanning}
            icon={<Phone className="h-4 w-4" />}
            contentClassName="space-y-4"
          >

            <div className="grid gap-4 sm:grid-cols-2">
              <RHFTextField
                control={control}
                name="contactName"
                fieldId="stop-contactName"
                label={stopForm.label.contactName}
                placeholder={stopForm.placeholder.contactName}
              />
              <RHFTextField
                control={control}
                name="contactPhone"
                fieldId="stop-contactPhone"
                label={stopForm.label.contactPhone}
                placeholder={stopForm.placeholder.contactPhone}
              />
            </div>

            <RHFTextareaField
              control={control}
              name="notes"
              fieldId="stop-notes"
              label={stopForm.label.notes}
              placeholder={stopForm.placeholder.notes}
              rows={3}
            />

          {displayStop.stopCategory !== "origin" ? (
              <Controller
                name="estimatedArrival"
                control={control}
                render={({ field, fieldState }) => {
                    const fieldId = "stop-estimatedArrival";
                    const errorMessage = fieldState.error?.message;
                    const isDestination =
                      displayStop.stopCategory === "destination";
                    const label = isDestination
                      ? stopForm.label.estimatedArrivalDestination
                      : stopForm.label.estimatedArrivalWaypoint;
                    return (
                      <FormFieldShell
                        fieldId={fieldId}
                        label={label}
                        required={
                          isDestination && requireDestinationEstimatedArrival
                        }
                        errorMessage={errorMessage}
                        description={
                          !errorMessage && showWaypointArrivalWarning
                            ? stopForm.hint.waypointArrivalInterpolation
                            : undefined
                        }
                      >
                        <DateTimeField
                          id={fieldId}
                          value={field.value ? field.value.slice(0, 16) : ""}
                          onChange={(next) =>
                            field.onChange(next ? `${next}:00` : undefined)
                          }
                          onBlur={field.onBlur}
                          name={field.name}
                          error={Boolean(fieldState.error)}
                          defaultTimeOnDateSelect={TRIP_SCHEDULE_DEFAULT_TIME}
                          {...getFieldErrorAriaProps(fieldId, errorMessage)}
                        />
                      </FormFieldShell>
                    );
                  }}
                />
          ) : null}
          {appointmentSection}
          </FormSectionCard>
    </>
  );

  const cartaPorteReady = isCartaPorteListBadgeReady({
    sat_country_code: displayStop.satCountryCode,
    sat_state_code: displayStop.satStateCode,
    sat_municipality_code: displayStop.satMunicipalityCode,
    postal_code: displayStop.postalCode,
  });
  const fromClientAddress =
    prefillCatalogRef?.ownerType === "client" ||
    Boolean(displayStop.clientAddressId);
  const fiscalMissingAtStamp = counterpartyMissingAtStamp({
    rfc: displayStop.rfcRemitenteDestinatario,
    name: displayStop.nombreRemitenteDestinatario,
    deliveryRfc: displayStop.deliveryRfcRemitenteDestinatario,
    deliveryName: displayStop.deliveryNombreRemitenteDestinatario,
    waypointPickup: waypointHasPickup,
    waypointDelivery: waypointHasDelivery,
  });
  const flatFoldTitle =
    fiscalUiContext === "destination" ||
    fiscalUiContext === "waypoint_delivery_only"
      ? stopForm.flat.foldWhoReceives
      : fiscalUiContext === "waypoint_pickup_and_delivery"
        ? stopForm.flat.foldWhoBoth
        : fiscalUiContext === "waypoint_pending_operation"
          ? stopForm.flat.foldWhoPending
          : stopForm.flat.foldWhoDelivers;

  const handleFlatSeeMissing = () => {
    const missing = getMissingRequiredFields();
    const first = missing[0];
    if (first === stopForm.validation.estimatedArrival) {
      setFlatOpenFold("contact");
      requestAnimationFrame(() => {
        document
          .getElementById("stop-estimatedArrival")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    if (fiscalMissingAtStamp && missing.length === 0) {
      setFlatOpenFold("party");
      return;
    }
    const fieldName = first ? missingLabelToFieldName(first) : null;
    const fieldId =
      fieldName === "locationName"
        ? "stop-locationName"
        : fieldName === "postalCode"
          ? "-postal-code"
          : fieldName === "latitude"
            ? "geographic-confirmation"
            : fieldName
              ? `stop-${fieldName}`
              : null;
    const target =
      fieldId === "-postal-code"
        ? flatBodyRef.current?.querySelector<HTMLElement>("[id$='-postal-code']")
        : fieldId
          ? document.getElementById(fieldId)
          : null;
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (target && "focus" in target) {
      (target as HTMLElement).focus({ preventScroll: true });
    }
  };

  const locationNameField = (
    <Controller
      name="locationName"
      control={control}
      render={({ field, fieldState }) => {
        const fieldId = "stop-locationName";
        const errorMessage = fieldState.error?.message;
        return (
          <FormFieldShell
            fieldId={fieldId}
            label={stopForm.label.locationName}
            required
            errorMessage={errorMessage}
          >
            <Input
              id={fieldId}
              placeholder={stopForm.placeholder.locationName}
              error={Boolean(fieldState.error)}
              {...field}
              value={field.value ?? ""}
              {...getFieldErrorAriaProps(fieldId, errorMessage)}
            />
          </FormFieldShell>
        );
      }}
    />
  );

  const flatConsequences =
    typeof consequences === "function"
      ? consequences({
          locationName: displayStop.locationName ?? "",
          latitude: displayStop.latitude ?? null,
          longitude: displayStop.longitude ?? null,
          street: displayStop.street ?? null,
          postalCode: displayStop.postalCode ?? null,
          satCountryCode: displayStop.satCountryCode ?? null,
          satStateCode: displayStop.satStateCode ?? null,
          satMunicipalityCode: displayStop.satMunicipalityCode ?? null,
          exteriorNumber: displayStop.exteriorNumber ?? null,
          isDirty,
        })
      : consequences;
  const footerConsequences =
    consequencesPlacement === "footer" ? flatConsequences : null;

  const formBodyFlat = (
    <div ref={flatBodyRef} className="space-y-4">
      {flatSaveAlertVisible ? (
        <div ref={saveErrorAlertRef} className="w-full">
          <Alert variant="destructive" className="w-full">
            <AlertTitle>{stopForm.flat.saveFailedTitle}</AlertTitle>
            <AlertDescription className="select-text whitespace-pre-wrap break-words">
              {flatSaveAlertBody}
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      {validationActive || inlineSatError ? (
        <div ref={validationAlertRef} className="w-full">
          <FormValidationSummary
            className="mb-0"
            title={
              validationActive
                ? stopForm.flat.reviewStop
                : stopForm.validation.reviewAddressTitle
            }
            messages={
              validationActive
                ? missingRequiredFields.map((label) =>
                    label === LOCATION_CAPTURE_LABELS.postalCode
                      ? stopForm.flat.postalRequired
                      : label === stopForm.validation.geolocation
                        ? stopForm.flat.mapRequired
                        : label === LOCATION_CAPTURE_LABELS.state
                          ? stopForm.flat.stateMissing
                          : label,
                  )
                : inlineSatError
                  ? [inlineSatError]
                  : []
            }
          />
        </div>
      ) : null}

      <StopFormSheetCategorySection
        displayStop={displayStop}
        getAvailableOperations={getAvailableOperations}
        onOperationToggle={handleOperationToggle}
        anatomy="flat"
      />

      {onChangeLocation ? (
        <StopFormPlaceCard
          stop={displayStop}
          fromClient={fromClientAddress}
          onChangeLocation={() =>
            onChangeLocation({
              appointmentFrom: displayStop.appointmentFrom,
              appointmentTo: displayStop.appointmentTo,
            })
          }
        />
      ) : null}
      {consequencesPlacement === "place" ? flatConsequences : null}
      {appointmentReview}

      {isBranchOriginPrefill ? (
        <DetailAlertCard
          severity="info"
          icon={<Building2 className="h-4 w-4" />}
          title={stopForm.alert.branchCrossDockTitle}
          items={[{ text: stopForm.alert.branchCrossDockBody }]}
        />
      ) : null}
      {showBranchOriginMismatch ? (
        <DetailAlertCard
          severity="warning"
          icon={<AlertCircle className="h-4 w-4" />}
          title={stopForm.alert.branchOriginMismatchTitle}
          items={[{ text: stopForm.alert.branchOriginMismatch }]}
        />
      ) : null}
      {showMissingGeolocationNotice ? (
        <Alert variant="warning">
          <AlertTitle>{stopForm.alert.missingGeolocationTitle}</AlertTitle>
          <AlertDescription>
            {stopForm.alert.missingGeolocationBody}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        {locationNameField}
        <p className="text-xs text-muted-foreground">
          {stopForm.hint.locationNameVisible}
        </p>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-foreground">
            {stopForm.section.domicile}
          </p>
          <Badge
            variant={cartaPorteReady ? "success" : "warning"}
            tone="soft"
            className="font-normal"
          >
            {cartaPorteReady
              ? LOCATION_FIELD_COPY.cartaPorteReady
              : LOCATION_FIELD_COPY.cartaPorteNotReady}
          </Badge>
        </div>
        <AddressInput<StopDialogFormValues>
          variant={addressInputVariant}
          formContext="tripStop"
          control={control}
          setValue={setValue}
          namePrefix=""
          layout="two-column"
          embedded
          showLatLng={false}
          hideInformativeAlerts={hasAddressPrefill}
        />
      </div>

      <div
        id="geographic-confirmation"
        className="space-y-3 border-t border-border pt-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-foreground">
            <AddressGeocodingSectionTitle required />
          </p>
          <Badge
            variant={
              displayStop.latitude != null && displayStop.longitude != null
                ? "success"
                : "neutral"
            }
            tone="soft"
            className="font-normal"
          >
            {displayStop.latitude != null && displayStop.longitude != null
              ? "En el mapa"
              : LOCATION_FIELD_COPY.noCoordinates}
          </Badge>
        </div>
        <AddressGeocodingSectionContent
          required
          geolocationRequired
          density="compact"
          confirmationMode
          hideStatusBadge
          hintPlacement="below"
          address={{
            locationName: displayStop.locationName,
            street: displayStop.street,
            exteriorNumber: displayStop.exteriorNumber,
            interiorNumber: displayStop.interiorNumber,
            postalCode: displayStop.postalCode,
            satMunicipalityCode: displayStop.satMunicipalityCode,
            satStateCode: displayStop.satStateCode,
            satCountryCode: displayStop.satCountryCode,
          }}
          latitude={displayStop.latitude}
          longitude={displayStop.longitude}
          latitudeError={
            validationActive &&
            (displayStop.latitude == null || displayStop.longitude == null)
              ? stopForm.flat.mapRequired
              : undefined
          }
          onCoordinatesChange={(coords) => {
            void setFormCoordinates(setValue, trigger, coords);
          }}
          panelMode={geolocationPanelMode}
        />
      </div>

      {showSaveToClientCheckbox ? (
        <div className="space-y-1">
          <label
            htmlFor="stop-save-to-client"
            className="flex cursor-pointer items-start gap-2 text-sm"
          >
            <Checkbox
              id="stop-save-to-client"
              className="mt-0.5"
              checked={saveNewAddressToClient}
              disabled={!canCreateClientAddress || isPersistingClientAddress}
              onCheckedChange={(checked) =>
                setSaveNewAddressToClient(checked === true)
              }
            />
            <span>{stopForm.saveToClient.label}</span>
          </label>
          {!canCreateClientAddress ? (
            <p className="pl-6 text-xs text-muted-foreground">
              {stopForm.saveToClient.disabledHint}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="border-t border-border pt-4">
        <OptionalFolds
          variant="card"
          groupLabel={stopForm.flat.optionalGroup}
          openId={flatOpenFold}
          onOpenChange={setFlatOpenFold}
          folds={[
            {
              id: "party",
              title: flatFoldTitle,
              summary: counterpartyFoldSummary({
                name: displayStop.nombreRemitenteDestinatario,
                rfc: displayStop.rfcRemitenteDestinatario,
                deliveryName:
                  waypointHasPickup && waypointHasDelivery
                    ? displayStop.deliveryNombreRemitenteDestinatario
                    : null,
                deliveryRfc:
                  waypointHasPickup && waypointHasDelivery
                    ? displayStop.deliveryRfcRemitenteDestinatario
                    : null,
              }),
              tag: fiscalMissingAtStamp ? (
                <Badge variant="warning" tone="soft" className="font-normal">
                  {stopForm.flat.missingAtStamp}
                </Badge>
              ) : null,
              content: (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    {primaryFiscalCopy.sectionHint ||
                      stopForm.flat.partyFoldHint}
                  </p>
                  {(showPublicGeneralWarningPrimary ||
                    showPublicGeneralWarningDelivery) && (
                    <p className="flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{publicGeneralRfcNotice()}</span>
                    </p>
                  )}
                  {hasAddressPrefill ? (
                    <div className="flex items-center justify-between gap-3">
                      <Label
                        htmlFor="useAddressFiscalData"
                        className="cursor-pointer text-sm"
                      >
                        {stopForm.label.useAddressFiscalData}
                      </Label>
                      <Switch
                        id="useAddressFiscalData"
                        checked={useAddressFiscalData}
                        onCheckedChange={setUseAddressFiscalData}
                      />
                    </div>
                  ) : null}
                  {displayStop.stopCategory !== "waypoint" ? (
                    <>
                      <PartnerSnapshotPicker
                        disabled={isFiscalDataLocked}
                        variant={
                          displayStop.stopCategory === "destination"
                            ? "destinatario"
                            : "remitente"
                        }
                        triggerLabel={
                          displayStop.stopCategory === "destination"
                            ? stopForm.label.searchWhoReceives
                            : stopForm.label.searchWhoDelivers
                        }
                        onPartnerApplied={(p) => {
                          setValue("remitentePartnerId", p.id, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue("rfcRemitenteDestinatario", p.taxId, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setValue("nombreRemitenteDestinatario", p.legalName, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }}
                      />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <RHFTextField
                          control={control}
                          name="nombreRemitenteDestinatario"
                          fieldId="stop-nombreRemitenteDestinatario"
                          label={stopForm.label.legalName}
                          required={fiscalRequired}
                          placeholder={primaryFiscalCopy.nombrePlaceholder}
                          disabled={isFiscalDataLocked}
                        />
                        <Controller
                          name="rfcRemitenteDestinatario"
                          control={control}
                          render={({ field, fieldState }) => {
                            const fieldId = "stop-rfcRemitenteDestinatario";
                            const errorMessage = fieldState.error?.message;
                            return (
                              <FormFieldShell
                                fieldId={fieldId}
                                label={primaryFiscalCopy.rfcLabel}
                                required={fiscalRequired}
                                errorMessage={errorMessage}
                                description={stopUbicacionRfcDescription(
                                  field.value,
                                )}
                              >
                                <Input
                                  id={fieldId}
                                  placeholder={primaryFiscalCopy.rfcPlaceholder}
                                  className="uppercase font-mono"
                                  maxLength={13}
                                  disabled={isFiscalDataLocked}
                                  {...field}
                                  value={field.value ?? ""}
                                  onChange={(e) =>
                                    field.onChange(e.target.value.toUpperCase())
                                  }
                                  error={Boolean(fieldState.error)}
                                  {...getFieldErrorAriaProps(
                                    fieldId,
                                    errorMessage,
                                  )}
                                />
                              </FormFieldShell>
                            );
                          }}
                        />
                      </div>
                    </>
                  ) : !waypointHasPickup && !waypointHasDelivery ? (
                    <p className="text-xs text-muted-foreground">
                      {stopForm.hint.counterpartyNeedsOperation}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {waypointHasPickup ? (
                        <PartnerSnapshotPicker
                          disabled={isFiscalDataLocked}
                          variant="remitente"
                          triggerLabel={stopForm.label.searchWhoDelivers}
                          onPartnerApplied={(p) => {
                            setValue("remitentePartnerId", p.id, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            setValue("rfcRemitenteDestinatario", p.taxId, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                            setValue("nombreRemitenteDestinatario", p.legalName, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }}
                        />
                      ) : null}
                      {waypointHasDelivery ? (
                        <PartnerSnapshotPicker
                          disabled={
                            waypointHasPickup ? false : isFiscalDataLocked
                          }
                          variant="destinatario"
                          triggerLabel={stopForm.label.searchWhoReceives}
                          onPartnerApplied={(p) => {
                            if (waypointHasPickup) {
                              setValue("destinatarioPartnerId", p.id, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setValue(
                                "deliveryRfcRemitenteDestinatario",
                                p.taxId,
                                { shouldDirty: true, shouldValidate: true },
                              );
                              setValue(
                                "deliveryNombreRemitenteDestinatario",
                                p.legalName,
                                { shouldDirty: true, shouldValidate: true },
                              );
                            } else {
                              setValue("remitentePartnerId", p.id, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setValue("rfcRemitenteDestinatario", p.taxId, {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                              setValue(
                                "nombreRemitenteDestinatario",
                                p.legalName,
                                { shouldDirty: true, shouldValidate: true },
                              );
                            }
                          }}
                        />
                      ) : null}
                      {waypointHasPickup ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <RHFTextField
                            control={control}
                            name="nombreRemitenteDestinatario"
                            fieldId="stop-nombreRemitenteDestinatario"
                            label={stopForm.label.legalName}
                            required={fiscalRequired}
                            placeholder={primaryFiscalCopy.nombrePlaceholder}
                            disabled={isFiscalDataLocked}
                          />
                          <Controller
                            name="rfcRemitenteDestinatario"
                            control={control}
                            render={({ field, fieldState }) => {
                              const fieldId = "stop-rfcRemitenteDestinatario";
                              const errorMessage = fieldState.error?.message;
                              return (
                                <FormFieldShell
                                  fieldId={fieldId}
                                  label={primaryFiscalCopy.rfcLabel}
                                  required={fiscalRequired}
                                  errorMessage={errorMessage}
                                  description={stopUbicacionRfcDescription(
                                    field.value,
                                  )}
                                >
                                  <Input
                                    id={fieldId}
                                    placeholder={primaryFiscalCopy.rfcPlaceholder}
                                    className="uppercase font-mono"
                                    maxLength={13}
                                    disabled={isFiscalDataLocked}
                                    {...field}
                                    value={field.value ?? ""}
                                    onChange={(e) =>
                                      field.onChange(e.target.value.toUpperCase())
                                    }
                                    error={Boolean(fieldState.error)}
                                    {...getFieldErrorAriaProps(
                                      fieldId,
                                      errorMessage,
                                    )}
                                  />
                                </FormFieldShell>
                              );
                            }}
                          />
                        </div>
                      ) : null}
                      {waypointHasDelivery ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <RHFTextField
                            control={control}
                            name={
                              waypointHasPickup
                                ? "deliveryNombreRemitenteDestinatario"
                                : "nombreRemitenteDestinatario"
                            }
                            fieldId={
                              waypointHasPickup
                                ? "stop-deliveryNombreRemitenteDestinatario"
                                : "stop-nombreRemitenteDestinatario"
                            }
                            label={
                              waypointHasPickup
                                ? stopForm.label.legalNameDelivery
                                : stopForm.label.legalName
                            }
                            required={fiscalRequired}
                            disabled={
                              waypointHasPickup ? false : isFiscalDataLocked
                            }
                          />
                          <Controller
                            name={
                              waypointHasPickup
                                ? "deliveryRfcRemitenteDestinatario"
                                : "rfcRemitenteDestinatario"
                            }
                            control={control}
                            render={({ field, fieldState }) => {
                              const rfcFieldId = waypointHasPickup
                                ? "stop-deliveryRfcRemitenteDestinatario"
                                : "stop-rfcRemitenteDestinatario";
                              const errorMessage = fieldState.error?.message;
                              return (
                                <FormFieldShell
                                  fieldId={rfcFieldId}
                                  label={
                                    waypointHasPickup
                                      ? deliveryFiscalCopy.rfcLabel
                                      : primaryFiscalCopy.rfcLabel
                                  }
                                  required={fiscalRequired}
                                  errorMessage={errorMessage}
                                  description={stopUbicacionRfcDescription(
                                    field.value,
                                  )}
                                >
                                  <Input
                                    id={rfcFieldId}
                                    className="uppercase font-mono"
                                    maxLength={13}
                                    disabled={
                                      waypointHasPickup
                                        ? false
                                        : isFiscalDataLocked
                                    }
                                    {...field}
                                    value={field.value ?? ""}
                                    onChange={(e) =>
                                      field.onChange(e.target.value.toUpperCase())
                                    }
                                    error={Boolean(fieldState.error)}
                                    {...getFieldErrorAriaProps(
                                      rfcFieldId,
                                      errorMessage,
                                    )}
                                  />
                                </FormFieldShell>
                              );
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: "contact",
              title: stopForm.flat.foldContact,
              summary: contactFoldSummary({
                contactName: displayStop.contactName,
                contactPhone: displayStop.contactPhone,
                estimatedArrival: displayStop.estimatedArrival,
                appointment: showAppointment
                  ? appointmentFromFormValues({
                      appointmentFrom: displayStop.appointmentFrom,
                      // Una «A» que no es válida no se repite como si lo fuera.
                      appointmentTo: isAppointmentToInvalid(displayStop)
                        ? null
                        : displayStop.appointmentTo,
                    })
                  : null,
              }),
              content: (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <RHFTextField
                      control={control}
                      name="contactName"
                      fieldId="stop-contactName"
                      label={stopForm.label.contactName}
                      placeholder={stopForm.placeholder.contactName}
                    />
                    <RHFTextField
                      control={control}
                      name="contactPhone"
                      fieldId="stop-contactPhone"
                      label={stopForm.label.contactPhone}
                      placeholder={stopForm.placeholder.contactPhone}
                      className="font-mono tabular-nums"
                    />
                  </div>
                  {displayStop.stopCategory !== "origin" ? (
                    <Controller
                      name="estimatedArrival"
                      control={control}
                      render={({ field, fieldState }) => {
                        const fieldId = "stop-estimatedArrival";
                        const errorMessage = fieldState.error?.message;
                        const isDestination =
                          displayStop.stopCategory === "destination";
                        return (
                          <FormFieldShell
                            fieldId={fieldId}
                            label={
                              isDestination
                                ? stopForm.label.estimatedArrivalDestination
                                : stopForm.label.estimatedArrivalWaypoint
                            }
                            required={
                              isDestination &&
                              requireDestinationEstimatedArrival
                            }
                            errorMessage={errorMessage}
                          >
                            <DateTimeField
                              id={fieldId}
                              value={
                                field.value ? field.value.slice(0, 16) : ""
                              }
                              onChange={(next) =>
                                field.onChange(next ? `${next}:00` : undefined)
                              }
                              onBlur={field.onBlur}
                              name={field.name}
                              error={Boolean(fieldState.error)}
                              defaultTimeOnDateSelect={
                                TRIP_SCHEDULE_DEFAULT_TIME
                              }
                              {...getFieldErrorAriaProps(fieldId, errorMessage)}
                            />
                          </FormFieldShell>
                        );
                      }}
                    />
                  ) : null}
                  {appointmentSection}
                </div>
              ),
            },
            {
              id: "notes",
              title: stopForm.flat.foldNotes,
              summary: notesFoldSummary(displayStop.notes),
              content: (
                <RHFTextareaField
                  control={control}
                  name="notes"
                  fieldId="stop-notes"
                  label={stopForm.label.notes}
                  placeholder={stopForm.placeholder.notes}
                  rows={3}
                />
              ),
            },
          ]}
        />
      </div>

      {consequencesPlacement === "body" ? flatConsequences : null}
    </div>
  );

  const formFooterFlat = (
    <div className="flex w-full flex-col gap-3">
      {footerConsequences || footerNotice ? (
        // En celular el pie completo ocupa 45 % del alto como máximo: se desplaza esto,
        // los botones no se mueven.
        <ScrollHintArea
          className="max-h-[max(6rem,calc(45dvh-10.5rem))] sm:max-h-[50dvh]"
          contentClassName="space-y-3"
        >
          {footerConsequences}
          {footerNotice}
        </ScrollHintArea>
      ) : null}
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
        <p className="text-xs text-muted-foreground sm:mr-auto">
          {missingRequiredFields.length === 0 ? (
            stopForm.flat.footerReady
          ) : (
            <>
              {stopForm.flat.footerMissing(missingRequiredFields.length)}
              {" · "}
              <button
                type="button"
                className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={handleFlatSeeMissing}
              >
                {stopForm.flat.footerSee}
              </button>
            </>
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 text-sm sm:h-8 sm:text-xs"
          onClick={() => closeDialog()}
        >
          {stopForm.action.cancel}
        </Button>
        <Button
          type="button"
          size="sm"
          className={cn(
            "h-11 text-sm sm:h-8 sm:text-xs",
            waitingLabel && "disabled:opacity-100",
          )}
          isLoading={Boolean(waitingLabel)}
          disabled={saveDisabled || isPersistingClientAddress}
          data-stop-submit=""
          onClick={() => handlePrimaryFooterAction()}
        >
          {waitingLabel ??
            (flatSaveAlertVisible
              ? stopForm.flat.retry
              : (primaryActionLabel ?? stopForm.action.save))}
        </Button>
      </div>
    </div>
  );

  const formFooter = (
    <>
          {submissionError ? (
            <Alert variant="destructive" className="mb-0 w-full">
              <AlertTitle>{stopForm.toast.saveErrorTitle}</AlertTitle>
              <AlertDescription className="select-text whitespace-pre-wrap break-words">
                {submissionError}
              </AlertDescription>
            </Alert>
          ) : null}
          {validationActive || inlineSatError ? (
            <div ref={validationAlertRef} className="w-full">
              <FormValidationSummary
                className="mb-0"
                title={
                  validationActive
                    ? stopForm.validation.missingRequiredTitle
                    : stopForm.validation.reviewAddressTitle
                }
                messages={
                  validationActive
                    ? missingRequiredFields
                    : inlineSatError
                      ? [inlineSatError]
                      : []
                }
              />
            </div>
          ) : (
            <p className="w-full text-xs text-muted-foreground">
              {missingRequiredFields.length === 0
                ? wizardCopy.route.format.allReady
                : wizardCopy.route.format.missingCount(missingRequiredFields.length)}
            </p>
          )}
          {showSaveToClientCheckbox ? (
            <div className="w-full space-y-1">
              <label
                htmlFor="stop-save-to-client"
                className="flex cursor-pointer items-start gap-2 text-sm"
              >
                <Checkbox
                  id="stop-save-to-client"
                  className="mt-0.5"
                  checked={saveNewAddressToClient}
                  disabled={!canCreateClientAddress || isPersistingClientAddress}
                  onCheckedChange={(checked) =>
                    setSaveNewAddressToClient(checked === true)
                  }
                />
                <span>{stopForm.saveToClient.label}</span>
              </label>
              {!canCreateClientAddress ? (
                <p className="pl-6 text-xs text-muted-foreground">
                  {stopForm.saveToClient.disabledHint}
                </p>
              ) : null}
            </div>
          ) : null}
          {typeof consequences === "function"
            ? consequences({
                locationName: displayStop.locationName ?? "",
                latitude: displayStop.latitude ?? null,
                longitude: displayStop.longitude ?? null,
              })
            : consequences}
          <div className="flex w-full flex-row justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => closeDialog()}>
              {stopForm.action.cancel}
            </Button>
            <Button
              type="button"
              disabled={saveDisabled || isPersistingClientAddress}
              data-stop-submit=""
        onClick={() => handlePrimaryFooterAction()}
            >
              {primaryActionLabel ?? stopForm.action.save}
            </Button>
          </div>
    </>
  );

  const formChrome =
    variant === "inline" ? (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {hideChromeHeader ? null : (
          <header className="mb-4 shrink-0 border-b pb-3">
            <h3 className="text-base font-semibold">{sheetTitle}</h3>
            {sheetDescription ? (
              <p className="text-sm text-muted-foreground">{sheetDescription}</p>
            ) : null}
          </header>
        )}
        <div
          className={
            isFlat
              ? "min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-4"
              : "min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto"
          }
        >
          {isFlat ? formBodyFlat : formBody}
        </div>
        <footer
          className={
            isFlat
              ? "flex shrink-0 flex-row items-center border-t bg-background px-6 py-4"
              : "mt-4 flex shrink-0 flex-col gap-3 border-t pt-3"
          }
        >
          {isFlat ? formFooterFlat : formFooter}
        </footer>
      </div>
    ) : (
      <Sheet open={open} onOpenChange={handleDialogOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
        >
          <SheetHeader className="shrink-0 space-y-1 border-b px-6 py-4">
            <SheetTitle className="pr-8">{sheetTitle}</SheetTitle>
            <SheetDescription>{sheetDescription}</SheetDescription>
          </SheetHeader>
          <div
            className={
              isFlat
                ? "flex-1 overflow-y-auto px-6 py-4"
                : "flex-1 space-y-4 overflow-y-auto px-6 py-6"
            }
          >
            {isFlat ? formBodyFlat : formBody}
          </div>
          <SheetFooter
            className={
              isFlat
                ? "shrink-0 flex-row items-center border-t bg-background px-6 py-4 sm:flex-row sm:space-x-0"
                : "shrink-0 flex-col gap-3 border-t bg-background px-6 py-4 sm:flex-col"
            }
          >
            {isFlat ? formFooterFlat : formFooter}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );

  return (
    <>
      {formChrome}

      <AlertDialog
        open={clientAddressPersistDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) resetClientAddressPersistDialog();
          else setClientAddressPersistDialogOpen(true);
        }}
      >
        <AlertDialogContent className="max-w-[min(100vw-2rem,24rem)] gap-5 overflow-hidden sm:max-w-md">
          <AlertDialogHeader className="space-y-3 text-left">
            <AlertDialogTitle className="text-balance leading-snug">
              {stopForm.persistDialog.title}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-pretty leading-relaxed">
              {stopForm.persistDialog.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex flex-col gap-2 sm:flex-col sm:space-x-0">
            <AlertDialogAction
              className="mt-0 w-full sm:mt-0"
              disabled={isPersistingClientAddress}
              onClick={(event) => {
                event.preventDefault();
                void handlePersistClientAddress();
              }}
            >
              {isPersistingClientAddress ? stopForm.persistDialog.saving : stopForm.persistDialog.updateClient}
            </AlertDialogAction>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isPersistingClientAddress}
              onClick={handleUseAddressForStopOnly}
            >
              {stopForm.persistDialog.stopOnly}
            </Button>
            <AlertDialogCancel
              className="mt-0 w-full sm:mt-0"
              disabled={isPersistingClientAddress}
            >
              {stopForm.persistDialog.backToForm}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
