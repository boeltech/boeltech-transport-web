import type {
  CreateStopInput,
  ReplanPendingStopInput,
  TripStop,
} from "@features/trips/domain";

import { mapStopToReplaceStopInput } from "../trip-detail-patch/mapStopToCreateStopInput";
import { syncCreateStopSegmentDistances } from "./buildReplaceStopsPayload";
import { isTripStopImmutableMidTrip } from "./isStopImmutableMidTrip";
import { getRouteStopCategory } from "./tripRouteDetailHelpers";

export type { ReplanPendingStopInput };

/** Al replanear, `id` ya dice de qué parada se trata. */
export function toReplanPendingInput(
  input: CreateStopInput,
  id: string,
): ReplanPendingStopInput {
  const next: ReplanPendingStopInput = { ...input, id };
  delete next.sourceStopId;
  return next;
}

export function mapStopToReplanPendingInput(
  stop: TripStop,
): ReplanPendingStopInput {
  return toReplanPendingInput(mapStopToReplaceStopInput(stop), stop.id);
}

/**
 * Sincroniza `distanceFromPreviousKm` sobre el orden completo (incluye
 * inmutables como vecinos) y emite solo pending con `id`.
 * Misma regla Haversine×1,30 / manual que `syncCreateStopSegmentDistances`.
 */
export function toSyncedReplanPendingStops(
  orderedAfterMutation: readonly TripStop[],
): ReplanPendingStopInput[] {
  const synced = syncCreateStopSegmentDistances(
    orderedAfterMutation.map((stop) => mapStopToReplaceStopInput(stop)),
  );

  return orderedAfterMutation
    .map((stop, index) => toReplanPendingInput(synced[index]!, stop.id))
    .filter((_, index) => !isTripStopImmutableMidTrip(orderedAfterMutation[index]!));
}

/**
 * Construye el body `pending_stops` a partir de la lista CreateStopInput
 * (helpers de composer/replace) + paradas existentes, preservando `id` en modify
 * y omitiendo inmutables mid-trip.
 */
export function toReplanPendingStops(params: {
  next: CreateStopInput[];
  existing: readonly TripStop[];
  /** Si se edita una parada cuyo domicilio cambia, fuerza ese id. */
  editingStopId?: string | null;
}): ReplanPendingStopInput[] {
  const { next, existing, editingStopId = null } = params;
  const assigned = new Set<string>();
  /** Paradas que `next` ya identifica: nadie más puede tomarlas por posición o domicilio. */
  const claimed = new Set(next.flatMap((stop) => stop.sourceStopId ?? []));
  const out: ReplanPendingStopInput[] = [];
  /** Misma ordenación que `finalizeReplaceStopsPayload` / `orderStopsForRouteLine`. */
  const existingInRouteOrder = orderExistingStopsForRouteLine(existing);

  const takeMatch = (candidate: TripStop | undefined): TripStop | undefined => {
    if (!candidate || assigned.has(candidate.id) || claimed.has(candidate.id)) {
      return undefined;
    }
    assigned.add(candidate.id);
    return candidate;
  };

  for (let index = 0; index < next.length; index++) {
    const input = next[index]!;
    const category = categoryFromCreateStop(input);

    let matched = input.sourceStopId
      ? existing.find((stop) => stop.id === input.sourceStopId)
      : undefined;
    if (matched) assigned.add(matched.id);

    if (!matched && editingStopId && !assigned.has(editingStopId)) {
      const editing = existing.find((stop) => stop.id === editingStopId);
      if (editing && getRouteStopCategory(editing) === category) {
        // Posición en orden de ruta (origen→escalas→destino), no índice crudo de `existing`.
        if (
          existingInRouteOrder[index]?.id === editingStopId ||
          existing.filter((stop) => getRouteStopCategory(stop) === category)
            .length === 1
        ) {
          matched = takeMatch(editing);
        }
      }
    }

    if (!matched) {
      const atPosition = existingInRouteOrder[index];
      if (atPosition && getRouteStopCategory(atPosition) === category) {
        matched = takeMatch(atPosition);
      }
    }

    if (!matched && (category === "origin" || category === "destination")) {
      const sameCategory = existing.filter(
        (stop) => getRouteStopCategory(stop) === category,
      );
      if (sameCategory.length === 1) {
        matched = takeMatch(sameCategory[0]);
      }
    } else if (!matched && category === "waypoint") {
      matched = takeMatch(
        existing.find((stop) => {
          if (getRouteStopCategory(stop) !== "waypoint") return false;
          if (assigned.has(stop.id) || claimed.has(stop.id)) return false;
          return waypointMatchesReplanInput(stop, input);
        }),
      );
    }

    if (matched) {
      // Enlace inmutable: se consume la fila operada y no viaja, ni con id ni sin él.
      if (isTripStopImmutableMidTrip(matched)) {
        continue;
      }
      out.push(toReplanPendingInput(input, matched.id));
    } else {
      // Insert sin id. Un domicilio ya visitado no omite el alta: la fila operada
      // de `next` ya se enlazó y omitió; esta visita es otra parada.
      out.push({ ...input });
    }
  }

  return out;
}

function orderExistingStopsForRouteLine(
  stops: readonly TripStop[],
): TripStop[] {
  const origin = stops.filter((stop) => getRouteStopCategory(stop) === "origin");
  const destination = stops.filter(
    (stop) => getRouteStopCategory(stop) === "destination",
  );
  const waypoints = stops.filter(
    (stop) => getRouteStopCategory(stop) === "waypoint",
  );
  return [...origin, ...waypoints, ...destination];
}

function categoryFromCreateStop(
  input: CreateStopInput,
): "origin" | "destination" | "waypoint" {
  const types = Array.isArray(input.stopType)
    ? input.stopType
    : [input.stopType];
  if (types.includes("origin")) return "origin";
  if (types.includes("destination")) return "destination";
  return "waypoint";
}

/**
 * Match de escala: catálogo (`addressId` / `sourceAddressId`) o nombre + ciudad.
 * Incluye inmutables para reconocer la fila operada que `buildReplaceStopsPayload` mete en `next`.
 */
function waypointMatchesReplanInput(
  stop: TripStop,
  input: CreateStopInput,
): boolean {
  const catalogIds = [input.addressId, input.sourceAddressId]
    .map((value) => value?.trim() || null)
    .filter((value): value is string => Boolean(value));
  if (catalogIds.length > 0) {
    return catalogIds.some(
      (catalogId) =>
        stop.addressId === catalogId || stop.sourceAddressId === catalogId,
    );
  }
  return (
    (stop.locationName ?? "").trim() === (input.locationName ?? "").trim() &&
    (stop.city ?? "").trim() === (input.city ?? "").trim() &&
    (input.locationName ?? "").trim().length > 0
  );
}

/** Payload replan tras eliminar una escala pending. */
export function buildReplanAfterRemoveWaypoint(
  orderedStops: readonly TripStop[],
  stopId: string,
): ReplanPendingStopInput[] {
  const remaining = orderedStops.filter((stop) => stop.id !== stopId);
  return toSyncedReplanPendingStops(remaining);
}

/** Payload replan tras reorder ↑↓ de una escala pending. */
export function buildReplanAfterReorderWaypoint(
  orderedStops: readonly TripStop[],
  stopId: string,
  direction: "up" | "down",
): ReplanPendingStopInput[] | null {
  const waypoints = orderedStops.filter(
    (stop) =>
      getRouteStopCategory(stop) === "waypoint" &&
      !isTripStopImmutableMidTrip(stop),
  );
  const index = waypoints.findIndex((stop) => stop.id === stopId);
  if (index < 0) return null;
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= waypoints.length) return null;

  const order = orderedStops.map((stop) => stop.id);
  const a = waypoints[index]!.id;
  const b = waypoints[swapWith]!.id;
  const ia = order.indexOf(a);
  const ib = order.indexOf(b);
  if (ia < 0 || ib < 0) return null;
  const nextIds = [...order];
  nextIds[ia] = b;
  nextIds[ib] = a;
  const byId = new Map(orderedStops.map((stop) => [stop.id, stop]));
  const reordered = nextIds
    .map((id) => byId.get(id))
    .filter((stop): stop is TripStop => stop != null);

  return toSyncedReplanPendingStops(reordered);
}

