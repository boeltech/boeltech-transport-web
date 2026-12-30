/** Registrar un pago o la entrega de un anticipo cuando quien mira participó en él. */

export type DisbursementSubject = "settlement" | "advance";

const RECORD: Record<DisbursementSubject, { one: string; indefinite: string; many: string }> = {
  settlement: { one: "este pago", indefinite: "un pago", many: "pagos" },
  advance: { one: "este anticipo", indefinite: "un anticipo", many: "anticipos" },
};

const NOT_ELIGIBLE = "La regla de autorización de tu empresa no te incluye en este paso.";
const GENERIC = "No puedes hacer este paso.";

export const disbursementCopy = {
  participatedChip: "Participaste",
  participated: (subject: DisbursementSubject) =>
    `Participaste en ${RECORD[subject].one}: lo registra otra persona.`,
  confirmTitle: (subject: DisbursementSubject) =>
    `¿Registrar ${RECORD[subject].indefinite} en el que participaste?`,
  confirmBody:
    "Nadie más puede registrarlo, así que puedes hacerlo tú. Quedará marcado como «Autorregistrado».",
  batchNotice: (count: number) =>
    count === 1
      ? "Incluye 1 pago en el que participaste. Quedará marcado como «Autorregistrado»."
      : `Incluye ${count} pagos en los que participaste. Quedarán marcados como «Autorregistrado».`,
  badge: "Autorregistrado",
  badgeTooltip: {
    settlement:
      "Registró el pago alguien que lo armó o lo envió, porque en ese momento nadie más podía hacerlo.",
    advance:
      "Registró la entrega alguien que lo armó o lo envió, porque en ese momento nadie más podía hacerlo.",
  } satisfies Record<DisbursementSubject, string>,
};

/** Por qué no se puede registrar este pago o anticipo. */
export function disbursementReasonText(
  reason: string | null,
  subject: DisbursementSubject,
): string {
  const { one, many } = RECORD[subject];
  switch (reason) {
    case "other_can_register":
      return disbursementCopy.participated(subject);
    case "no_one_can_register":
      return `Participaste en ${one} y nadie más puede registrarlo. Hace falta un administrador activo u otra persona con permiso para registrar ${many}.`;
    case "maker_unknown":
      return `No se sabe quién armó ${one}, por eso no se puede registrar. Cancélalo y créalo de nuevo.`;
    case "not_eligible":
      return NOT_ELIGIBLE;
    default:
      return GENERIC;
  }
}

/** Lo mismo para el botón del corte, que registra varios pagos a la vez. */
export function payRunDisbursementReasonText(reason: string | null, payments: number): string {
  if (payments <= 1) {
    switch (reason) {
      // Motivos del API anterior: también son «participaste».
      case "counterpart_available":
      case "not_exempt_role":
        return disbursementCopy.participated("settlement");
      default:
        return disbursementReasonText(reason, "settlement");
    }
  }
  switch (reason) {
    case "other_can_register":
    case "counterpart_available":
    case "not_exempt_role":
      return "Participaste en estos pagos: los registra otra persona.";
    case "no_one_can_register":
      return "Participaste en estos pagos y nadie más puede registrarlos. Hace falta un administrador activo u otra persona con permiso para registrar pagos.";
    case "maker_unknown":
      return "No se sabe quién armó estos pagos, por eso no se pueden registrar. Cancélalos y créalos de nuevo.";
    default:
      return disbursementReasonText(reason, "settlement");
  }
}
