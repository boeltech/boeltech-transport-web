import { useEffect, useState, type CSSProperties } from "react";

/** Celular: el teclado encoge el área visible, no la ventana. */
const MOBILE_QUERY = "(max-width: 639px)";
/** Menos que esto es la barra del navegador, no el teclado. */
const KEYBOARD_MIN_PX = 80;

function readVisibleArea(): { top: number; height: number } | null {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1.01) return null;
  if (!window.matchMedia(MOBILE_QUERY).matches) return null;
  if (window.innerHeight - viewport.height < KEYBOARD_MIN_PX) return null;
  return {
    top: Math.round(viewport.offsetTop),
    height: Math.round(viewport.height),
  };
}

/**
 * Estilo para que la hoja ocupe solo lo que deja libre el teclado del celular.
 * Sin teclado (o en escritorio) devuelve `undefined` y la hoja no cambia.
 */
export function useVisibleSheetArea(): CSSProperties | undefined {
  const [area, setArea] = useState(readVisibleArea);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () =>
      setArea((previous) => {
        const next = readVisibleArea();
        return previous?.top === next?.top && previous?.height === next?.height
          ? previous
          : next;
      });
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  const top = area?.top;
  const height = area?.height;
  return height === undefined ? undefined : { top, bottom: "auto", height };
}

/** Sube el campo enfocado, con su error, hasta que quede sobre los botones. */
export function revealFocusedField(container: HTMLElement | null) {
  const active = document.activeElement;
  if (!container || !active || !container.contains(active)) return;
  const field = active.closest("[data-sheet-field]") ?? active;
  field.scrollIntoView?.({ block: "nearest" });
}
