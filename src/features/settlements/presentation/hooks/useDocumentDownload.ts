import { useRef, useState } from "react";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";

/**
 * Descarga de documentos: una a la vez por control, con error en toast.
 * El ref bloquea el segundo clic antes de que React pinte el estado de carga.
 */
export function useDocumentDownload<K extends string>() {
  const { toast } = useToast();
  const inFlight = useRef(false);
  const [pending, setPending] = useState<K | null>(null);

  const download = async (
    kind: K,
    request: () => Promise<void>,
    errorTitle: string,
  ): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(kind);
    try {
      await request();
    } catch (error) {
      toast({
        title: errorTitle,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  };

  return { pending, download };
}
