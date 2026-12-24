import type { RouteCorridorTariff } from "../../domain/entities";
import { buildCorridorMatchKey } from "./corridorMatchKey";

export interface ResolvedCorridors {
  corridors: RouteCorridorTariff[];
  /** Ids de la tarifa que ninguna fuente conoce. */
  missing: string[];
}

/**
 * Busca las rutas de una versión por `id`; gana la primera fuente que la tenga.
 * Salen por nombre, como las devuelve el API: el ejemplo no cambia al guardar.
 */
export function resolveCorridors(
  ids: readonly string[] | undefined,
  ...sources: Array<readonly RouteCorridorTariff[] | null | undefined>
): ResolvedCorridors {
  const byId = new Map<string, RouteCorridorTariff>();
  for (const source of sources) {
    for (const corridor of source ?? []) {
      if (!byId.has(corridor.id)) byId.set(corridor.id, corridor);
    }
  }

  const corridors: RouteCorridorTariff[] = [];
  const missing: string[] = [];
  for (const id of new Set(ids ?? [])) {
    const corridor = byId.get(id);
    if (corridor) corridors.push(corridor);
    else missing.push(id);
  }
  corridors.sort((a, b) => a.name.localeCompare(b.name, "es-MX"));
  return { corridors, missing };
}

/**
 * La ruta que paga por cada origen y destino: activa, con importe y, si se
 * repite, la más reciente (como `corridorResolver` en el API).
 */
export function effectiveCorridorsByKey(
  corridors: readonly RouteCorridorTariff[],
): Map<string, RouteCorridorTariff> {
  const byKey = new Map<string, RouteCorridorTariff>();
  for (const corridor of corridors) {
    if (!corridor.isActive || !(corridor.fixedAmount > 0)) continue;
    const key = buildCorridorMatchKey(corridor);
    const known = byKey.get(key);
    if (!known || (corridor.createdAt ?? "") > (known.createdAt ?? "")) {
      byKey.set(key, corridor);
    }
  }
  return byKey;
}

/** El API solo aplica rutas ciudad o sucursal → ciudad; las demás nunca pagan. */
export function isPayableByTrip(
  corridor: Pick<RouteCorridorTariff, "originRefType" | "destinationRefType">,
): boolean {
  return corridor.originRefType !== "postal_code" && corridor.destinationRefType === "city_label";
}
