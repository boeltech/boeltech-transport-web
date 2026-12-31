/**
 * «Cerrar sin timbrar». Textos aprobados (software-factory, pedido 2026-12-21-facturas-saas-boeltech:
 * handoff-prd-hs83-salidas.md §2.4, textos-hs83-parte2-por-aprobar.md, textos-hs83-responsable-supuesto.md
 * y textos-hs83-cerrar-por-aprobar.md).
 * Las fechas llegan ya escritas («5 dic 2026»).
 */
import type {
  ExistingComplement,
  ExternalPaymentMethod,
  PlatformExternalTransferNotice,
  PpdAfterPaymentCase,
} from "../../domain/externalClose";

/** Plazo del complemento. */
export interface ComplementTerm {
  deadline: string;
  overdue: boolean;
}

const uuidError = "Escribe el folio fiscal completo, con guiones.";
const issuedOnHelp = "La fecha que dice la factura.";
const issuedOnError = "Elige la fecha de emisión; no puede ser futura.";
const filesHelp = "Nombre del archivo o carpeta. Aquí no se sube.";
const captureFolio = "Si ya se hizo, no hagas otro: captura su folio.";
/** Usuario borrado: se quita la oración completa. */
const closedBy = (name: string | null) => (name ? ` Esta factura la cerró ${name}.` : "");
const notCharged = "Este cobro no se cargará solo a la tarjeta del cliente.";
const ownFiles =
  "En su XML revisé que el emisor y el cliente son los de la otra factura";
const nothingPending =
  "No quedará pendiente hacer el complemento, y la consola no emitirá otro de este pago para estas facturas.";
const termText = ({ deadline, overdue }: ComplementTerm) =>
  `${overdue ? "venció" : "es"} el ${deadline}`;

export const closeExternalCopy = {
  title: (folio: string | null) =>
    folio
      ? `Cerrar la factura del cobro ${folio} sin timbrarla`
      : "Cerrar la factura del cobro sin timbrarla",
  submit: "Cerrar sin timbrar",
  submitting: "Cerrando…",
  cancel: "Cancelar",
  loading: "Cargando los datos del cobro…",
  loadError: "No se pudieron cargar los datos del cobro",
  loadErrorHelp:
    "Sin ellos no se puede cerrar. Revisa tu conexión e inténtalo de nuevo.",
  retry: "Reintentar",
  charge: { paid: "pagado", unpaid: "por cobrar" },

  changesLabel: "Qué cambia",
  changes: (paid: boolean) => [
    "La factura detenida se cierra y no se timbrará, aunque cambien los datos de la cuenta.",
    "El cobro queda como Facturado por fuera, con el folio fiscal que captures.",
    ...(paid
      ? []
      : [
          "Cuando se pague, la consola registra el pago, pero no emite factura ni complemento.",
          "Este cobro ya no se podrá corregir ni anular.",
        ]),
    "Si después hay una devolución, la nota de crédito la hace tu contador.",
  ],
  keepsLabel: "Qué no cambia",
  keeps: (paid: boolean) => [
    paid
      ? "El cobro sigue pagado."
      : "El cobro sigue por cobrar, con el mismo monto y vencimiento.",
    "La otra factura no se modifica ni se revisa en el SAT.",
  ],
  irreversibleTitle: "No se puede deshacer",
  irreversibleText:
    "Revisa el folio fiscal y los demás datos de la otra factura: no se pueden cambiar después.",

  uuid: "Folio fiscal (UUID) de la otra factura",
  uuidError,
  issuedOn: "Fecha de emisión de la otra factura",
  issuedOnHelp,
  issuedOnError,
  method: "¿Cómo se emitió la otra factura?",
  methodHelp: "Lo dice la factura, en «Método de pago».",
  methods: [
    {
      value: "PUE",
      label: "De contado (PUE)",
      hint: "Se paga completa a más tardar el último día del mes en que se emitió. No lleva complemento de pago.",
    },
    {
      value: "PPD",
      label: "A crédito (PPD)",
      hint: "Se paga después. Cada pago recibido lleva un complemento (REP), aunque cubra varias facturas.",
    },
  ] satisfies { value: ExternalPaymentMethod; label: string; hint: string }[],
  methodError: "Elige si la otra factura es de contado o a crédito.",
  receiverRfc: "RFC del cliente en la otra factura",
  receiverRfcHelp: "Cópialo de la factura: puede no ser el de la cuenta.",
  receiverRfcError: "Escribe el RFC completo, de 12 o 13 caracteres, como aparece en la factura.",
  otherRfc: (accountRfc: string) =>
    `Este RFC no es el actual de la cuenta, ${accountRfc}. Compáralo con la factura. Puedes seguir si es el del cliente que recibió este servicio, aunque la cuenta tenga hoy otro RFC. Si es de otra persona o empresa, no cierres: consulta a tu contador.`,
  paymentForm: "Forma de pago de la otra factura",
  paymentFormPlaceholder: "Elige forma SAT",
  paymentFormHelp: "Lo dice la factura, en «Forma de pago».",
  paymentFormError: "Elige la forma de pago.",
  /** De contado, sin pagar y con su mes todavía en curso. */
  payInMonth: (monthEnd: string, form: string) =>
    `Esta factura solo sirve si el cobro se paga completo a más tardar el ${monthEnd} y con la forma ${form}. Si no, habrá que sustituirla, y aquí ya no podrás cambiar el folio.`,
  /** Según la transferencia que avisó el cliente. */
  notCharged: (transfer: PlatformExternalTransferNotice["status"] | null) =>
    transfer === "in_review"
      ? notCharged
      : `${notCharged} ${
          transfer === "other_amount"
            ? "Llegó una transferencia por otro monto: resuélvela antes de pedir otro pago."
            : "Pide el pago a tiempo."
        }`,

  // Transferencia avisada y sin confirmar.
  transferInReview: (paidOn: string, amount: string) =>
    `El cliente avisó una transferencia de este cobro, del ${paidOn} por ${amount}, y falta confirmarla. Puedes cerrar, pero si es posible confírmala antes, para comparar la factura con el pago real. No pidas otro pago mientras se revisa.`,
  transferOtherForm: (form: string) =>
    `La transferencia avisada no tiene la forma de esta factura, ${form}. Si se confirma, habrá que sustituirla por otra de contado con la forma real.`,
  transferInItsMonth: (paidOn: string, monthEnd: string) =>
    `El mes de esta factura ya terminó, pero la transferencia se avisó con fecha del ${paidOn}. Comprueba en el banco que entró completa a más tardar el ${monthEnd}: si es así, la factura sirve. Si no, no cierres con ella: primero debe sustituirse por una a crédito.`,
  transferBeforeCredit: (paidOn: string, sameDay: boolean) =>
    `Esta factura a crédito es ${sameDay ? "del mismo día que la" : "posterior a la"} transferencia avisada, del ${paidOn}. Si el pago entró antes de emitirla, lo normal es que fuera de contado. Confirma primero la transferencia; si no puedes, consulta a tu contador antes de cerrar.`,

  /** A crédito y hecha el día del pago o después. */
  afterPayment: (paidOn: string, sameDay: boolean) =>
    `${
      sameDay
        ? "Esta factura a crédito es del mismo día del pago. Revisa cuál fue primero. Si fue el pago, lo normal"
        : `Esta factura a crédito se hizo después del pago del ${paidOn}. Lo normal`
    } es que fuera de contado, y lo mejor es sustituirla antes de cerrar. Si reemplaza a una de contado que no se pagó en su mes, es correcta: indícalo abajo.`,
  ppdCase: (sameDay: boolean) =>
    sameDay ? "¿Por qué es a crédito?" : "¿Por qué es a crédito si el cobro ya estaba pagado?",
  ppdCases: [
    { value: "issued_before_payment", label: "Se emitió antes del pago", hint: "" },
    {
      value: "replaces_unpaid_pue",
      label: "Sustituye a una de contado que no se pagó en su mes",
      hint: "",
    },
    {
      value: "other",
      label: "Es otro caso o no lo sé",
      hint: "Se cerrará con la marca «Pagada antes de facturar».",
    },
  ] satisfies { value: PpdAfterPaymentCase; label: string; hint: string }[],
  ppdCaseError: "Elige por qué la otra factura es a crédito.",
  replacedUuid: "Folio fiscal (UUID) de la factura de contado",
  replacedUuidHelp: "Está en la otra factura, en «CFDI relacionados».",
  replacedUuidRepeated:
    "Ese folio es de otra factura de este cobro. Escribe el de la factura de contado.",
  replacedUuidOtherCharge:
    "Ese folio ya está guardado en otro cobro. Escribe el de la factura de contado de este cobro.",
  replacedIssuedOn: "Fecha de emisión de la factura de contado",
  replacedPaidInMonth: (paidOn: string) =>
    `La fecha no corresponde a este caso: el pago del ${paidOn} debe ser de un mes posterior al de la factura de contado. Revisa la fecha o elige otra respuesta.`,
  replacedConfirmed:
    "En los XML revisé que la otra factura sustituye a la de contado (relación 04) y que esa era de contado (PUE). Tengo el acuse de la solicitud de cancelación de la de contado, con motivo 01 y el folio de la otra factura.",
  replacedConfirmedError: "Confirma que revisaste los XML y que tienes el acuse.",
  conserve: "Entiendo que debió ser de contado y quiero conservarla.",
  conserveError: "Confirma que quieres conservarla, o sustitúyela antes de cerrar.",

  responsible: "Quién hará el complemento de pago",
  responsibleHelp:
    "Nombre de la persona. Se hace a mano, con el mismo RFC que emitió la otra factura.",
  responsibleError: "Escribe quién hará el complemento, de 3 a 120 caracteres.",
  joinsPending: (responsible: string) =>
    `Ese pago ya tiene un complemento pendiente, a cargo de ${responsible}. Esta factura se suma a ese pendiente y el responsable no cambia.`,
  /** `closer`: quien cerró la factura que creó ese pendiente. */
  joinsPendingAssumed: (closer: string | null) =>
    `Ese pago ya tiene un complemento pendiente y falta confirmar quién lo hace.${closer ? ` Una factura hecha por fuera la cerró ${closer}.` : ""} Esta factura se suma a ese pendiente.`,
  /** `asked`: arriba se preguntó si el complemento ya se hizo. */
  complementNotice: (paidOn: string, { deadline, overdue }: ComplementTerm, asked: boolean) =>
    `Este cobro ya se pagó el ${paidOn}. Su complemento se hace a mano, ${overdue ? `cuanto antes, porque el plazo venció el ${deadline}` : `a más tardar el ${deadline}`}, y debe incluir todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emitirá para ninguna de ellas. Si ya se hizo uno con todas, no hagas otro: ${asked ? "elige «Sí, ya se hizo»" : "cierra y captura su folio enseguida"}. Si le falta alguna, no cierres y consulta a tu contador.`,
  /** También al terminar de cerrar y en la factura cerrada. La hoja del complemento dice «el sistema». */
  complementCancelled: (uuid: string, issuer: "la consola" | "el sistema" = "la consola") =>
    `El complemento que ${issuer} emitió para ese pago, ${uuid}, está cancelado. Revisa en el SAT si ya se hizo otro a mano. Si no, el nuevo debe indicar que sustituye a ese (relación 04): pasa este folio a quien lo hará.`,
  sameDeposit: (folios: string) =>
    `Revisa si este pago llegó en la misma transferencia que ${folios}. Si es así, lleva un solo complemento: no cierres todavía y consulta a tu contador.`,
  yearCrossing: (source: "original" | "payment", year: string, issueYear: string) =>
    `Esta factura cruza de año: ${source === "original" ? "la anterior" : "el pago"} es de ${year} y la otra factura es de ${issueYear}. Avisa a quien presenta tus declaraciones y al cliente: puede afectar su deducción.`,

  // Complemento que la consola emitió para ese pago, y el que ya se hizo a mano.
  satChecking: "Comprobando en el SAT el complemento de la consola…",
  satUnconfirmed: (uuid: string) =>
    `No se pudo comprobar en el SAT si el complemento de la consola, ${uuid}, sigue vigente. Si sabes que ya se canceló, no sigas: reintenta más tarde. Si no, puedes seguir; al cerrar se comprueba otra vez.`,
  satInProcess: (uuid: string, term: ComplementTerm) =>
    `Todavía no se puede cerrar: el SAT muestra en proceso de cancelación el complemento de la consola, ${uuid}. No hagas otro a mano por ahora. Vuelve cuando aparezca «Cancelado». El plazo del complemento ${termText(term)}: si el cliente la rechazó o no puedes esperar, consulta a tu contador.`,
  /** En partes: el folio y el monto no se cortan entre renglones. */
  oursStamped: {
    before: "La consola ya emitió un complemento de ese pago: ",
    amount: ", por ",
    folios: (folios: string) => `. Cubre ${folios} y no incluye la otra factura.`,
  },
  existing: "¿Ya hay un complemento hecho a mano que incluye la otra factura?",
  existingHelp: {
    cancelled: (folios: string) =>
      folios
        ? `Debe incluir también las demás facturas a crédito del mismo RFC que cubrió ese pago: ${folios}. Si no lo sabes, o si le falta alguna, no cierres todavía y consulta a quien lo hizo o a tu contador.`
        : "Si no lo sabes, no cierres todavía y consulta a quien lo haría.",
    coexists:
      "Se conservan los dos solo si están bien y juntos suman lo que se pagó. Si no lo sabes, no cierres todavía y consulta a tu contador.",
  },
  existingAnswers: [
    { value: "done", label: "Sí, ya se hizo", hint: "" },
    { value: "not_done", label: "No, todavía no se hace", hint: "" },
  ] satisfies { value: ExistingComplement["answer"]; label: string; hint: string }[],
  existingError: "Elige si ya hay un complemento que incluye la otra factura.",
  /** No, y el de la consola sigue vigente. */
  blocked: (folios: string, { deadline, overdue }: ComplementTerm, shouldBeCash: boolean) =>
    shouldBeCash
      ? {
          text: "Todavía no se puede cerrar. No hagas otro complemento ni canceles el de la consola. Como la otra factura se hizo después del pago, lo normal es cambiarla por una de contado. Consulta antes a tu contador:",
          steps: [
            "Se emite la de contado, con la forma real del pago y relación 04 a la de crédito.",
            "Se cancela la de crédito con motivo 01 y el folio de la nueva.",
            "Cierra aquí con la de contado.",
          ],
        }
      : {
          text: "Todavía no se puede cerrar. No hagas un complemento solo para la otra factura ni canceles todavía el de la consola. Consulta antes a tu contador:",
          steps: [
            `Se hace a mano uno nuevo, ${overdue ? `cuanto antes, porque el plazo venció el ${deadline}` : `a más tardar el ${deadline}`}, con la otra factura y ${folios}, la fecha real del pago y relación 04 al de la consola.`,
            "Se cancela el de la consola con motivo 01 y el folio del nuevo.",
            "Cuando el SAT lo muestre «Cancelado», vuelve a esta hoja, elige «Sí, ya se hizo» y captura el folio del nuevo.",
          ],
        },
  complementUuid: "Folio fiscal (UUID) del complemento",
  complementUuidHelp: "Viene en el PDF y en el XML. Son 36 caracteres, con guiones.",
  complementUuidError: "Revisa el folio: debe tener 36 caracteres, con guiones.",
  complementUuidRepeated:
    "Ese folio ya está en otra parte de esta hoja. Escribe el del complemento hecho a mano.",
  complementUuidInUse:
    "Ese folio ya está guardado en otra factura o complemento. Revisa que sea el de este pago.",
  complementIssuedOn: "Fecha de emisión del complemento",
  complementIssuedOnHelp: "La que dice el complemento.",
  complementIssuedOnError: (earliest: string) =>
    `Elige una fecha entre el ${earliest} y hoy. El complemento no puede ser anterior al pago ni a las facturas que incluye.`,
  complementAmount: "Monto del pago en el complemento",
  complementAmountHelp:
    "Cópialo del XML o del PDF; no lo calcules. Si el complemento incluye otros pagos, escribe solo el monto de este.",
  complementAmountError: "Escribe el monto que dice el complemento, mayor que $0.00.",
  sumMatches: (sum: string) =>
    `Con el de la consola suma ${sum}: cuadra con lo pagado de estas facturas.`,
  sumMismatch: (sum: string, paid: string) =>
    `Los dos suman ${sum}, pero de estas facturas se pagó ${paid}. Revisa el monto en el XML.`,
  sumMismatchGuide:
    "Si el hecho a mano incluye todas las facturas y sustituye al de la consola (relación 04), vuelve cuando el SAT muestre «Cancelado» el de la consola. En otro caso, o si el cliente rechazó la cancelación, no cierres ni canceles ninguno: consulta a tu contador.",
  complementBy: "Quién hizo el complemento",
  complementByHelp: "Nombre de la persona.",
  complementByError: "Escribe quién lo hizo, de 3 a 120 caracteres.",
  complementFiles: "Dónde están el XML y el PDF del complemento",
  complementFilesHelp: "Nombre del archivo o carpeta. Aquí no se suben.",
  complementFilesError: "Escribe dónde están, de 5 a 200 caracteres.",
  complementCheck: {
    /** `others`: ese pago cubrió más facturas a crédito. */
    cancelled: (others: boolean) =>
      `Revisé hoy en el SAT que el complemento está vigente. ${ownFiles}, y que incluye esa factura${
        others
          ? " y las demás a crédito del mismo RFC que cubrió ese pago, con sus importes"
          : ", con su importe"
      }, la fecha y la forma reales del pago.`,
    coexists: `Revisé hoy en el SAT que el complemento hecho a mano está vigente. ${ownFiles}; que incluye esa factura, con su importe, la fecha y la forma reales del pago, y que no incluye las que ya cubre el de la consola.`,
  },
  complementCheckError: "Confirma que revisaste el complemento.",
  complementNote: {
    cancelled: nothingPending,
    coexists: `${nothingPending} Los dos se conservan: no canceles ninguno.`,
  },

  files: "Dónde guardaste el XML de la otra factura y los acuses de la anterior",
  filesHelp: (withReplacedPue: boolean) =>
    withReplacedPue
      ? `${filesHelp} Incluye el XML de la factura de contado y el acuse de la solicitud de su cancelación.`
      : filesHelp,
  filesError: "Escribe dónde guardaste los archivos, de 5 a 200 caracteres.",
  reason: "Motivo",
  reasonAuditHint: "queda en Auditoría",
  reasonError: "Escribe el motivo, de 10 a 500 caracteres.",
  satCheck: (issuerRfc: string) =>
    `Comprobé hoy en el SAT que la otra factura está vigente. En su XML revisé que el emisor es ${issuerRfc}, y que el cliente, el periodo y el importe son los de este cobro.`,
  satCheckHelp:
    "Es el RFC que emitió la factura original, aunque hoy emita otro. Si la otra factura tiene otro emisor, no cierres: consulta a tu contador.",
  satCheckError: "Comprueba en el SAT la otra factura antes de cerrar.",
  confirmCheck: "Entiendo que esta factura no se podrá timbrar.",
  confirmError: "Confirma que entiendes que esta factura no se podrá timbrar.",

  success: "Factura cerrada sin timbrar",
  closedUnpaid: (responsible: string | null) =>
    `El cobro sigue por cobrar.${responsible ? ` Cuando se pague, ${responsible} hace el complemento a mano.` : ""}`,
  /** `responsible` es `null` si falta confirmar quién lo hace. */
  closedPaid: (responsible: string | null, { deadline, overdue }: ComplementTerm) => {
    const who = responsible
      ? `${responsible} ${overdue ? "debe hacer" : "hace"} el complemento a mano`
      : "Del complemento, falta confirmar quién lo hace. Se hace a mano";
    const when = overdue
      ? ` cuanto antes: el plazo venció el ${deadline}`
      : `, a más tardar el ${deadline}`;
    return `El cobro sigue pagado. ${who}${when}. ${captureFolio}`;
  },
  closedWithComplement: {
    cancelled: "El cobro sigue pagado y el folio de su complemento quedó guardado.",
    coexists:
      "El cobro sigue pagado y el folio de su complemento hecho a mano quedó guardado. El de la consola no cambia. No canceles ninguno.",
  },
  creditNotesDiscarded: (n: number) =>
    n === 1
      ? "Había una nota de crédito pendiente y se descartó. Pide a tu contador que la haga a mano."
      : `Había ${n} notas de crédito pendientes y se descartaron. Pide a tu contador que las haga a mano.`,

  /** Factura ya cerrada. `method` es `null` en un cierre anterior. */
  closed: (date: string, uuid: string, method: ExternalPaymentMethod | null) =>
    `Esta factura se cerró sin timbrar el ${date}. El cobro se facturó a mano${method ? `, ${method === "PUE" ? "de contado" : "a crédito"},` : ""} con el folio fiscal ${uuid}. Si hay una devolución, la nota de crédito la hace tu contador.`,
  replacedPue: (uuid: string) =>
    `Sustituye a la factura de contado ${uuid}, que no se pagó en su mes. Comprueba que el SAT ya la muestre cancelada.`,
  /** En los dos, `responsible` es `null` si falta confirmar; `closer`, quien cerró esa factura. */
  futureComplement: (responsible: string | null, closer: string | null) =>
    responsible
      ? `Complemento de pago: lo hace ${responsible} a mano cuando se pague el cobro. La consola no lo emite.`
      : `Complemento de pago: falta confirmar quién lo hace. Se hace a mano cuando se pague el cobro. La consola no lo emite.${closedBy(closer)}`,
  pendingComplement: (
    responsible: string | null,
    { deadline, overdue }: ComplementTerm,
    closer: string | null,
    /** La hoja del complemento no sabe cuál factura es, y dice «el sistema». */
    { issuer, closedBy: closedByText } = { issuer: "La consola", closedBy },
  ) =>
    `Complemento de pago pendiente: ${responsible ? `lo hace ${responsible}` : "falta confirmar quién lo hace. Se hace"} a mano, ${overdue ? `cuanto antes, porque el plazo venció el ${deadline}` : `a más tardar el ${deadline}`}, con todas las facturas a crédito del mismo RFC que cubrió ese pago. ${issuer} no lo emite.${responsible ? "" : closedByText(closer)} ${captureFolio}`,
  complementCaptured: (uuid: string) =>
    `Complemento de pago: hecho a mano, con el folio fiscal ${uuid}.`,
  /** El de la consola que se conservó junto con el hecho a mano. */
  coexisting: (uuid: string, cancelled: boolean) =>
    cancelled
      ? `El de la consola, ${uuid}, ya está cancelado y cubría las demás facturas de ese pago. Consulta a tu contador.`
      : `El de la consola, ${uuid}, cubre las demás facturas de ese pago. No canceles ninguno.`,
  /** Se quitó el folio del hecho a mano y el de la consola sigue vigente. */
  folioMissing: (
    oursUuid: string,
    { deadline, overdue }: ComplementTerm,
    owner: boolean,
    /** La hoja del complemento dice «del sistema». */
    from: "de la consola" | "del sistema" = "de la consola",
  ) =>
    `Falta el folio del complemento hecho a mano. Las demás facturas de ese pago ya están en el ${from}, ${oursUuid}. Si el hecho a mano está bien, ${owner ? "captura" : "el propietario debe capturar"} otra vez su folio y su monto. Si se canceló o está mal, no hagas otro ni canceles el ${from}: avisa ${owner ? "a soporte técnico" : "al propietario"} para que lo revise un contador. El plazo ${overdue ? "venció" : "vence"} el ${deadline}.`,

  errors: {
    ownerOnly: "Solo el propietario de la plataforma puede cerrar esta factura.",
    transferChanged:
      "No se cerró la factura: cambió la transferencia que avisó el cliente. Ya ves los datos nuevos; lo que escribiste sigue aquí. Revisa los avisos antes de intentar cerrar otra vez.",
    coexistingInProcess: (uuid: string) =>
      `No se cerró la factura: el SAT muestra en proceso de cancelación el complemento de la consola, ${uuid}. Para conservar los dos, ambos deben estar vigentes. No canceles el hecho a mano y consulta a tu contador antes de seguir.`,
    coexistingCancelled: (uuid: string) =>
      `No se cerró la factura: el complemento de la consola, ${uuid}, ya está cancelado en el SAT. No canceles el hecho a mano. Revisa que incluya todas las facturas de ese pago y vuelve a responder la pregunta, más abajo. Si le falta alguna, no cierres y consulta a tu contador.`,
    /** Con la pregunta a la vista: los pasos salen al responder. */
    complementAppeared: (uuid: string) =>
      `No se cerró la factura: la consola ya emitió un complemento de ese pago, ${uuid}, y no incluye la otra factura. No canceles ninguno. Responde más abajo si ya hay otro hecho a mano.`,
    notHeld:
      "Solo se puede cerrar una factura sustituta que esté detenida. Actualiza la página y revisa su estado.",
    chargeInactive: "Este cobro ya no está activo. Su factura no se puede cerrar así.",
    pueMonthEnded:
      "No se puede cerrar con esta factura: es de contado, su mes ya terminó y el cobro sigue sin pagar. Primero debe sustituirse por una a crédito. Usa el folio de la nueva.",
    pueNotMatching:
      "El pago no coincide con el mes o la forma de esta factura de contado. Tiene que sustituirse antes de cerrar. Consulta a tu contador.",
    issuerUnreadable:
      "No se puede cerrar: la consola no pudo leer qué RFC emitió la factura original, y sin ese dato no se puede comprobar la otra factura. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.",
    issuerMismatch:
      "No se cerró la factura: cambió el RFC del emisor que muestra esta hoja. Actualiza la página, compáralo con el XML de la otra factura y vuelve a intentarlo.",
    otherIssuerUnknown:
      "No se cerró la factura: la consola no pudo leer qué RFC emitió otra factura de ese pago. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.",
    multipleIssuers: (folios: string, term: ComplementTerm) =>
      `No se puede cerrar con esta factura: ese pago también cubrió facturas de otro emisor, ${folios}. El complemento lo hace quien recibió el dinero. Revisa en qué cuenta entró el pago y consulta a tu contador antes de hacerlo: el plazo ${termText(term)}. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.`,
    depositChanged:
      "No se cerró la factura: los cobros de ese pago cambiaron mientras la cerrabas. Actualiza la página, revisa los datos y vuelve a intentarlo.",
    depositInvoiceUnconfirmed:
      "Todavía no se puede cerrar: otra factura de ese pago se envió a timbrar y la consola aún no sabe si se timbró. No hagas el complemento a mano todavía. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.",
    cardInProgress:
      "Todavía no se puede cerrar: hay un cobro con tarjeta en curso. Espera a que se confirme. Después actualiza la página, revisa si el cobro ya aparece pagado y vuelve a intentarlo.",
    cardNeedsBank:
      "Todavía no se puede cerrar: hay un cobro con tarjeta que el cliente debe autorizar con su banco. Espera a que lo autorice o a que ese intento termine, actualiza la página y vuelve a intentarlo.",
    // El complemento que la consola emitió para ese pago.
    complementUnconfirmed:
      "Todavía no se puede cerrar: la consola envió a timbrar un complemento de ese pago y aún no sabe si se timbró. No hagas otro a mano. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.",
    complementStamped:
      "No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago y no la incluye. No hagas otro por separado: consulta a tu contador cómo corregirlo. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.",
    complementReplace: (uuid: string) =>
      `No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago, ${uuid}, y no la incluye. Si ya se hizo otro a mano, no canceles ninguno y consulta a tu contador. Si no, hace falta uno nuevo con todas las facturas a crédito del mismo RFC que cubrió ese pago y con la fecha real del pago, que sustituya al de la consola (relación 04). Después se cancela el de la consola con motivo 01 y el folio del nuevo. Consulta antes a tu contador. Cuando el SAT lo muestre «Cancelado», vuelve a esta hoja con el folio del nuevo. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.`,
    complementReplaceInvoice: (uuid: string) =>
      `No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago, ${uuid}, y no la incluye. No hagas otro por separado. Como esta factura se hizo después del pago, lo normal es sustituirla por una de contado con la forma real del pago (relación 04), cancelar la de crédito con motivo 01 y el folio de la nueva, y cerrar con la de contado. Así el complemento de la consola no cambia. Consulta antes a tu contador.`,
    complementAtSat: (uuid: string, inProcess: boolean, term: ComplementTerm) =>
      `El SAT muestra hoy el complemento ${uuid} ${inProcess ? "en proceso de cancelación" : "vigente"}. Si ya pediste cancelarlo, espera a que el SAT lo muestre «Cancelado» y vuelve a intentar el cierre. El plazo del complemento no cambia por esperar: ${termText(term)}. Si el cliente rechazó la cancelación o no puedes esperar, consulta a tu contador.`,
    complementSatUnconfirmed: (uuid: string, term: ComplementTerm) =>
      `Todavía no se puede cerrar: la consola no pudo confirmar en el SAT si el complemento de ese pago, ${uuid}, sigue vigente. No hagas otro a mano por ahora. Inténtalo más tarde; si sigue igual, avisa a soporte técnico. El plazo del complemento ${termText(term)}: si no puedes esperar, consulta a tu contador.`,
    complementCancelling: (term: ComplementTerm) =>
      `Todavía no se puede cerrar: el complemento que la consola emitió para ese pago está en proceso de cancelación. No hagas otro a mano por ahora. Inténtalo de nuevo cuando la consola lo muestre cancelado. El plazo del complemento ${termText(term)}: si no puedes esperar, consulta a tu contador.`,
    complementCancelRejected:
      "No se puede cerrar con esta factura: se rechazó la cancelación del complemento que la consola emitió para ese pago, y sigue vigente. No hagas otro por separado: consulta a tu contador.",
    /** El complemento a mano de ese pago ya tiene folio. */
    folioCaptured: (uuid: string, issuedAfterPayment: boolean) =>
      `Todavía no se puede cerrar: el complemento a mano de ese pago ya tiene folio, ${uuid}. Revisa en su XML si incluye la otra factura. Si la incluye: quita el folio con «Lo capturé mal», cierra aquí y captura el mismo folio enseguida. No hagas otro ni canceles nada. Si no la incluye: no hagas otro solo para ella. ${
        issuedAfterPayment
          ? "Como se hizo después del pago, lo normal es sustituirla por una de contado con la forma real del pago (relación 04), cancelar la de crédito con motivo 01 y el folio de la nueva, y cerrar con la de contado. Así el complemento no cambia. Consulta antes a tu contador."
          : "Primero se emite uno nuevo con todas las facturas a crédito del mismo RFC que cubrió ese pago y con la fecha real del pago, que sustituya al anterior (relación 04). Cuando lo tengas, quita el folio con «El complemento se canceló o está mal», cierra aquí y captura el nuevo enseguida. Después se cancela el anterior con motivo 01 y el folio del nuevo, si aún no se cancela."
      }`,
  },
};
