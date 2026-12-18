/**
 * Señal: el motor abrió el diálogo «Al confirmar» y el submit del sheet
 * debe quedarse pendiente (sin cerrar ni mostrar error de API).
 */
export class TripChangeDialogPendingError extends Error {
  readonly code = "TRIP_CHANGE_DIALOG_PENDING" as const;

  constructor() {
    super("");
    this.name = "TripChangeDialogPendingError";
  }
}

export function isTripChangeDialogPendingError(
  error: unknown,
): error is TripChangeDialogPendingError {
  return (
    error instanceof TripChangeDialogPendingError ||
    (typeof error === "object" &&
      error != null &&
      "code" in error &&
      (error as { code?: string }).code === "TRIP_CHANGE_DIALOG_PENDING")
  );
}
