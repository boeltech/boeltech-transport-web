import { Building2 } from "lucide-react";

import { isAllowedRoutePickerItem } from "@features/trips/presentation/components/trip-route/routeAddressPickerOwnerTypes";
import type {
  AddressSearchListItem,
  SearchableOwnerType,
} from "@shared/ui/address-picker/types";
import { Button } from "@shared/ui/button";
import { FormSectionCard } from "@shared/ui/form-section-card";
import {
  LocationCard,
  LocationField,
  locationValueFromInternal,
  locationValueToAddressSearchListItem,
  type LocationValue,
} from "@shared/ui/location";

import { wizardCopy } from "../../../../copy";

const copy = wizardCopy.route.stopForm.addressOrigin;

export interface StopFormSheetAddressOriginSectionProps {
  selectedPrefill: AddressSearchListItem | null;
  onPrefillSelect: (item: AddressSearchListItem) => void;
  /** Mapbox / create drafts without catalog ids (ADR-0092). */
  onLocationDraft: (value: LocationValue) => void;
  onPrefillClear: () => void;
  defaultOwnerTypes?: SearchableOwnerType[];
  clientId?: string | null;
  disabled?: boolean;
  /**
   * Alta de ruta: no abrir LocationSheet ADR-0092; el panel Confirmar es la
   * superficie de confirmación (D58/D68).
   */
  selectionConfirm?: "sheet" | "immediate";
  /** Cuerpo inline del panel detalle: tarjeta `.loc` sin picker anidado. */
  variant?: "sheet" | "inline";
  /** Valor de la tarjeta cuando el seed hidrata el form sin selectedPrefill. */
  confirmedLocation?: LocationValue | null;
  /** Vuelve a Buscar en el panel único. Solo inline. */
  onRequestChangeLocation?: () => void;
}

export function StopFormSheetAddressOriginSection({
  selectedPrefill,
  onPrefillSelect,
  onLocationDraft,
  onPrefillClear,
  defaultOwnerTypes,
  clientId,
  disabled = false,
  selectionConfirm = "sheet",
  variant = "sheet",
  confirmedLocation = null,
  onRequestChangeLocation,
}: StopFormSheetAddressOriginSectionProps) {
  const handleChange = (value: LocationValue | null) => {
    if (!value) {
      onPrefillClear();
      return;
    }
    const item = locationValueToAddressSearchListItem(value);
    if (item) {
      onPrefillSelect(item);
      return;
    }
    onLocationDraft(value);
  };

  if (variant === "inline") {
    const cardValue =
      confirmedLocation ??
      (selectedPrefill ? locationValueFromInternal(selectedPrefill) : null);

    return (
      <div className="flex items-start gap-2" data-testid="stop-form-inline-location">
        {cardValue ? (
          <LocationCard
            className="min-w-0 flex-1"
            value={cardValue}
            variant="compact"
            context="tripStop"
            disabled={disabled}
          />
        ) : (
          <div className="min-w-0 flex-1 rounded-lg border border-border bg-card p-3 text-sm text-muted-foreground">
            {copy.pickerPlaceholder}
          </div>
        )}
        {onRequestChangeLocation ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0"
            disabled={disabled}
            onClick={onRequestChangeLocation}
          >
            {copy.changeLocation}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <FormSectionCard
      title={copy.title}
      icon={<Building2 className="h-4 w-4" />}
      description={copy.description}
      contentClassName="space-y-3"
    >
      <LocationField
        context="tripStop"
        value={selectedPrefill ? locationValueFromInternal(selectedPrefill) : null}
        onChange={handleChange}
        label={copy.pickerLabel}
        placeholder={copy.pickerPlaceholder}
        disabled={disabled}
        clientId={clientId}
        ownerTypes={defaultOwnerTypes}
        filterItem={isAllowedRoutePickerItem}
        selectionConfirm={selectionConfirm}
      />
    </FormSectionCard>
  );
}
