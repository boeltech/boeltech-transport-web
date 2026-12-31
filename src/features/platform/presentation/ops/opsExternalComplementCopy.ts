/** Complemento que alguien hace a mano: su hoja y cómo se nombra en las demás pantallas. */
import type { ExternalComplementBrief, ExternalComplementStatus } from "../../domain/externalComplements";
import type { ComplementTerm } from "../copy/closeExternalCopy";
import { formatCollectionsCents, formatDeadlineDay } from "./opsCollectionsCopy";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Días que faltan, cuando está por vencer. */
export function dueSoonText(daysLeft: number): string {
  if (daysLeft <= 0) return "vence hoy";
  return daysLeft === 1 ? "vence mañana" : `vence en ${daysLeft} días`;
}

/** Plazo de un renglón: «vence el 5 ene 2027», «vence en 2 días» o «venció el … · hay que hacerlo hoy». */
export function dueText(c: Pick<ExternalComplementBrief, "status" | "deadline" | "daysLeft">): string | null {
  if (!c.deadline) return null;
  const day = formatDeadlineDay(c.deadline);
  if (c.status === "overdue") return `venció el ${day} · hay que hacerlo hoy`;
  if (c.status === "due_soon" && c.daysLeft !== null) return dueSoonText(c.daysLeft);
  return `vence el ${day}`;
}

/** «lo hace Laura Ortiz». Nunca afirma un nombre que falta confirmar. */
export function responsibleText(c: Pick<ExternalComplementBrief, "responsibleName" | "responsibleAssumed">): string {
  return hasResponsible(c) ? `lo hace ${c.responsibleName}` : "falta confirmar quién lo hace";
}

/** `false` = el nombre es de quien cerró la factura, o se borró. */
export function hasResponsible(c: Pick<ExternalComplementBrief, "responsibleName" | "responsibleAssumed">): boolean {
  return c.responsibleName !== null && !c.responsibleAssumed;
}

const madeByHand = (n: number) =>
  n === 1 ? "el complemento de esta factura" : `un solo complemento con estas ${n} facturas`;

const termText = ({ deadline, overdue }: ComplementTerm) => `El plazo ${overdue ? "venció" : "vence"} el ${deadline}`;

const SAME_DATE = "Vuelve a quedar pendiente en Hoy, con la misma fecha";

export const opsExternalComplementCopy = {
  title: "Complemento hecho por fuera",
  invoices: (n: number) => `${n} ${plural(n, "factura", "facturas")}`,
  loading: "Cargando el complemento…",
  error: "No se pudo cargar el complemento. Intenta de nuevo.",
  retry: "Reintentar",
  view: "Ver complemento",
  close: "Cerrar",
  back: "Volver",
  copyData: "Copiar datos",
  copied: "Datos copiados",
  copyFailed: { title: "No se pudieron copiar los datos", description: "Selecciona el texto para copiarlo." },
  ownerOnly: "Solo el propietario puede capturar o quitar el folio.",
  networkError: "No se guardó. Intenta de nuevo.",
  overdue: {
    title: (deadline: string) => `Venció el ${formatDeadlineDay(deadline)}`,
    body: (paidOn: string | null) =>
      paidOn
        ? `Hay que hacerlo hoy, con la fecha real del pago: ${formatDeadlineDay(paidOn)}.`
        : "Hay que hacerlo hoy, con la fecha real del pago.",
  },
  dueSoon: (daysLeft: number) => {
    const text = dueSoonText(daysLeft);
    return text.charAt(0).toUpperCase() + text.slice(1);
  },
  pending: {
    named: (n: number) =>
      ` hace a mano ${madeByHand(n)}, a más tardar el `,
    capture: " Cuando lo tenga, captura aquí su folio.",
    assumed: (n: number) =>
      `Falta confirmar quién lo hace. Se hace a mano ${madeByHand(n)}, a más tardar el `,
    closedBy: (name: string) => ` Una factura hecha por fuera la cerró ${name}.`,
    captureAssumed: " Cuando esté listo, captura aquí su folio y quién lo hizo.",
  },
  /** El folio anterior va en medio, en letra de folio. */
  replaces: [
    "El nuevo complemento sustituye al anterior, ",
    " (relación 04). Después se cancela el anterior, si no se ha cancelado (motivo 01).",
  ] as const,
  data: {
    amount: "Monto del complemento",
    deposit: (cents: number) =>
      `Depósito completo: ${formatCollectionsCents(cents)}. No uses este monto en el complemento.`,
    issuer: "Quién emite",
    receiver: "Quién recibe",
    payment: "Pago",
    name: "Nombre",
    rfc: "RFC",
    postalCode: "Código postal",
    taxRegime: "Régimen",
    use: "Uso",
    paymentsUse: "CP01 · Pagos",
    paidAt: "Fecha y hora",
    withoutTime: (day: string) => `${day}, 12:00 · no se capturó la hora`,
    form: "Forma",
    currency: "Moneda",
    key: "Clave",
    reference: "Referencia",
    madeOutside: "hecha por fuera",
    fromSystem: "del sistema",
    uuid: "Folio fiscal",
    partiality: "Parcialidad",
    previous: "Saldo anterior",
    paid: "Importe pagado",
    remaining: "Saldo que queda",
    taxBase: "Base del IVA",
    taxRate: "Tasa",
    taxRateValue: (rate: number) => `${Number((rate * 100).toFixed(4))} %`,
    taxAmount: "Importe del IVA",
    tax: "IVA",
    taxInXml: "Tómalo del XML de esa factura.",
    missingReceiver: "No lo tenemos. Pídele al cliente su constancia vigente.",
    missingIssuer: "No lo tenemos. Tómalo del XML de la factura.",
  },
  captured: {
    badge: "Folio capturado",
    uuid: "Folio fiscal",
    issuedOn: "Fecha de emisión",
    issuedBy: "Quién lo hizo",
    files: "XML y PDF",
    capturedBy: "Lo capturó",
  },
  capture: {
    open: "Capturar folio",
    submit: "Guardar folio",
    success: { title: "Folio guardado", description: "El pendiente salió de Hoy." },
    uuid: {
      label: "Folio fiscal del complemento",
      hint: "Viene en el PDF y en el XML. Son 36 caracteres, con guiones.",
      error: "Revisa el folio: debe tener 36 caracteres, con guiones.",
    },
    issuedOn: {
      label: "Fecha de emisión",
      hint: "La que dice el complemento.",
      error: (min: string | null) =>
        min
          ? `Elige una fecha entre el ${formatDeadlineDay(min)} y hoy. El complemento no puede ser anterior al pago ni a las facturas que incluye.`
          : "Elige una fecha entre el día del pago y hoy.",
    },
    issuedBy: { label: "Quién lo hizo", error: "Escribe quién lo hizo, de 3 a 120 caracteres." },
    files: {
      label: "Dónde están el XML y el PDF",
      hint: "Nombre del archivo o carpeta. Aquí no se suben.",
      error: "Escribe dónde están, de 5 a 200 caracteres.",
    },
    confirmed: {
      label: (n: number) =>
        n === 1
          ? "Revisé en el SAT que está vigente e incluye esta factura, con su importe y la fecha del pago."
          : `Revisé en el SAT que está vigente e incluye estas ${n} facturas, con sus importes y la fecha del pago.`,
      error: "Confirma que revisaste el complemento.",
    },
  },
  void: {
    title: "Quitar el folio",
    submit: "Quitar folio",
    cause: { label: "¿Qué pasó?", error: "Elige qué pasó." },
    causes: {
      capture_error: {
        label: "Lo capturé mal",
        help: "El complemento está bien; solo se corrige el dato. No hay que hacer otro ni cancelar nada.",
        success: { title: "Folio quitado", description: "Captura el correcto." },
      },
      complement_invalid: {
        label: "El complemento se canceló o está mal",
        help: "Hay que hacer otro que sustituya al anterior (relación 04) y después cancelar el anterior (motivo 01). Quita el folio si ya tienes el nuevo, si el anterior ya se canceló o si le falta un cobro del mismo depósito.",
        success: { title: "Folio quitado", description: "Falta el complemento nuevo." },
      },
    },
    reason: {
      label: "¿Por qué lo quitas?",
      hint: "Queda en Auditoría con tu nombre.",
      error: "Escribe por qué lo quitas.",
    },
    consequence: {
      title: (deadline: string | null) =>
        deadline ? `${SAME_DATE}: ${formatDeadlineDay(deadline)}` : SAME_DATE,
      body: "El sistema no cancela nada en el SAT.",
    },
  },
  /** Se conserva junto con el que emitió el sistema para ese pago. */
  coexists: {
    /** Hoy: ya se hizo; solo falta el folio. */
    today: (deadline: string | null, overdue: boolean) =>
      `falta el folio${deadline ? ` · ${overdue ? "venció" : "vence"} el ${formatDeadlineDay(deadline)}` : ""}`,
    checking: "Comprobando en el SAT el complemento del sistema…",
    /** El del sistema está cancelado y se quitó el folio del hecho a mano. */
    removed: {
      complement_invalid: (uuid: string, removedUuid: string) =>
        `El complemento del sistema, ${uuid}, ya está cancelado. Revisa en el SAT si ya se hizo otro a mano con todas las facturas. Si no, el nuevo debe sustituir a los dos anteriores, con relación 04 a cada folio: el del sistema y el hecho a mano que se quitó, ${removedUuid}. Pasa los dos folios a quien lo hará. Si el hecho a mano que se quitó sigue vigente, se cancela después, con motivo 01 y el folio del nuevo.`,
      capture_error: (uuid: string) =>
        `El complemento del sistema, ${uuid}, ya está cancelado. Busca el folio correcto del hecho a mano y revisa su XML. Si incluye todas las facturas, captura ese folio y no hagas otro. Si le falta alguna, no lo captures ni lo canceles: avisa a soporte técnico para que lo revise un contador.`,
    },
    /** En partes: el folio y el monto no se cortan entre renglones. */
    valid: {
      before: "El sistema ya emitió un complemento de ese pago: ",
      amount: ", por ",
      folios: (folios: string) => `. Cubre ${folios} y no incluye la factura hecha por fuera.`,
    },
    cancelled: (uuid: string, folios: string) =>
      `El complemento del sistema, ${uuid}, ya está cancelado y cubría las demás facturas de ese pago. Captura este folio solo si el hecho a mano las incluye todas: la factura hecha por fuera y ${folios}. Si le falta alguna, no lo captures ni lo canceles: avisa a soporte técnico para que lo revise un contador.`,
    inProcess: (uuid: string, term: ComplementTerm) =>
      `Todavía no se puede capturar el folio: el SAT muestra en proceso de cancelación el complemento del sistema, ${uuid}. Inténtalo más tarde. ${termText(term)}: si no puedes esperar, avisa a soporte técnico para que lo revise un contador.`,
    unconfirmed: (uuid: string, term: ComplementTerm) =>
      `Todavía no se puede capturar el folio: el SAT no confirmó el complemento del sistema, ${uuid}. Inténtalo más tarde. ${termText(term)}: si no puedes esperar, avisa a soporte técnico.`,
    sumMatches: (sum: string) => `Con el del sistema suma ${sum}: cuadra con lo pagado de estas facturas.`,
    sumMismatch: (sum: string, paid: string) =>
      `No se guardó el folio. Los dos suman ${sum}, pero de estas facturas se pagó ${paid}. Revisa el monto en el XML.`,
    sumMismatchGuide:
      "Si el hecho a mano incluye todas las facturas y sustituye al del sistema (relación 04), vuelve cuando el SAT muestre «Cancelado» el del sistema. En otro caso, o si el cliente rechazó la cancelación, no canceles ninguno: avisa a soporte técnico para que lo revise un contador.",
    confirmValid:
      "Revisé hoy en el SAT que el complemento hecho a mano está vigente. En su XML revisé que el emisor y el cliente son los de la factura hecha por fuera; que la incluye, con su importe, la fecha y la forma reales del pago, y que no incluye las que ya cubre el del sistema.",
    confirmCancelled: (folios: string) =>
      `Revisé hoy en el SAT que el complemento está vigente. En su XML revisé que el emisor y el cliente son los de la factura hecha por fuera, y que la incluye junto con las facturas a crédito de ${folios}, con sus importes, la fecha y la forma reales del pago.`,
    voidHelp:
      "Las demás facturas de ese pago están en el complemento del sistema. No hagas otro ni canceles ninguno todavía: avisa a soporte técnico para que lo revise un contador.",
    voided: {
      title: "Folio quitado",
      description: "Avisa a soporte técnico para que lo revise un contador antes de hacer otro o cancelar.",
    },
  },
  /** Cobranza: insignia del renglón. */
  rowFlag: (status: ExternalComplementStatus) =>
    `Complemento a mano: ${status === "captured" ? "listo" : status === "overdue" ? "fuera de plazo" : "pendiente"}`,
  /** Detalle del cobro, comprobantes. */
  document: {
    name: "Complemento de pago · hecho por fuera",
    pending: "Pendiente: ",
    by: ", a más tardar el ",
    unconfirmed: "falta confirmar quién lo hace",
    overdue: (deadline: string) => `Fuera de plazo: venció el ${formatDeadlineDay(deadline)}`,
    issuedOn: (day: string) => `emitido el ${formatDeadlineDay(day)}`,
    locked: "Este cobro ya no se corrige ni se anula aquí: su complemento se hace a mano.",
    toDo: "1 por hacer",
    done: "1 hecho por fuera",
  },
  /** Factura a crédito hecha por fuera. */
  externalCredit: {
    label: "A crédito",
    note: "hecha por fuera",
    state: "Hecha por fuera, a crédito",
    /** Cobrar con tarjeta, antes de confirmar: el complemento todavía no existe. */
    chargeNotice: (name: string | null) =>
      name
        ? `Si el cobro pasa, su complemento se hace a mano: ${name}, a más tardar el día 5 del mes siguiente.`
        : "Si el cobro pasa, su complemento se hace a mano, a más tardar el día 5 del mes siguiente. Falta confirmar quién lo hace.",
  },
  /** Cierre del mes y ficha de la cuenta. */
  toDo: (n: number) => `${n} ${plural(n, "complemento", "complementos")} por hacer a mano`,
  cardPaused: {
    badge: "Tarjeta en pausa",
    title: "La tarjeta está en pausa",
    body: (day: string | null) =>
      day
        ? `El ${formatDeadlineDay(day)} se rechazó un depósito que incluía este cobro. No se cobrará hasta quitar la pausa.`
        : "Se rechazó un depósito que incluía este cobro. No se cobrará hasta quitar la pausa.",
    release: "Quitar la pausa",
    kpi: "en pausa",
    charges: (n: number) => `${n} ${plural(n, "cobro", "cobros")} con la tarjeta en pausa`,
    suspend: {
      title: (day: string) =>
        `Se rechazó un depósito de esta cuenta el ${formatDeadlineDay(day)} y la tarjeta está en pausa`,
      body: "Revísalo antes de suspender.",
    },
  },
  /** Insignia corta por estado. */
  status: { pending: "Pendiente", due_soon: "Por vencer", overdue: "Fuera de plazo", captured: "Folio capturado" },
};
