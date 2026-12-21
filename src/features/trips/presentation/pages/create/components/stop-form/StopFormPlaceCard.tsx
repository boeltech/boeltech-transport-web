import { isCartaPorteListBadgeReady } from "@boeltech/cfdi-domain";
import { MapPin } from "lucide-react";

import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { LOCATION_FIELD_COPY } from "@shared/ui/location";
import {
  getGeocodingAccuracyBadgeVariant,
  getGeocodingAccuracyLabel,
  type GeocodingAccuracy,
} from "@shared/location/geocodingAccuracy";

import { tripDetailCopy, wizardCopy } from "../../../../copy";
import type { StopFormData } from "../stopDialogAddressMapper";

const changeLabel = tripDetailCopy.route.action.changeLocation;
const flat = wizardCopy.route.stopForm.flat;

export interface StopFormPlaceCardProps {
  readonly stop: StopFormData;
  readonly fromClient: boolean;
  readonly geocodingAccuracy?: string | null;
  readonly onChangeLocation: () => void;
}

function humanPlaceName(value?: string | null): string {
  const text = value?.trim() ?? "";
  if (!text || /^\d+$/.test(text)) return "";
  return text;
}

function addressLine(stop: StopFormData): string {
  const street = [stop.street, stop.exteriorNumber].filter(Boolean).join(" ").trim();
  const city = humanPlaceName(stop.localityName) || humanPlaceName(stop.cityName);
  return [street, city].filter(Boolean).join(", ");
}

export function StopFormPlaceCard({
  stop,
  fromClient,
  geocodingAccuracy,
  onChangeLocation,
}: StopFormPlaceCardProps) {
  const title = stop.locationName?.trim() || "Sin nombre";
  const line = addressLine(stop);
  const hasPin = stop.latitude != null && stop.longitude != null;
  const cartaPorteReady = isCartaPorteListBadgeReady({
    sat_country_code: stop.satCountryCode,
    sat_state_code: stop.satStateCode,
    sat_municipality_code: stop.satMunicipalityCode,
    postal_code: stop.postalCode,
  });
  const accuracy = geocodingAccuracy as GeocodingAccuracy | null | undefined;
  const accuracyLabel = getGeocodingAccuracyLabel(accuracy);
  const accuracyVariant = getGeocodingAccuracyBadgeVariant(accuracy);

  return (
    <div
      className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-3"
      data-testid="stop-form-place-card"
    >
      <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        {line || stop.postalCode ? (
          <p className="text-xs text-muted-foreground">
            {line}
            {stop.postalCode ? (
              <>
                {line ? " · " : null}
                <span className="font-mono tabular-nums">{stop.postalCode}</span>
              </>
            ) : null}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {fromClient ? (
            <Badge variant="neutral" tone="soft" className="font-normal">
              {flat.fromClient}
            </Badge>
          ) : null}
          {accuracyLabel ? (
            <Badge variant={accuracyVariant} tone="soft" className="font-normal">
              {accuracyLabel}
            </Badge>
          ) : hasPin ? (
            <Badge variant="success" tone="soft" className="font-normal">
              En el mapa
            </Badge>
          ) : (
            <Badge variant="neutral" tone="soft" className="font-normal">
              {LOCATION_FIELD_COPY.noCoordinates}
            </Badge>
          )}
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
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="shrink-0"
        onClick={onChangeLocation}
      >
        {changeLabel}
      </Button>
    </div>
  );
}
