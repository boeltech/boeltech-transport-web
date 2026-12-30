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

const PLACES = [
  { label: copy.type.yard, glyph: <GeofenceGlyph kind="yard" /> },
  { label: copy.type.client, glyph: <GeofenceGlyph kind="client" /> },
  { label: copy.legendGroup, glyph: <GeofenceGlyph kind="group" /> },
];
const UNITS = [
  unit("stopped", fleetCopy.signal.stopped),
  unit("moving", fleetCopy.signal.moving),
  unit("stale", fleetCopy.signal.stale),
];
/** En dos columnas: lugares a la izquierda y unidades a la derecha. */
const PLACES_AND_UNITS = PLACES.flatMap((place, i) => [place, UNITS[i]]);
const PLACE = unit("place", fleetCopy.legend.place);
const OFFLINE = unit("offline", fleetCopy.signal.offline);

export function GeofenceMapLegend({
  compact,
  showUnits,
  showPlace,
  showOffline,
}: {
  readonly compact: boolean;
  /** Con el rastreo caído el mapa no tiene unidades que explicar. */
  readonly showUnits: boolean;
  /** Hay al menos un lugar recorrido con su trazo al punto real. */
  readonly showPlace: boolean;
  readonly showOffline: boolean;
}) {
  return (
    <MapLegend
      compact={compact}
      items={[
        ...(showUnits ? PLACES_AND_UNITS : PLACES),
        ...(showPlace ? [PLACE] : []),
        ...(showOffline ? [OFFLINE] : []),
      ]}
    />
  );
}
