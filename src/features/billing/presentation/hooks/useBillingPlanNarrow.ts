import { useCallback, useLayoutEffect, useState } from "react";

/** Ancho útil bajo el cual «Tu plan» apila la tabla (VIS P1-1). */
export const BILLING_PLAN_NARROW_PX = 618;

/**
 * Mide el contenedor, no la ventana: con menú lateral entre 768 y 1279
 * la tabla tampoco cabe. En pruebas el ancho suele ser 0 y se queda la tabla.
 * El ref es callback para reenganchar cuando el nodo aparece tras la carga.
 */
export function useBillingPlanNarrow() {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);

  const ref = useCallback((el: HTMLDivElement | null) => {
    setNode(el);
  }, []);

  useLayoutEffect(() => {
    if (!node) return;

    const read = () => {
      const width = node.getBoundingClientRect().width || node.clientWidth;
      setNarrow(width > 0 && width < BILLING_PLAN_NARROW_PX);
    };

    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { ref, narrow };
}
