import {
  StopType,
  mapSnapshotToCreateStops,
  type ClientCorridor,
  type CreateStopInput,
  type StopTypeValue,
  type TripStop,
} from "@features/trips/domain";
import type { AddressSearchListItem } from "@shared/ui/address-picker/types";
import { hasTripStopHardAmbiguity } from "@shared/ui/location";
import { utcIsoToLocalInput } from "@shared/utils/dateUtils";
import { estimateRoadDistanceKm } from "@shared/utils/geoUtils";

import { mapStopToReplaceStopInput } from "../trip-detail-patch/mapStopToCreateStopInput";
import {
  addressSearchItemToDialogSlice,
  type StopFormData,
} from "../../pages/create/components/stopDialogAddressMapper";
import {
  mapWizardStopsToCreateInput,
  type WizardStopRow,
} from "../../pages/create/wizardStopPayload";
import {
  getRouteStopCategory,
  groupStopsForRouteDetail,
  type RouteStopCategory,
} from "./tripRouteDetailHelpers";

export {
  ownerTypesForRouteSlot,
  ROUTE_ORIGIN_OWNER_TYPES,
  ROUTE_STOP_OWNER_TYPES,
} from "./routeAddressPickerOwnerTypes";

export function resequenceStops(stops: CreateStopInput[]): CreateStopInput[] {
  return stops.map((stop, index) => ({ ...stop, sequenceOrder: index + 1 }));
}

function createStopCategory(stop: CreateStopInput): RouteStopCategory {
  const types = Array.isArray(stop.stopType) ? stop.stopType : [stop.stopType];
  if (types.includes(StopType.ORIGIN)) return "origin";
  if (types.includes(StopType.DESTINATION)) return "destination";
  return "waypoint";
}

function omitSegmentDistance(stop: CreateStopInput): CreateStopInput {
  const next = { ...stop };
  delete next.distanceFromPreviousKm;
  delete next.distanceSource;
  delete next.distanceProvider;
  delete next.distanceConfidence;
  delete next.distanceComputedAt;
  return next;
}

function withHaversineDistance(
  stop: CreateStopInput,
  km: number,
): CreateStopInput {
  return {
    ...stop,
    distanceFromPreviousKm: km,
    distanceSource: "haversine_fallback",
    distanceProvider: "mapbox",
    distanceConfidence: "low",
    distanceComputedAt: new Date().toISOString(),
  };
}

/**
 * Inserta una escala antes del destino (origen → escalas → destino).
 * Si no hay destino tipado, la coloca antes de la última parada.
 */
export function insertWaypointStop(
  stops: CreateStopInput[],
  waypoint: CreateStopInput,
): CreateStopInput[] {
  const destIndex = stops.findIndex(
    (stop) => createStopCategory(stop) === "destination",
  );
  if (destIndex >= 0) {
    return [...stops.slice(0, destIndex), waypoint, ...stops.slice(destIndex)];
  }
  if (stops.length >= 2) {
    const last = stops.length - 1;
    return [...stops.slice(0, last), waypoint, stops[last]!];
  }
  return [...stops, waypoint];
}

/**
 * Sincroniza `distanceFromPreviousKm` con el vecino anterior en el orden actual.
 * Recalcula tramos no manuales (Haversine×1,30). Conserva `distanceSource: "manual"`.
 */
export function syncCreateStopSegmentDistances(
  stops: CreateStopInput[],
): CreateStopInput[] {
  if (stops.length === 0) return stops;

  return stops.map((stop, index) => {
    if (index === 0) return omitSegmentDistance(stop);

    if (stop.distanceSource === "manual" && stop.distanceFromPreviousKm) {
      return stop;
    }

    const previous = stops[index - 1];
    const estimated = estimateRoadDistanceKm(
      previous?.latitude,
      previous?.longitude,
      stop.latitude,
      stop.longitude,
    );

    if (estimated != null && estimated > 0) {
      return withHaversineDistance(stop, estimated);
    }

    return omitSegmentDistance(stop);
  });
}

/** @deprecated Usar `syncCreateStopSegmentDistances`. */
export function fillMissingCreateStopDistances(
  stops: CreateStopInput[],
): CreateStopInput[] {
  return syncCreateStopSegmentDistances(stops);
}

export function orderStopsForRouteLine(
  stops: CreateStopInput[],
): CreateStopInput[] {
  const origin = stops.filter((stop) => createStopCategory(stop) === "origin");
  const destination = stops.filter(
    (stop) => createStopCategory(stop) === "destination",
  );
  const waypoints = stops.filter(
    (stop) => createStopCategory(stop) === "waypoint",
  );
  return [...origin, ...waypoints, ...destination];
}

export function finalizeReplaceStopsPayload(
  stops: CreateStopInput[],
): CreateStopInput[] {
  return syncCreateStopSegmentDistances(
    resequenceStops(orderStopsForRouteLine(stops)),
  );
}

/**
 * Quita una escala persistida del payload de replace.
 * Origen/destino no se eliminan; lanza si el id no es una escala.
 */
export function removeWaypointFromReplaceStopsPayload(
  existingStops: readonly TripStop[],
  waypointStopId: string,
): CreateStopInput[] {
  const target = existingStops.find((stop) => stop.id === waypointStopId);
  if (!target) {
    throw new Error("WAYPOINT_NOT_FOUND");
  }
  if (getRouteStopCategory(target) !== "waypoint") {
    throw new Error("NOT_A_WAYPOINT");
  }

  const remaining = existingStops
    .filter((stop) => stop.id !== waypointStopId)
    .map((stop) => mapStopToReplaceStopInput(stop, undefined));

  return finalizeReplaceStopsPayload(remaining);
}

export function stopFormDataToCreateInput(
  data: StopFormData,
  sequenceOrder: number,
): CreateStopInput {
  const mapped = mapWizardStopsToCreateInput([
    {
      ...data,
      sequenceOrder,
      stopType: data.stopType ?? [],
    } as WizardStopRow,
  ]);
  if (!mapped?.[0]) {
    throw new Error("No se pudo armar la parada");
  }
  // Replace destruye addresses owned por stop; nunca reenviar addressId de snapshot.
  const nextStop = { ...mapped[0], sequenceOrder };
  delete nextStop.addressId;
  return nextStop;
}

/**
 * ADR-0093 E1 — edit mid-trip via replan: conserva `addressId` del snapshot
 * `trip_stop` para que el API parchee domicilio (street/city/CP/geo) in-place.
 */
export function stopFormDataToReplanEditInput(
  data: StopFormData,
  sequenceOrder: number,
  snapshotAddressId?: string | null,
): CreateStopInput {
  const base = stopFormDataToCreateInput(data, sequenceOrder);
  const snapshotId = snapshotAddressId?.trim() || data.addressId?.trim() || "";
  if (!snapshotId) return base;
  return { ...base, addressId: snapshotId };
}

export function mapTripStopToStopFormData(stop: TripStop): StopFormData {
  return {
    id: stop.id,
    sequenceOrder: stop.sequenceOrder,
    stopType: stop.stopType,
    stopCategory: getRouteStopCategory(stop),
    clientId: stop.clientId ?? "",
    clientAddressId: stop.clientAddressId ?? "",
    sourceAddressId: stop.sourceAddressId ?? "",
    addressId: stop.addressId ?? "",
    locationName: stop.locationName || "",
    satCountryCode: stop.satCountryCode ?? "MEX",
    satStateCode: stop.satEstadoCode || "",
    satMunicipalityCode: stop.satMunicipioCode || "",
    postalCode: stop.postalCode || "",
    satLocalityCode: stop.satLocalidadCode || undefined,
    satNeighborhoodCode: stop.satColoniaCode || undefined,
    neighborhoodName: stop.colonia || undefined,
    cityName: stop.city || undefined,
    street: stop.street || undefined,
    exteriorNumber: stop.exteriorNumber || undefined,
    interiorNumber: stop.interiorNumber || undefined,
    reference: stop.reference || undefined,
    rfcRemitenteDestinatario: stop.rfcRemitenteDestinatario || undefined,
    nombreRemitenteDestinatario: stop.nombreRemitenteDestinatario || undefined,
    deliveryRfcRemitenteDestinatario:
      stop.deliveryRfcRemitenteDestinatario ?? "",
    deliveryNombreRemitenteDestinatario:
      stop.deliveryNombreRemitenteDestinatario ?? "",
    remitentePartnerId: stop.remitentePartnerId ?? "",
    destinatarioPartnerId: stop.destinatarioPartnerId ?? "",
    distanceFromPreviousKm: stop.distanceFromPreviousKm ?? undefined,
    distanceSource: stop.distanceSource ?? undefined,
    distanceProvider: stop.distanceProvider ?? undefined,
    distanceConfidence: stop.distanceConfidence ?? undefined,
    distanceComputedAt: stop.distanceComputedAt
      ? stop.distanceComputedAt.toISOString()
      : undefined,
    contactName: stop.contactName || undefined,
    contactPhone: stop.contactPhone || undefined,
    notes: stop.notes || undefined,
    latitude: stop.latitude || undefined,
    longitude: stop.longitude || undefined,
    estimatedArrival: stop.estimatedArrival
      ? utcIsoToLocalInput(stop.estimatedArrival.toISOString())
      : undefined,
    appointmentFrom: stop.appointmentFrom
      ? utcIsoToLocalInput(stop.appointmentFrom.toISOString())
      : undefined,
    appointmentTo: stop.appointmentTo
      ? utcIsoToLocalInput(stop.appointmentTo.toISOString())
      : undefined,
  };
}

export type StopFormAppointment = Pick<
  StopFormData,
  "appointmentFrom" | "appointmentTo"
>;

/** Compara al minuto lo que se cargó al abrir la hoja con lo que se guarda. */
export function isStopAppointmentEdited(
  loaded: StopFormAppointment,
  submitted: StopFormAppointment,
): boolean {
  const minute = (value?: string | null) => value?.slice(0, 16) ?? "";
  return (
    minute(loaded.appointmentFrom) !== minute(submitted.appointmentFrom) ||
    minute(loaded.appointmentTo) !== minute(submitted.appointmentTo)
  );
}

export function buildReplaceStopsPayload(params: {
  existingStops: readonly TripStop[];
  submitted: StopFormData;
  editingStopId?: string | null;
  endpointDraft?: ComposerEndpointDraft;
  /** Cita con la que se abrió la hoja; sin ella se compara con la de `existingStops`. */
  loadedAppointment?: StopFormAppointment;
  /**
   * Mid-trip replan edit: keep snapshot `addressId` on the edited stop so the
   * API can patch domicilio in-place (replace must keep omitting it).
   */
  preserveEditedSnapshotAddressId?: boolean;
}): CreateStopInput[] {
  const {
    existingStops,
    submitted,
    editingStopId,
    endpointDraft,
    loadedAppointment,
    preserveEditedSnapshotAddressId = false,
  } = params;

  if (editingStopId) {
    const next = existingStops.map((stop) => {
      if (stop.id !== editingStopId) {
        return mapStopToReplaceStopInput(stop, undefined);
      }
      if (preserveEditedSnapshotAddressId) {
        return stopFormDataToReplanEditInput(
          submitted,
          stop.sequenceOrder,
          stop.addressId,
        );
      }
      return stopFormDataToCreateInput(submitted, stop.sequenceOrder);
    });
    const index = existingStops.findIndex((stop) => stop.id === editingStopId);
    const existing = existingStops[index];
    if (next[index] && existing) {
      const { appointmentFrom, appointmentTo, ...rest } = next[index];
      const loaded = loadedAppointment ?? mapTripStopToStopFormData(existing);
      next[index] = {
        ...rest,
        sourceStopId: existing.id,
        // Sin las claves la API conserva la guardada: quitarla se dice con `null`.
        ...(isStopAppointmentEdited(loaded, submitted)
          ? {
              appointmentFrom: appointmentFrom ?? null,
              appointmentTo: appointmentTo ?? null,
            }
          : {}),
      };
    }
    return finalizeReplaceStopsPayload(next);
  }

  const created = stopFormDataToCreateInput(
    submitted,
    existingStops.length + 1,
  );
  const category =
    submitted.stopCategory ?? createStopCategory(created);

  return mergeSubmittedStopWithEndpointDraft({
    existingStops,
    submitted: created,
    submittedCategory: category,
    draft: endpointDraft ?? {},
  });
}

/** Operación de escala en el umbral del composer (D1/D2 — sin solo-tránsito en v1). */
export type ComposerWaypointOperations = {
  pickup: boolean;
  delivery: boolean;
};

export function hasComposerWaypointOperation(
  ops: ComposerWaypointOperations | undefined,
): boolean {
  return Boolean(ops?.pickup || ops?.delivery);
}

export function composerStopTypes(
  category: RouteStopCategory,
  waypointOps?: ComposerWaypointOperations,
): StopTypeValue[] {
  if (category === "origin") return [StopType.ORIGIN, StopType.PICKUP];
  if (category === "destination") return [StopType.DESTINATION, StopType.DELIVERY];
  const types: StopTypeValue[] = [StopType.WAYPOINT];
  if (waypointOps?.pickup) types.push(StopType.PICKUP);
  if (waypointOps?.delivery) types.push(StopType.DELIVERY);
  return types;
}

export function addressSearchItemToCreateStopInput(
  item: ComposerEndpointPick,
  category: RouteStopCategory,
  sequenceOrder: number,
  waypointOps?: ComposerWaypointOperations,
): CreateStopInput {
  const slice = addressSearchItemToDialogSlice(item);
  return stopFormDataToCreateInput(
    {
      ...slice,
      latitude: slice.latitude ?? undefined,
      longitude: slice.longitude ?? undefined,
      interiorNumber: slice.interiorNumber ?? undefined,
      reference: slice.reference ?? undefined,
      satLocalityCode: slice.satLocalityCode ?? undefined,
      localityName: slice.localityName ?? undefined,
      satNeighborhoodCode: slice.satNeighborhoodCode ?? undefined,
      neighborhoodName: slice.neighborhoodName ?? undefined,
      previousStopLatitude: slice.previousStopLatitude ?? undefined,
      previousStopLongitude: slice.previousStopLongitude ?? undefined,
      appointmentFrom: item.appointmentFrom,
      appointmentTo: item.appointmentTo,
      stopCategory: category,
      stopType: composerStopTypes(category, waypointOps),
    },
    sequenceOrder,
  );
}

export function upsertComposerStop(params: {
  existingStops: readonly TripStop[];
  category: RouteStopCategory;
  item: AddressSearchListItem;
  /** Obligatorio en escala: al menos pickup o delivery (D2). */
  waypointOperations?: ComposerWaypointOperations;
}): CreateStopInput[] {
  const { existingStops, category, item, waypointOperations } = params;
  const { origin, destination, ordered } = groupStopsForRouteDetail(existingStops);

  const others = (excludeId?: string) =>
    ordered
      .filter((stop) => stop.id !== excludeId)
      .map((stop) => mapStopToReplaceStopInput(stop, undefined));

  if (category === "origin") {
    const next = addressSearchItemToCreateStopInput(item, "origin", 1);
    return finalizeReplaceStopsPayload([next, ...others(origin?.id)]);
  }

  if (category === "destination") {
    const next = addressSearchItemToCreateStopInput(item, "destination", 1);
    return finalizeReplaceStopsPayload([...others(destination?.id), next]);
  }

  if (!hasComposerWaypointOperation(waypointOperations)) {
    throw new Error("COMPOSER_WAYPOINT_OPERATION_REQUIRED");
  }

  const next = addressSearchItemToCreateStopInput(
    item,
    "waypoint",
    1,
    waypointOperations,
  );
  const mapped = ordered.map((stop) => mapStopToReplaceStopInput(stop, undefined));
  return finalizeReplaceStopsPayload(insertWaypointStop(mapped, next));
}

export function replaceStopsFromCorridor(
  corridor: ClientCorridor,
): CreateStopInput[] {
  return finalizeReplaceStopsPayload(
    mapSnapshotToCreateStops(corridor.stopsSnapshot, {
      originCity: corridor.originCity,
      destinationCity: corridor.destinationCity,
    }),
  );
}

/**
 * Pick de origen/destino en el composer. `satAmbiguities` viene de Location
 * create-new (ADR-0092); no forma parte del contrato API de búsqueda.
 */
export type ComposerEndpointPick = AddressSearchListItem & {
  satAmbiguities?: readonly string[] | null;
  /** Cita capturada antes de tener los dos extremos (hora local de México). */
  appointmentFrom?: string;
  appointmentTo?: string;
};

/** Borrador local del composer antes del primer PUT (≥2 paradas). */
export type ComposerEndpointDraft = {
  origin?: ComposerEndpointPick;
  destination?: ComposerEndpointPick;
};

export function pickerItemLabel(item: AddressSearchListItem): string {
  return (
    item.locationName?.trim() ||
    [item.street, item.exteriorNumber].filter(Boolean).join(" ").trim() ||
    item.postalCode ||
    item.id
  );
}

/**
 * Completar domicilio sin par (gate `canPersistComposerStops`): actualiza el
 * borrador local del composer a partir del formulario, sin PUT.
 */
export function stopFormDataToComposerEndpointPick(
  data: StopFormData,
  seed?: ComposerEndpointPick,
): ComposerEndpointPick {
  const catalogId =
    seed?.id?.trim() ||
    data.sourceAddressId?.trim() ||
    data.clientAddressId?.trim() ||
    data.addressId?.trim() ||
    "";
  return {
    id: catalogId || seed?.id || "draft-endpoint",
    ownerType: seed?.ownerType ?? "client",
    ownerId: seed?.ownerId ?? data.clientId?.trim() ?? "",
    ownerLabel: seed?.ownerLabel ?? null,
    addressType: seed?.addressType ?? "shipping",
    locationName: data.locationName?.trim() || null,
    street: data.street?.trim() ?? "",
    exteriorNumber: data.exteriorNumber?.trim() ?? "",
    postalCode: data.postalCode?.trim() ?? "",
    satStateCode: data.satStateCode?.trim() ?? "",
    satMunicipalityCode: data.satMunicipalityCode?.trim() || null,
    neighborhoodName: data.neighborhoodName?.trim() || null,
    satNeighborhoodCode: data.satNeighborhoodCode?.trim() || null,
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    geocodingAccuracy: seed?.geocodingAccuracy ?? null,
    geolocationPending: false,
    isPrimary: seed?.isPrimary ?? false,
    isActive: seed?.isActive ?? true,
    isCartaPorteReady: seed?.isCartaPorteReady ?? false,
    remitenteRfc: seed?.remitenteRfc,
    remitenteName: seed?.remitenteName,
    destinatarioRfc: seed?.destinatarioRfc,
    destinatarioName: seed?.destinatarioName,
    appointmentFrom: data.appointmentFrom,
    appointmentTo: data.appointmentTo,
  };
}

/**
 * Mínimo para PUT de esqueleto desde el composer (ADR-0078 / ADR-0092 tripStop).
 * Create-new Nombre+CP sin pin/SAT no pasa; catálogo geolocalizado típico sí.
 * Soft ambiguities (neighborhood|locality) do not block; hard ones do.
 */
export function isComposerPickPutReady(item: ComposerEndpointPick): boolean {
  const lat = item.latitude;
  const lng = item.longitude;
  if (
    lat == null ||
    lng == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return false;
  }
  if (!/^\d{5}$/.test(item.postalCode?.trim() ?? "")) {
    return false;
  }
  if (!item.satStateCode?.trim()) {
    return false;
  }
  const street = item.street?.trim() ?? "";
  const label = item.locationName?.trim() ?? "";
  if (street.length < 1 && label.length < 5) {
    return false;
  }
  if (hasTripStopHardAmbiguity(item.satAmbiguities)) {
    return false;
  }
  return true;
}

/** Ambos extremos presentes y listos para PUT (catálogo completo o create-new put-ready). */
export function areComposerEndpointDraftsPutReady(
  draft: ComposerEndpointDraft,
  existingStops: readonly TripStop[],
): boolean {
  const { origin, destination } = groupStopsForRouteDetail(existingStops);
  const originPick = draft.origin;
  const destinationPick = draft.destination;
  const originReady = originPick
    ? isComposerPickPutReady(originPick)
    : origin != null;
  const destinationReady = destinationPick
    ? isComposerPickPutReady(destinationPick)
    : destination != null;
  return originReady && destinationReady;
}

/**
 * Une paradas ya persistidas con picks locales de origen/destino.
 * No incluye escalas del draft (solo endpoints).
 */
export function mergeComposerEndpointDraft(params: {
  existingStops: readonly TripStop[];
  draft: ComposerEndpointDraft;
}): CreateStopInput[] {
  const { existingStops, draft } = params;
  const { origin, destination, waypoints } = groupStopsForRouteDetail(
    existingStops,
  );

  const originInput = draft.origin
    ? addressSearchItemToCreateStopInput(draft.origin, "origin", 1)
    : origin
      ? mapStopToReplaceStopInput(origin, undefined)
      : null;

  const destinationInput = draft.destination
    ? addressSearchItemToCreateStopInput(draft.destination, "destination", 1)
    : destination
      ? mapStopToReplaceStopInput(destination, undefined)
      : null;

  const waypointInputs = waypoints.map((stop) =>
    mapStopToReplaceStopInput(stop, undefined),
  );

  return finalizeReplaceStopsPayload([
    ...(originInput ? [originInput] : []),
    ...waypointInputs,
    ...(destinationInput ? [destinationInput] : []),
  ]);
}

/**
 * Alta desde Completar domicilio: une el formulario con el pick del otro extremo
 * que aún vive en el borrador del composer (sin PUT hasta tener el par).
 */
export function mergeSubmittedStopWithEndpointDraft(params: {
  existingStops: readonly TripStop[];
  submitted: CreateStopInput;
  submittedCategory: RouteStopCategory;
  draft: ComposerEndpointDraft;
}): CreateStopInput[] {
  const merged = mergeComposerEndpointDraft({
    existingStops: params.existingStops,
    draft: params.draft,
  });

  if (params.submittedCategory === "waypoint") {
    return finalizeReplaceStopsPayload(
      insertWaypointStop(merged, params.submitted),
    );
  }
  if (params.submittedCategory === "origin") {
    return finalizeReplaceStopsPayload([
      params.submitted,
      ...merged.filter((stop) => createStopCategory(stop) !== "origin"),
    ]);
  }
  if (params.submittedCategory === "destination") {
    return finalizeReplaceStopsPayload([
      ...merged.filter((stop) => createStopCategory(stop) !== "destination"),
      params.submitted,
    ]);
  }

  return finalizeReplaceStopsPayload([...merged, params.submitted]);
}

/** El API exige ≥2 en scheduled; el primer armado también debe enviar el par. */
export function canPersistComposerStops(stops: CreateStopInput[]): boolean {
  return stops.length >= 2;
}

export function catalogAddressIdFromStop(stop: TripStop): string | null {
  const source = stop.sourceAddressId?.trim();
  if (source) return source;
  const client = stop.clientAddressId?.trim();
  return client || null;
}

/** Origen y destino no pueden compartir la misma dirección de catálogo. */
export function isDuplicateComposerEndpointAddress(params: {
  category: "origin" | "destination";
  catalogAddressId: string;
  existingStops: readonly TripStop[];
  draft: ComposerEndpointDraft;
}): boolean {
  const { category, catalogAddressId, existingStops, draft } = params;
  if (!catalogAddressId.trim()) return false;

  const { origin, destination } = groupStopsForRouteDetail(existingStops);
  const otherCatalogId =
    category === "origin"
      ? (draft.destination?.id ??
        (destination ? catalogAddressIdFromStop(destination) : null))
      : (draft.origin?.id ?? (origin ? catalogAddressIdFromStop(origin) : null));

  return Boolean(otherCatalogId && otherCatalogId === catalogAddressId);
}
