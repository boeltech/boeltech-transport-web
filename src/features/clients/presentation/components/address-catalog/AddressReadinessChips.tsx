import { Badge } from "@shared/ui/badge";
import {
  getGeocodingAccuracyBadgeVariant,
  getGeocodingAccuracyLabel,
  type GeocodingAccuracy,
} from "@shared/location/geocodingAccuracy";
import { cn } from "@shared/lib/utils/cn";

import { addressCatalogCopy } from "../../copy/addressCatalogCopy";

const copy = addressCatalogCopy.chips;

export type AddressReadinessChipKind =
  | "carta_porte_ready"
  | "carta_porte_not_ready"
  | "on_map"
  | "adjusted_by_hand"
  | "approximate"
  | "no_pin"
  | "from_postal_code";

const CHIP_META: Record<
  AddressReadinessChipKind,
  { label: string; variant: "success" | "warning" | "info" | "neutral" }
> = {
  carta_porte_ready: { label: copy.cartaPorteReady, variant: "success" },
  carta_porte_not_ready: {
    label: copy.cartaPorteNotReady,
    variant: "warning",
  },
  on_map: { label: copy.onMap, variant: "success" },
  adjusted_by_hand: { label: copy.adjustedByHand, variant: "warning" },
  approximate: { label: copy.approximate, variant: "info" },
  no_pin: { label: copy.noPin, variant: "neutral" },
  from_postal_code: { label: copy.fromPostalCode, variant: "neutral" },
};

export interface AddressReadinessChipProps {
  readonly kind: AddressReadinessChipKind;
  readonly className?: string;
}

export function AddressReadinessChip({
  kind,
  className,
}: AddressReadinessChipProps) {
  const meta = CHIP_META[kind];
  return (
    <Badge variant={meta.variant} tone="soft" className={cn("font-normal", className)}>
      {meta.label}
    </Badge>
  );
}

export interface AddressReadinessChipsProps {
  readonly isCartaPorteReady?: boolean | null;
  readonly showCartaPorte?: boolean;
  readonly geocodingAccuracy?: GeocodingAccuracy | null;
  /** When true and there are no coordinates, show «Sin punto en el mapa». */
  readonly showNoPinWhenEmpty?: boolean;
  readonly hasCoordinates?: boolean;
  readonly showFromPostalCode?: boolean;
  readonly className?: string;
}

/**
 * Vocabulario único de chips R5/R7 (paridad Viajes).
 */
export function AddressReadinessChips({
  isCartaPorteReady,
  showCartaPorte = false,
  geocodingAccuracy,
  showNoPinWhenEmpty = false,
  hasCoordinates = false,
  showFromPostalCode = false,
  className,
}: AddressReadinessChipsProps) {
  const accuracyLabel = getGeocodingAccuracyLabel(geocodingAccuracy);
  const accuracyVariant = getGeocodingAccuracyBadgeVariant(geocodingAccuracy);

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {showCartaPorte && isCartaPorteReady != null ? (
        <AddressReadinessChip
          kind={
            isCartaPorteReady ? "carta_porte_ready" : "carta_porte_not_ready"
          }
        />
      ) : null}
      {accuracyLabel ? (
        <Badge variant={accuracyVariant} tone="soft" className="font-normal">
          {accuracyLabel}
        </Badge>
      ) : hasCoordinates ? (
        <AddressReadinessChip kind="on_map" />
      ) : showNoPinWhenEmpty ? (
        <AddressReadinessChip kind="no_pin" />
      ) : null}
      {showFromPostalCode ? (
        <AddressReadinessChip kind="from_postal_code" />
      ) : null}
    </div>
  );
}
