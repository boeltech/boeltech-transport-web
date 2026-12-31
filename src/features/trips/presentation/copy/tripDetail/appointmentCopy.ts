/**
 * Namespace: trips.copy.tripDetail.appointment.*
 * Cita del cliente: captura, cambio, puntualidad y avisos.
 */
const HELP = "La hora pactada con el cliente.";
const MEXICO = "Hora de México.";
const LABEL = "Cita:";

/** «25 min», «1 h 41 min», «2 h». */
function formatLateness(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  const hours = `${Math.floor(minutes / 60)} h`;
  return rest ? `${hours} ${rest} min` : hours;
}

export const appointmentCopy = {
  section: "Cita del cliente (opcional)",
  from: "De",
  to: "A (opcional)",
  help: `${HELP} No cambia si mueves la llegada estimada. ${MEXICO}`,
  /** El origen no lleva llegada estimada. */
  helpOrigin: `${HELP} ${MEXICO}`,
  toBeforeFrom: '"A" debe ser posterior a "De".',
  estimatedAfter: "La llegada estimada es posterior a la cita.",
  label: LABEL,
  window: (when: string) => `${LABEL} ${when}`,
  dueWindow: (when: string, due: string) => `${LABEL} ${when} · Vence ${due}`,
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
    late: (minutes: number) => `Llegó ${formatLateness(minutes)} tarde`,
    overdue: "Venció la cita sin llegada registrada",
    underReview: "Puntualidad por revisar",
    noArrival: "Sin llegada registrada",
  },
  toast: {
    saved: "Cita guardada",
    removed: "Cita quitada",
  },
} as const;
