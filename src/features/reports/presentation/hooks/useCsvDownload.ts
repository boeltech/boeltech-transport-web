import { useCallback, useEffect, useRef, useState } from "react";

/** Resultado de preparar un archivo: se descargó, no hay filas o falló. */
export type CsvDownloadOutcome = "downloaded" | "empty" | "failed";

export type CsvDownloadStatus = "idle" | "preparing" | "empty" | "failed";

export interface CsvDownload {
  status: CsvDownloadStatus;
  start: () => Promise<void>;
}

/**
 * Estado de una descarga que se pide al pulsar su botón.
 * `requestKey` identifica lo pedido (filtros, periodo): al cambiar se borra el
 * «sin datos» o la falla, y una respuesta de lo anterior ya no se muestra.
 */
export function useCsvDownload(
  requestKey: string,
  prepare: () => Promise<CsvDownloadOutcome>,
): CsvDownload {
  const [isPreparing, setIsPreparing] = useState(false);
  const [notice, setNotice] = useState<"empty" | "failed" | null>(null);
  const [noticeKey, setNoticeKey] = useState(requestKey);
  const latestKey = useRef(requestKey);

  useEffect(() => {
    latestKey.current = requestKey;
  }, [requestKey]);

  if (noticeKey !== requestKey) {
    setNoticeKey(requestKey);
    setNotice(null);
  }

  const start = useCallback(async () => {
    setNotice(null);
    setIsPreparing(true);
    let outcome: CsvDownloadOutcome;
    try {
      outcome = await prepare();
    } catch {
      outcome = "failed";
    }
    setIsPreparing(false);
    if (outcome !== "downloaded" && latestKey.current === requestKey) {
      setNotice(outcome);
    }
  }, [prepare, requestKey]);

  return { status: isPreparing ? "preparing" : (notice ?? "idle"), start };
}
