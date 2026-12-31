/** Comprueba en el SAT, una vez por RFC, el complemento que la consola emitió para ese pago. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCheckPlatformExternalClose } from "../../application/hooks/usePlatformSaasCfdi";
import type { ExternalCloseSatResult } from "../../domain/externalClose";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";

interface SatCheck {
  status: "checking" | ExternalCloseSatResult;
  uuid: string | null;
}

/** `receiverRfc` es `null` si no hay nada que comprobar. */
export function useExternalCloseSatCheck(cfdiId: string, receiverRfc: string | null) {
  const queryClient = useQueryClient();
  const { mutateAsync } = useCheckPlatformExternalClose();
  const [checks, setChecks] = useState<Record<string, SatCheck>>({});
  const started = useRef(new Set<string>());
  const wanted = useRef<string | null>(null);

  const check = useCallback(
    async (rfc: string) => {
      const save = (result: SatCheck) => setChecks((all) => ({ ...all, [rfc]: result }));
      started.current.add(rfc);
      save({ status: "checking", uuid: null });
      try {
        const { preview, result, uuid } = await mutateAsync({ cfdiId, receiverRfc: rfc });
        // Ya se escribió otro RFC o se cerró la hoja: si vuelve, se comprueba otra vez.
        if (wanted.current !== rfc) {
          started.current.delete(rfc);
          return;
        }
        queryClient.setQueryData(platformSaasCfdiQueryKeys.externalClose(cfdiId), preview);
        save({ status: result, uuid });
      } catch {
        save({ status: "unconfirmed", uuid: null });
      }
    },
    [cfdiId, mutateAsync, queryClient],
  );

  useEffect(() => {
    wanted.current = receiverRfc;
    if (receiverRfc && !started.current.has(receiverRfc)) void check(receiverRfc);
    return () => {
      wanted.current = null;
    };
  }, [receiverRfc, check]);

  if (!receiverRfc) return null;
  const { status, uuid } = checks[receiverRfc] ?? { status: "checking", uuid: null };
  return { status, uuid, retry: () => void check(receiverRfc) };
}
