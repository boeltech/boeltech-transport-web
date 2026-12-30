import mapboxgl from "mapbox-gl";
import { monitoringCopy } from "../copy/monitoringCopy";
import { circleRing, type CircleShape } from "../utils/geofenceGeometry";
import { createMapDecoration } from "./FleetMapLeader";
import { MAP_TAG_CLASS } from "./FleetMapMarker";
import { GEOFENCE_PIN_SVG, GEOFENCE_PIN_TIP_PX } from "./geofenceGlyphs";

/** Al soltar el pin, el navegador puede mandar un clic que lo movería otra vez. */
const DRAG_CLICK_MS = 300;
/** Encima de unidades, lugares, etiquetas y puntos reales (hasta 6): siempre se ve y se arrastra. */
const PIN_Z = "7";

export interface MapPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** 6 decimales: unos 10 cm. */
export function toMapPoint({ lat, lng }: { lat: number; lng: number }): MapPoint {
  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };
}

function createPinElement(): HTMLDivElement {
  const el = document.createElement("div");
  // Área de 44 px. Sin tabindex: con teclado el punto se cambia en «Coordenadas».
  el.className =
    "geofence-map-pin flex h-11 w-11 cursor-grab items-end justify-center active:cursor-grabbing";
  el.setAttribute("role", "img");
  el.style.zIndex = PIN_Z;
  el.innerHTML = `<svg width="32" height="40" viewBox="0 0 32 40" aria-hidden="true" class="block shrink-0">${GEOFENCE_PIN_SVG}</svg>`;
  // Un clic en el pin no es un clic en el mapa.
  el.addEventListener("click", (event) => event.stopPropagation());
  return el;
}

/** Pin del punto que se va a guardar y etiqueta del círculo anterior. No se recorre nunca. */
export class GeofencePinLayer {
  private readonly map: mapboxgl.Map;
  private readonly onDrag: (point: MapPoint) => void;
  private pin: mapboxgl.Marker | null = null;
  private previousTag: mapboxgl.Marker | null = null;
  private isDragging = false;
  private draggedAt = Number.NEGATIVE_INFINITY;

  constructor(map: mapboxgl.Map, onDrag: (point: MapPoint) => void) {
    this.map = map;
    this.onDrag = onDrag;
  }

  /** Arrastrando o recién soltado: ese clic no cuenta y el mapa no se mueve solo. */
  isBusy(): boolean {
    return this.isDragging || Date.now() - this.draggedAt < DRAG_CLICK_MS;
  }

  update(state: {
    readonly point: MapPoint | null;
    readonly label: string;
    /** Círculo anterior, si se alcanza a ver. */
    readonly previous: CircleShape | null;
  }): void {
    this.updatePin(state.point, state.label);
    this.updatePreviousTag(state.previous);
  }

  destroy(): void {
    this.updatePin(null, "");
    this.updatePreviousTag(null);
  }

  private updatePin(point: MapPoint | null, label: string): void {
    if (!point) {
      this.pin?.remove();
      this.pin = null;
      this.isDragging = false;
      return;
    }
    const at: [number, number] = [point.longitude, point.latitude];
    if (!this.pin) {
      const pin = new mapboxgl.Marker({
        element: createPinElement(),
        anchor: "bottom",
        offset: [0, GEOFENCE_PIN_TIP_PX],
        draggable: true,
      })
        .setLngLat(at)
        .addTo(this.map);
      pin.on("dragstart", () => {
        this.isDragging = true;
      });
      pin.on("drag", () => this.onDrag(toMapPoint(pin.getLngLat())));
      pin.on("dragend", () => {
        this.isDragging = false;
        this.draggedAt = Date.now();
        this.onDrag(toMapPoint(pin.getLngLat()));
      });
      this.pin = pin;
    } else if (!this.isDragging) {
      // Al arrastrar manda la mano: el dato que regresa siempre va un cuadro atrás.
      this.pin.setLngLat(at);
    }
    this.pin.getElement().setAttribute("aria-label", label);
  }

  private updatePreviousTag(previous: CircleShape | null): void {
    if (!previous) {
      this.previousTag?.remove();
      this.previousTag = null;
      return;
    }
    const ring = circleRing(previous);
    // Empieza en el norte: a la mitad está el sur.
    const at = ring[Math.floor(ring.length / 2)];
    if (this.previousTag) {
      this.previousTag.setLngLat(at);
      return;
    }
    const element = createMapDecoration("geofence-map-previous", "5");
    const tag = document.createElement("span");
    tag.className = `${MAP_TAG_CLASS} left-0 top-0 -translate-x-1/2 -translate-y-1/2`;
    tag.textContent = monitoringCopy.geofences.previousCircle;
    element.append(tag);
    this.previousTag = new mapboxgl.Marker({ element })
      .setLngLat(at)
      .addTo(this.map);
  }
}
