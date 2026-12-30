import type { FleetVehiclePosition } from "../../domain";

export interface GeofencePresence {
  /** Con señal actual, detenidas o en movimiento. */
  readonly inside: number;
  /** Con señal actual y detenidas. */
  readonly stopped: number;
  /** Sin señal actual: su última posición quedó aquí. Nunca se suma a las anteriores. */
  readonly lastKnown: number;
  /** La más reciente de esas últimas posiciones. */
  readonly lastKnownAt: string | null;
}

/**
 * Unidades en una geocerca, según el servidor. `null`: no se pudieron leer las geocercas,
 * así que no se da ninguna cifra.
 */
export function countGeofencePresence(
  positions: readonly FleetVehiclePosition[],
  geofenceId: string,
): GeofencePresence | null {
  // Una unidad que nunca ha reportado no está en ningún lado: no invalida la cuenta.
  const located = positions.filter(
    (p) => p.recordedAt && p.latitude != null && p.longitude != null,
  );
  if (located.some((p) => p.geofenceIds == null)) return null;

  const here = located.filter((p) => p.geofenceIds!.includes(geofenceId));
  const online = here.filter((p) => p.status === "online");
  const old = here.filter((p) => p.status !== "online");
  return {
    inside: online.length,
    stopped: online.filter((p) => p.movementStatus === "stopped").length,
    lastKnown: old.length,
    lastKnownAt: old
      .map((p) => p.recordedAt!)
      .reduce<string | null>(
        (latest, at) =>
          latest && Date.parse(latest) >= Date.parse(at) ? latest : at,
        null,
      ),
  };
}
