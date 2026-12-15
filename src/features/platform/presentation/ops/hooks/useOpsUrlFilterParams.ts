import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export type UseOpsUrlFilterParamsOptions = {
  /**
   * Si true, usa `history.replaceState` (típico en filtros de listado).
   * Default false para no cambiar el historial de pantallas que ya hacen push.
   */
  replace?: boolean;
};

/**
 * Lectura/escritura de filtros en URLSearchParams con invariante de paginación:
 * al setear o borrar cualquier clave distinta de `page`, se elimina `page`
 * (vuelve al default implícito = 1).
 */
export function useOpsUrlFilterParams(options: UseOpsUrlFilterParamsOptions = {}) {
  const { replace = false } = options;
  const [searchParams, setSearchParams] = useSearchParams();

  const setParam = useCallback(
    (key: string, value: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value == null || value === "") next.delete(key);
          else next.set(key, value);
          if (key !== "page") next.delete("page");
          return next;
        },
        { replace },
      );
    },
    [replace, setSearchParams],
  );

  return { searchParams, setSearchParams, setParam };
}
