type Offset = readonly [number, number];

/** Punto en el lugar real y línea hasta cada marcador que se dibuja recorrido. */
function leaderSvg(offsets: readonly Offset[]): string {
  const lines = (stroke: string) =>
    offsets
      .map(
        ([x, y]) => `<line x1="0" y1="0" x2="${x}" y2="${y}" ${stroke}/>`,
      )
      .join("");
  return `<svg width="1" height="1" class="absolute left-0 top-0 overflow-visible">${lines('stroke="var(--card)" stroke-width="5"')}<circle r="5" fill="var(--card)"/>${lines('stroke="var(--foreground)" stroke-width="1"')}<circle r="3" fill="var(--foreground)"/></svg>`;
}

export function paintFleetLeader(
  el: HTMLElement,
  offsets: readonly Offset[],
): void {
  el.innerHTML = leaderSvg(offsets);
}

/** Decorativo: no recibe foco ni clics, y va debajo de los marcadores. */
export function createFleetLeaderElement(
  offsets: readonly Offset[],
): HTMLDivElement {
  const el = document.createElement("div");
  // `!`: Mapbox escribe pointer-events: auto en línea sobre cada marcador.
  el.className = "fleet-map-leader pointer-events-none! size-0";
  el.style.zIndex = "0";
  el.setAttribute("aria-hidden", "true");
  // Sin estos dos, Mapbox agrega role="img" y «Map marker».
  el.setAttribute("role", "presentation");
  el.setAttribute("aria-label", "");
  paintFleetLeader(el, offsets);
  return el;
}
