/**
 * Namespace: trips.copy.tripDetail.appointment.*
 * Cita del cliente: captura, cambio, puntualidad y avisos.
 */
const HELP = "La hora pactada con el cliente.";
const MEXICO = "Hora de México.";

export const appointmentCopy = {
  section: "Cita del cliente (opcional)",
  from: "De",
  to: "A (opcional)",
  help: `${HELP} No cambia si mueves la llegada estimada. ${MEXICO}`,
  /** El origen no lleva llegada estimada. */
  helpOrigin: `${HELP} ${MEXICO}`,
  toBeforeFrom: '"A" debe ser posterior a "De".',
  estimatedAfter: "La llegada estimada es posterior a la cita.",
  window: (when: string) => `Cita: ${when}`,
  dueWindow: (when: string, due: string) => `Cita: ${when} · Vence ${due}`,
  range: (from: string, to: string) => `${from} a ${to}`,
  locked: "La cita ya no se cambia porque la llegada está registrada",
  confirm: { title: "¿Confirmar cambio de cita?" },
  addressChanged: {
    title: "¿La cita sigue vigente?",
    remove: "Quitar cita",
    keep: "Conservar cita",
  },
  lost: (place: string, when: string) =>
    `Se perderá la cita de ${place}: ${when}.`,
  orderMismatch: "El orden de las paradas no coincide con las citas.",
  notCopied: "Las citas no se copiaron.",
  punctuality: {
    onTime: "Cita a tiempo",
    late: (minutes: number) => `Llegó ${minutes} min tarde`,
    overdue: "Venció la cita sin llegada registrada",
    underReview: "Puntualidad por revisar",
    noArrival: "Sin llegada registrada",
  },
  toast: {
    saved: "Cita guardada",
    removed: "Cita quitada",
  },
} as const;
