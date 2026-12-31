/**
 * F9c/F9d — Panel único Buscar→Confirmar del alta de ruta como Sheet overlay.
 * Dueño del Sheet DS (dim + panel derecho; ancho canónico LocationSheet).
 * En Confirmar, StopFormSheet es cuerpo inline (sin Sheet anidado).
 * Conserva F9b: selectionConfirm=immediate. F9d: seed solo al abrir.
 */

import {
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";

import { TripChangeDialogPendingError } from "@features/trips/application";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { segmentPairKey, useSegmentDistances } from "@shared/geolocation";
import type { LatLng } from "@shared/geolocation/contracts/geoPorts";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { FieldInlineError } from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import { cn } from "@shared/lib/utils/cn";
import {
  LocationPicker,
  locationValueToAddressSearchListItem,
  synthesizeSearchItemFromLocationValue,
  type LocationValue,
} from "@shared/ui/location";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";

import { tripDetailCopy, wizardCopy } from "../../copy";
import {
  StopFormSheet,
  type StopFormPlace,
  type StopFormSheetProps,
  type StopFormSubmitMeta,
} from "../../pages/create/components/StopFormSheet";
import {
  addressSearchItemToDialogSlice,
  dialogToStopFormData,
  getEmptyStopDialogValues,
  locationValueToDialogSlice,
  type StopFormData,
} from "../../pages/create/components/stopDialogAddressMapper";
import {
  composerStopTypes,
  type ComposerWaypointOperations,
} from "./buildReplaceStopsPayload";
import { ManualDistanceQuestions } from "./ManualDistanceQuestions";
import { ownerTypesForRouteSlot, isAllowedRoutePickerItem } from "./routeAddressPickerOwnerTypes";
import {
  segmentDistanceMessages,
  type SegmentDistanceMessage,
} from "./segmentDistanceMessages";
import {
  askedSegments,
  segmentsToQuery,
  type KeptManualSegments,
  type SegmentDistancePlan,
} from "./segmentDistances";
import type { AnsweredDistances } from "./useRouteDistances";
import { formatRouteKm, type RouteStopCategory } from "./tripRouteDetailHelpers";

const copy = tripDetailCopy.route;

/** Ancho canónico denso lugar (D-F9d-1 / paridad LocationSheet). Un scroll de cuerpo. */
const SHEET_CONTENT_CLASS =
  "flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl md:max-w-2xl";

export type TripStopSearchConfirmStep = "search" | "confirm";

export type TripStopSearchConfirmSheetProps = Omit<
  StopFormSheetProps,
  | "variant"
  | "hideChromeHeader"
  | "selectionConfirm"
  | "primaryActionLabel"
  | "consequences"
  | "consequencesPlacement"
  | "footerNotice"
  | "waitingLabel"
  | "onPlaceChange"
  | "onSubmit"
> & {
  onSubmit: (
    data: StopFormData,
    meta?: StopFormSubmitMeta & { distances?: AnsweredDistances },
  ) => void | Promise<void>;
  /**
   * Qué pasa con los km de la ruta si se guarda esta parada. Sin ella el panel no
   * consulta ni habla de distancias (Planear retorno las resuelve al guardar).
   */
  planDistances?: (stop: StopFormData) => SegmentDistancePlan[];
  /** Paso inicial al abrir. Completar domicilio → confirm; captura vacía → search. */
  initialStep?: TripStopSearchConfirmStep;
  category?: RouteStopCategory;
  proximity?: LatLng | null;
  cityHint?: string | null;
  clientId?: string | null;
  /**
   * Labels del extremo vecino (nunca el stop en edición).
   * El lado editado sale del draft Confirmar (F9i / D-EP-1).
   */
  consequenceFromLabel?: string | null;
  consequenceToLabel?: string | null;
  /**
   * Ctx del header (artboard): `{código viaje} · parada N de M · {rol}`.
   * Si falta, el header solo muestra título + descripción.
   */
  contextLine?: string | null;
  /** Agregar escala: texto de Posición (inserción actual, sin reordenar). */
  waypointPositionLabel?: string | null;
};

function panelTitle(
  category: RouteStopCategory | undefined,
  heading: string | undefined,
  mode: "create" | "edit" | undefined,
): string {
  if (heading) return heading;
  if (mode === "edit") return copy.action.completeAddress;
  if (category === "origin") return copy.panel.chooseOrigin;
  if (category === "destination") return copy.panel.chooseDestination;
  if (category === "waypoint") return copy.panel.chooseWaypoint;
  return copy.action.completeAddress;
}

function primaryActionForCategory(
  category: RouteStopCategory | undefined,
): string {
  if (category === "origin") return copy.panel.useAsOrigin;
  if (category === "destination") return copy.panel.useAsDestination;
  if (category === "waypoint") return copy.panel.useAsWaypoint;
  return copy.panel.useAsDestination;
}

function consequencesTitle(category: RouteStopCategory | undefined): string {
  if (category === "origin") return copy.panel.consequencesTitleOrigin;
  if (category === "destination") return copy.panel.consequencesTitleDestination;
  return copy.panel.consequencesTitleWaypoint;
}

function sameText(a?: string | null, b?: string | null): boolean {
  return (a ?? "").trim() === (b ?? "").trim();
}

function sameCoord(
  a?: number | null,
  b?: number | null,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return a === b;
}

/** D-EP-7: cambió lugar, nombre o pin → la ruta se invalida. */
function routeFieldsChanged(
  seed: StopFormData | undefined,
  live: {
    locationName: string;
    latitude: number | null;
    longitude: number | null;
    street?: string | null;
    postalCode?: string | null;
    satCountryCode?: string | null;
    satStateCode?: string | null;
    satMunicipalityCode?: string | null;
    exteriorNumber?: string | null;
  },
): boolean {
  if (!seed) return true;
  return !(
    sameText(live.locationName, seed.locationName) &&
    sameCoord(live.latitude, seed.latitude) &&
    sameCoord(live.longitude, seed.longitude) &&
    sameText(live.street, seed.street) &&
    sameText(live.postalCode, seed.postalCode) &&
    sameText(live.satCountryCode, seed.satCountryCode) &&
    sameText(live.satStateCode, seed.satStateCode) &&
    sameText(live.satMunicipalityCode, seed.satMunicipalityCode) &&
    sameText(live.exteriorNumber, seed.exteriorNumber)
  );
}

function toPlaceFields(place: StopFormPlace): Partial<StopFormData> {
  return {
    locationName: place.locationName,
    latitude: place.latitude ?? undefined,
    longitude: place.longitude ?? undefined,
  };
}

function DistanceMessage({ message }: { message: SegmentDistanceMessage }) {
  if (message.tone === "plain") return message.text;
  const [before, after] = message.strong
    ? message.text.split(message.strong)
    : [message.text, ""];
  return (
    <span className="inline-flex items-start gap-1.5 align-top">
      {message.tone === "calculating" ? (
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
      )}
      <span>
        {before}
        {message.strong ? <b className="font-semibold">{message.strong}</b> : null}
        {after}
      </span>
    </span>
  );
}

/**
 * Seed desde LocationValue — F9h: no sembrar city desde cityHint comercial.
 * Preferir locality SAT del slice.
 */
function seedFromLocationValue(
  category: RouteStopCategory,
  value: LocationValue,
  waypointOps?: ComposerWaypointOperations,
  appointment?: Pick<StopFormData, "appointmentFrom" | "appointmentTo">,
): StopFormData {
  const item =
    locationValueToAddressSearchListItem(value) ??
    synthesizeSearchItemFromLocationValue(value);
  const slice = item
    ? addressSearchItemToDialogSlice(item)
    : locationValueToDialogSlice(value);
  const satCity =
    slice.localityName?.trim() ||
    value.localityName?.trim() ||
    slice.cityName?.trim() ||
    "";
  return {
    ...dialogToStopFormData({
      ...getEmptyStopDialogValues(),
      ...slice,
      stopCategory: category,
      stopType: composerStopTypes(category, waypointOps),
      cityName: satCity,
      locationName:
        value.locationName?.trim() ||
        item?.locationName?.trim() ||
        slice.locationName ||
        "",
      // Cambiar de lugar no borra la cita: la hoja pregunta si sigue vigente.
      ...appointment,
    }),
    stopCategory: category,
    stopType: composerStopTypes(category, waypointOps),
  };
}

function Stepper({ step }: { step: TripStopSearchConfirmStep }) {
  const searchDone = step === "confirm";
  return (
    <ol
      className="flex items-center gap-3"
      aria-label={`${copy.panel.stepSearch}, ${copy.panel.stepConfirm}`}
      data-testid="trip-stop-panel-stepper"
    >
      <li className="flex items-center gap-2">
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
            searchDone
              ? "bg-success text-success-foreground"
              : step === "search"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground",
          )}
          aria-current={step === "search" ? "step" : undefined}
        >
          {searchDone ? <Check className="h-3.5 w-3.5" aria-hidden /> : "1"}
        </span>
        <span
          className={cn(
            "text-sm",
            step === "search" ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {copy.panel.stepSearch}
        </span>
      </li>
      <li className="h-px w-6 bg-border" aria-hidden />
      <li className="flex items-center gap-2">
        <span
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
            step === "confirm"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
          aria-current={step === "confirm" ? "step" : undefined}
        >
          2
        </span>
        <span
          className={cn(
            "text-sm",
            step === "confirm" ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {copy.panel.stepConfirm}
        </span>
      </li>
    </ol>
  );
}

/**
 * Panel único del alta: Sheet overlay Buscar → Confirmar (StopFormSheet body).
 * No monta LocationSheet ADR-0092 ni un segundo Sheet.
 */
export function TripStopSearchConfirmSheet({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  mode = "create",
  heading,
  description,
  initialStep = "confirm",
  category,
  proximity = null,
  cityHint = null,
  clientId = null,
  consequenceFromLabel = null,
  consequenceToLabel = null,
  planDistances,
  contextLine = null,
  waypointPositionLabel = null,
  ...stopFormProps
}: TripStopSearchConfirmSheetProps) {
  const resolvedCategory: RouteStopCategory =
    category ??
    initialData?.stopCategory ??
    "destination";
  const [step, setStep] = useState<TripStopSearchConfirmStep>(initialStep);
  const [confirmSeed, setConfirmSeed] = useState<StopFormData | undefined>(
    initialData,
  );
  /** Key de sesión del form: solo cambia al abrir (no por locationName/CP). */
  const [formSessionKey, setFormSessionKey] = useState(0);
  const [waypointPickup, setWaypointPickup] = useState(true);
  const [waypointDelivery, setWaypointDelivery] = useState(false);
  const [waypointOpsError, setWaypointOpsError] = useState<string | null>(null);
  const [keptAppointment, setKeptAppointment] =
    useState<Pick<StopFormData, "appointmentFrom" | "appointmentTo">>();
  const [addressReplaced, setAddressReplaced] = useState(false);
  const wasOpenRef = useRef(false);
  const isWaypointSearch =
    resolvedCategory === "waypoint" && mode === "create";

  // F9d O1: seed solo en transición open false→true. No re-sembrar mientras
  // el Sheet está abierto aunque initialData sea un objeto nuevo cada render.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStep(initialStep);
      setConfirmSeed(initialData);
      setFormSessionKey((key) => key + 1);
      setKeptAppointment(undefined);
      setAddressReplaced(false);
      const types = initialData?.stopType ?? [];
      setWaypointPickup(
        types.includes("pickup") ||
          (!types.includes("pickup") && !types.includes("delivery")),
      );
      setWaypointDelivery(types.includes("delivery"));
      setWaypointOpsError(null);
    }
    wasOpenRef.current = open;
  }, [open, initialStep, initialData]);

  const [place, setPlace] = useState<StopFormPlace | null>(null);
  const [keptManual, setKeptManual] = useState<KeptManualSegments>(new Set());
  const [isWaiting, setIsWaiting] = useState(false);
  const questionsRef = useRef<HTMLDivElement | null>(null);
  const isWide = useMediaQuery("(min-width: 640px)");

  const plan = useMemo(
    () =>
      planDistances && step === "confirm" && place
        ? planDistances({ ...confirmSeed, ...toPlaceFields(place) })
        : null,
    [planDistances, step, place, confirmSeed],
  );
  const segments = plan ? segmentsToQuery(plan) : [];
  const { results, isCalculating, resolve } = useSegmentDistances(segments);
  const messages = useMemo(
    () => (plan ? segmentDistanceMessages(plan, results, isCalculating) : []),
    [plan, results, isCalculating],
  );
  const asked = plan ? askedSegments(plan) : [];
  const hasQuestions = asked.some((item) => results.has(item.key));

  /** Cambia si se cancela, se vuelve a Buscar o se mueve el punto. */
  const attemptRef = useRef(0);
  const placeKey = segments.map(segmentPairKey).join("|");
  useEffect(
    () => () => {
      attemptRef.current += 1;
    },
    [step, placeKey],
  );

  const handleStopSubmit = async (
    data: StopFormData,
    meta?: StopFormSubmitMeta,
  ) => {
    if (!planDistances || meta?.onlyAppointmentChanged) {
      await onSubmit(data, meta);
      return;
    }
    const submittedPlan = planDistances(data);
    const wanted = segmentsToQuery(submittedPlan);
    const attempt = attemptRef.current;
    const isKnown = (key: string) => results.has(key);
    const asksUnseen = askedSegments(submittedPlan).some(
      (item) => !isKnown(item.key),
    );
    let found = results;
    if (wanted.some((segment) => !isKnown(segmentPairKey(segment)))) {
      setIsWaiting(true);
      try {
        found = await resolve(wanted);
      } finally {
        setIsWaiting(false);
      }
      // Canceló o cambió de lugar mientras se esperaba: no se guarda nada.
      if (attempt !== attemptRef.current) {
        throw new TripChangeDialogPendingError();
      }
    }
    if (asksUnseen) {
      // La pregunta apenas aparece: se guarda cuando la persona la haya visto.
      window.setTimeout(() => {
        questionsRef.current?.querySelector<HTMLElement>("input")?.focus();
      }, 0);
      throw new TripChangeDialogPendingError();
    }
    await onSubmit(data, {
      ...meta,
      distances: { results: found, kept: keptManual },
    });
  };

  const title = panelTitle(resolvedCategory, heading, mode);
  const panelDescription = description ?? copy.panel.chooseDescription;

  /** F9i — lado editado = draft/form; vecino = props; km = preview o pending. */
  const renderConsequences = useCallback(
    (live: {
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
    }): ReactNode => {
      if (step !== "confirm") return null;
      const onlyContactChanged =
        mode === "edit" &&
        Boolean(live.isDirty) &&
        !routeFieldsChanged(confirmSeed, live);
      if (onlyContactChanged) {
        return (
          <div
            className="w-full rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground"
            data-testid="trip-stop-confirm-consequences"
          >
            <p className="mb-1.5 font-medium text-foreground">
              {copy.panel.consequencesTitleSave}
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>{copy.panel.routeUnchanged}</li>
            </ul>
          </div>
        );
      }
      const draftLabel =
        live.locationName?.trim() ||
        confirmSeed?.locationName?.trim() ||
        "";
      const from =
        resolvedCategory === "origin"
          ? draftLabel || copy.composer.originSlot
          : consequenceFromLabel?.trim() || copy.composer.originSlot;
      const to =
        resolvedCategory === "destination"
          ? draftLabel || copy.composer.destinationSlot
          : consequenceToLabel?.trim() || copy.composer.destinationSlot;
      return (
        <div
          className="w-full rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground"
          data-testid="trip-stop-confirm-consequences"
        >
          <p className="mb-1.5 font-medium text-foreground">
            {consequencesTitle(resolvedCategory)}
          </p>
          <ul className="list-disc space-y-1 pl-4">
            <li>{copy.panel.consequenceSaveRoute(from || "—", to || "—")}</li>
            {messages.map((message) => (
              <li key={message.text} className="text-foreground">
                <DistanceMessage message={message} />
              </li>
            ))}
            <li>{copy.panel.consequenceCartaPorte}</li>
          </ul>
        </div>
      );
    },
    [
      mode,
      step,
      consequenceFromLabel,
      consequenceToLabel,
      messages,
      resolvedCategory,
      confirmSeed,
    ],
  );

  const waypointOps: ComposerWaypointOperations = {
    pickup: waypointPickup,
    delivery: waypointDelivery,
  };

  const requireWaypointOps = (): boolean => {
    if (resolvedCategory !== "waypoint") return true;
    if (waypointPickup || waypointDelivery) {
      setWaypointOpsError(null);
      return true;
    }
    setWaypointOpsError(copy.composer.waypointOperationRequired);
    return false;
  };

  const handleSearchSelect = (value: LocationValue) => {
    if (!requireWaypointOps()) return;
    setConfirmSeed(
      seedFromLocationValue(
        resolvedCategory,
        value,
        resolvedCategory === "waypoint" ? waypointOps : undefined,
        keptAppointment,
      ),
    );
    setAddressReplaced(true);
    setStep("confirm");
  };

  const handleCreateRequest = () => {
    if (!requireWaypointOps()) return;
    setConfirmSeed(
      seedFromLocationValue(
        resolvedCategory,
        {
          locationName: null,
          geolocationPending: true,
        },
        resolvedCategory === "waypoint" ? waypointOps : undefined,
        keptAppointment,
      ),
    );
    setAddressReplaced(true);
    setStep("confirm");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={SHEET_CONTENT_CLASS}
        data-testid="trip-stop-search-confirm-panel"
        data-step={step}
        data-variant="sheet"
        onFocusOutside={(event) => event.preventDefault()}
      >
        <SheetHeader className="shrink-0 space-y-1 border-b px-6 py-4 text-left">
          {contextLine?.trim() ? (
            <p
              className="text-xs font-semibold text-muted-foreground"
              data-testid="trip-stop-panel-context"
            >
              {contextLine.trim()}
            </p>
          ) : null}
          <SheetTitle className="pr-8">{title}</SheetTitle>
          <SheetDescription>{panelDescription}</SheetDescription>
          {step === "search" && !isWaypointSearch ? (
            <div className="pt-3">
              <Stepper step={step} />
            </div>
          ) : null}
        </SheetHeader>

        {step === "search" ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
              {isWaypointSearch ? (
                <>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-foreground">
                      {copy.composer.waypointOperationQuestion}{" "}
                      <span className="text-destructive">*</span>
                    </p>
                    <div
                      className="grid grid-cols-2 gap-3"
                      role="group"
                      aria-label={copy.composer.waypointOperationQuestion}
                    >
                      <label
                        htmlFor="trip-stop-search-pickup"
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                          waypointPickup && "border-primary bg-primary/5",
                        )}
                      >
                        <Checkbox
                          id="trip-stop-search-pickup"
                          className="mt-0.5"
                          checked={waypointPickup}
                          aria-label={copy.composer.waypointOperationPickup}
                          onCheckedChange={(checked) => {
                            setWaypointPickup(checked === true);
                            setWaypointOpsError(null);
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-none">
                            {copy.composer.waypointOperationPickup}
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {copy.composer.waypointOperationPickupHint}
                          </span>
                        </span>
                      </label>
                      <label
                        htmlFor="trip-stop-search-delivery"
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                          waypointDelivery && "border-primary bg-primary/5",
                        )}
                      >
                        <Checkbox
                          id="trip-stop-search-delivery"
                          className="mt-0.5"
                          checked={waypointDelivery}
                          aria-label={copy.composer.waypointOperationDelivery}
                          onCheckedChange={(checked) => {
                            setWaypointDelivery(checked === true);
                            setWaypointOpsError(null);
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-none">
                            {copy.composer.waypointOperationDelivery}
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {copy.composer.waypointOperationDeliveryHint}
                          </span>
                        </span>
                      </label>
                    </div>
                    <FieldInlineError
                      fieldId="trip-stop-search-ops"
                      message={waypointOpsError ?? undefined}
                    />
                  </div>
                  {waypointPositionLabel?.trim() ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="trip-stop-search-position">
                        {copy.panel.position}
                      </Label>
                      <p
                        id="trip-stop-search-position"
                        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        {waypointPositionLabel.trim()}
                      </p>
                    </div>
                  ) : null}
                  <Stepper step={step} />
                </>
              ) : null}
              {cityHint?.trim() ? (
                <p className="text-xs text-muted-foreground">
                  {copy.composer.cityHint(cityHint.trim())}
                </p>
              ) : null}
              <LocationPicker
                onSelect={handleSearchSelect}
                onCreateRequest={handleCreateRequest}
                clientId={clientId}
                ownerTypes={ownerTypesForRouteSlot(resolvedCategory)}
                filterItem={isAllowedRoutePickerItem}
                proximity={proximity}
                label={copy.panel.searchPlace}
                ariaLabel={`${title}: ${copy.panel.searchPlace}`}
                onlyGeolocated
              />
              {isWaypointSearch ? (
                <p className="text-xs text-foreground">
                  {copy.distance.searchHint}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {copy.panel.searchFooterHint}
              </p>
            </div>
            <SheetFooter className="shrink-0 flex-row justify-end gap-2 border-t bg-background px-6 py-4 sm:flex-row sm:space-x-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {copy.action.cancel}
              </Button>
              <Button type="button" disabled>
                {copy.action.continueSearch}
              </Button>
            </SheetFooter>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {planDistances ? (
              <p role="status" className="sr-only">
                {messages.map((message) => message.text).join(" ")}
                {asked
                  .filter((item) => results.has(item.key))
                  .map(
                    (item) =>
                      ` ${copy.distance.manualChanged(
                        item.manual.fromLabel,
                        item.manual.toLabel,
                        formatRouteKm(item.manual.km),
                      )}`,
                  )}
              </p>
            ) : null}
            <StopFormSheet
              {...stopFormProps}
              key={`stop-form-session-${formSessionKey}`}
              open
              onOpenChange={onOpenChange}
              onSubmit={handleStopSubmit}
              initialData={confirmSeed}
              mode={mode}
              heading={title}
              description={panelDescription}
              variant="inline"
              anatomy="flat"
              onChangeLocation={(appointment) => {
                setKeptAppointment(appointment);
                setStep("search");
              }}
              addressReplaced={addressReplaced}
              selectionConfirm="immediate"
              primaryActionLabel={
                mode === "edit"
                  ? wizardCopy.route.stopForm.action.save
                  : primaryActionForCategory(resolvedCategory)
              }
              consequences={renderConsequences}
              consequencesPlacement={!planDistances ? "body" : isWide ? "footer" : "place"}
              footerNotice={
                hasQuestions ? (
                  <div ref={questionsRef} className="space-y-3">
                    <ManualDistanceQuestions
                      asked={asked}
                      results={results}
                      kept={keptManual}
                      onKeptChange={setKeptManual}
                    />
                  </div>
                ) : null
              }
              waitingLabel={isWaiting ? copy.distance.calculating : null}
              onPlaceChange={planDistances ? setPlace : undefined}
              hideChromeHeader
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
