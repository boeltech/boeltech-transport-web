/** Rechazos de «Cerrar sin timbrar»: qué dice la hoja y dónde. */
import { isAxiosError } from "axios";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { closeExternalCopy } from "../copy/closeExternalCopy";
import type { CloseExternalCfdiFormData } from "../validation";
import { complementTerm } from "./externalCloseNotes";
import { formatCollectionsCents, formatDeadlineDay } from "./opsCollectionsCopy";

const copy = closeExternalCopy;
const text = closeExternalCopy.errors;

export type CloseExternalField = keyof CloseExternalCfdiFormData;

export interface CloseExternalFieldError {
  name: CloseExternalField;
  message: string;
  /** El error trae además un aviso debajo del campo. */
  type?: typeof SUM_MISMATCH;
}

/** Los dos complementos no suman lo pagado. */
export const SUM_MISMATCH = "sum_mismatch";

export interface CloseExternalFailure {
  /** Arriba de la hoja, un párrafo cada uno. */
  alert?: string[];
  /** En lugar de `alert`, si al volver a leer se pregunta por el complemento. */
  alertIfAsked?: string[];
  /** Bajo su campo. */
  fields?: CloseExternalFieldError[];
  /** Los datos de la hoja ya son otros: hay que volver a leerlos. */
  reread?: boolean;
  /** La respuesta a «¿Por qué es a crédito?» ya no aplica. */
  dropPpdCase?: boolean;
  /** Tampoco la de «¿Ya hay un complemento hecho a mano…?». */
  dropAnswer?: boolean;
}

/** Campo del API → campo de la hoja, con su error. */
const FIELD_ERRORS: Record<string, CloseExternalFieldError> = {
  external_uuid: { name: "externalUuid", message: copy.uuidError },
  issued_on: { name: "issuedOn", message: copy.issuedOnError },
  payment_method: { name: "paymentMethod", message: copy.methodError },
  receiver_rfc: { name: "receiverRfc", message: copy.receiverRfcError },
  payment_form: { name: "paymentForm", message: copy.paymentFormError },
  ppd_after_payment: { name: "ppdCase", message: copy.ppdCaseError },
  "ppd_after_payment.case": { name: "ppdCase", message: copy.ppdCaseError },
  "ppd_after_payment.replaced_pue_uuid": { name: "replacedUuid", message: copy.uuidError },
  "ppd_after_payment.replaced_pue_issued_on": {
    name: "replacedIssuedOn",
    message: copy.issuedOnError,
  },
  "ppd_after_payment.pue_cancel_receipt_confirmed": {
    name: "replacedConfirmed",
    message: copy.replacedConfirmedError,
  },
  "ppd_after_payment.conserve_confirmed": {
    name: "conserveConfirmed",
    message: copy.conserveError,
  },
  responsible_name: { name: "responsibleName", message: copy.responsibleError },
  files_ref: { name: "filesRef", message: copy.filesError },
  reason: { name: "reason", message: copy.reasonError },
  sat_valid_confirmed: { name: "satValidConfirmed", message: copy.satCheckError },
  existing_complement: { name: "complementAnswer", message: copy.existingError },
  "existing_complement.answer": { name: "complementAnswer", message: copy.existingError },
  "existing_complement.uuid": { name: "complementUuid", message: copy.complementUuidError },
  "existing_complement.amount_cents": {
    name: "complementAmount",
    message: copy.complementAmountError,
  },
  "existing_complement.issued_by_name": { name: "complementBy", message: copy.complementByError },
  "existing_complement.files_location": {
    name: "complementFiles",
    message: copy.complementFilesError,
  },
  "existing_complement.confirmed": {
    name: "complementConfirmed",
    message: copy.complementCheckError,
  },
};
const FOLIO_IN_USE: CloseExternalFieldError = {
  name: "complementUuid",
  message: copy.complementUuidInUse,
};

const ALERTS: Partial<Record<string, string>> = {
  SAAS_CFDI_NOT_HELD_SUBSTITUTE: text.notHeld,
  SAAS_CFDI_EXTERNAL_CHARGE_INACTIVE: text.chargeInactive,
  SAAS_CFDI_EXTERNAL_PUE_MONTH_ENDED: text.pueMonthEnded,
  SAAS_CFDI_EXTERNAL_PUE_NOT_MATCHING: text.pueNotMatching,
  SAAS_CFDI_ORIGINAL_ISSUER_UNREADABLE: text.issuerUnreadable,
  SAAS_PAYMENT_ISSUER_UNKNOWN: text.otherIssuerUnknown,
  SAAS_CFDI_DEPOSIT_COMPLEMENT_UNCONFIRMED: text.complementUnconfirmed,
  SAAS_CFDI_DEPOSIT_INVOICE_UNCONFIRMED: text.depositInvoiceUnconfirmed,
};

type Details = Record<string, unknown>;

const termOf = (details: Details) =>
  complementTerm(
    String(details.deadline ?? ""),
    typeof details.days_left === "number" ? details.days_left : null,
  );

interface DepositComplement {
  /** `null` si se envió a timbrar y falta la respuesta. */
  uuid: string | null;
  state: string;
  points_to_cancelled_original?: boolean;
  /** `null` si se está cancelando o se rechazó su cancelación: el texto sale de `state`. */
  sat_status: string | null;
}

/** La consola ya emitió un complemento de ese pago. */
function stampedComplementFailure(details: Details): CloseExternalFailure {
  // Deciden los que tienen folio y siguen vivos en el SAT.
  const complements = ((details.complements ?? []) as DepositComplement[]).filter(
    (c): c is DepositComplement & { uuid: string } =>
      c.uuid !== null && c.sat_status !== "cancelled",
  );
  const term = termOf(details);
  const unconfirmed = complements.find((c) => c.sat_status === "unconfirmed");
  if (unconfirmed) return { alert: [text.complementSatUnconfirmed(unconfirmed.uuid, term)] };
  if (complements.some((c) => c.state === "cancel_in_progress")) {
    return { alert: [text.complementCancelling(term)] };
  }
  if (complements.some((c) => c.state === "cancel_rejected")) {
    return { alert: [text.complementCancelRejected] };
  }
  const [complement] = complements;
  if (!complement) return { alert: [text.complementStamped] };
  const { uuid } = complement;
  const general = complements.some((c) => c.points_to_cancelled_original);
  const main =
    !general && details.exit === "single_complement"
      ? text.complementReplace(uuid)
      : !general && details.exit === "replace_with_pue"
        ? text.complementReplaceInvoice(uuid)
        : text.complementStamped;
  const inProcess = complement.sat_status === "in_process";
  return {
    alert: [main, text.complementAtSat(uuid, inProcess, term)],
    ...(inProcess ? {} : { alertIfAsked: [text.complementAppeared(uuid)] }),
    reread: true,
  };
}

/** La fecha del complemento es la única cuyo error depende de los datos. */
function fieldError(
  key: string,
  details: Details,
  earliest: string,
): CloseExternalFieldError | undefined {
  if (key !== "existing_complement.issued_on") return FIELD_ERRORS[key];
  const min = typeof details.issued_on_min === "string" ? details.issued_on_min : earliest;
  return {
    name: "complementIssuedOn",
    message: copy.complementIssuedOnError(formatDeadlineDay(min)),
  };
}

/** La respuesta a «¿Por qué es a crédito?» no corresponde. */
function invalidCaseFailure(reason: unknown, paidOn: string | null): CloseExternalFailure | null {
  switch (reason) {
    case "replaced_pue_paid_in_month":
    case "replaced_pue_after_payment":
      return paidOn
        ? {
            fields: [
              {
                name: "replacedIssuedOn",
                message: copy.replacedPaidInMonth(formatDeadlineDay(paidOn)),
              },
            ],
          }
        : null;
    case "replaced_pue_cancel_receipt_unconfirmed":
      return { fields: [{ name: "replacedConfirmed", message: copy.replacedConfirmedError }] };
    // Con la hoja abierta se quitó el pago o cambió su fecha.
    case "not_same_day":
    case "not_applicable":
      return { alert: [text.depositChanged], reread: true, dropPpdCase: true };
    default:
      return null;
  }
}

/** El 401, el 402 y el 403 llegan sin convertir a `ApiError`. */
export const isOwnerOnlyError = (error: unknown): boolean =>
  (isAxiosError(error) ? error.response?.data?.code : isApiError(error) && error.code) ===
  "PLATFORM_ROLE_FORBIDDEN";

export function describeCloseExternalError(
  error: unknown,
  {
    afterPayment,
    paidOn,
    earliestComplement,
  }: { afterPayment: boolean; paidOn: string | null; earliestComplement: string },
): CloseExternalFailure {
  if (isUnconfirmedRequest(error)) return { alert: [UNCONFIRMED_REQUEST_COPY.description] };
  if (isOwnerOnlyError(error)) return { alert: [text.ownerOnly] };
  const other = { alert: [getErrorMessage(error)] };
  if (!isApiError(error)) return other;
  const details = (error.details ?? {}) as Details;
  const alert = ALERTS[error.code ?? ""];
  if (alert) return { alert: [alert] };
  switch (error.code) {
    case "SAAS_CFDI_EXTERNAL_RECEIVER_RFC_INVALID":
      return { fields: [FIELD_ERRORS.receiver_rfc] };
    // La pregunta quizá no está en pantalla: aparece al volver a leer.
    case "SAAS_CFDI_EXTERNAL_RESPONSIBLE_REQUIRED":
      return { fields: [FIELD_ERRORS.responsible_name], reread: true };
    case "SAAS_CFDI_EXTERNAL_PPD_CASE_REQUIRED":
      return { fields: [FIELD_ERRORS.ppd_after_payment], reread: true };
    case "SAAS_CFDI_EXTERNAL_PPD_CASE_INVALID":
      return invalidCaseFailure(details.reason, paidOn) ?? other;
    case "SAAS_CFDI_EXTERNAL_UUID_IN_USE":
      if (details.field === "existing_complement.uuid") return { fields: [FOLIO_IN_USE] };
      if (details.field === "external_uuid") {
        return { fields: [{ name: "externalUuid", message: getErrorMessage(error) }] };
      }
      return details.field === "ppd_after_payment.replaced_pue_uuid"
        ? {
            fields: [
              {
                name: "replacedUuid",
                message:
                  details.same_charge === true
                    ? copy.replacedUuidRepeated
                    : copy.replacedUuidOtherCharge,
              },
            ],
          }
        : other;
    case "SAAS_CFDI_EXTERNAL_ISSUER_MISMATCH":
      return { alert: [text.issuerMismatch], reread: true };
    // Este 409 ya hace que la hoja vuelva a leer sus datos.
    case "SAAS_CFDI_DEPOSIT_CHANGED":
      return { alert: [text.depositChanged] };
    case "SAAS_CFDI_DEPOSIT_COMPLEMENT_STAMPED":
      return stampedComplementFailure(details);
    case "SAAS_CFDI_EXTERNAL_TRANSFER_CHANGED":
      return { alert: [text.transferChanged], reread: true };
    case "SAAS_CFDI_EXISTING_COMPLEMENT_ANSWER_REQUIRED":
      return { fields: [FIELD_ERRORS.existing_complement], reread: true, dropAnswer: true };
    case "SAAS_CFDI_COMPLEMENTS_SUM_MISMATCH":
      return {
        fields: [
          {
            name: "complementAmount",
            message: copy.sumMismatch(
              formatCollectionsCents(Number(details.sum_cents)),
              formatCollectionsCents(Number(details.paid_cents)),
            ),
            type: SUM_MISMATCH,
          },
        ],
      };
    case "SAAS_CFDI_COEXISTING_COMPLEMENT_NOT_VALID":
      return details.sat_status === "cancelled"
        ? {
            alert: [text.coexistingCancelled(String(details.uuid))],
            reread: true,
            dropAnswer: true,
          }
        : { alert: [text.coexistingInProcess(String(details.uuid))] };
    case "SAAS_EXTERNAL_COMPLEMENT_FOLIO_IN_USE":
      return { fields: [FOLIO_IN_USE] };
    case "SAAS_EXTERNAL_COMPLEMENT_INVALID": {
      const field = fieldError(String(details.field), details, earliestComplement);
      return field ? { fields: [field] } : other;
    }
    case "SAAS_CFDI_DEPOSIT_EXTERNAL_COMPLEMENT_CAPTURED": {
      const { folio } = details;
      return typeof folio === "string"
        ? { alert: [text.folioCaptured(folio, afterPayment)] }
        : other;
    }
    case "SAAS_CFDI_DEPOSIT_MULTIPLE_ISSUERS":
      return Array.isArray(details.folios)
        ? { alert: [text.multipleIssuers(joinFolios(details.folios as string[]), termOf(details))] }
        : other;
    case "SAAS_CHARGE_IN_FLIGHT":
      return {
        alert: [details.status === "requires_action" ? text.cardNeedsBank : text.cardInProgress],
      };
    case "VALIDATION_ERROR": {
      const fields = Object.keys(details)
        .map((key) => fieldError(key, details, earliestComplement))
        .filter((field) => field !== undefined);
      return fields.length > 0 ? { fields } : other;
    }
    default:
      return other;
  }
}

/** «A, B y C» */
export const joinFolios = (folios: string[]): string => new Intl.ListFormat("es").format(folios);
