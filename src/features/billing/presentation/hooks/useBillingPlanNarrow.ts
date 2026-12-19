import { useLayoutEffect, useRef, useState } from "react";

/** Ancho útil bajo el cual «Tu plan» apila la tabla (VIS P1-1). */
export const BILLING_PLAN_NARROW_PX = 618;

/**
 * Mide el contenedor, no la ventana: con menú lateral entre 768 y 1279
 * la tabla tampoco cabe. En pruebas el ancho suele ser 0 y se queda la tabla.
 */
export function useBillingPlanNarrow() {
  const ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const read = () => {
      const width = el.getBoundingClientRect().width || el.clientWidth;
      setNarrow(width > 0 && width < BILLING_PLAN_NARROW_PX);
    };

    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, narrow };
}
