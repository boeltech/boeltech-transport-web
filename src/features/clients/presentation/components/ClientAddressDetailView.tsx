/**
 * ClientAddressDetailView
 * Clean Architecture - Presentation Layer
 *
 * Vista read-only del panel detail: chips R5, Alert R7 y menú «Más».
 */

import { MoreHorizontal, Pencil, Star, MapPin } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { InfoRow } from "@shared/ui/data-display";
import { cn } from "@shared/lib/utils/cn";
import type { ClientAddress } from "../../domain";
import { isCartaPorteReady } from "../../domain";
import { getAddressTypeConfig } from "../config/clientConfig";
import {
  hasCatalogPin,
  requiresCatalogPin,
  showsClientUbicacionFields,
  type AddressCatalogScope,
} from "../config/clientAddressPurpose";
import { clientDetailCopy } from "../copy/clientDetailCopy";
import {
  addressCatalogCopy,
  catalogTypeTitle,
} from "../copy/addressCatalogCopy";
import { useClientAddressLocationLabels } from "../hooks/useClientAddressLocationLabels";
import { AddressReadinessChips } from "./address-catalog";
import type { ClientAddressTypeValue } from "../validation/clientAddressSchema";

// ============================================================================
// TYPES
// ============================================================================

export interface ClientAddressDetailViewProps {
  address: ClientAddress;
  /** Solo lectura: oculta Editar / Más. */
  readOnly?: boolean;
  /**
   * Alcance del catálogo. En `tenant` (Bodegas) todos los tipos exigen pin
   * y salen en paradas — no se muestra «No sale en viajes».
   */
  catalogScope?: AddressCatalogScope;
  /** Handler de "Editar" — el padre cambia a modo edit. */
  onEdit?: () => void;
  /**
   * «Fijar en el mapa» (R7). Si no se pasa, reutiliza `onEdit`.
   * El padre puede abrir Editar con scroll al bloque del mapa.
   */
  onFixOnMap?: () => void;
  /** Handler de "Eliminar" — el padre abre el AlertDialog de confirmación. */
  onDelete?: () => void;
  /** Handler para marcar dirección como principal. */
  onSetPrimary?: () => void;
  /** Indicador de mutación en curso (deshabilita botones). */
  isPending?: boolean;
  className?: string;
}

const copy = clientDetailCopy.address;
const catalogCopy = addressCatalogCopy.master;

// ============================================================================
// COMPONENT
// ============================================================================

export function ClientAddressDetailView({
  address,
  readOnly = false,
  catalogScope = "client",
  onEdit,
  onFixOnMap,
  onDelete,
  onSetPrimary,
  isPending = false,
  className,
}: ClientAddressDetailViewProps) {
  const typeConfig = getAddressTypeConfig(address.addressType);
  const typeBadgeLabel =
    catalogScope === "tenant"
      ? catalogTypeTitle(
          address.addressType as ClientAddressTypeValue,
          "tenant",
        )
      : typeConfig.label;
  const showUbicacion =
    catalogScope === "tenant"
      ? requiresCatalogPin(address.addressType, "tenant")
      : showsClientUbicacionFields(address.addressType);
  const tripReady = address.isCartaPorteReady ?? isCartaPorteReady(address);
  const hasBillingCp = Boolean(address.postalCode?.trim());
  const missingPin = showUbicacion && !hasCatalogPin(address);
  const fixOnMap = onFixOnMap ?? onEdit;
  const locationLabels = useClientAddressLocationLabels({
    satStateCode: address.satStateCode,
    satMunicipalityCode: address.satMunicipalityCode,
  });

  const streetLine = [
    address.street,
    address.exteriorNumber ? `#${address.exteriorNumber}` : null,
    address.interiorNumber ? `Int. ${address.interiorNumber}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const localityLine = [
    address.neighborhoodName,
    address.postalCode ? `CP ${address.postalCode}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const stateValue = locationLabels.isLoading
    ? copy.catalogLoading
    : (locationLabels.stateLabel ?? "—");
  const municipalityValue = locationLabels.isLoading
    ? copy.catalogLoading
    : (locationLabels.municipalityLabel ?? "—");

  const showActions = !readOnly && Boolean(onEdit);
  const showMoreMenu =
    showActions && Boolean(onDelete || (!address.isPrimary && onSetPrimary));

  return (
    <div className={cn("flex flex-col", className)}>
      <header className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">
            {address.locationName || typeConfig.label}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" tone="soft" className="font-normal">
              {typeBadgeLabel}
            </Badge>
            {address.isPrimary ? (
              <Badge variant="secondary" tone="soft" className="gap-1 font-normal">
                <Star className="h-3 w-3 fill-warning text-warning" />
                {copy.primary}
              </Badge>
            ) : null}
            {!address.isActive ? (
              <Badge variant="secondary" tone="soft" className="font-normal">
                {copy.inactive}
              </Badge>
            ) : null}
            {showUbicacion ? (
              <AddressReadinessChips
                showCartaPorte
                isCartaPorteReady={tripReady}
                showNoPinWhenEmpty
                hasCoordinates={!missingPin}
              />
            ) : address.addressType === "billing" ? (
              hasBillingCp ? (
                <Badge variant="success" tone="soft" className="font-normal">
                  {copy.fiscalReady}
                </Badge>
              ) : (
                <Badge variant="warning" tone="soft" className="font-normal">
                  {copy.fiscalMissingCp}
                </Badge>
              )
            ) : (
              <Badge variant="secondary" tone="soft" className="font-normal">
                {catalogCopy.noSaleInTrips}
              </Badge>
            )}
          </div>
        </div>

        {showActions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={onEdit}
              disabled={isPending}
            >
              <Pencil className="mr-2 h-4 w-4" />
              {copy.edit}
            </Button>
            {showMoreMenu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    aria-label={catalogCopy.more}
                  >
                    <MoreHorizontal className="mr-2 h-4 w-4" />
                    {catalogCopy.more}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {!address.isPrimary && onSetPrimary ? (
                    <DropdownMenuItem
                      onClick={onSetPrimary}
                      disabled={isPending}
                    >
                      <Star className="mr-2 h-4 w-4" />
                      {catalogCopy.setPrimary}
                    </DropdownMenuItem>
                  ) : null}
                  {onDelete ? (
                    <DropdownMenuItem
                      onClick={onDelete}
                      disabled={isPending}
                      className="text-destructive focus:text-destructive"
                    >
                      {copy.delete}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        ) : null}
      </header>

      {missingPin ? (
        <Alert variant="warning" className="mt-4" role="status">
          <MapPin className="h-4 w-4" />
          <AlertTitle>{catalogCopy.missingPinTitle}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{catalogCopy.missingPinBody}</span>
            {showActions && fixOnMap ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={fixOnMap}
                disabled={isPending}
                className="shrink-0"
              >
                {catalogCopy.fixOnMap}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-5 pt-5">
        <section className="rounded-md border bg-card">
          <div className="border-b px-4 py-3">
            <h4 className="text-sm font-medium">{copy.locationTitle}</h4>
          </div>
          <div className="px-4 py-2">
            <InfoRow variant="inline" label={copy.street} value={streetLine || "—"} />
            <InfoRow
              variant="inline"
              label={copy.neighborhoodPostal}
              value={localityLine || "—"}
            />
            <InfoRow variant="inline" label={copy.state} value={stateValue} />
            <InfoRow
              variant="inline"
              label={copy.municipality}
              value={municipalityValue}
            />
            {address.reference ? (
              <InfoRow variant="inline" label={copy.reference} value={address.reference} />
            ) : null}
            {showUbicacion &&
            address.latitude != null &&
            address.longitude != null ? (
              <InfoRow
                variant="inline"
                label={copy.coordinates}
                value={`${address.latitude}, ${address.longitude}`}
                mono
              />
            ) : null}
          </div>
        </section>

        {showUbicacion &&
        (address.rfcRemitenteDestinatario ||
          address.nombreRemitenteDestinatario) ? (
          <section className="rounded-md border bg-card">
            <div className="border-b px-4 py-3">
              <h4 className="text-sm font-medium">{copy.tripPartyTitle}</h4>
            </div>
            <div className="px-4 py-2">
              <InfoRow
                variant="inline"
                label={copy.tripPartyRfc}
                value={address.rfcRemitenteDestinatario ?? "—"}
                mono
                copyable={!!address.rfcRemitenteDestinatario}
              />
              <InfoRow
                variant="inline"
                label={copy.tripPartyName}
                value={address.nombreRemitenteDestinatario ?? "—"}
              />
            </div>
          </section>
        ) : null}

        {address.contactName ||
        address.contactPhone ||
        address.contactEmail ||
        address.businessHours ? (
          <section className="rounded-md border bg-card">
            <div className="border-b px-4 py-3">
              <h4 className="text-sm font-medium">{copy.contactTitle}</h4>
            </div>
            <div className="px-4 py-2">
              {address.contactName ? (
                <InfoRow
                  variant="inline"
                  label={copy.contactName}
                  value={address.contactName}
                />
              ) : null}
              {address.contactPhone ? (
                <InfoRow
                  variant="inline"
                  label={copy.contactPhone}
                  value={address.contactPhone}
                  copyable
                />
              ) : null}
              {address.contactEmail ? (
                <InfoRow
                  variant="inline"
                  label={copy.contactEmail}
                  value={address.contactEmail}
                  copyable
                />
              ) : null}
              {address.businessHours ? (
                <InfoRow
                  variant="inline"
                  label={copy.businessHours}
                  value={address.businessHours}
                />
              ) : null}
            </div>
          </section>
        ) : null}

        {address.specialInstructions || address.notes ? (
          <section className="space-y-3 rounded-md border bg-card px-4 py-3">
            {address.specialInstructions ? (
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  {copy.specialInstructions}
                </p>
                <p className="whitespace-pre-wrap text-sm">
                  {address.specialInstructions}
                </p>
              </div>
            ) : null}
            {address.notes ? (
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  {copy.notes}
                </p>
                <p className="whitespace-pre-wrap text-sm">{address.notes}</p>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

export default ClientAddressDetailView;
