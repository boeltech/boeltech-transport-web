import { useCallback, useEffect, useRef, useState } from "react";

import type { MatrixSegmentInput } from "@shared/geolocation/contracts/geoPorts";

import {
  lookupSegmentDistances,
  segmentPairKey,
  type SegmentDistanceResults,
} from "../segmentDistanceLookup";

/** Evita consultar por cada tecla al escribir coordenadas. */
const SETTLE_MS = 300;

/**
 * Distancias de los tramos en pantalla. Cada respuesta queda ligada a su pareja:
 * si el lugar cambió mientras se consultaba, la anterior no se muestra ni se usa.
 */
export function useSegmentDistances(segments: readonly MatrixSegmentInput[]) {
  const [known, setKnown] = useState<SegmentDistanceResults>(() => new Map());
  const knownRef = useRef(known);

  /** Devuelve lo que ya se tiene y consulta solo lo que falta. */
  const resolve = useCallback(
    async (
      wanted: readonly MatrixSegmentInput[],
    ): Promise<SegmentDistanceResults> => {
      const missing = wanted.filter(
        (segment) => !knownRef.current.has(segmentPairKey(segment)),
      );
      if (missing.length > 0) {
        const found = await lookupSegmentDistances(missing);
        knownRef.current = new Map([...knownRef.current, ...found]);
        setKnown(knownRef.current);
      }
      return new Map(
        wanted.map((segment) => {
          const key = segmentPairKey(segment);
          return [key, knownRef.current.get(key)!] as const;
        }),
      );
    },
    [],
  );

  const segmentsRef = useRef(segments);
  useEffect(() => {
    segmentsRef.current = segments;
  });
  const signature = segments.map(segmentPairKey).join("|");

  useEffect(() => {
    if (!signature) return;
    const timer = setTimeout(() => {
      void resolve(segmentsRef.current);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [signature, resolve]);

  return {
    results: known,
    isCalculating: segments.some(
      (segment) => !known.has(segmentPairKey(segment)),
    ),
    resolve,
  };
}
