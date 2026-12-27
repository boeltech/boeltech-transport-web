/**
 * Controlador de la landing (`/welcome`): portada, cuenta ligada al scroll,
 * barra, entradas, lecturas y menú.
 *
 * Portado del prototipo firmado (`visual/propuesta-b/landing.js`, pedido
 * 2026-12-27-landing-propuesta-nueva). No crea ni borra elementos: solo cambia
 * estilos, atributos, clases y texto, y `destruir()` los devuelve como los dejó
 * React. Precio y formulario son de React.
 *
 * React no debe cambiar `className` en un nodo que toque esta función: sus
 * estados van como `data-*` (`data-exitosa`, `data-suave`, `data-medida`).
 */
import { BALANCES, EXPENSES, FREIGHT, pesos } from "./landingExample";

export type LandingScroll = {
  /** Suelta listeners, relojes y observers, y deja el DOM como lo entregó React. */
  destruir: () => void;
  /** Vuelve a medir cuando React cambia alturas. */
  remedir: () => void;
};

type Opciones = {
  /** `false` al llegar con ancla: la portada se muestra terminada. */
  animarPortada?: boolean;
};

/** Desde y hasta dónde del recorrido. */
type Tramo = readonly [number, number];

type Modo = "escena" | "apilado" | "flujo";

/* ---------- La cuenta: cortes y saldos salen del viaje de ejemplo ---------- */

/** Parte del flete ya gastada: 0, .2908, .4325, .4454, .5553. */
export const CORTES: readonly number[] = BALANCES.map(
  (saldo) => (FREIGHT - saldo) / FREIGHT,
);
const SALDO = BALANCES.map(pesos);

/* ---------- Curvas ---------- */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const tramo = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const suave = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, x: number) => a + (b - a) * x;

/** cubic-bezier(.16,1,.3,1) resuelta a mano para poder pedir cualquier cuadro. */
function sale(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 24; i++) {
    const u = 1 - t;
    const X = 3 * u * u * t * 0.16 + 3 * u * t * t * 0.3 + t * t * t;
    if (X < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  const u = 1 - t;
  return 3 * u * u * t + 3 * u * t * t + t * t * t;
}

/* ---------- Letra que se aprieta ---------- */

/**
 * Em por carácter en wdth 50 y 150 (es lineal). Medido en Anybody 1.114: si
 * cambia la versión de la fuente, se vuelve a medir.
 */
const EM: Record<string, readonly [number, number]> = {
  $: [0.346, 0.993],
  ",": [0.191, 0.467],
  ".": [0.177, 0.346],
};
const EM_DIGITO = [0.367, 0.999] as const;
const em = (s: string, k: 0 | 1) =>
  [...s].reduce((a, c) => a + (EM[c] ?? EM_DIGITO)[k], 0);

function estirar(el: HTMLElement, s: string, ancho: number, cuerpo: number) {
  const a = em(s, 0);
  const b = em(s, 1);
  const wdth = clamp(50 + (100 * (ancho / cuerpo - a)) / (b - a), 50, 150);
  el.style.fontStretch = `${wdth.toFixed(2)}%`;
}

function poner(el: Element, texto: string) {
  if (el.textContent !== texto) el.textContent = texto;
}

const opac = (el: HTMLElement, v: number) => {
  el.style.opacity = String(v);
};
const ver = (el: HTMLElement, v: boolean) => {
  el.style.visibility = v ? "visible" : "hidden";
};

/* ---------- Tiempos de la cuenta, en svh desde el inicio de la pista ---------- */

const FIN_CUENTA = 460;
/** Cada gasto: cuándo entra en revisión y cuándo se aprueba. */
const GASTOS: readonly { en: Tramo; ap: Tramo }[] = [
  { en: [222, 232], ap: [240, 260] },
  { en: [262, 272], ap: [280, 298] },
  { en: [300, 307], ap: [312, 322] },
];
const OPERADOR: Tramo = [352, 372];
/** La portada: de $29,500.00 a $13,120.00, en ms. */
const FIN_PORTADA = 1500;
/** Los importes de la portada, en el orden de la resta: cuándo se descubre cada uno. */
const MONTOS: readonly Tramo[] = EXPENSES.map((_, i) => [
  850 + 120 * i,
  1090 + 120 * i,
]);

const CABE_ESCENA =
  "(min-width:1200px) and (min-height:540px), (min-width:760px) and (max-width:1199px) and (min-height:1100px)";

/* ---------- Lo que hay que devolver a React ---------- */

const ATRIBUTOS = [
  "class",
  "style",
  "hidden",
  "open",
  "inert",
  "tabindex",
  "aria-expanded",
  "aria-label",
  "aria-pressed",
] as const;

function fotografiar(raiz: HTMLElement): () => void {
  const devolver: (() => void)[] = [];
  const atributos = (el: Element, nombres: readonly string[]) => {
    const antes = nombres.map((n) => [n, el.getAttribute(n)] as const);
    devolver.push(() => {
      for (const [n, v] of antes) {
        if (v === null) el.removeAttribute(n);
        else if (el.getAttribute(n) !== v) el.setAttribute(n, v);
      }
    });
  };
  atributos(raiz, ["class"]);
  for (const el of raiz.querySelectorAll(
    ":is(.landing-nav, .landing-pista, .landing-cuenta, .landing-lec, .landing-faq), :is(.landing-nav, .landing-pista, .landing-cuenta, .landing-lec, .landing-faq) *",
  )) {
    atributos(el, ATRIBUTOS);
  }
  // Fuera de esas zonas solo toca la clase de entrada y el foco de llegada.
  for (const el of raiz.querySelectorAll("[data-entra]")) {
    atributos(el, ["class"]);
  }
  for (const el of raiz.querySelectorAll("main, section")) {
    atributos(el, ["tabindex"]);
  }
  for (const el of raiz.querySelectorAll(".landing-cifra > span")) {
    const texto = el.textContent ?? "";
    devolver.push(() => poner(el, texto));
  }
  return () => devolver.forEach((f) => f());
}

/**
 * Arranca la landing sobre `raiz`. Si algo falla, deja la página fija completa
 * y lanza el error.
 */
export function iniciarLanding(
  raiz: HTMLElement,
  opciones: Opciones = {},
): LandingScroll {
  const bajas: (() => void)[] = [];
  const devolver = fotografiar(raiz);
  const destruir = () => {
    bajas.splice(0).forEach((f) => f());
    devolver();
  };
  try {
    return { destruir, remedir: arrancar(raiz, bajas, opciones) };
  } catch (error) {
    destruir();
    throw error;
  }
}

/** Devuelve `montar`, que vuelve a medir y a pintar. */
function arrancar(
  raiz: HTMLElement,
  bajas: (() => void)[],
  { animarPortada = true }: Opciones,
): () => void {
  const $ = (s: string, r: ParentNode = raiz): HTMLElement => {
    const el = r.querySelector<HTMLElement>(s);
    if (!el) throw new Error(`Landing: falta ${s}`);
    return el;
  };
  const $$ = (s: string, r: ParentNode = raiz) => [
    ...r.querySelectorAll<HTMLElement>(s),
  ];
  const relojes = new Set<number>();
  bajas.push(() => relojes.forEach((t) => window.clearTimeout(t)));
  const oir = <E extends Event = Event>(
    el: EventTarget,
    evento: string,
    fn: (e: E) => void,
    op?: AddEventListenerOptions,
  ) => {
    el.addEventListener(evento, fn as EventListener, op);
    bajas.push(() => el.removeEventListener(evento, fn as EventListener, op));
  };
  const luego = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      relojes.delete(t);
      fn();
    }, ms);
    relojes.add(t);
  };

  let vivo = true;
  let raf = 0;
  let navRaf = 0;
  let heroRaf = 0;
  bajas.push(() => {
    vivo = false;
    [raf, navRaf, heroRaf].forEach((id) => cancelAnimationFrame(id));
  });

  let W = 0;
  let H = 0;
  let pad = 72;
  let gap = 40;
  let fs = 150;
  const fsDock = 44;
  let movil = false;
  let tableta = false;
  /** Tableta: altura desde la que corta el campo en los gastos, y la vigente. */
  let yc3 = 0;
  let ycEsc = 0;

  /* ---------- Piezas ---------- */
  const cont = $(".landing-cont");
  const nav = $(".landing-nav");
  const nTeal = $(".landing-n-teal");
  const pista = $(".landing-pista");
  const hero = $(".landing-hero");
  const H1 = {
    band: $(".landing-band", hero),
    seg: $$(".landing-band .landing-seg", hero),
    ans: $(".landing-ans", hero),
    cif: $(".landing-cifra", hero),
    copias: $$(".landing-copy", hero),
    ruta: $(".landing-ruta", hero),
    foto: $(".landing-foto", hero),
    flete: $(".landing-flete", hero),
    // Importes de los gastos: en la barra y en la fila de celular
    montos: EXPENSES.map(({ key }) => $$(`[data-monto="${key}"]`, hero)),
    rot: $(".landing-rot", hero),
    comidaSr: $(".landing-seg .landing-sr", hero),
    // Rótulos de la cifra: lo que quedó, flete y saldo
    lu: $(".landing-l-u", hero),
    lf: $(".landing-l-f", hero),
    ls: $(".landing-l-s", hero),
    tq: $(".landing-tq", hero),
    af: $(".landing-ans-flete", hero),
    pend: [".landing-p-diesel", ".landing-p-casetas", ".landing-p-comida"].map(
      (s) => $(s, hero),
    ),
    intro: $$(".landing-intro", hero),
    introTx: $(".landing-intro .landing-tx", hero),
    m: [0, 1, 2, 3].map((i) => $$(`.landing-m${i}`, hero)),
    // Hojas: viaje, factura, gastos y entrega
    hv: $(".landing-h-viaje", hero),
    hh: $(".landing-h-viaje .landing-hh", hero),
    hf: $(".landing-h-factura", hero),
    hg: $(".landing-h-gastos", hero),
    he: $(".landing-h-entrega", hero),
    g: $$(".landing-g", hero),
    cl: $(".landing-cl", hero),
    l1: $(".landing-l-ruta", hero),
    l2: $(".landing-l-llega", hero),
    pl: $(".landing-l-llega .landing-plate", hero),
    cal: $(".landing-calma", hero),
    fin: $(".landing-fin", hero),
  };
  const bloques = $$(".landing-bl");
  const dock = $(".landing-dock");
  const dks = $$(".landing-dk", dock);
  const dt = $(".landing-dt", dock);
  const dCif = $(".landing-cifra", dock);
  const flow = $(".landing-flow");
  const fFin = $(".landing-f-fin");
  const fCan = $(".landing-f-can");

  /**
   * Cifra con relevo r (0..1): una línea baja y cambia el importe. Nunca hay un
   * importe intermedio.
   */
  const cifra = (
    box: HTMLElement,
    a: string,
    b: string,
    r: number,
    ancho: number,
    cuerpo: number,
  ) => {
    const [A, B] = box.children as unknown as [HTMLElement, HTMLElement];
    const unica = r <= 0 || r >= 1;
    poner(A, r >= 1 ? b : a);
    poner(B, unica ? "" : b);
    A.style.clipPath = unica ? "none" : `inset(${r * 100}% -2% 0 -2%)`;
    B.style.clipPath = `inset(0 -2% ${(1 - r) * 100}% -2%)`;
    estirar(box, r >= 0.5 ? b : a, ancho, cuerpo);
  };
  /** Mueve la cifra al borde del corte y devuelve el ancho que le queda. */
  const campo = (corte: number) => {
    const x = corte * W + mix(pad, gap, clamp(corte / CORTES[4]));
    H1.ans.style.transform = `translateX(${x}px)`;
    return W - pad - x;
  };
  const rotulo = (k: "u" | "f" | "s" | "") => {
    opac(H1.lu, k === "u" ? 1 : 0);
    opac(H1.lf, k === "f" ? 1 : 0);
    opac(H1.ls, k === "s" ? 1 : 0);
  };

  /* ================= PORTADA: función pura de t en ms ================= */
  let tHero = Infinity;
  let corteHero = CORTES[4];
  let modo = "" as Modo | "";

  /** De izquierda a derecha; el margen deja ver la raya y el punto de Comida. */
  const descubrir = (t: number) =>
    H1.montos.forEach((els, i) => {
      const x = 1 - (1 - tramo(t, ...MONTOS[i])) ** 3;
      els.forEach((el) => {
        el.style.clipPath =
          x < 1 ? `inset(0 ${(1 - x) * 104 - 4}% -36px 0)` : "none";
      });
    });

  function setHero(t: number) {
    tHero = t;
    const q = sale(tramo(t, 500, 1500));
    const r = tramo(t, 560, 680);
    corteHero = CORTES[4] * q;
    hero.style.setProperty("--landing-cut", `${corteHero * 100}%`);
    hero.style.setProperty("--landing-yc", "0px");
    rotulo(r < 0.5 ? "f" : "u");
    H1.lf.style.display =
      movil || modo !== "escena" ? (r < 0.5 ? "inline" : "none") : "";
    if (movil) {
      H1.band.style.transform = `translateY(${(q - 1) * 100}%)`;
      H1.ans.style.transform = "none";
      opac(H1.af, r);
      cifra(H1.cif, SALDO[0], SALDO[4], r, W - 2 * pad, fs);
    } else {
      H1.band.style.transform = `translateX(${(corteHero - CORTES[4]) * W}px)`;
      H1.rot.style.transform = H1.band.style.transform;
      cifra(H1.cif, SALDO[0], SALDO[4], r, campo(corteHero), fs);
    }
    opac(H1.foto, tramo(t, 900, 1500));
    descubrir(t);
    navCorte();
  }

  /* ================= CUENTA: función pura de s, en svh (0..460) ================= */
  const texto = (
    els: HTMLElement[],
    s: number,
    [a, b, c, d]: readonly [number, number, number, number],
  ) => {
    const i = suave(tramo(s, a, b));
    const o = suave(tramo(s, c, d));
    els.forEach((el) => {
      opac(el, i * (1 - o));
      el.style.transform = `translateY(${(1 - i) * 24 - o * 24}px)`;
      ver(el, i > 0 && o < 1);
    });
  };
  const sube = (el: HTMLElement, i: number, extra = 0) => {
    ver(el, i > 0);
    el.style.transform = `translateY(calc(${(1 - i) * 104}% + ${extra}px))`;
  };
  const letrero = (
    el: HTMLElement,
    s: number,
    [a, b, c, d]: readonly [number, number, number, number],
  ) => {
    const i = sale(tramo(s, a, b));
    const o = suave(tramo(s, c, d));
    ver(el, i > 0 && o < 1);
    el.style.transform = `translate(${-o * 110}%, ${(1 - i) * 104}%)`;
  };

  let sAhora = 0;
  let corteEsc = CORTES[4];

  function setEscena(pedido: number) {
    const s = clamp(pedido, 0, FIN_CUENTA);
    sAhora = s;
    // 1. La portada se deshace: sale el texto y la cuenta vuelve a $29,500.00
    const deshace = s < 45;
    const u = suave(tramo(s, 16, 43));
    const fuera = suave(tramo(s, 0, 15));
    H1.copias.forEach((c) => {
      opac(c, 1 - fuera);
      c.style.transform = `translateY(${-24 * fuera}px)`;
      ver(c, fuera < 1);
    });
    opac(H1.ruta, 1 - fuera);
    opac(H1.foto, (1 - fuera) * tramo(tHero, 900, 1500));
    ver(H1.foto, fuera < 1);
    const ap = [
      ...GASTOS.map((g) => suave(tramo(s, ...g.ap))),
      suave(tramo(s, ...OPERADOR)),
    ];
    const corte = deshace
      ? corteHero * (1 - u)
      : ap.reduce((c, q, i) => c + q * (CORTES[i + 1] - CORTES[i]), 0);
    corteEsc = corte;
    H1.band.style.transform = deshace
      ? `translateX(${(corte - CORTES[4]) * W}px)`
      : "none";
    H1.rot.style.transform = H1.band.style.transform;
    H1.seg.forEach((el, i) => {
      el.style.transform = deshace
        ? "none"
        : `translateX(${(ap[i] - 1) * (CORTES[i + 1] - CORTES[i]) * W}px)`;
      ver(el, deshace || ap[i] > 0);
    });
    hero.style.setProperty("--landing-cut", `${corte * 100}%`);
    // En tableta el corte empieza debajo del texto en los gastos; en la entrega
    // sube hasta arriba, para que el letrero caiga sobre claro
    ycEsc =
      tableta && s > 210 ? yc3 * (1 - suave(tramo(s, 331, 344))) : 0;
    hero.style.setProperty("--landing-yc", `${ycEsc}px`);
    // 2. Saldo
    const ancho = campo(corte);
    if (deshace) {
      const r = tramo(u, 0.42, 0.58);
      cifra(H1.cif, SALDO[4], SALDO[0], tHero < 620 ? 1 : r, ancho, fs);
      rotulo(r < 0.5 && tHero >= 620 ? "u" : "f");
    } else {
      let k = 0;
      let r = 0;
      ap.forEach((q, i) => {
        if (q > 0) {
          k = i;
          r = tramo(q, 0.44, 0.56);
        }
      });
      cifra(H1.cif, SALDO[k], SALDO[k + 1], r, ancho, fs);
      rotulo(s >= 398 ? "" : k > 0 || r >= 0.5 || s > 145 ? "s" : "f");
    }
    opac(H1.tq, tramo(s, 400, 412));
    opac(H1.flete, 1 - fuera);
    ver(H1.flete, fuera < 1);
    descubrir(tHero);
    H1.montos.flat().forEach((el) => {
      opac(el, 1 - fuera);
      ver(el, fuera < 1);
    });
    ver(H1.comidaSr, fuera < 1);
    // 3. Gastos en revisión: huecos sobre la línea del flete, sin mover el saldo
    H1.pend.forEach((el, i) => {
      const n = sale(tramo(s, ...GASTOS[i].en));
      ver(el, n > 0 && ap[i] < 0.02);
      el.style.transform = `translateY(${(1 - n) * 104}%)`;
      el.style.clipPath = `inset(-2px -2px ${(1 - n) * 104}% -2px)`;
    });
    // 4. Textos
    H1.intro.forEach((el) => {
      const o = suave(tramo(s, 80, 87));
      opac(el, suave(tramo(s, 34, 37)) * (1 - o));
      el.style.transform = `translateY(${(1 - sale(tramo(s, 34, 46))) * 24 - o * 24}px)`;
      ver(el, s > 34 && o < 1);
    });
    opac(H1.introTx, suave(tramo(s, 42, 46)));
    texto(H1.m[0], s, [87, 94, 138, 145]);
    texto(H1.m[1], s, [145, 152, 203, 210]);
    texto(H1.m[2], s, [210, 217, 324, 331]);
    texto(H1.m[3], s, [331, 338, 389, 395]);
    // 5. Hojas: salen de la ranura que forma la línea del flete. En la entrada
    // solo asoma la cabecera
    const hojaH = H1.hv.offsetHeight || 342;
    const asoma = (H1.hh.offsetHeight + 4) / hojaH;
    const vF = suave(tramo(s, 203, 213));
    const hv =
      (sale(tramo(s, 46, 58)) * asoma +
        (1 - asoma) * sale(tramo(s, 86, 100))) *
      (1 - suave(tramo(s, 145, 155)));
    sube(H1.hv, hv);
    if (hv > 0 && hv < 1) {
      H1.hv.style.transform = `translateY(${(1 - hv) * 100}%)`;
    }
    sube(H1.hf, sale(tramo(s, 146, 164)) * (1 - vF));
    // En el timbrado la cifra se cubre y la franja lo dice con palabras; vuelve
    // cuando hay un gasto que descontar
    const fueraN = suave(tramo(s, 145, 149));
    const vuelve = sale(tramo(s, 210, 218));
    const n = s < 180 ? 1 - fueraN : vuelve;
    const qc = suave(tramo(s, 149, 153)) * (1 - suave(tramo(s, 206, 210)));
    H1.cif.style.clipPath =
      n < 1 ? `inset(-20% ${-n * ancho}px -30% -4px)` : "none";
    ver(H1.cif, n > 0);
    if (s > 145 && s < 218) {
      opac(H1.ls, s < 180 ? 0 : n);
      opac(H1.lf, s < 180 ? n : 0);
    }
    opac(H1.cal, qc);
    ver(H1.cal, qc > 0);
    // Letreros: suben de la línea del flete y se van por la izquierda, porque el
    // viaje avanza
    letrero(H1.l1, s, [96, 112, 138, 147]);
    letrero(H1.l2, s, [333, 346, 389, 397]);
    H1.pl.style.transform = `rotate(${(1 - sale(tramo(s, 340, 350))) * -7}deg)`;
    const gF = suave(tramo(s, 324, 333));
    sube(
      H1.hg,
      sale(tramo(s, 212, 224)) * (1 - gF),
      gF * 96 * (tableta ? 1 : 0),
    );
    H1.hg.style.clipPath =
      tableta && gF > 0 ? `inset(0 0 ${gF * 60}% 0)` : "none";
    H1.g.forEach((g, i) =>
      g.classList.toggle("landing-pendiente", s < GASTOS[i].ap[0]),
    );
    sube(
      H1.he,
      sale(tramo(s, 333, 346)) * (1 - suave(tramo(s, 390, 398))),
    );
    // 6. Cierre
    texto([H1.cl], s, [397, 402, 900, 901]);
    texto([H1.fin], s, [404, 416, 900, 901]);
    navCorte();
  }

  const limpiarEscena = () => {
    [
      H1.band,
      H1.ruta,
      H1.foto,
      H1.flete,
      H1.ans,
      H1.l1,
      H1.l2,
      H1.pl,
      H1.cal,
      H1.cif,
      H1.ls,
      H1.lf,
      H1.rot,
      H1.comidaSr,
      ...H1.montos.flat(),
      ...H1.copias,
      ...H1.seg,
    ].forEach((el) => {
      el.style.opacity = "";
      el.style.transform = "";
      el.style.visibility = "";
      el.style.clipPath = "";
    });
  };

  /* ================= CUENTA EN CELULAR: función pura de s (0..4 gastos) ================= */
  function setFlujo(s: number, vista: boolean) {
    bloques.forEach((b, i) =>
      b.classList.toggle("landing-pendiente", i < 3 && s < i + 0.5),
    );
    const i = Math.min(3, Math.floor(s));
    const q = suave(clamp(s - i));
    const corte = mix(CORTES[i], CORTES[i + 1], q);
    dks.forEach((d, j) => {
      const v = j < i ? 1 : j === i ? q : 0;
      d.style.transform = `translateX(${(v - 1) * (CORTES[j + 1] - CORTES[j]) * W}px)`;
      d.style.visibility = v > 0 ? "inherit" : "hidden";
    });
    const x = corte * W + mix(pad, 12, corte / CORTES[4]);
    dt.style.transform = `translateX(${x}px)`;
    cifra(
      dCif,
      SALDO[i],
      SALDO[i + 1],
      tramo(q, 0.44, 0.56),
      W - x - 14,
      fsDock,
    );
    dock.classList.toggle("landing-fuera", !vista);
  }

  /* ================= Barra: entera durante la cuenta; toma el corte cuando ya no parte enlaces ================= */
  let navMix = 1;
  let navMeta = 1;
  let navT = 0;
  const llamada = $(".landing-llamada");
  /** El campo teal de la llamada empieza en 5/9 del ancho; al enviar lo cubre todo. */
  const corteLlamada = () => ("exitosa" in llamada.dataset ? 0 : 0.555556);

  function navCorte() {
    if (movil) {
      nav.classList.toggle(
        "landing-sobre",
        hero.getBoundingClientRect().bottom > 56,
      );
      return;
    }
    const h = nav.offsetHeight;
    const enCuenta = modo === "escena" && sAhora > 0;
    const limite = CORTES[tableta ? 4 : 2] - 0.003;
    const metaNav = !enCuenta || (corteEsc >= limite && ycEsc < 72) ? 1 : 0;
    if (metaNav !== navMeta) {
      navMeta = metaNav;
      navT = performance.now();
      if (!navRaf) navRaf = requestAnimationFrame(pasoNav);
    }
    const cEsc = (enCuenta ? corteEsc : corteHero) * navMix;
    const pts = ["100% 0", `100% ${h}px`];
    const izq: [number, number, number][] = [];
    const arriba = nav.getBoundingClientRect().top;
    const campos: [HTMLElement, number][] = [
      [hero, cEsc],
      [llamada, corteLlamada()],
    ];
    campos.forEach(([el, c]) => {
      const b = el.getBoundingClientRect();
      const y0 = Math.max(0, b.top - arriba);
      const y1 = Math.min(h, b.bottom - arriba);
      if (y1 > y0) izq.push([y0, y1, c]);
    });
    izq.sort((a, b) => b[0] - a[0]);
    let y = h;
    izq.forEach(([a, b, c]) => {
      if (b < y) pts.push(`100% ${y}px`, `100% ${b}px`);
      pts.push(`${c * 100}% ${b}px`, `${c * 100}% ${a}px`);
      y = a;
    });
    if (y > 0) pts.push(`100% ${y}px`);
    nTeal.style.clipPath = `polygon(${pts.join(",")})`;
  }
  function pasoNav(ahoraMs: number) {
    navRaf = 0;
    const x = tramo(ahoraMs - navT, 0, 160);
    navMix = navMeta ? sale(x) : 1 - sale(x);
    navCorte();
    if (x < 1) navRaf = requestAnimationFrame(pasoNav);
  }

  /* ================= Modos y medidas ================= */
  const mq = (s: string) => window.matchMedia(s);
  const reduce = mq("(prefers-reduced-motion: reduce)");
  const ancho = mq("(min-width:760px)");
  const escritorio = mq("(min-width:1200px)");
  const cabe = mq(CABE_ESCENA);
  let quieto = false;
  let meta = 0;
  let ahora = -1;
  const faqs = $$(".landing-faq") as HTMLDetailsElement[];

  function montar() {
    if (!vivo) return;
    W = cont.clientWidth;
    H = window.innerHeight;
    movil = !ancho.matches;
    tableta = !movil && !escritorio.matches;
    const alto = H > 1500;
    const m: Modo = movil
      ? "flujo"
      : cabe.matches && !alto && !reduce.matches
        ? "escena"
        : "apilado";
    quieto = reduce.matches || alto;
    const cambia = m !== modo;
    modo = m;
    (["escena", "apilado", "flujo"] as const).forEach((k) =>
      raiz.classList.toggle(`landing-m-${k}`, k === m),
    );
    raiz.classList.toggle("landing-quieto", quieto || m === "apilado");
    if (cambia) {
      menu(false);
      limpiarEscena();
      // En celular las preguntas se pliegan; en ancho van todas abiertas. Aquí
      // sin la animación de altura: movería la llegada a `#contacto`
      faqs.forEach((d, i) => {
        const resumen = d.firstElementChild as HTMLElement;
        d.style.setProperty("interpolate-size", "numeric-only");
        d.open = !movil || i === 2;
        resumen.tabIndex = movil ? 0 : -1;
        resumen.style.pointerEvents = movil ? "" : "none";
      });
      void raiz.offsetHeight;
      faqs.forEach((d) => d.style.removeProperty("interpolate-size"));
    }
    // Medidas reales de la hoja de estilos, sin crear elementos
    const cc = getComputedStyle(H1.cif);
    pad = movil
      ? 24
      : parseFloat(
          getComputedStyle($(".landing-cont .landing-copy")).left,
        );
    gap = tableta ? 24 : 40;
    fs = parseFloat(cc.fontSize);
    if (tableta && m === "escena") {
      const gastos = H1.m[2][1];
      const l = $(".landing-lado", gastos);
      const t = l.offsetTop + l.offsetHeight + gastos.offsetTop + 12;
      const linea = hero.offsetHeight - H1.band.offsetHeight;
      yc3 = Math.max(t, linea - 96 - H1.hg.offsetHeight - 24);
      hero.style.setProperty("--landing-hv", `${H1.hv.offsetHeight}px`);
      hero.style.setProperty("--landing-he", `${H1.he.offsetHeight}px`);
    }
    $$(".landing-cuadros .landing-cifra").forEach((el) => {
      const esc = el.closest<HTMLElement>(".landing-esc")!;
      const corte = CORTES[Number(esc.dataset.corte)];
      const x = corte * W + mix(pad, gap, corte / CORTES[4]);
      el.parentElement!.style.transform = `translateX(${x}px)`;
      esc.style.setProperty("--landing-cut", `${corte * 100}%`);
      if (m === "apilado") {
        estirar(
          el,
          el.dataset.saldo ?? "",
          W - pad - x,
          parseFloat(getComputedStyle(el).fontSize),
        );
      }
    });
    if (m === "flujo" || m === "apilado") {
      bloques.forEach((b) => b.classList.remove("landing-pendiente"));
    }
    if (quieto || m === "apilado") {
      entradas.forEach(quitarEntrada);
      lecturas(cambia || zonaOn < 0 ? -1 : zonaOn);
    } else {
      lecturas(zonaOn < 0 ? 0 : zonaOn);
    }
    setHero(tHero);
    ahora = -1;
    alScroll();
  }

  /* La página se desplaza normal; solo el dibujo alcanza al scroll con un amortiguado corto */
  const anclado = () =>
    clamp((-pista.getBoundingClientRect().top / H) * 100, 0, FIN_CUENTA);

  function alScroll() {
    if (!vivo) return;
    if (modo === "escena") {
      meta = anclado();
      if (meta > 0 && tHero < FIN_PORTADA) terminarHero();
      if (ahora < 0) {
        ahora = meta;
        setEscena(ahora);
        if (ahora === 0) setHero(tHero);
      }
      if (!raf && ahora !== meta) raf = requestAnimationFrame(paso);
      navCorte();
      return;
    }
    if (tHero < FIN_PORTADA && !quieto && window.scrollY > 40) terminarHero();
    navCorte();
    if (modo !== "flujo" || quieto) return;
    const y = H * 0.62;
    const s = bloques.reduce(
      (total, b) => total + tramo(y - b.getBoundingClientRect().top, 0, 120),
      0,
    );
    setFlujo(
      s,
      fFin.getBoundingClientRect().top > H - 92 &&
        fCan.getBoundingClientRect().top < H * 0.7,
    );
    let on = 0;
    pregs.forEach((p, i) => {
      if (p.getBoundingClientRect().top < H * 0.5) on = i;
    });
    if (on !== zonaOn) lecturas(on);
  }
  function paso() {
    raf = 0;
    const d = meta - ahora;
    ahora = Math.abs(d) < 0.15 ? meta : ahora + d * 0.24;
    setEscena(ahora);
    if (ahora !== meta) raf = requestAnimationFrame(paso);
  }

  /* ================= Entradas únicas: cada pieza al cruzar el 82 % de la ventana, o si ya quedó arriba ================= */
  const entradas = $$("[data-entra]");
  const quitarEntrada = (el: Element) => el.classList.remove("landing-antes");
  const mirar = new IntersectionObserver(
    (vistas) =>
      vistas.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        mirar.unobserve(target);
        if (!target.classList.contains("landing-antes")) return;
        target.classList.add("landing-entra");
        quitarEntrada(target);
        luego(() => target.classList.remove("landing-entra"), 1000);
      }),
    { rootMargin: "1000000px 0px -18% 0px" },
  );
  bajas.push(() => mirar.disconnect());

  /* ================= Tres lecturas ================= */
  const lec = $(".landing-lec");
  const pregs = $$(".landing-preg", lec);
  const zonas = $$(".landing-zona", lec);
  const luz = $(".landing-luz", lec);
  let zonaOn = -1;

  /** Alumbra una zona; -1 las muestra todas. */
  function lecturas(i: number) {
    zonaOn = i;
    lec.classList.toggle("landing-una", i >= 0);
    lec.classList.toggle("landing-todas", i < 0);
    pregs.forEach((p, k) => {
      p.setAttribute("aria-pressed", String(k === i));
      p.classList.toggle("landing-on", k === i);
      zonas[k].classList.toggle("landing-on", k === i);
    });
    if (i < 0) {
      luz.style.clipPath = "inset(0)";
      return;
    }
    const z = zonas[i];
    const desde = movil ? pregs[i] : z;
    const x = z.offsetLeft - luz.offsetLeft;
    const y = desde.offsetTop - luz.offsetTop;
    const fin = z.offsetTop + z.offsetHeight - luz.offsetTop;
    luz.style.clipPath = `inset(${y}px ${luz.offsetWidth - x - z.offsetWidth}px ${luz.offsetHeight - fin}px ${x}px)`;
  }
  const FLECHAS: Record<string, number> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
  };
  pregs.forEach((p, i) => {
    oir(p, "click", () => lecturas(i));
    oir<KeyboardEvent>(p, "keydown", (e) => {
      const d = FLECHAS[e.key];
      if (!d) return;
      e.preventDefault();
      const k = (i + d + 3) % 3;
      pregs[k].focus();
      lecturas(k);
    });
  });

  /* ================= Menú, enlaces y capas gemelas ================= */
  const boton = $(".landing-n-ink .landing-menu");
  const panel = $(".landing-panel");
  const menus = $$(".landing-menu");
  const rotulos = {
    abrir: boton.getAttribute("aria-label") ?? "",
    cerrar: boton.dataset.cerrar ?? "",
  };
  function menu(on: boolean) {
    panel.hidden = !on;
    menus.forEach((b) => b.classList.toggle("landing-abierto", on));
    boton.setAttribute("aria-expanded", String(on));
    boton.setAttribute("aria-label", on ? rotulos.cerrar : rotulos.abrir);
  }
  oir(boton, "click", () => menu(panel.hidden));
  oir(panel, "click", () => menu(false));
  oir<KeyboardEvent>(nav, "keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      menu(false);
      boton.focus();
    }
  });
  oir<FocusEvent>(nav, "focusout", (e) => {
    const hacia = e.relatedTarget as Node | null;
    if (!panel.hidden && hacia && !nav.contains(hacia)) menu(false);
  });
  oir<MouseEvent>(raiz, "click", (e) => {
    const a = (e.target as Element).closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = a.getAttribute("href")!.slice(1);
    const destino = id && raiz.querySelector<HTMLElement>(`#${id}`);
    if (!destino) return;
    const cinta = movil && !quieto && id !== "inicio" ? 56 : 0;
    // En celular la cuenta no está en la pista: empieza en su propio flujo
    const pieza = id === "cuenta" && movil ? flow : destino;
    const y = pieza.getBoundingClientRect().top + window.scrollY - cinta;
    window.scrollTo({
      top: id === "inicio" ? 0 : y,
      behavior: quieto ? "auto" : "smooth",
    });
    if (destino.matches("section,main")) {
      destino.tabIndex = -1;
      destino.focus({ preventScroll: true });
    }
  });
  /** La copia teal de un control muestra el cursor y el foco de la que se usa. */
  const espejo = (e: Event, clase: "landing-hv" | "landing-fv", on: boolean) => {
    const k = (e.target as Element).closest<HTMLElement>("[data-m]");
    if (!k) return;
    const prende =
      on && (clase !== "landing-fv" || k.matches(":focus-visible"));
    $$(`[data-m="${k.dataset.m}"]`).forEach((x) =>
      x.classList.toggle(clase, prende),
    );
  };
  oir(raiz, "pointerover", (e) => espejo(e, "landing-hv", true));
  oir(raiz, "pointerout", (e) => espejo(e, "landing-hv", false));
  oir(raiz, "focusin", (e) => espejo(e, "landing-fv", true));
  oir(raiz, "focusout", (e) => espejo(e, "landing-fv", false));
  // El texto de la portada se retira al bajar: si el foco vuelve a él, la página
  // vuelve con él
  oir(H1.copias[0], "focusin", () => {
    if (modo === "escena" && meta > 8) window.scrollTo({ top: 0 });
  });

  /* ================= Arranque ================= */
  function terminarHero() {
    cancelAnimationFrame(heroRaf);
    heroRaf = 0;
    tHero = Infinity;
    if (!(sAhora > 0 && modo === "escena")) setHero(Infinity);
    corteHero = CORTES[4];
  }
  const animar =
    animarPortada && !reduce.matches && window.scrollY < window.innerHeight * 0.4;
  tHero = animar ? 0 : Infinity;
  montar();
  if (animar) {
    const empezar = () => {
      if (!vivo || tHero !== 0) return;
      const inicio = performance.now();
      const cuadro = (n: number) => {
        if (tHero === Infinity) return;
        const t = Math.max(0, n - inicio);
        if (t < FIN_PORTADA) {
          setHero(t);
          heroRaf = requestAnimationFrame(cuadro);
        } else {
          setHero(Infinity);
        }
      };
      heroRaf = requestAnimationFrame(cuadro);
    };
    void document.fonts
      .load('800 100px "Anybody Variable"')
      .then(empezar, empezar);
  }
  oir(window, "scroll", alScroll, { passive: true });
  const mostrarTodo = () => entradas.forEach(quitarEntrada);
  oir(window, "error", mostrarTodo);
  oir(window, "beforeprint", mostrarTodo);
  oir(raiz, "focusin", (e) => {
    const oculto = (e.target as Element).closest(".landing-antes");
    if (oculto) quitarEntrada(oculto);
  });
  void document.fonts.ready.then(() => {
    if (vivo && !movil) lecturas(zonaOn);
  });
  oir(window, "resize", montar);
  oir(reduce, "change", montar);

  // Al final: lo que falle antes de aquí deja la página completa a la vista
  if (!raiz.classList.contains("landing-quieto")) {
    entradas.forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight * 0.7) {
        el.classList.add("landing-antes");
        mirar.observe(el);
      }
    });
  }
  return montar;
}
