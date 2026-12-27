import { useCallback, useRef, useState } from "react";
import type { AuthFunnelErrorState } from "./AuthFunnelError";

/** Estado de `AuthFunnelError`: numera cada aviso para poder repetirlo. */
export function useAuthFunnelError() {
  const [error, setErrorState] = useState<AuthFunnelErrorState>(null);
  const attempt = useRef(0);

  const setError = useCallback((message: string | null) => {
    attempt.current += 1;
    setErrorState(message ? { message, attempt: attempt.current } : null);
  }, []);

  return [error, setError] as const;
}
