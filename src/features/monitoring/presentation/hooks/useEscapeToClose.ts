import { useEffect, type RefObject } from "react";

const TEXT_FIELD = "input, textarea, select, [contenteditable]";

/** Esc cierra la ficha desde cualquier punto de la página, salvo al escribir. */
export function useEscapeToClose(
  rootRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
): void {
  // En el documento: un clic en una zona vacía saca el foco de la página.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ya lo usó otro overlay (menú, ayuda, diálogo).
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const { target } = event;
      if (!(target instanceof Element) || target.closest(TEXT_FIELD)) return;
      const isUnfocused =
        target === document.body || target === document.documentElement;
      if (isUnfocused || rootRef.current?.contains(target)) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });
}
