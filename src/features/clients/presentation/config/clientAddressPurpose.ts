import type { AddressType } from "../../domain";

/** Domicilio fiscal del receptor CFDI. No es Ubicación de parada. */
export const CLIENT_FISCAL_ADDRESS_TYPES = ["billing"] as const;

/** Lugares reutilizables en el picker de paradas (PD1 / PD10). */
export const CLIENT_TRIP_ADDRESS_TYPES = [
  "shipping",
  "pickup",
  "warehouse",
] as const;

/** Capturables en el tab; fuera del picker de viajes. */
export const CLIENT_DIRECTORY_ONLY_ADDRESS_TYPES = ["office", "other"] as const;

export type ClientFiscalAddressType =
  (typeof CLIENT_FISCAL_ADDRESS_TYPES)[number];
export type ClientTripAddressType = (typeof CLIENT_TRIP_ADDRESS_TYPES)[number];
export type ClientDirectoryOnlyAddressType =
  (typeof CLIENT_DIRECTORY_ONLY_ADDRESS_TYPES)[number];

export function isClientFiscalAddressType(
  type: string | null | undefined,
): type is ClientFiscalAddressType {
  return type === "billing";
}

export function isClientTripAddressType(
  type: string | null | undefined,
): type is ClientTripAddressType {
  return (CLIENT_TRIP_ADDRESS_TYPES as readonly string[]).includes(
    type ?? "",
  );
}

export function isClientDirectoryOnlyAddressType(
  type: string | null | undefined,
): type is ClientDirectoryOnlyAddressType {
  return (CLIENT_DIRECTORY_ONLY_ADDRESS_TYPES as readonly string[]).includes(
    type ?? "",
  );
}

/**
 * RFC remitente/destinatario y geo de Ubicación CP: solo tipos operativos.
 * Billing = receptor CFDI; office/other = directorio, no parada.
 */
export function showsClientUbicacionFields(
  type: string | null | undefined,
): boolean {
  return isClientTripAddressType(type);
}

/** Alcance del catálogo de ubicaciones (Clientes vs Bodegas / directorio). */
export type AddressCatalogScope = "client" | "tenant";

/**
 * R6 (web): ¿el tipo exige pin al guardar en el catálogo?
 * - client: shipping / pickup / warehouse
 * - tenant: todos los tipos del directorio
 * No cambia `showsClientUbicacionFields` (wizard / billingOnCreate).
 */
export function requiresCatalogPin(
  type: string | null | undefined,
  scope: AddressCatalogScope,
): boolean {
  if (scope === "tenant") return Boolean(type?.trim());
  return isClientTripAddressType(type);
}

/** ¿Mostrar la sección de mapa en layout catalog? */
export function showsCatalogPinSection(
  type: string | null | undefined,
  scope: AddressCatalogScope,
): boolean {
  return requiresCatalogPin(type, scope);
}

/**
 * Rol del bloque «Quién entrega o recibe» según tipo.
 * En cliente: shipping → recibe; pickup/warehouse → entrega o recibe.
 */
export function catalogPartyRole(
  type: string | null | undefined,
): "receives" | "delivers_or_receives" | "none" {
  if (type === "shipping") return "receives";
  if (type === "pickup" || type === "warehouse") return "delivers_or_receives";
  if (type === "other") return "delivers_or_receives";
  return "none";
}

export function groupClientAddressesByPurpose<T extends { addressType: AddressType }>(
  addresses: readonly T[],
): {
  fiscal: T[];
  forTrips: T[];
  other: T[];
} {
  const fiscal: T[] = [];
  const forTrips: T[] = [];
  const other: T[] = [];
  for (const address of addresses) {
    if (isClientFiscalAddressType(address.addressType)) {
      fiscal.push(address);
    } else if (isClientTripAddressType(address.addressType)) {
      forTrips.push(address);
    } else {
      other.push(address);
    }
  }
  return { fiscal, forTrips, other };
}

export function clientAddressAlertFlags(
  addresses: readonly { addressType: AddressType; postalCode?: string | null }[],
): {
  missingBillingCp: boolean;
  noTripPlaces: boolean;
} {
  const hasBillingCp = addresses.some(
    (address) =>
      isClientFiscalAddressType(address.addressType) &&
      Boolean(address.postalCode?.trim()),
  );
  const hasTripPlace = addresses.some((address) =>
    isClientTripAddressType(address.addressType),
  );
  return {
    missingBillingCp: !hasBillingCp,
    noTripPlaces: !hasTripPlace,
  };
}

type CatalogPinFields = {
  latitude?: number | null;
  longitude?: number | null;
  geolocationPending?: boolean | null;
};

/** ¿Tiene pin usable en catálogo? (lat/lng presentes y no pendiente). */
export function hasCatalogPin(address: CatalogPinFields): boolean {
  if (address.geolocationPending === true) return false;
  return (
    address.latitude != null &&
    address.longitude != null &&
    Number.isFinite(address.latitude) &&
    Number.isFinite(address.longitude)
  );
}

/**
 * R7: cuántos lugares de viaje del cliente no tienen punto en el mapa.
 * Alimenta el aviso del master y el `signal` del tab.
 */
export function countTripPlacesMissingPin(
  addresses: readonly (CatalogPinFields & { addressType: AddressType })[],
): number {
  return addresses.filter(
    (address) =>
      isClientTripAddressType(address.addressType) && !hasCatalogPin(address),
  ).length;
}
