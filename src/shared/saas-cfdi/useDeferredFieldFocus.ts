/**
 * Foco al primer campo con error **cuando termina el envío** (VIS P1-2 · F8b).
 *
 * El `onError` de la mutación corre mientras `isPending` sigue en true: si los inputs
 * están `disabled` durante el envío, `setError(..., { shouldFocus })` no puede enfocar
 * y el foco cae a `<body>`, fuera del diálogo. Este hook guarda el campo pedido y lo
 * enfoca en cuanto `busy` vuelve a false (o al instante si ya no hay envío).
 */
import { useCallback, useEffect, useRef, useState } from "react";

export function useDeferredFieldFocus<F extends string>(
  setFocus: (name: F) => void,
  busy: boolean,
): (field: F) => void {
  const pending = useRef<F | null>(null);
  const busyRef = useRef(busy);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    busyRef.current = busy;
    if (busy || pending.current == null) return;
    const field = pending.current;
    pending.current = null;
    setFocus(field);
  }, [busy, request, setFocus]);

  return useCallback(
    (field: F) => {
      if (!busyRef.current) {
        pending.current = null;
        setFocus(field);
        return;
      }
      pending.current = field;
      setRequest((n) => n + 1);
    },
    [setFocus],
  );
}
