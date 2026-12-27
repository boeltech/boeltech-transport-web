import { useLayoutEffect } from "react";
import { landingCopy } from "./landingCopy";

/** `--landing-canvas`: el color del navegador en celular. */
const THEME_COLOR = "#F5F7F9";

function meta(name: string): { el: HTMLMetaElement; created: boolean } {
  const found = document.querySelector<HTMLMetaElement>(
    `meta[name="${name}"]`,
  );
  if (found) return { el: found, created: false };
  const el = document.createElement("meta");
  el.name = name;
  document.head.appendChild(el);
  return { el, created: true };
}

/**
 * Título, descripción y color del navegador mientras la landing está montada.
 * Al salir vuelve lo que tenía el ERP.
 */
export function useLandingHead(): void {
  useLayoutEffect(() => {
    const previousTitle = document.title;
    document.title = landingCopy.head.title;
    const restore = [
      ["description", landingCopy.head.description] as const,
      ["theme-color", THEME_COLOR] as const,
    ].map(([name, content]) => {
      const { el, created } = meta(name);
      const previous = el.content;
      el.content = content;
      return () => (created ? el.remove() : void (el.content = previous));
    });

    return () => {
      document.title = previousTitle;
      restore.forEach((undo) => undo());
    };
  }, []);
}
