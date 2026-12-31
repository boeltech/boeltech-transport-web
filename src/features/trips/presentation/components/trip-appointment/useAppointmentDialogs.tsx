import { useCallback, useEffect, useRef, useState } from "react";

import type { LostAppointment } from "@features/trips/domain";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button } from "@shared/ui/button";

import { tripChangeCopy } from "../../copy/tripChangeCopy";
import {
  AppointmentConfirmDialog,
  type AppointmentChangeSummary,
} from "./AppointmentConfirmDialog";
import { LostAppointmentsNotice } from "./LostAppointmentsNotice";

const dialogCopy = tripChangeCopy.dialog;

type OpenDialog =
  | { kind: "reason"; change: AppointmentChangeSummary }
  | { kind: "lost"; lost: LostAppointment[] };

/**
 * Preguntas sobre la cita que detienen un guardado. Cada una espera la
 * respuesta: `null`/`false` es «Cancelar» y no se guarda nada.
 */
export function useAppointmentDialogs() {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const resolveRef = useRef<((answer: string | null) => void) | null>(null);

  const answer = useCallback((value: string | null) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setDialog(null);
    resolve?.(value);
  }, []);

  const ask = useCallback((next: OpenDialog) => {
    resolveRef.current?.(null);
    return new Promise<string | null>((resolve) => {
      resolveRef.current = resolve;
      setDialog(next);
    });
  }, []);

  // Si la vista se cierra con la pregunta abierta, cuenta como «Cancelar».
  useEffect(
    () => () => {
      resolveRef.current?.(null);
      resolveRef.current = null;
    },
    [],
  );

  const askReason = useCallback(
    (change: AppointmentChangeSummary) => ask({ kind: "reason", change }),
    [ask],
  );
  const askLost = useCallback(
    async (lost: LostAppointment[]) =>
      (await ask({ kind: "lost", lost })) !== null,
    [ask],
  );

  const dialogs =
    dialog?.kind === "reason" ? (
      <AppointmentConfirmDialog
        change={dialog.change}
        onCancel={() => answer(null)}
        onConfirm={answer}
      />
    ) : dialog?.kind === "lost" ? (
      <AlertDialog
        open
        onOpenChange={(open) => {
          if (!open) answer(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>{dialogCopy.title.route}</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">
              {dialogCopy.title.route}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <LostAppointmentsNotice lost={dialog.lost} />
          <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:space-x-0">
            <AlertDialogCancel className="mt-0 h-11 sm:h-9">
              {dialogCopy.cancel}
            </AlertDialogCancel>
            <Button
              type="button"
              className="h-11 sm:h-9"
              onClick={() => answer("")}
            >
              {dialogCopy.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ) : null;

  return { askReason, askLost, dialogs };
}
