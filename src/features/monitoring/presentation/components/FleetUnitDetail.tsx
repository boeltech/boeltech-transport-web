import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Copy, TriangleAlert, X } from "lucide-react";
import { useToast } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { HintIcon } from "@shared/ui/hint-icon";
import { TooltipProvider } from "@shared/ui/tooltip";
import { copyToClipboard } from "@shared/utils/copyToClipboard";
import { useReverseGeocode } from "../../application";
import { fleetHistoryPath, geofencePath } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import {
  buildFleetUnitDetail,
  cleanFleetAddress,
  type FleetUnitDetail as Detail,
} from "../utils/fleetUnitDetail";
import type { FleetUnit } from "../utils/fleetUnits";

const copy = monitoringCopy.fleet;
const MISSING_CLASS = "text-xs leading-[18px] text-muted-foreground";
const FIGURE_CLASS =
  "text-[13px] font-medium leading-[18px] tabular-nums text-foreground";

export function FleetUnitActions({
  vehicleId,
  className,
}: {
  readonly vehicleId: string;
  readonly className?: string;
}) {
  const buttonClass = "h-7 max-md:h-11 max-md:flex-1 max-md:text-sm";
  return (
    <div className={cn("flex shrink-0 gap-2 px-4 pb-3", className)}>
      <Button asChild size="sm" variant="outline" className={buttonClass}>
        <Link
          to={fleetHistoryPath(vehicleId)}
          data-testid="fleet-panel-history-link"
        >
          {copy.viewHistory}
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline" className={buttonClass}>
        <Link to={`/vehicles/${encodeURIComponent(vehicleId)}`}>
          {copy.viewVehicle}
        </Link>
      </Button>
    </div>
  );
}

function Datum({
  label,
  hint,
  children,
  testId,
}: {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
  readonly testId: string;
}) {
  return (
    <div className="min-w-0" data-testid={testId}>
      <dt className="flex items-center gap-0.5 text-xs leading-4 text-muted-foreground">
        {label}
        {hint}
      </dt>
      {children}
    </div>
  );
}

function AddressDatum({
  location,
  isOld,
}: {
  readonly location: NonNullable<Detail["location"]>;
  readonly isOld: boolean;
}) {
  // La consulta va por coordenada: al cambiar de posición no se ve la dirección anterior.
  const lookup = useReverseGeocode(location.latitude, location.longitude, {
    enabled: location.address == null,
  });
  const address = location.address ?? cleanFleetAddress(lookup.data?.address);
  // Sin red la consulta queda en espera: tampoco se puede decir que no se encontró.
  const missing = lookup.isPending
    ? copy.detail.addressSearching
    : copy.detail.addressNotFound;

  const { place } = location;
  const label = isOld ? copy.detail.lastAddress : copy.detail.address;

  return (
    <Datum
      label={
        place ? (
          // El lugar comparte el renglón del rótulo: la ficha no crece.
          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <Link
              to={geofencePath(place.geofenceId)}
              className="flex min-w-0 rounded-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring max-md:-my-3.5 max-md:h-11 max-md:min-w-11 max-md:items-center"
              data-testid="fleet-unit-detail-place"
            >
              <span className="truncate underline underline-offset-2">
                {place.label}
              </span>
            </Link>
            <span className={isOld ? "sr-only" : "shrink-0"}>{label}</span>
          </span>
        ) : (
          label
        )
      }
      testId="fleet-unit-detail-address"
    >
      {/* Dos renglones reservados: al llegar la dirección la ficha no se mueve. */}
      <dd
        className={cn(
          "min-h-9 wrap-break-word",
          address ? "text-[13px] leading-[18px]" : MISSING_CLASS,
        )}
      >
        {address ?? missing}
      </dd>
    </Datum>
  );
}

export interface FleetUnitDetailProps {
  readonly unit: FleetUnit;
  readonly trackingDown: boolean;
  readonly rechecking: boolean;
  readonly nowMs: number;
  /** Celular: el número ya está en la fila de arriba y la X va junto a la hora. */
  readonly compact: boolean;
  readonly onClose: () => void;
}

/** Ficha de la unidad elegida: dónde está y de cuándo es el dato. */
export function FleetUnitDetail({
  unit,
  trackingDown,
  rechecking,
  nowMs,
  compact,
  onClose,
}: FleetUnitDetailProps) {
  const { toast } = useToast();
  const detail = buildFleetUnitDetail({
    unit,
    trackingDown,
    rechecking,
    nowMs,
  });
  const { isOld, location, readings } = detail;

  const handleCopy = async () => {
    if (!location) return;
    const copied = await copyToClipboard(location.coordinates);
    toast(
      copied
        ? { title: detail.copiedMessage, variant: "success" }
        : { title: copy.detail.copyFailed, variant: "error" },
    );
  };

  const time = isOld ? (
    <p
      className="flex gap-1.5 text-xs leading-4 text-warning-soft-foreground"
      data-testid="fleet-unit-detail-time"
    >
      <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold">{detail.time}.</strong>{" "}
        {detail.warning}
        {detail.alerts ? (
          <>
            {" "}
            <strong className="font-semibold">{detail.alerts}</strong>
          </>
        ) : null}
      </span>
    </p>
  ) : (
    <p
      className="text-xs leading-4 tabular-nums text-muted-foreground"
      data-testid="fleet-unit-detail-time"
    >
      {detail.time}
    </p>
  );

  const close = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={copy.detail.close}
      onClick={onClose}
      className={cn(
        "shrink-0 text-muted-foreground",
        compact ? "-mr-3 size-11" : "-mr-1.5 size-7",
      )}
      data-testid="fleet-unit-detail-close"
    >
      <X aria-hidden />
    </Button>
  );

  return (
    <section
      aria-label={copy.detail.title(unit.name)}
      tabIndex={-1}
      className={cn(
        "flex flex-col bg-card text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        compact
          ? "border-b border-border"
          : "min-h-0 border-t border-border pt-2",
      )}
      data-fleet-detail={unit.id}
      data-testid="fleet-unit-detail"
    >
      {compact ? (
        <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 px-4">
          {time}
          {close}
        </div>
      ) : (
        <div className="flex h-7 shrink-0 items-center justify-between gap-2 px-4">
          <h3 className="truncate text-sm font-semibold">{unit.name}</h3>
          {close}
        </div>
      )}

      <div
        className={cn("px-4 pb-1.5", !compact && "min-h-0 overflow-y-auto")}
        data-testid="fleet-unit-detail-body"
      >
        {compact ? null : time}
        {detail.alerts && !isOld ? (
          <p className="flex gap-1.5 text-xs font-semibold leading-4 text-warning-soft-foreground">
            <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            {detail.alerts}
          </p>
        ) : null}

        {location ? (
          <dl className="mt-1.5 flex flex-col gap-1.5">
            <AddressDatum location={location} isOld={isOld} />
            <div className="flex items-center justify-between gap-2">
              <Datum
                label={
                  isOld ? copy.detail.lastCoordinates : copy.detail.coordinates
                }
                testId="fleet-unit-detail-coordinates"
              >
                <dd className={cn(FIGURE_CLASS, "font-mono")}>
                  {location.coordinates}
                </dd>
              </Datum>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleCopy()}
                className="-mr-2 h-7 gap-1.5 px-2 max-md:h-11 max-md:px-3 max-md:text-sm"
                data-testid="fleet-unit-detail-copy"
              >
                <Copy aria-hidden />
                {copy.detail.copy}
              </Button>
            </div>
            {readings === "noSignal" ? (
              <Datum
                label={copy.detail.batteryAndOdometer}
                testId="fleet-unit-detail-readings"
              >
                <dd className={MISSING_CLASS}>{copy.detail.noSignalData}</dd>
              </Datum>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Datum
                  label={copy.detail.battery}
                  testId="fleet-unit-detail-battery"
                >
                  <dd
                    className={readings.battery ? FIGURE_CLASS : MISSING_CLASS}
                  >
                    {readings.battery ?? copy.detail.unavailable}
                  </dd>
                </Datum>
                <Datum
                  label={copy.detail.odometer}
                  testId="fleet-unit-detail-odometer"
                  hint={
                    readings.odometer ? null : (
                      <TooltipProvider delayDuration={200}>
                        <HintIcon
                          label={copy.detail.odometerHintLabel}
                          className="-my-1 max-md:-my-3.5 max-md:size-11"
                        >
                          {copy.detail.odometerHint}
                        </HintIcon>
                      </TooltipProvider>
                    )
                  }
                >
                  <dd
                    className={readings.odometer ? FIGURE_CLASS : MISSING_CLASS}
                  >
                    {readings.odometer ?? copy.detail.unavailable}
                  </dd>
                  {readings.odometer ? (
                    <dd className="text-xs leading-4 text-muted-foreground">
                      {copy.detail.odometerNote}
                    </dd>
                  ) : null}
                </Datum>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {copy.detail.noLocation}
          </p>
        )}
      </div>

      <FleetUnitActions vehicleId={unit.id} />
    </section>
  );
}
