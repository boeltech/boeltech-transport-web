import { monitoringCopy } from "../copy/monitoringCopy";
import { FleetGlyph, type FleetGlyphProps } from "./FleetGlyph";
import { MapLegend } from "./MapLegend";

const copy = monitoringCopy.fleet;
const LEGEND_COURSE_DEG = 45;

const item = (kind: FleetGlyphProps["kind"], label: string) => ({
  label,
  glyph: <FleetGlyph kind={kind} courseDeg={LEGEND_COURSE_DEG} />,
});

const ITEMS = [
  item("moving", copy.signal.moving),
  item("stale", copy.signal.stale),
  item("stopped", copy.signal.stopped),
  item("offline", copy.signal.offline),
  item("alert", copy.legend.alert),
  item("group", copy.legend.group),
];
const ITEMS_WITH_PLACE = [...ITEMS, item("place", copy.legend.place)];

export function FleetMapLegend({
  compact,
  showPlace,
}: {
  readonly compact: boolean;
  /** Hay al menos un marcador recorrido con su trazo al lugar real. */
  readonly showPlace: boolean;
}) {
  return (
    <MapLegend compact={compact} items={showPlace ? ITEMS_WITH_PLACE : ITEMS} />
  );
}
