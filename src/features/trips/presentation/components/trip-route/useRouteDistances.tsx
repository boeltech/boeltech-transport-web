import { useCallback, useEffect, useId, useRef, useState } from "react";

import type { CreateStopInput } from "@features/trips/domain";
import {
  lookupSegmentDistances,
  type SegmentDistanceResults,
} from "@shared/geolocation";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button } from "@shared/ui/button";

import { tripDetailCopy } from "../../copy";
import { ManualDistanceQuestions } from "./ManualDistanceQuestions";
import { savedDistancesNote } from "./segmentDistanceMessages";
import {
  applySegmentDistances,
  askedSegments,
  planSegmentDistances,
  segmentsToQuery,
  type AskedSegmentDistance,
  type KeptManualSegments,
} from "./segmentDistances";

const copy = tripDetailCopy.route;

/** Lo que el panel de parada ya consultó y preguntó. */
export type AnsweredDistances = {
  readonly results: SegmentDistanceResults;
  readonly kept: KeptManualSegments;
  /** Guardó sin alcanzar a ver el resultado: se dice en el aviso. */
  readonly unseen?: boolean;
};

type OpenQuestion = {
  asked: AskedSegmentDistance[];
  results: SegmentDistanceResults;
  kept: KeptManualSegments;
};

/**
 * Pone los km a una ruta antes de guardarla: consulta los tramos nuevos y pregunta
 * por los que tenían km a mano. `null` si se canceló; entonces no se guarda nada.
 */
export function useRouteDistances() {
  const [isCalculating, setIsCalculating] = useState(false);
  const [question, setQuestion] = useState<OpenQuestion | null>(null);
  const answerRef = useRef<((kept: KeptManualSegments | null) => void) | null>(
    null,
  );
  const runRef = useRef(0);
  const bodyId = useId();

  const answer = useCallback((kept: KeptManualSegments | null) => {
    const resolve = answerRef.current;
    answerRef.current = null;
    setQuestion(null);
    resolve?.(kept);
  }, []);

  /** Descarta la consulta en curso: su respuesta ya no guarda nada. */
  const cancel = useCallback(() => {
    runRef.current += 1;
    setIsCalculating(false);
    answer(null);
  }, [answer]);

  useEffect(
    () => () => {
      runRef.current += 1;
      answerRef.current?.(null);
    },
    [],
  );

  const resolveDistances = useCallback(
    async (params: {
      previous: readonly CreateStopInput[];
      next: readonly CreateStopInput[];
      fillMissing?: boolean;
      answered?: AnsweredDistances;
    }): Promise<{ stops: CreateStopInput[]; note?: string } | null> => {
      const { previous, next, fillMissing, answered } = params;
      const plan = planSegmentDistances(previous, next, { fillMissing });
      if (answered) {
        return {
          stops: applySegmentDistances(
            next,
            plan,
            answered.results,
            answered.kept,
          ),
          note: answered.unseen
            ? savedDistancesNote(plan, answered.results)
            : undefined,
        };
      }

      const run = ++runRef.current;
      const segments = segmentsToQuery(plan);
      let results: SegmentDistanceResults = new Map();
      if (segments.length > 0) {
        setIsCalculating(true);
        results = await lookupSegmentDistances(segments);
        if (run !== runRef.current) return null;
        setIsCalculating(false);
      }

      const asked = askedSegments(plan);
      let kept: KeptManualSegments = new Set();
      if (asked.length > 0) {
        const chosen = await new Promise<KeptManualSegments | null>(
          (resolve) => {
            answerRef.current = resolve;
            setQuestion({ asked, results, kept: new Set() });
          },
        );
        if (!chosen || run !== runRef.current) return null;
        kept = chosen;
      }
      return {
        stops: applySegmentDistances(next, plan, results, kept),
        note: savedDistancesNote(plan, results),
      };
    },
    [],
  );

  const dialog = question ? (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) answer(null);
      }}
    >
      <AlertDialogContent
        // Sin opciones que elegir, el contenido se lee como descripción del diálogo.
        aria-describedby={
          question.asked.some((item) => !item.canKeep)
            ? bodyId
            : undefined
        }
        onOpenAutoFocus={(event) => {
          // El foco va a la opción elegida para que se lea la pregunta completa.
          const chosen = (
            event.currentTarget as HTMLElement
          ).querySelector<HTMLElement>("input:checked");
          if (!chosen) return;
          event.preventDefault();
          chosen.focus();
        }}
        className="max-h-[90dvh] overflow-y-auto"
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{copy.section.distances}</AlertDialogTitle>
        </AlertDialogHeader>
        <div id={bodyId} className="min-w-0 space-y-4">
          <ManualDistanceQuestions
            asked={question.asked}
            results={question.results}
            kept={question.kept}
            onKeptChange={(kept) => setQuestion({ ...question, kept })}
          />
        </div>
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel className="mt-0 h-11 sm:h-9">
            {copy.action.cancel}
          </AlertDialogCancel>
          <Button
            type="button"
            className="h-11 sm:h-9"
            onClick={() => answer(question.kept)}
          >
            {copy.action.saveChanges}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null;

  return { resolveDistances, isCalculating, cancel, dialog };
}
