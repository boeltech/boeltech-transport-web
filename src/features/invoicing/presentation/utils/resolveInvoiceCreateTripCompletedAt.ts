/**
 * A1-F2 / H-4 — fecha del tramo «completado …» en el subtítulo de alta/borrador.
 *
 * Siempre es la llegada real del viaje (`actualArrival`). Nunca
 * `scheduledDeparture` (salida programada ≠ completado).
 * Si no hay llegada, devolver null para omitir el tramo.
 */
export function resolveInvoiceCreateTripCompletedAt(input: {
  mode: "create" | "edit";
  /** Alta: llegada real del viaje de contexto. */
  createActualArrival?: string | Date | null;
  /** Edición: llegada real del viaje ligado al borrador (p. ej. vía useTrip). */
  editActualArrival?: string | Date | null;
}): string | Date | null {
  const arrival =
    input.mode === "edit"
      ? input.editActualArrival
      : input.createActualArrival;
  return arrival ?? null;
}
