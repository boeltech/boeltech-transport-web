import { useMemo, useState } from "react";
import { Flag, Loader2 } from "lucide-react";

import {
  listPendingStopTimes,
  type CfdiEmissionIntent,
  type TrackingEvent,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import { useRegisterTrackingEvent } from "@features/trips/application";
import { useToast } from "@shared/hooks";
import { AlertWithIcon } from "@shared/ui/alert";
import { DetailAlertCard } from "@shared/ui/data-display";
import { Button } from "@shared/ui/button";
import { FieldInlineError, getFieldErrorAriaProps } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Textarea } from "@shared/ui/text-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { localInputToUtcIso } from "@shared/utils/dateUtils";

import {
  isZeroKmClose,
  parseStartMileageInput,
  resolveSuggestedEndMileage,
  useSuggestedMileageField,
} from "../startTripMileage";
import { sumRouteSegmentDistanceKm } from "../trip-route/tripRouteDetailHelpers";
import { cfdiEmissionIntentCopy } from "../../copy/cfdiEmissionIntentCopy";
import { trackingCopy } from "../../copy";
import {
  proposeArrivalTimeLocal,
  resolveCloseTimeApiError,
  validateCloseTime,
} from "../../helpers/closeTime";
import {
  resolveSinCfdiCargoApiErrorMessage,
  sinCfdiCargoBlockReason,
} from "../../utils/tripSinCfdiCargoGating";
import {
  readStopTimeRejection,
  type StopTimeRejection,
} from "../../helpers/stopTimeRejection";
import { stopTimesCopy } from "../../copy/tripDetail/stopTimesCopy";
import { StopTimeNotice } from "./StopTimeNotice";
import { StopTimeRejectionAction } from "./StopTimeRejectionAction";
import { TrackingGpsCaptureSection } from "./TrackingGpsCaptureSection";
import { TrackingOccurredAtField } from "./TrackingOccurredAtField";
import {
  trackingGpsToEventFields,
  type TrackingGpsCapture,
} from "./trackingGpsCapture";
import { createTrackingIdempotencyKey } from "./trackingIdempotency";
import {
  TRACKING_SHEET_BODY_CLASS,
  TRACKING_SHEET_CONTENT_CLASS,
  TRACKING_SHEET_FOOTER_CLASS,
  TRACKING_SHEET_HEADER_CLASS,
  TRACKING_SHEET_PRIMARY_BUTTON_CLASS,
} from "./trackingSheetLayout";

const copy = trackingCopy;
const cargoGateCopy = cfdiEmissionIntentCopy.cargoGate;

export type QuickCloseTripSheetProps = {
  tripId: string;
  tripCode: string;
  tripStartMileage?: number | null;
  /** Distancia planificada del viaje (progress del timeline). */
  plannedDistanceKm?: number | null;
  /** Paradas — fallback si no hay distancia planificada agregada. */
  stops?: readonly TripStop[];
  actualDeparture?: Date | string | null;
  /** Eventos de Seguimiento: de ahí sale la hora de despacho. */
  events?: readonly TrackingEvent[];
  destinationStop?: TripStop | null;
  /** ADR-0096 — defensa sheet si se abre sin cargas activas. */
  cfdiEmissionIntent?: CfdiEmissionIntent;
  cargos?: readonly TripCargo[];
  /** ADR-0093 — soft-warn al finalizar con bandera fiscal. */
  requiresFiscalAttention?: boolean;
  /** Soft-warn al completar con incidente en bitácora (solo aviso). */
  hasOpenIncident?: boolean;
  /** Conductor: aviso de 0 km sin mencionar la liquidación. */
  isDriverPortal?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

type QuickCloseTripSheetBodyProps = Omit<QuickCloseTripSheetProps, "open">;

function QuickCloseTripSheetBody({
  tripId,
  tripCode,
  tripStartMileage,
  plannedDistanceKm,
  stops = [],
  actualDeparture,
  events,
  destinationStop,
  cfdiEmissionIntent,
  cargos = [],
  requiresFiscalAttention = false,
  hasOpenIncident = false,
  isDriverPortal = false,
  onOpenChange,
  onSuccess,
}: QuickCloseTripSheetBodyProps) {
  const { toast } = useToast();
  const closeReferences = { actualDeparture, stops, events };
  const [occurredAt, setOccurredAt] = useState(() =>
    proposeArrivalTimeLocal(closeReferences),
  );
  const [gps, setGps] = useState<TrackingGpsCapture | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [rejection, setRejection] = useState<StopTimeRejection | null>(null);
  /** Se cierra igual; después ya no se podrán corregir. */
  const pendingTimesCount = listPendingStopTimes(stops).length;
  const [mileageError, setMileageError] = useState<string | null>(null);
  const [closureNotes, setClosureNotes] = useState("");
  const [cargoGateAlert, setCargoGateAlert] = useState(false);
  const idempotencyKey = useMemo(() => createTrackingIdempotencyKey(), []);

  const totalDistanceKm = useMemo(() => {
    if (
      typeof plannedDistanceKm === "number" &&
      Number.isFinite(plannedDistanceKm) &&
      plannedDistanceKm > 0
    ) {
      return plannedDistanceKm;
    }
    return sumRouteSegmentDistanceKm(stops);
  }, [plannedDistanceKm, stops]);
  const suggestedMileage = resolveSuggestedEndMileage(
    tripStartMileage,
    totalDistanceKm,
  );
  const mileageField = useSuggestedMileageField(suggestedMileage);
  const showZeroKmAlert = isZeroKmClose(
    tripStartMileage,
    parseStartMileageInput(mileageField.value),
  );
  const suggestedMileageHint = useMemo(() => {
    if (suggestedMileage == null) return null;
    const fmt = (n: number) => n.toLocaleString("es-MX");
    if (
      tripStartMileage != null &&
      Number.isFinite(tripStartMileage) &&
      totalDistanceKm != null &&
      totalDistanceKm > 0
    ) {
      return copy.sheet.suggestedEndMileageHint({
        startKm: fmt(tripStartMileage),
        distanceKm: fmt(Math.round(totalDistanceKm)),
        endKm: fmt(suggestedMileage),
      });
    }
    return copy.sheet.suggestedMileageHint(fmt(suggestedMileage));
  }, [suggestedMileage, totalDistanceKm, tripStartMileage]);

  const registerMutation = useRegisterTrackingEvent({
    onSuccess: (result) => {
      const fiscalWarn = result.warnings?.find(
        (w) => !isDriverPortal && w.code === "FISCAL_ATTENTION_PENDING",
      );
      if (fiscalWarn) {
        toast({
          title: copy.sheet.quickCloseWarningTitle,
          description:
            fiscalWarn.message || copy.sheet.quickCloseFiscalAttention,
          variant: "warning",
        });
      }
      toast({
        title: copy.toast.tripClosed,
        description: copy.toast.tripClosedDescription(tripCode),
        variant: "success",
      });
      onSuccess?.();
      onOpenChange(false);
    },
    onError: (error) => {
      const closeTimeError = resolveCloseTimeApiError(error);
      if (closeTimeError) {
        setTimeError(closeTimeError);
        return;
      }
      const rejected = readStopTimeRejection(error, stops);
      if (rejected) {
        setRejection(rejected);
        setTimeError(rejected.message);
        return;
      }
      toast({
        title: copy.toast.quickCloseFailed,
        description:
          resolveSinCfdiCargoApiErrorMessage(error) ?? error.message,
        variant: "error",
      });
    },
  });

  const handleConfirm = () => {
    if (sinCfdiCargoBlockReason(cfdiEmissionIntent, cargos, "complete")) {
      setCargoGateAlert(true);
      return;
    }
    setCargoGateAlert(false);

    let hasError = false;
    const parsed = mileageField.parseValue();
    if (parsed === null) {
      setMileageError(copy.toast.endMileageRequiredDescription);
      hasError = true;
    } else if (
      tripStartMileage != null &&
      Number.isFinite(tripStartMileage) &&
      parsed < tripStartMileage
    ) {
      setMileageError(
        copy.toast.endMileageBelowStart(tripStartMileage.toLocaleString("es-MX")),
      );
      hasError = true;
    } else {
      setMileageError(null);
    }

    if (!occurredAt.trim()) {
      setTimeError(copy.validation.quickCloseOccurredAtRequired);
      hasError = true;
    } else {
      const closeTimeError = validateCloseTime(
        localInputToUtcIso(occurredAt),
        closeReferences,
        "arrival",
      );
      setTimeError(closeTimeError);
      if (closeTimeError) hasError = true;
    }

    if (hasError || parsed === null) return;
    setRejection(null);

    const occurredAtIso = localInputToUtcIso(occurredAt);
    const trimmedNotes = closureNotes.trim();
    registerMutation.mutate({
      tripId,
      event: {
        eventType: "trip_arrived",
        occurredAt: occurredAtIso,
        mileage: parsed,
        notes: trimmedNotes || undefined,
        idempotencyKey,
        payload: {
          quick_close: true,
          ...(trimmedNotes ? { closure_notes: trimmedNotes } : {}),
        },
        ...trackingGpsToEventFields(gps),
      },
    });
  };

  const pending = registerMutation.isPending;

  return (
    <>
      <div className={TRACKING_SHEET_BODY_CLASS}>
        {cargoGateAlert ? (
          <DetailAlertCard
            severity="critical"
            title={cargoGateCopy.alertSheet}
          />
        ) : null}
        <DetailAlertCard
          severity="warning"
          title={copy.sheet.quickCloseWarningTitle}
          items={[
            { text: copy.sheet.quickCloseWarningStops },
            { text: copy.sheet.quickCloseWarningCargos },
            ...(requiresFiscalAttention
              ? [{ text: copy.sheet.quickCloseFiscalAttention }]
              : []),
            ...(hasOpenIncident
              ? [{ text: copy.sheet.closeOpenIncidentWarning }]
              : []),
          ]}
        />

        {pendingTimesCount > 0 ? (
          <StopTimeNotice className="text-sm">
            {stopTimesCopy.pendingAtClose(pendingTimesCount)}
          </StopTimeNotice>
        ) : null}

        <TrackingOccurredAtField
          id="quick-close-occurred-at"
          label={copy.sheet.quickCloseOccurredAtLabel}
          value={occurredAt}
          onChange={(next) => {
            setOccurredAt(next);
            if (timeError) setTimeError(null);
          }}
          disabled={pending}
          error={Boolean(timeError)}
          errorMessage={timeError}
        />
        <StopTimeRejectionAction
          tripId={tripId}
          stops={stops}
          rejection={rejection}
          fieldId="quick-close-occurred-at"
          onCorrected={() => {
            setRejection(null);
            setTimeError(null);
          }}
        />

        <div className="space-y-2">
          <Label htmlFor="quick-close-mileage">{copy.label.endMileage}</Label>
          <Input
            id="quick-close-mileage"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder={copy.sheet.startMileagePlaceholder}
            value={mileageField.value}
            onChange={(e) => {
              mileageField.onValueChange(e.target.value);
              if (mileageError) setMileageError(null);
            }}
            disabled={pending}
            error={Boolean(mileageError)}
            {...getFieldErrorAriaProps(
              "quick-close-mileage",
              mileageError ?? undefined,
            )}
          />
          <FieldInlineError
            fieldId="quick-close-mileage"
            message={mileageError ?? undefined}
          />
          {suggestedMileageHint ? (
            <p className="text-xs text-muted-foreground">{suggestedMileageHint}</p>
          ) : null}
          {showZeroKmAlert ? (
            <AlertWithIcon
              variant="warning"
              title={
                isDriverPortal
                  ? copy.sheet.closeZeroKmTitleDriver
                  : copy.sheet.closeZeroKmTitle
              }
            >
              <p>
                {isDriverPortal
                  ? copy.sheet.closeZeroKmBodyDriver
                  : copy.sheet.closeZeroKmBody}
              </p>
            </AlertWithIcon>
          ) : null}
        </div>

        <TrackingGpsCaptureSection
          stop={destinationStop}
          value={gps}
          onChange={setGps}
          disabled={pending}
          variant="quiet"
        />

        <div className="space-y-2">
          <Label htmlFor="quick-close-notes">{copy.sheet.quickCloseNotesLabel}</Label>
          <Textarea
            id="quick-close-notes"
            placeholder={copy.sheet.quickCloseNotesPlaceholder}
            value={closureNotes}
            onChange={(e) => setClosureNotes(e.target.value)}
            disabled={pending}
            rows={2}
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">
            {copy.sheet.quickCloseNotesHint}
          </p>
        </div>
      </div>

      <SheetFooter className={TRACKING_SHEET_FOOTER_CLASS}>
        <Button
          variant="outline"
          className={TRACKING_SHEET_PRIMARY_BUTTON_CLASS}
          onClick={() => onOpenChange(false)}
          disabled={pending}
        >
          {copy.action.cancel}
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={pending}
          className={TRACKING_SHEET_PRIMARY_BUTTON_CLASS}
        >
          {pending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Flag className="mr-2 h-4 w-4" />
          )}
          {copy.action.quickClose}
        </Button>
      </SheetFooter>
    </>
  );
}

export function QuickCloseTripSheet({
  tripId,
  tripCode,
  tripStartMileage,
  plannedDistanceKm,
  stops,
  actualDeparture,
  events,
  destinationStop,
  cfdiEmissionIntent,
  cargos,
  requiresFiscalAttention = false,
  hasOpenIncident = false,
  isDriverPortal = false,
  open,
  onOpenChange,
  onSuccess,
}: QuickCloseTripSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={TRACKING_SHEET_CONTENT_CLASS}
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className={TRACKING_SHEET_HEADER_CLASS}>
          <SheetTitle className="flex items-start gap-2 pr-6">
            <Flag className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <span>{copy.action.quickClose}</span>
          </SheetTitle>
          <SheetDescription>{copy.sheet.quickCloseDescription}</SheetDescription>
        </SheetHeader>

        {open ? (
          <QuickCloseTripSheetBody
            key={tripId}
            tripId={tripId}
            tripCode={tripCode}
            tripStartMileage={tripStartMileage}
            plannedDistanceKm={plannedDistanceKm}
            stops={stops}
            actualDeparture={actualDeparture}
            events={events}
            destinationStop={destinationStop}
            cfdiEmissionIntent={cfdiEmissionIntent}
            cargos={cargos}
            requiresFiscalAttention={requiresFiscalAttention}
            hasOpenIncident={hasOpenIncident}
            isDriverPortal={isDriverPortal}
            onOpenChange={onOpenChange}
            onSuccess={onSuccess}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
