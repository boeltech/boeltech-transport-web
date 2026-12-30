/**
 * Movimiento del letrero. La pantalla nueva está completa y en su sitio desde el
 * primer cuadro; lo que se mueve es una capa detrás, que no recibe clics. Una
 * tecla, un clic o un cambio de tamaño la terminan. Si algo falla, no hay capa.
 *
 * No anima al recargar, en un marcador ni en pestaña nueva: el origen vive solo
 * en memoria. Tampoco con `prefers-reduced-motion`.
 */
import type { MouseEvent } from "react";
import {
  readStoredThemeMode,
  resolveThemeFromMode,
} from "@shared/ui/theme/themeRuntime";

const CURVE = "cubic-bezier(.16,1,.3,1)";
/** Donde empieza el campo teal de la landing (`--landing-c4`). */
const LANDING_FIELD = 0.555254;
/** Crecer al entrar y quitarse. */
const GROW_MS = 280;
const LIFT_MS = 120;
const LANDING_MARK_MS = 2000;
/** Si la pantalla nueva tarda más en cargar, el letrero anterior ya se olvidó. */
const READING_MS = 500;
/** Llegan sin entrada: el enlace suele abrirse desde un correo. */
const STILL_SCREENS = new Set([
  "dead",
  "unavailable",
  "email-taken",
  "loading",
]);
/** Esperan un clic, en blanco; al confirmar, el teal las cubre. */
const CONFIRM_SCREENS = new Set(["activate", "change-email"]);

/** Distancias a los bordes del marco, como en `inset()`. */
type Box = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  height: number;
};
type Look = { white: boolean; radius: number; inset: number; line: number };
type Reading = {
  road: Element;
  screen: string;
  /** Con lo que entró: en desarrollo, StrictMode monta dos veces. */
  origin: Origin;
  at: number;
  board: Box;
  look: Look;
  photo: HTMLElement;
  post: Box | null;
  endPost: Box | null;
  gantry: boolean;
};
type Origin = Reading | "landing" | null;

let landingAt = -Infinity;
let last: Reading | null = null;
let finish: (() => void) | null = null;
/** El acceso se fue con su tablero: no deja lectura para un regreso inmediato. */
let growing = false;

function canMove(): boolean {
  return (
    typeof Element.prototype.animate === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Clic normal en «Ya tengo cuenta»: la siguiente entrada sale de la landing. */
export function markLandingClick(event: MouseEvent): void {
  const newTab =
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  if (event.button === 0 && !newTab) landingAt = performance.now();
}

/* ── Lectura ─────────────────────────────────────────────── */

const find = (root: Element, selector: string) =>
  root.querySelector<HTMLElement>(selector);

function boxOf(element: Element | null, page: Element): Box | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (!rect.width) return null;
  const base = page.getBoundingClientRect();
  return {
    top: rect.top - base.top,
    right: base.right - rect.right,
    bottom: base.bottom - rect.bottom,
    left: rect.left - base.left,
    height: rect.height,
  };
}

function lookOf(board: Element): Look {
  const frame = getComputedStyle(board, "::after");
  return {
    white: board.getAttribute("data-tone") === "white",
    radius: parseFloat(getComputedStyle(board).borderTopLeftRadius),
    inset: parseFloat(frame.top),
    line: parseFloat(frame.borderTopWidth),
  };
}

const PHOTO_STYLES = [
  "display",
  "flexDirection",
  "justifyContent",
  "boxSizing",
  "margin",
  "padding",
  "color",
  "fontFamily",
  "fontSize",
  "fontStretch",
  "fontWeight",
  "letterSpacing",
  "lineHeight",
  "overflowWrap",
  "textWrap",
  "whiteSpace",
  "maxWidth",
  "position",
  "top",
] as const;

/** Copia del contenido del tablero, sin clases: vale fuera de su letrero. */
function photograph(board: HTMLElement): HTMLElement {
  const photo = board.cloneNode(true) as HTMLElement;
  const copies = [photo, ...photo.querySelectorAll<HTMLElement>("*")];
  [board, ...board.querySelectorAll("*")].forEach((element, index) => {
    const copy = copies[index];
    const style = getComputedStyle(element);
    for (const { name } of [...copy.attributes]) copy.removeAttribute(name);
    for (const name of PHOTO_STYLES) copy.style[name] = style[name];
  });
  photo.style.position = "absolute";
  return photo;
}

function read(road: HTMLElement, origin: Origin): Reading | null {
  const page = road.closest(".auth-sign-page");
  const board = find(road, ".auth-sign-board");
  const box = page && boxOf(board, page);
  if (!box || !board || road.dataset.screen === "loading") return null;
  const photo = photograph(board);
  Object.assign(photo.style, {
    top: `${box.top}px`,
    right: `${box.right}px`,
    left: `${box.left}px`,
    height: `${box.height}px`,
  });
  return {
    road,
    screen: road.dataset.screen ?? "",
    origin,
    at: performance.now(),
    board: box,
    look: lookOf(board),
    photo,
    post: boxOf(find(road, ".auth-sign-post"), page),
    endPost: boxOf(find(road, ".auth-sign-post-end"), page),
    gantry: road.matches(".auth-sign-gantry"),
  };
}

/* ── Capa ────────────────────────────────────────────────── */

const clip = (box: Box, inset: number, radius: number) =>
  `inset(${box.top + inset}px ${box.right + inset}px ${box.bottom + inset}px ${
    box.left + inset
  }px round ${Math.max(0, radius - inset)}px)`;

/** Cerrada contra su orilla izquierda. */
const clipLeft = (box: Box, inset = 0, radius = 0) =>
  `inset(${box.top + inset}px calc(100% - ${box.left + inset}px) ${
    box.bottom + inset
  }px ${box.left + inset}px round ${Math.max(0, radius - inset)}px)`;

/** Fondo, filete y fondo: cada capa con lo que entra desde la orilla. */
function drawBoard(layer: HTMLElement, look: Look): [HTMLElement, number][] {
  const fill = look.white ? "var(--sign-field)" : "var(--sign-teal)";
  const edge = look.white ? "var(--sign-edge)" : "var(--sign-white)";
  return (
    [
      [fill, 0],
      [edge, look.inset],
      [fill, look.inset + look.line],
    ] as const
  ).map(([background, inset]) => {
    const part = document.createElement("i");
    part.style.background = background;
    layer.append(part);
    return [part, inset];
  });
}

type Move = (
  element: Element | null,
  keyframes: PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
) => void;

const FADE_IN = { opacity: [0, 1] };
const GROW_POST = { transform: ["scaleY(0)", "none"] };
const UNCOVER = {
  clipPath: ["inset(-20% 100% -20% 0)", "inset(-20% 0 -20% 0)"],
};
const DROP = { transform: ["translateY(-12px)", "none"], opacity: [0, 1] };

/** El campo teal de la landing se encoge hasta ser el tablero. */
function moveFromLanding(
  road: HTMLElement,
  page: HTMLElement,
  layer: HTMLElement,
  move: Move,
) {
  const board = find(road, ".auth-sign-board")!;
  const end = boxOf(board, page)!;
  const look = lookOf(board);
  const title = find(road, ".auth-sign-title");
  const plate = find(road, ".auth-sign-plate");
  const parts = drawBoard(layer, look);

  if (page.clientWidth < 1200) {
    // En celular no hay campo que encoger: se descubre desde el poste.
    for (const [part, inset] of parts) {
      part.style.clipPath = clip(end, inset, look.radius);
    }
    move(
      layer,
      { clipPath: [clipLeft(end), clip(end, 0, 0)] },
      { duration: 320 },
    );
    move(title, UNCOVER, { duration: 320 });
    move(plate, DROP, { duration: 160, delay: 240 });
    return;
  }

  const [[field], [frame, frameInset], [inner, innerInset]] = parts;
  const start = {
    ...end,
    top: 0,
    right: 0,
    bottom: Math.max(0, page.clientHeight - window.innerHeight),
    left: page.clientWidth * LANDING_FIELD,
  };
  move(
    field,
    { clipPath: [clip(start, 0, 0), clip(end, 0, look.radius)] },
    { duration: 520 },
  );
  frame.style.clipPath = clip(end, frameInset, look.radius);
  inner.style.clipPath = clip(end, innerInset, look.radius);
  move(frame, FADE_IN, { duration: 160, delay: 360, easing: "linear" });
  move(inner, FADE_IN, { duration: 1, delay: 359 });
  move(find(road, ".auth-sign-post"), GROW_POST, { duration: 300, delay: 160 });
  move(board, FADE_IN, {
    pseudoElement: "::before",
    duration: 120,
    delay: 340,
  });
  move(title, FADE_IN, { duration: 160, delay: 360, easing: "linear" });
  move(plate, DROP, { duration: 160, delay: 440 });
}

/** Al confirmar: el tablero blanco va a su caja nueva y el teal lo descubre. */
function moveConfirmed(
  from: Reading,
  road: HTMLElement,
  page: HTMLElement,
  layer: HTMLElement,
  move: Move,
) {
  const board = find(road, ".auth-sign-board")!;
  const end = boxOf(board, page)!;
  const look = lookOf(board);

  if (page.clientWidth < 1200) {
    const sign = boxOf(find(road, ".auth-sign-sign"), page)!;
    layer.style.clipPath = `inset(0 0 ${sign.bottom}px 0)`;
  }

  for (const [part, inset] of drawBoard(layer, from.look)) {
    move(
      part,
      {
        clipPath: [
          clip(from.board, inset, from.look.radius),
          clip(end, inset, look.radius),
        ],
      },
      { duration: 320 },
    );
  }
  layer.append(from.photo);
  move(from.photo, { opacity: [1, 0] }, { duration: 100, easing: "linear" });
  for (const [part, inset] of drawBoard(layer, look)) {
    move(
      part,
      {
        clipPath: [
          clipLeft(end, inset, look.radius),
          clip(end, inset, look.radius),
        ],
      },
      { duration: 320 },
    );
  }

  for (const [selector, before] of [
    [".auth-sign-post", from.post],
    [".auth-sign-post-end", from.endPost],
  ] as const) {
    const post = find(road, selector);
    const box = boxOf(post, page);
    if (!box || !before) continue;
    const scale = before.height / box.height;
    move(post, { transform: [`scaleY(${scale})`, "none"] }, { duration: 320 });
  }

  for (const element of [
    ...board.children,
    ...road.querySelectorAll(":scope > .auth-sign-title"),
  ]) {
    move(element, FADE_IN, { duration: 160, delay: 200, easing: "linear" });
  }
}

/** De un letrero a otro: cambia la caja; el poste, el suelo y la cabecera no. */
function moveFromSign(
  from: Reading,
  road: HTMLElement,
  page: HTMLElement,
  layer: HTMLElement,
  move: Move,
) {
  const board = find(road, ".auth-sign-board")!;
  const end = boxOf(board, page)!;
  const look = lookOf(board);
  const stretches = road.matches(".auth-sign-gantry") && !from.gantry;
  const duration = stretches ? 440 : 360;

  if (page.clientWidth < 1200) {
    // En celular el formulario va debajo: lo anterior no pasa de la línea.
    const sign = boxOf(find(road, ".auth-sign-sign"), page)!;
    layer.style.clipPath = `inset(0 0 ${sign.bottom}px 0)`;
  }

  for (const [part, inset] of drawBoard(layer, look)) {
    move(
      part,
      {
        clipPath: [
          clip(from.board, inset, from.look.radius),
          clip(end, inset, look.radius),
        ],
      },
      { duration },
    );
  }
  if (from.look.white !== look.white) {
    for (const [part, inset] of drawBoard(layer, from.look)) {
      move(
        part,
        {
          clipPath: [
            clip(from.board, inset, from.look.radius),
            clipLeft(from.board, inset),
          ],
          opacity: [1, 1, 0],
        },
        { duration: 180 },
      );
    }
  }
  layer.append(from.photo);
  move(from.photo, { opacity: [1, 0] }, { duration: 100, easing: "linear" });

  const post = find(road, ".auth-sign-post");
  const postBox = boxOf(post, page);
  if (postBox && from.post) {
    const scale = from.post.height / postBox.height;
    move(post, { transform: [`scaleY(${scale})`, "none"] }, { duration });
  }
  const endPost = find(road, ".auth-sign-post-end");
  if (!from.endPost && boxOf(endPost, page)) {
    move(endPost, GROW_POST, { duration: 300, delay: 120 });
    move(
      board,
      { clipPath: ["inset(0 50% 0 0)", "inset(0)"] },
      { pseudoElement: "::before", duration: 120, delay: 320 },
    );
  }
  if (from.endPost && !endPost) {
    const old = document.createElement("i");
    Object.assign(old.style, {
      inset: `${from.endPost.top}px ${from.endPost.right}px auto auto`,
      width: "20px",
      height: `${from.endPost.height}px`,
      background: "var(--sign-post)",
      transformOrigin: "bottom",
    });
    layer.append(old);
    move(old, { transform: ["none", "scaleY(0)"] }, { duration: 240 });
  }

  const company = find(road, ".auth-sign-company");
  move(company, UNCOVER, { duration: 320, delay: 200 });
  const content = [
    ...[...board.children].filter((element) => element !== company),
    ...road.querySelectorAll(
      ":scope > .auth-sign-title, .auth-sign-sign > .auth-sign-plate, .auth-sign-steps",
    ),
  ];
  for (const element of content) {
    move(element, FADE_IN, {
      duration: 160,
      delay: stretches ? 280 : 200,
      easing: "linear",
    });
  }
}

/** Una tecla, un clic o un cambio de tamaño terminan lo que se mueve. */
function untilTouched(end: () => void): () => void {
  const events = ["keydown", "pointerdown", "resize"];
  for (const name of events) window.addEventListener(name, end, true);
  return () => {
    for (const name of events) window.removeEventListener(name, end, true);
  };
}

function start(road: HTMLElement, origin: Reading | "landing") {
  const page = road.closest<HTMLElement>(".auth-sign-page");
  if (!page || !boxOf(find(road, ".auth-sign-board"), page)) return;
  const layer = document.createElement("div");
  layer.className = "auth-sign-layer";
  layer.setAttribute("aria-hidden", "true");
  const moves: Animation[] = [];
  let release = () => {};
  const end = () => {
    if (finish === end) finish = null;
    release();
    layer.remove();
    delete page.dataset.moving;
    for (const animation of moves) animation.cancel();
  };
  try {
    release = untilTouched(end);
    finish = end;
    page.append(layer);
    page.dataset.moving = "";
    const move: Move = (element, keyframes, options) => {
      if (!element) return;
      moves.push(
        element.animate(keyframes, { easing: CURVE, fill: "both", ...options }),
      );
    };
    if (origin === "landing") moveFromLanding(road, page, layer, move);
    else if (
      CONFIRM_SCREENS.has(origin.screen) &&
      !lookOf(find(road, ".auth-sign-board")!).white
    ) {
      moveConfirmed(origin, road, page, layer, move);
    } else moveFromSign(origin, road, page, layer, move);
    void Promise.allSettled(moves.map((animation) => animation.finished)).then(
      end,
    );
  } catch {
    end();
  }
}

/**
 * Entrar bien: el tablero crece hasta cubrir la ventana y se quita sobre el ERP.
 * Se llama después de `navigate`, que no espera. La capa vive fuera del acceso,
 * porque `navigate` lo desmonta, y dura 400 ms sin preguntar si el ERP cargó.
 * Solo `transform` y `opacity`: siguen aunque el ERP ocupe el hilo principal.
 */
export function growSign(): void {
  const board = document.querySelector<HTMLElement>(".auth-sign-board");
  if (!board || !canMove()) return;
  const cover = document.createElement("div");
  let release = () => {};
  let timer = 0;
  const end = () => {
    window.clearTimeout(timer);
    release();
    cover.remove();
    growing = false;
  };
  try {
    finish?.();
    const { left, top, width, height } = board.getBoundingClientRect();
    cover.dataset.signGrow = "";
    cover.setAttribute("aria-hidden", "true");
    Object.assign(cover.style, {
      position: "fixed",
      inset: "0",
      zIndex: "9999",
      background: getComputedStyle(board).backgroundColor,
      pointerEvents: "none",
      transformOrigin: "0 0",
    });
    const scale = `scale(${width / window.innerWidth}, ${height / window.innerHeight})`;
    growing = true;
    release = untilTouched(end);
    timer = window.setTimeout(end, GROW_MS + LIFT_MS);
    document.body.append(cover);
    const animation = cover.animate(
      [
        { transform: `translate(${left}px, ${top}px) ${scale}`, easing: CURVE },
        {
          transform: "none",
          opacity: 1,
          offset: GROW_MS / (GROW_MS + LIFT_MS),
        },
        { transform: "none", opacity: 0 },
      ],
      { duration: GROW_MS + LIFT_MS, fill: "both" },
    );
    // Cuenta desde ahora, no desde el primer cuadro que el ERP deje pintar.
    animation.startTime = document.timeline.currentTime;
  } catch {
    end();
  }
}

/** Lo que había antes de esta pantalla. Se usa una vez y vence. */
function takeOrigin(road: Element): Origin {
  const now = performance.now();
  const reading = last;
  const fromLanding = now - landingAt < LANDING_MARK_MS;
  last = null;
  landingAt = -Infinity;
  if (reading?.road === road) return reading.origin;
  if (fromLanding) {
    // Oscuro elegido: la landing es clara y el acceso no, así que no se encoge.
    const dark =
      resolveThemeFromMode(readStoredThemeMode() ?? "light") === "dark";
    return dark ? null : "landing";
  }
  return reading && now - reading.at < READING_MS ? reading : null;
}

/**
 * `ref` del letrero: al montarse entra desde lo que había, antes del primer
 * cuadro; al quitarse, todavía en la página, deja su lectura para el siguiente.
 */
export function signMotionRef(road: HTMLElement | null) {
  if (!road) return;
  const origin = takeOrigin(road);
  const still = STILL_SCREENS.has(road.dataset.screen ?? "");
  if (origin && !still && canMove()) start(road, origin);
  return () => {
    finish?.();
    try {
      last = canMove() && !growing ? read(road, origin) : null;
    } catch {
      last = null;
    }
  };
}
