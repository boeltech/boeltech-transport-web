import type { GeoJSONSource, LayerSpecification, Map as MapboxMap } from "mapbox-gl";
import { getMapThemeColor } from "@shared/geolocation/mapboxThemeColors";
import { circleRing, type CircleShape } from "../utils/geofenceGeometry";

const SOURCE_ID = "geofence-circles";

/**
 * `editing` se dibuja igual que `selected`. `previous`, `crossing` e `invalid` son del
 * formulario: el círculo anterior, el que se cruza y el último radio válido.
 */
export type GeofenceCircleState =
  | "rest"
  | "selected"
  | "editing"
  | "previous"
  | "crossing"
  | "invalid";

export interface GeofenceCircle extends CircleShape {
  readonly id: string;
  readonly state: GeofenceCircleState;
  /** Con otra elegida o en edición, los demás van sin relleno. */
  readonly unfilled?: boolean;
}

const FILL_OPACITY: Record<GeofenceCircleState, number> = {
  rest: 0.08,
  crossing: 0.08,
  selected: 0.14,
  editing: 0.14,
  previous: 0,
  invalid: 0,
};

type Token =
  | "--foreground"
  | "--card"
  | "--primary"
  | "--muted-foreground"
  | "--warning-soft-foreground";

interface Stroke {
  readonly token: Token;
  readonly width: number;
  /** En múltiplos del ancho del trazo, como lo pide Mapbox. */
  readonly dash?: number[];
}

/** De abajo hacia arriba; cada trazo cubre el centro del anterior y deja franjas. */
const STROKES: ReadonlyArray<{
  readonly states: readonly GeofenceCircleState[];
  readonly strokes: readonly Stroke[];
}> = [
  {
    states: ["rest", "invalid"],
    strokes: [
      { token: "--card", width: 6 },
      { token: "--foreground", width: 2 },
    ],
  },
  {
    states: ["crossing"],
    strokes: [
      { token: "--card", width: 6 },
      { token: "--warning-soft-foreground", width: 2 },
    ],
  },
  {
    states: ["previous"],
    strokes: [
      { token: "--card", width: 6 },
      { token: "--muted-foreground", width: 2, dash: [3, 2.5] },
    ],
  },
  {
    states: ["selected", "editing"],
    strokes: [
      { token: "--foreground", width: 9 },
      { token: "--card", width: 7 },
      { token: "--primary", width: 3 },
    ],
  },
];

/** El relleno va debajo de todos los trazos: no tiñe el círculo anterior ni el cruce. */
function buildLayers(): LayerSpecification[] {
  const isActive = ["in", ["get", "state"], ["literal", ["selected", "editing"]]];
  return [
    {
      id: `${SOURCE_ID}-fill`,
      type: "fill",
      source: SOURCE_ID,
      paint: {
        "fill-color": [
          "case",
          isActive,
          getMapThemeColor("--primary"),
          getMapThemeColor("--foreground"),
        ],
        "fill-opacity": ["get", "fillOpacity"],
        "fill-antialias": false,
      },
    } as LayerSpecification,
    ...STROKES.flatMap(({ states, strokes }) =>
      strokes.map(
        ({ token, width, dash }) =>
          ({
            id: `${SOURCE_ID}-${states[0]}-${width}`,
            type: "line",
            source: SOURCE_ID,
            filter: ["in", ["get", "state"], ["literal", states]],
            layout: { "line-join": "round" },
            paint: {
              "line-color": getMapThemeColor(token),
              "line-width": width,
              ...(dash ? { "line-dasharray": dash } : {}),
            },
          }) as LayerSpecification,
      ),
    ),
  ];
}

function toGeoJson(
  circles: readonly GeofenceCircle[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: "FeatureCollection",
    features: circles.map((circle) => ({
      type: "Feature",
      properties: {
        state: circle.state,
        fillOpacity: circle.unfilled ? 0 : FILL_OPACITY[circle.state],
      },
      geometry: { type: "Polygon", coordinates: [circleRing(circle)] },
    })),
  };
}

/** Círculos a escala real. Cambiar de tema borra las capas: se reponen con sus colores. */
export class GeofenceCircleLayer {
  private readonly map: MapboxMap;
  private circles: readonly GeofenceCircle[] = [];
  private look = "";
  private isStyleReady = false;

  constructor(map: MapboxMap) {
    this.map = map;
    map.on("style.load", this.install);
  }

  update(circles: readonly GeofenceCircle[]): void {
    // El acomodo se recalcula seguido durante el zoom; casi nunca cambia qué círculos hay.
    const look = JSON.stringify(circles);
    if (look === this.look) return;
    this.look = look;
    this.circles = circles;
    if (!this.isStyleReady) return;
    this.map.getSource<GeoJSONSource>(SOURCE_ID)?.setData(toGeoJson(circles));
  }

  destroy(): void {
    this.map.off("style.load", this.install);
  }

  private readonly install = () => {
    this.isStyleReady = true;
    if (this.map.getSource(SOURCE_ID)) return;
    this.map.addSource(SOURCE_ID, {
      type: "geojson",
      // Sin esto Mapbox simplifica el anillo y el círculo se ve con lados rectos.
      tolerance: 0,
      data: toGeoJson(this.circles),
    });
    for (const layer of buildLayers()) this.map.addLayer(layer);
  };
}
