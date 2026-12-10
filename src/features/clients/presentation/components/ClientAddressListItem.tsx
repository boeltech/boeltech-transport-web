/**
 * ClientAddressListItem
 * Clean Architecture - Presentation Layer
 *
 * Fila compacta del master: nombre, «Tipo · CP · colonia» y solo avisos
 * (sin «Lista para Carta Porte»).
 */

import { Badge } from "@shared/ui/badge";
import { cn } from "@shared/lib/utils/cn";
import type { ClientAddressListItem as ClientAddressListItemEntity } from "../../domain";
import { getAddressTypeConfig } from "../config/clientConfig";
import {
  hasCatalogPin,
  isClientDirectoryOnlyAddressType,
  requiresCatalogPin,
  type AddressCatalogScope,
} from "../config/clientAddressPurpose";
import { addressCatalogCopy } from "../copy/addressCatalogCopy";
import { useClientAddressLocationLabels } from "../hooks/useClientAddressLocationLabels";
import { AddressReadinessChip } from "./address-catalog";

// ============================================================================
// TYPES
// ============================================================================

export interface ClientAddressListRowProps {
  address: ClientAddressListItemEntity;
  /** Si esta dirección es la seleccionada en el master-detail. */
  selected?: boolean;
  /**
   * En `tenant` (Bodegas) warehouse/other exigen pin y salen en paradas.
   */
  catalogScope?: AddressCatalogScope;
  /** Click en cualquier parte del item. */
  onClick: () => void;
  className?: string;
}

function resolveListCartaPorteReady(
  address: ClientAddressListItemEntity,
): boolean {
  if (typeof address.isCartaPorteReady === "boolean") {
    return address.isCartaPorteReady;
  }
  return Boolean(address.postalCode?.trim() && address.satStateCode?.trim());
}

// ============================================================================
// COMPONENT
// ============================================================================

export function ClientAddressListRow({
  address,
  selected = false,
  catalogScope = "client",
  onClick,
  className,
}: ClientAddressListRowProps) {
  const typeConfig = getAddressTypeConfig(address.addressType);
  const isTenantScope = catalogScope === "tenant";
  const isDirectoryOnly =
    !isTenantScope && isClientDirectoryOnlyAddressType(address.addressType);
  const pinApplies =
    isTenantScope || requiresCatalogPin(address.addressType, catalogScope);
  const showCartaPorteMissing =
    pinApplies && !resolveListCartaPorteReady(address);
  const showNoPin = pinApplies && !hasCatalogPin(address);
  // Artboard Bodegas: «Bodega» / «Otra»; clientes mantienen label largo.
  const typeLineLabel = isTenantScope
    ? address.addressType === "warehouse"
      ? "Bodega"
      : address.addressType === "other"
        ? "Otra"
        : typeConfig.labelShort
    : typeConfig.label;

  const locationLabels = useClientAddressLocationLabels({
    satStateCode: address.satStateCode,
    satMunicipalityCode: address.satMunicipalityCode,
  });

  // Línea 2: Tipo · CP · Ciudad, Edo. (mismo resolver SAT); sin municipio → colonia.
  const placeLine = locationLabels.municipalityLabel
    ? [
        locationLabels.municipalityLabel,
        locationLabels.stateAbbreviation,
      ]
        .filter(Boolean)
        .join(", ")
    : address.neighborhoodName || null;

  const cityLine = [
    address.postalCode ? `CP ${address.postalCode}` : null,
    placeLine,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "group w-full rounded-lg border p-3 text-left transition-colors",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary-200 bg-card shadow-sm"
          : "border-transparent bg-transparent hover:bg-card/80",
        !address.isActive && "opacity-60",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">
          {address.locationName || typeConfig.label}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {typeLineLabel}
          {cityLine ? ` · ${cityLine}` : null}
        </p>
        {showCartaPorteMissing || showNoPin || isDirectoryOnly ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {showCartaPorteMissing ? (
              <AddressReadinessChip kind="carta_porte_not_ready" />
            ) : null}
            {showNoPin ? <AddressReadinessChip kind="no_pin" /> : null}
            {isDirectoryOnly ? (
              <Badge variant="secondary" tone="soft" className="font-normal">
                {addressCatalogCopy.master.noSaleInTrips}
              </Badge>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}

export default ClientAddressListRow;
