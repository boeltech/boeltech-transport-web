import type { ReactNode } from "react";
import { monitoringCopy } from "../copy/monitoringCopy";
import { FleetGlyph, type FleetGlyphProps } from "./FleetGlyph";
import { GeofenceGlyph } from "./GeofenceGlyph";
import { MapLegend } from "./MapLegend";

const copy = monitoringCopy.geofences;
const fleetCopy = monitoringCopy.fleet;

const unit = (kind: FleetGlyphProps["kind"], label: string) => ({
  label,
  glyph: <FleetGlyph kind={kind} courseDeg={45} />,
});

const TYPES = [
  { label: copy.type.yard, glyph: <GeofenceGlyph kind="yard" /> },
  { label: copy.type.client, glyph: <GeofenceGlyph kind="client" /> },
];
const PLACES = [
  ...TYPES,
  { label: copy.legendGroup, glyph: <GeofenceGlyph kind="group" /> },
];
const FORM_PLACES = [
  ...TYPES,
  { label: copy.legendPin, glyph: <GeofenceGlyph kind="pin" /> },
];
const UNITS = [
  unit("stopped", fleetCopy.signal.stopped),
  unit("moving", fleetCopy.signal.moving),
  unit("stale", fleetCopy.signal.stale),
];
/** En dos columnas: lugares a la izquierda y unidades a la derecha. */
const withUnits = (places: readonly { label: string; glyph: ReactNode }[]) =>
  places.flatMap((place, i) => [place, UNITS[i]]);
const PLACE = unit("place", fleetCopy.legend.place);
const OFFLINE = unit("offline", fleetCopy.signal.offline);

export function GeofenceMapLegend({
  compact,
  editing,
  showUnits,
  showPlace,
  showOffline,
}: {
  readonly compact: boolean;
  /** Creando o editando: explica el pin en vez del grupo. */
  readonly editing: boolean;
  /** Con el rastreo caído el mapa no tiene unidades que explicar. */
  readonly showUnits: boolean;
  /** Hay al menos un lugar recorrido con su trazo al punto real. */
  readonly showPlace: boolean;
  readonly showOffline: boolean;
}) {
  const places = editing ? FORM_PLACES : PLACES;
  return (
    <MapLegend
      compact={compact}
      items={[
        ...(showUnits ? withUnits(places) : places),
        ...(showPlace ? [PLACE] : []),
        ...(showOffline ? [OFFLINE] : []),
      ]}
    />
  );
}
