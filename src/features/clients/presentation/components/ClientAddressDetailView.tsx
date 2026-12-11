/**
 * ClientAddressDetailView
 * Clean Architecture - Presentation Layer
 *
 * Vista read-only del panel detail: chips R5, Alert R7, Domicilio 2 cols + mapa.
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
import { config } from "@shared/config";
import { useTheme } from "@shared/hooks";
import { resolveMapboxStaticStyleId } from "@shared/geolocation/mapboxStyles";
import type { ResolvedTheme } from "@shared/ui/theme/types";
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

/** Pin Mapbox en tono primary (teal Operate ≈ --palette-brand). */
const STATIC_MAP_PIN_COLOR = "0d7a8c";

function buildStaticMapUrl(
  lat: number,
  lng: number,
  token: string,
  resolvedTheme: ResolvedTheme,
): string {
  // Style id por tema (paridad con resolveMapboxStyle / mapas GL). Sin filtro CSS.
  const styleId = resolveMapboxStaticStyleId(resolvedTheme);
  return `https://api.mapbox.com/styles/v1/${styleId}/static/pin-s+${STATIC_MAP_PIN_COLOR}(${lng},${lat})/${lng},${lat},14,0/220x260@2x?access_token=${encodeURIComponent(token)}`;
}

function resolveCountryLabel(code: string | null | undefined): string | null {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  if (trimmed === "MEX" || trimmed === "MX") return "México";
  return trimmed;
}

function DetailInfoRow({
  label,
  value,
  mono,
  copyable,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  copyable?: boolean;
}) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return (
    <InfoRow
      variant="inline"
      label={label}
      value={trimmed}
      mono={mono}
      copyable={copyable}
    />
  );
}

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
  const missingPin = showUbicacion && !hasCatalogPin(address);
  const hasPin = showUbicacion && hasCatalogPin(address);
  const fixOnMap = onFixOnMap ?? onEdit;
  const locationLabels = useClientAddressLocationLabels({
    satStateCode: address.satStateCode,
    satMunicipalityCode: address.satMunicipalityCode,
  });
  const { resolvedTheme } = useTheme();
  const mapboxToken = config.geolocation.mapboxPublicToken;

  const streetLine = [
    address.street,
    address.exteriorNumber ? String(address.exteriorNumber) : null,
    address.interiorNumber ? `Int. ${address.interiorNumber}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const municipalityStateValue = (() => {
    if (locationLabels.isLoading) return copy.catalogLoading;
    const parts = [
      locationLabels.municipalityLabel,
      locationLabels.stateLabel,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : null;
  })();

  const countryValue = resolveCountryLabel(address.satCountryCode);
  const postalCode = address.postalCode?.trim() || null;

  const showActions = !readOnly && Boolean(onEdit);
  const showMoreMenu =
    showActions && Boolean(onDelete || (!address.isPrimary && onSetPrimary));

  const showTripParty =
    showUbicacion &&
    Boolean(
      address.rfcRemitenteDestinatario?.trim() ||
        address.nombreRemitenteDestinatario?.trim(),
    );

  const contactLine = [
    address.contactName?.trim() || null,
    address.contactPhone?.trim() || null,
  ]
    .filter(Boolean)
    .join(" · ");

  const showContact = Boolean(
    contactLine ||
      address.contactEmail?.trim() ||
      address.businessHours?.trim(),
  );

  const mapCaption = hasPin
    ? copy.mapPinCaption
    : postalCode
      ? copy.mapNoPinCaption(postalCode)
      : copy.mapNoPinNoCpCaption;

  const staticMapUrl =
    hasPin &&
    address.latitude != null &&
    address.longitude != null &&
    mapboxToken
      ? buildStaticMapUrl(
          address.latitude,
          address.longitude,
          mapboxToken,
          resolvedTheme,
        )
      : null;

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
                hasCoordinates={hasPin}
              />
            ) : address.addressType === "billing" ? (
              postalCode ? null : (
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
        <section
          className={cn(
            showUbicacion
              ? "grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-start"
              : undefined,
          )}
        >
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-medium">{copy.locationTitle}</h4>
            <div>
              <DetailInfoRow label={copy.street} value={streetLine} />
              <DetailInfoRow
                label={copy.neighborhood}
                value={address.neighborhoodName}
              />
              <DetailInfoRow
                label={copy.municipalityState}
                value={municipalityStateValue}
              />
              <DetailInfoRow
                label={copy.postalCode}
                value={postalCode}
                mono
              />
              <DetailInfoRow label={copy.country} value={countryValue} />
              <DetailInfoRow label={copy.reference} value={address.reference} />
            </div>
          </div>

          {showUbicacion ? (
            <div
              className="relative h-[260px] w-full overflow-hidden rounded-lg border bg-muted/40 lg:h-[260px] lg:w-[220px]"
              aria-label={copy.mapAriaLabel}
            >
              {staticMapUrl ? (
                <img
                  src={staticMapUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div
                  className="absolute inset-0 bg-muted"
                  aria-hidden
                >
                  <div className="absolute inset-6 rounded-full border border-dashed border-muted-foreground/40" />
                </div>
              )}
              <span className="absolute bottom-2.5 left-2.5 rounded-md border bg-card px-2 py-1 text-xs text-muted-foreground">
                {mapCaption}
              </span>
            </div>
          ) : null}
        </section>

        {showTripParty ? (
          <section>
            <h4 className="mb-2 text-sm font-medium">{copy.tripPartyTitle}</h4>
            <div>
              <DetailInfoRow
                label={copy.tripPartyName}
                value={address.nombreRemitenteDestinatario}
              />
              <DetailInfoRow
                label={copy.tripPartyRfc}
                value={address.rfcRemitenteDestinatario}
                mono
                copyable
              />
            </div>
          </section>
        ) : null}

        {showContact ? (
          <section>
            <h4 className="mb-2 text-sm font-medium">{copy.contactTitle}</h4>
            <div>
              <DetailInfoRow label={copy.contactCombined} value={contactLine} />
              <DetailInfoRow
                label={copy.contactEmail}
                value={address.contactEmail}
                copyable
              />
              <DetailInfoRow
                label={copy.businessHours}
                value={address.businessHours}
              />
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
