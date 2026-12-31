import { useCallback, useState } from "react";

import type { StopTimeKind } from "@features/trips/domain";

export type StopTimeTarget = { stopId: string; kind: StopTimeKind };

/** El reporte evita que la hoja reaparezca con una hora posterior. */
export type ReviewStopTimeTarget = StopTimeTarget & { reportId: string };

/** Corregir la hora registrada o, con `reportId`, la que sigue por revisar. */
export type CorrectStopTimeTarget = StopTimeTarget & { reportId?: string };

/** Qué hoja está abierta. «Corregir hora» desde «Revisar hora» vuelve a ella. */
export function useStopTimeSheets() {
  const [review, setReview] = useState<ReviewStopTimeTarget | null>(null);
  const [correct, setCorrect] = useState<CorrectStopTimeTarget | null>(null);
  /** Enlace que abrió la hoja: ahí regresa el foco al cerrar. */
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  const rememberOpener = () => {
    const active = document.activeElement;
    setOpener(active instanceof HTMLElement ? active : null);
  };

  const openCorrect = useCallback((stopId: string, kind: StopTimeKind) => {
    rememberOpener();
    setReview(null);
    setCorrect({ stopId, kind });
  }, []);

  const openReview = useCallback(
    (stopId: string, kind: StopTimeKind, reportId: string) => {
      rememberOpener();
      setCorrect(null);
      setReview({ stopId, kind, reportId });
    },
    [],
  );

  return {
    review,
    correct,
    opener,
    openCorrect,
    openReview,
    correctFromReview: setCorrect,
    closeCorrect: useCallback(() => setCorrect(null), []),
    closeReview: useCallback(() => setReview(null), []),
  };
}

export type StopTimeSheetsState = ReturnType<typeof useStopTimeSheets>;
