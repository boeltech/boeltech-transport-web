import { useContext, useLayoutEffect } from "react";
import { ThemeContext } from "@/app/providers/ThemeProvider";

/**
 * Documento en claro para todos mientras el componente esté montado, también
 * para quien eligió oscuro (D-M8, `/welcome`). No guarda ni pisa la preferencia:
 * al desmontar vuelve la que tenía.
 */
export function useForcedLight(): void {
  const setForcedMode = useContext(ThemeContext)?.setForcedMode;

  useLayoutEffect(() => {
    if (!setForcedMode) return;
    setForcedMode("light");
    return () => setForcedMode(null);
  }, [setForcedMode]);
}
