type Offset = readonly [number, number];

function svg(content: string): string {
  return `<svg width="1" height="1" class="absolute left-0 top-0 overflow-visible">${content}</svg>`;
}

function linesSvg(offsets: readonly Offset[]): string {
  const lines = (stroke: string) =>
    offsets
      .map(([x, y]) => `<line x1="0" y1="0" x2="${x}" y2="${y}" ${stroke}/>`)
      .join("");
  return svg(
    lines('stroke="var(--card)" stroke-width="5"') +
      lines('stroke="var(--foreground)" stroke-width="1"'),
  );
}

/** Decorativo: no recibe foco ni clics. */
export function createMapDecoration(
  className: string,
  zIndex: string,
): HTMLDivElement {
  const el = document.createElement("div");
  // `!`: Mapbox escribe pointer-events: auto en línea sobre cada marcador.
  el.className = `${className} pointer-events-none! size-0`;
  el.style.zIndex = zIndex;
  el.setAttribute("aria-hidden", "true");
  // Sin estos dos, Mapbox agrega role="img" y «Map marker».
  el.setAttribute("role", "presentation");
  el.setAttribute("aria-label", "");
  return el;
}

export function paintFleetLeader(
  el: HTMLElement,
  offsets: readonly Offset[],
): void {
  el.innerHTML = linesSvg(offsets);
}

/** Líneas desde el lugar real hasta cada marcador recorrido; debajo de los marcadores. */
export function createFleetLeaderElement(
  offsets: readonly Offset[],
): HTMLDivElement {
  const el = createMapDecoration("fleet-map-leader", "0");
  paintFleetLeader(el, offsets);
  return el;
}

/** Punto del lugar real; encima de todo, para que la unidad elegida no lo tape. */
export function createFleetPlaceElement(zIndex = "4"): HTMLDivElement {
  const el = createMapDecoration("fleet-map-place", zIndex);
  el.innerHTML = svg(
    '<circle r="5" fill="var(--card)"/><circle r="3" fill="var(--foreground)"/>',
  );
  return el;
}
