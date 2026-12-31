/**
 * Namespace: trips.copy.tripDetail.stopTimes.*
 * Horas de llegada y salida: origen, por revisar, corregir y resolver.
 */
import type { StopTimeKind } from "@features/trips/domain";

const NOUN: Record<StopTimeKind, string> = {
  arrival: "Llegada",
  departure: "Salida",
};

const noun = (kind: StopTimeKind) => NOUN[kind].toLowerCase();

const SENT_BY_DRIVER = "La mandó el conductor";

export const stopTimesCopy = {
  noun: (kind: StopTimeKind) => NOUN[kind],
  registered: { arrival: "Llegó", departure: "Salió" },
  calculatedAtClose: {
    arrival: "Calculada al cerrar",
    departure: "Salida calculada al cerrar",
  },
  tripClose: {
    arrival: "Hora del cierre",
    departure: "Salida con hora del cierre",
  },
  unconfirmed: (kind: StopTimeKind) => `${NOUN[kind]} sin confirmar`,
  /** Cliente: sin hora ni autor. */
  awaiting: (kind: StopTimeKind) => `${NOUN[kind]} por confirmar`,
  underReview: (kind: StopTimeKind) => `${NOUN[kind]} por revisar`,
  estimated: (kind: StopTimeKind) => `${NOUN[kind]} estimada`,
  scheduledDeparture: "Salida programada",
  underReviewAt: (kind: StopTimeKind, time: string) =>
    `${NOUN[kind]} por revisar: ${time}.`,
  sentByDriver: SENT_BY_DRIVER,
  /** «salida de Bodega Lindero» o «llegada a esta parada». */
  timeAt: (kind: StopTimeKind, place: string) =>
    `${noun(kind)} ${kind === "arrival" ? "a" : "de"} ${place}`,
  timeAtTitle: (kind: StopTimeKind, place: string) =>
    `${NOUN[kind]} ${kind === "arrival" ? "a" : "de"} ${place}`,
  thisStop: "esta parada",
  sentByDriverOnly: `${SENT_BY_DRIVER}.`,
  noConflict: `${SENT_BY_DRIVER}. Ya no choca con otra hora.`,
  conflictFuture: `${SENT_BY_DRIVER}, pero es una hora futura.`,
  conflictBefore: (other: string, time: string) =>
    `${SENT_BY_DRIVER}, pero es anterior a la ${other} (${time}).`,
  conflictAfter: (other: string, time: string) =>
    `${SENT_BY_DRIVER}, pero es posterior a la ${other} (${time}).`,
  conflictTooClose: (time: string) =>
    `${SENT_BY_DRIVER}, pero debe ser al menos un minuto después de la salida del origen (${time}).`,
  repeated: (reported: string, registered: string) =>
    `El conductor mandó ${reported}; está registrada ${registered}`,
  askOffice: "Pídelo a un administrador, gerente o despachador",
  noLongerConflicts: "Ya no choca con otra hora.",
  pendingAtClose: (count: number) =>
    count === 1
      ? "Queda 1 hora por revisar. Después del cierre no podrás corregirla."
      : `Quedan ${count} horas por revisar. Después del cierre no podrás corregirlas.`,
  falseTripBlocked:
    "Resuelve la llegada por revisar antes de declarar el viaje en falso.",
  cartaPorteNotice:
    "La Carta Porte conserva la hora con la que se timbró. Consulta a tu contador si debes sustituirla.",
  stamping: "Espera a que termine el timbrado.",
  timeChanged: "Esta hora cambió mientras la corregías. Revísala de nuevo.",
  saveRetry: "No se pudo guardar la hora. Intenta de nuevo.",
  tripNotOpen:
    "El viaje ya no está en ruta. Sus horas ya no se pueden corregir.",
  reasonTooShort: "El motivo debe tener al menos 5 caracteres.",
  timeRequired: "Indica la fecha y hora.",
  stopEyebrow: (place: string, order: number, total: number) =>
    `${place} · parada ${order} de ${total}`,
  correctTitle: (kind: StopTimeKind, place: string) =>
    `Corregir ${noun(kind)} ${kind === "arrival" ? "a" : "de"} ${place}`,
  correctLinkLabel: (kind: StopTimeKind, place: string) =>
    `Corregir hora de ${noun(kind)} ${kind === "arrival" ? "a" : "de"} ${place}`,
  reviewLinkLabel: (kind: StopTimeKind, place: string) =>
    `Revisar hora de ${noun(kind)} ${kind === "arrival" ? "a" : "de"} ${place}`,
  registeredPrefix: "Registrada:",
  registeredBy: (name: string) => `, por ${name}`,
  reportedPrefix: "Por revisar:",
  reportedSuffix: ", la mandó el conductor",
  timeLabel: "Hora correcta",
  reasonLabel: "Motivo",
  limitBetween: (min: string, max: string) =>
    `Debe quedar entre ${min} y ${max}.`,
  limitAfter: (min: string) => `No puede ser anterior a las ${min} ni futura.`,
  limitBefore: (max: string) => `No puede ser posterior a las ${max}.`,
  /** Con fecha, si la otra hora es de otro día. */
  limitAfterDated: (min: string) =>
    `No puede ser anterior al ${min}, ni futura.`,
  limitBeforeDated: (max: string) => `No puede ser posterior al ${max}.`,
  limitNotFuture: "No puede ser futura.",
  reviewTitle: "Revisar hora",
  action: {
    correct: "Corregir hora",
    review: "Revisar hora",
    cancel: "Cancelar",
    save: "Guardar corrección",
    use: (time: string) => `Usar ${time}`,
    keep: (time: string) => `Dejar ${time}`,
  },
  corrected: (kind: StopTimeKind, place: string, from: string, to: string) =>
    `${NOUN[kind]} ${kind === "arrival" ? "a" : "de"} ${place} corregida: ${from} → ${to}`,
  replacedTime: "Hora reemplazada",
  toast: {
    timeCorrected: "Hora corregida",
    timeRegistered: "Hora registrada",
    timeKept: "Se dejó la hora registrada",
    saveFailed: "No se pudo guardar la hora",
  },
  /** Compacto, junto al plan: «Llegada plan 10:00 · calculada al cerrar 10:25». */
  compact: {
    calculated: (time: string) => `calculada al cerrar ${time}`,
    tripClose: (time: string) => `hora del cierre ${time}`,
    unconfirmed: (time: string) => `sin confirmar: ${time}`,
    underReview: (time: string) => `por revisar: ${time}`,
    awaiting: "por confirmar",
    planPrefix: (kind: StopTimeKind, plan: string) =>
      `${NOUN[kind]} plan ${plan}`,
  },
} as const;
