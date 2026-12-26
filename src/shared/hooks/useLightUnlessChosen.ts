import { useContext, useLayoutEffect } from "react";
import { ThemeContext } from "@/app/providers/ThemeProvider";

/**
 * Abre en claro mientras el componente esté montado, solo para quien no ha
 * elegido tema. No guarda preferencia; al desmontar vuelve el modo por omisión.
 */
export function useLightUnlessChosen(): void {
  const setUnchosenMode = useContext(ThemeContext)?.setUnchosenMode;

  useLayoutEffect(() => {
    if (!setUnchosenMode) return;
    setUnchosenMode("light");
    return () => setUnchosenMode(null);
  }, [setUnchosenMode]);
}
