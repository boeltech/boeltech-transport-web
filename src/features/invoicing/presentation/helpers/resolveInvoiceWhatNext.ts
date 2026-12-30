/**
 * FA6 / X5 — un solo «Qué sigue» por prioridad (artboard Estados).
 * Prioridad: 1 stamp error/PAC → 2 sustitución parcial → 3 cancel pending
 * → 4 falso/post-cancel → 4b PUE overdue → 5 atención fiscal → 5b PUE approaching
 * → 7 enviar/cobrar → cancelada acuse.
 * Rama 7 (pedido 2026-12-05-enviar-cliente-sin-destinatarios): sin
 * destinatarios → «Falta a quién enviar» (D1–D4); factura global sin
 * destinatarios no pide envío (D9).
 */

import { formatDate, formatDayMonth } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  closedPueDeadline,
  isCorrectedPueToCollect,
  isPuePartiallyPaid,
  PAYMENT_FORM_TO_BE_DEFINED,
  pueDeadlineMonth,
} from "@features/invoicing/domain";
import type {
  CartaPorteReadiness,
  ConsultPacFeedback,
  Invoice,
  PueCollectionPhase,
  StampingReadiness,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { firstCartaPorteReason } from "../utils/cartaPorteChecklistHints";
import { describeConsultPacFeedback } from "./describeConsultPacFeedback";
import {
  hasVisibleStampError,
  isTripDataStampError,
  resolveStampErrorOrigin,
} from "../../domain/isStampTransportError";
import { isStampsBagLow } from "../../domain/stampingReadiness";
import {
  canOfferResendFromPending,
  hasCancellationSatSubState,
} from "./pendingCancellationResend";

const copy = invoicingCopy.detail.whatNext;
const pueCopy = invoicingCopy.detail.pueCollection;

export type InvoiceWhatNextKind =
  | "stamp_error"
  | "consult_pac"
  | "stamp"
  | "stamp_blocked"
  | "resume_substitution_cancel"
  | "consult_replacement"
  | "consult_sat"
  | "cancel_operation"
  | "pue_overdue_substitute"
  | "pue_corrected_collect"
  | "pue_partial"
  | "fiscal_attention_substitute"
  | "pue_approaching_collect"
  | "register_payment"
  | "send"
  | "send_no_recipients"
  | "cancelled_receipt"
  | "none";

export type InvoiceWhatNextTone = "critical" | "warning" | "default" | "info";

export type InvoiceWhatNextAction =
  | "stamp"
  | "edit_draft"
  | "consult_pac"
  | "resume_cancel"
  | "open_replacement"
  | "consult_sat"
  | "cancel"
  | "substitute"
  | "substitute_real_form"
  | "register_payment"
  | "view_payments"
  | "send"
  | "download_receipt"
  | "resolve_stamping"
  | "open_client"
  | "open_trip"
  | "none";

export interface InvoiceWhatNext {
  readonly kind: InvoiceWhatNextKind;
  readonly tone: InvoiceWhatNextTone;
  readonly title: string;
  readonly body: string;
  readonly action: InvoiceWhatNextAction;
  readonly ctaLabel: string | null;
  /** Párrafos bajo el cuerpo, en el color del texto normal (HS-51). */
  readonly details?: readonly string[];
  /** Segundo botón, siempre con borde: el sólido es el del CTA. */
  readonly secondaryAction?: InvoiceWhatNextAction;
  readonly secondaryCtaLabel?: string | null;
  /**
   * F6 / RL2: cuando el CTA es de otro rol, copy bajo el cuerpo
   * («Lo hace un gerente o administrador»).
   */
  readonly ownerHint?: string | null;
  /** Prefill cancel motivo 03 cuando el camino es falso/post-cancel. */
  readonly cancelCodeDefault?: "03";
  /** Prefill Sustituir PUE→PPD. */
  readonly substitutePueToPpd?: boolean;
  /** R9 — aviso no bloqueante debajo del Qué sigue. */
  readonly stampWarning?: boolean;
  /** R9 — razón para deshabilitar Timbrar. */
  readonly stampDisabledReason?: string | null;
  /** HS-45 — viaje que abre la acción `open_trip`. */
  readonly tripId?: string | null;
  /** D3 — cliente cuya ficha abre la acción `open_client` / el enlace secundario. */
  readonly clientId?: string | null;
  /** D3 — enlace secundario (contador: «Ver ficha del cliente»). */
  readonly secondaryLinkLabel?: string | null;
  /** D9 — línea secundaria bajo el cuerpo (factura global sin envío por correo). */
  readonly note?: string | null;
}

/** D1/D4 — destinatarios de envío vistos desde el detalle. */
export interface InvoiceWhatNextSendRecipients {
  readonly status: "loading" | "error" | "ready";
  readonly count: number;
  readonly isGlobal: boolean;
  readonly clientId: string | null;
}

export interface ResolveInvoiceWhatNextInput {
  readonly invoice: Invoice;
  readonly canExecute: boolean;
  /** `finance.create`: el permiso que exige la API para registrar un cobro. */
  readonly canRegisterPayment: boolean;
  readonly canAdminManagerFiscal: boolean;
  readonly canEditDraft: boolean;
  /** F6 / X19: sin finance.read no citar montos en el cuerpo. */
  readonly showAmounts?: boolean;
  readonly showFalseTripCancel: boolean;
  readonly falseTripCancelBlocked: boolean;
  readonly showPostCancelCancel: boolean;
  readonly postCancelCancelBlocked: boolean;
  readonly showTripFiscalAttention: boolean;
  readonly showSubstitutionCancelPendingOriginal: boolean;
  readonly showSubstitutionCancelPendingSubstitute: boolean;
  /** R9 — readiness del borrador (staff). */
  readonly stampingReadiness?: StampingReadiness | null;
  /** Carta Porte del borrador guardado: si falta algo, tampoco se puede timbrar aquí. */
  readonly cartaPorteReadiness?: CartaPorteReadiness | null;
  /** Aún sin respuesta de esa revisión: no se afirma que pasó. */
  readonly cartaPorteCheck?: "checking" | "failed" | null;
  /** R9 — admin puede ir a resolver el bloqueo. */
  readonly canResolveStampingBlock?: boolean;
  /** D1/D4 — sin dato (o `loading`/`error`) la rama 7 se comporta como antes. */
  readonly sendRecipients?: InvoiceWhatNextSendRecipients | null;
  /** D3 — `clients.update` (admin/gerente). */
  readonly canEditClient?: boolean;
  /** M2-0 — resultado de la última consulta al PAC de esta factura (solo la vigente). */
  readonly consultPac?: ConsultPacFeedback | null;
}

function deadlineLabel(deadlineYmd: string): string {
  return formatDate(`${deadlineYmd}T12:00:00`);
}

function puePartialWhatNext(
  input: ResolveInvoiceWhatNextInput,
  tone: InvoiceWhatNextTone,
): InvoiceWhatNext {
  return {
    kind: "pue_partial",
    tone,
    title: copy.puePartialTitle,
    body: copy.puePartialBody,
    action: input.canExecute ? "view_payments" : "none",
    ctaLabel: input.canExecute ? copy.puePartialCta : null,
  };
}

/** 4b — PUE sin cobros y con el plazo vencido (D33). */
function pueClosedWhatNext(
  input: ResolveInvoiceWhatNextInput,
  deadlineYmd: string,
  fromOriginal: boolean,
): InvoiceWhatNext {
  const owns = input.canAdminManagerFiscal;
  const canRegister = input.canRegisterPayment;
  const deadline = formatDayMonth(deadlineYmd);
  const month = pueDeadlineMonth(deadlineYmd);
  const registerCta = pueCopy.registerMonthCta(month);

  if (isCorrectedPueToCollect(input.invoice)) {
    return {
      kind: "pue_corrected_collect",
      tone: "warning",
      title: copy.pueCorrectedTitle(month),
      body: copy.pueCorrectedBody(month, deadline),
      action: canRegister ? "register_payment" : "none",
      ctaLabel: canRegister ? registerCta : null,
      secondaryAction: owns ? "substitute" : "none",
      secondaryCtaLabel: owns ? copy.pueOverdueCta : null,
      substitutePueToPpd: true,
    };
  }

  const toBeDefined =
    input.invoice.paymentForm === PAYMENT_FORM_TO_BE_DEFINED;
  const secondary = toBeDefined
    ? owns && { action: "substitute_real_form" as const, label: pueCopy.realFormCta }
    : canRegister && { action: "register_payment" as const, label: registerCta };
  return {
    kind: "pue_overdue_substitute",
    tone: "critical",
    title: copy.pueOverdueTitle,
    body: copy.pueOverdueBody(deadline, fromOriginal),
    details: [
      toBeDefined
        ? pueCopy.realFormBody(deadline, true)
        : copy.pueOverduePaidOnTime(deadline),
      copy.pueOverduePartial,
    ],
    action: owns ? "substitute" : "none",
    ctaLabel: owns ? copy.pueOverdueCta : null,
    secondaryAction: secondary ? secondary.action : "none",
    secondaryCtaLabel: secondary ? secondary.label : null,
    ownerHint: owns
      ? null
      : toBeDefined
        ? pueCopy.realFormOwnerHint
        : copy.pueOverdueOwnerHint,
    substitutePueToPpd: true,
  };
}

function puePhase(invoice: Invoice): PueCollectionPhase | null {
  return invoice.pueCollection;
}

/**
 * Rama 3 con sub-estado SAT (D6): solo `rejected` + pista del API ofrece
 * reenvío; el resto consulta en el SAT. Sin fecha estimada de vencimiento.
 */
function resolvePendingReceiverWhatNext(
  input: ResolveInvoiceWhatNextInput,
): InvoiceWhatNext {
  const { invoice } = input;
  const consultAction: InvoiceWhatNextAction = input.canExecute
    ? "consult_sat"
    : "none";
  const consultCta = input.canExecute ? copy.consultSatCta : null;
  const requestedAt = invoice.satCancellationRequestedAt
    ? formatDate(invoice.satCancellationRequestedAt)
    : null;
  const requestedDate = requestedAt && requestedAt !== "—" ? requestedAt : null;

  if (invoice.satCancellationSatState === "rejected") {
    const owns = input.canAdminManagerFiscal;
    const withSubstitution = input.showSubstitutionCancelPendingOriginal;
    const body = withSubstitution
      ? copy.pendingRejectedBodySubstitution(
          invoice.activeReplacement?.cfdiUuid ?? invoice.replacementCfdiUuid,
        )
      : copy.pendingRejectedBody;
    const note =
      invoice.satCancellationAttemptCode === "798"
        ? copy.pendingRejectedAlreadyRequestedNote
        : null;
    if (owns && input.canExecute && canOfferResendFromPending(invoice)) {
      return {
        kind: withSubstitution
          ? "resume_substitution_cancel"
          : "cancel_operation",
        tone: "warning",
        title: copy.pendingRejectedTitle,
        body,
        action: withSubstitution ? "resume_cancel" : "cancel",
        ctaLabel: withSubstitution
          ? copy.pendingRejectedSameFolioCta
          : copy.pendingRejectedRetryCta,
        note,
      };
    }
    return {
      kind: "consult_sat",
      tone: "warning",
      title: copy.pendingRejectedTitle,
      body,
      action: consultAction,
      ctaLabel: consultCta,
      ownerHint: owns ? null : copy.ownerHintAdminManager,
      note,
    };
  }

  if (invoice.satCancellationSatState === "unconfirmed") {
    return {
      kind: "consult_sat",
      tone: "warning",
      title: copy.pendingUnconfirmedTitle,
      body: copy.pendingUnconfirmedBody(requestedDate),
      action: consultAction,
      ctaLabel: consultCta,
    };
  }

  return {
    kind: "consult_sat",
    tone: "warning",
    title: copy.pendingInProcessTitle,
    body: copy.pendingInProcessBody(requestedDate),
    action: consultAction,
    ctaLabel: consultCta,
  };
}

export function resolveInvoiceWhatNext(
  input: ResolveInvoiceWhatNextInput,
): InvoiceWhatNext {
  const { invoice } = input;
  const isClientFacingBlocked =
    !input.canAdminManagerFiscal && !input.canExecute;

  // 1a — error de timbrado con algo que contar (HS-45: el texto depende del origen).
  // M2-0 O-2: errores de transporte/conexión no son rechazo; caen a «Timbrar».
  if (
    invoice.status === "draft" &&
    hasVisibleStampError(invoice.lastStampError)
  ) {
    const err = invoice.lastStampError;
    const origin = resolveStampErrorOrigin(err);
    // Preferir hint operativo (p. ej. CFDI40143) sobre message client-safe genérico.
    const message = err.hint ?? err.message ?? "";

    if (origin === "sat" || origin === "app") {
      const tripId = isTripDataStampError(err)
        ? invoice.trips[0]?.tripId
        : undefined;
      const correction = tripId
        ? ({
            action: "open_trip",
            ctaLabel: copy.stampErrorTripCta,
            tripId,
          } as const)
        : ({
            action: input.canEditDraft ? "edit_draft" : "none",
            ctaLabel: input.canEditDraft ? copy.stampErrorCta : null,
          } as const);
      return {
        kind: "stamp_error",
        tone: "critical",
        title: copy.stampErrorTitle,
        body:
          origin === "sat"
            ? copy.stampErrorBody(err.code ?? err.pacCode ?? "", message)
            : copy.stampErrorAppBody(message),
        ...correction,
      };
    }

    // Servicio o sin clasificar: se vuelve a timbrar, salvo que 1c lo bloquee.
    // Plan (HS-47): bloqueado lo cuenta 1c; ya resuelto, queda el «Timbrar» normal.
    if (origin !== "plan" && input.stampingReadiness?.canStamp !== false) {
      return {
        kind: "stamp_error",
        tone: "critical",
        title: copy.stampErrorRetryTitle,
        body:
          origin === "service"
            ? copy.stampErrorServiceBody(message)
            : copy.stampErrorUnknownBody(message),
        action: input.canExecute ? "stamp" : "none",
        ctaLabel: input.canExecute ? copy.stampCta : null,
      };
    }
  }

  // 1b — PAC sin respuesta. «Reintentar timbrado» vive en `InvoiceActions`;
  // aquí solo se recuerda lo que respondió la última consulta.
  if (invoice.status === "stamping") {
    const lastConsult =
      input.consultPac?.kind === "unresponsive"
        ? describeConsultPacFeedback(input.consultPac)
        : null;
    return {
      kind: "consult_pac",
      tone: "warning",
      title: copy.consultPacTitle,
      body: copy.consultPacBody,
      action: input.canExecute ? "consult_pac" : "none",
      ctaLabel: input.canExecute ? copy.consultPacCta : null,
      note: lastConsult
        ? [lastConsult.title, lastConsult.description]
            .filter(Boolean)
            .join(" ")
        : null,
    };
  }

  // 1c — borrador listo (R9: readiness puede bloquear o avisar)
  if (invoice.status === "draft") {
    const readiness = input.stampingReadiness;
    if (readiness && !readiness.canStamp) {
      const canResolve = Boolean(input.canResolveStampingBlock);
      return {
        kind: "stamp_blocked",
        tone: "critical",
        title: copy.stampBlockedTitle,
        body: copy.stampBlockedBody,
        action: canResolve ? "resolve_stamping" : "none",
        ctaLabel: canResolve ? copy.stampBlockedCtaAdmin : null,
        ownerHint: canResolve ? null : copy.stampBlockedOwnerHint,
        stampDisabledReason: copy.stampDisabledReason,
      };
    }

    const cartaPorte = input.cartaPorteReadiness;
    if (cartaPorte?.applies === true && !cartaPorte.ready) {
      return {
        kind: "stamp_blocked",
        tone: "critical",
        title: copy.cartaPorteIncompleteTitle,
        body: copy.cartaPorteIncompleteBody(
          firstCartaPorteReason(cartaPorte).replace(/\.\s*$/, ""),
          cartaPorte.issues.length - 1,
        ),
        action: input.canEditDraft ? "edit_draft" : "none",
        ctaLabel: input.canEditDraft ? copy.cartaPorteIncompleteCta : null,
        stampDisabledReason: invoicingCopy.checklist.cartaPorteStampDisabled,
      };
    }

    const showAmounts = input.showAmounts !== false;
    // FA11 «avisa sin bloquear» en el borrador: sello por vencer o sin
    // verificar (5b), pocos timbres / bolsa agotada o (W18) modo de prueba.
    const stampWarning =
      readiness != null &&
      readiness.canStamp &&
      (readiness.preparation.certificate === "expiring" ||
        readiness.preparation.certificate === "unverified" ||
        (readiness.stamps != null && isStampsBagLow(readiness.stamps)) ||
        readiness.testMode === true);

    const total = showAmounts ? formatMxCurrency(invoice.total) : null;
    const check = cartaPorte ? null : input.cartaPorteCheck;
    let body = total ? copy.stampBody(total) : "Pasó «Antes de timbrar».";
    if (check === "checking") body = copy.cartaPorteChecking;
    if (check === "failed") body = copy.cartaPorteCheckFailed(total);

    return {
      kind: "stamp",
      tone: "default",
      title: copy.stampTitle,
      body,
      stampDisabledReason: check === "checking" ? copy.cartaPorteChecking : null,
      action: input.canExecute ? "stamp" : "none",
      ctaLabel: input.canExecute ? copy.stampCta : null,
      stampWarning: Boolean(stampWarning),
    };
  }

  // 1d — T-4 / m25: original vigente con sustituta aún no timbrada.
  // draft = el PAC confirmó que no se timbró → abrir para timbrar o descartar.
  // stamping (u otro no timbrado) → consultar en el PAC.
  if (
    invoice.status === "stamped" &&
    invoice.activeReplacement != null &&
    invoice.activeReplacement.status !== "stamped"
  ) {
    const replacementIsDraft = invoice.activeReplacement.status === "draft";
    return {
      kind: "consult_replacement",
      tone: "warning",
      title: replacementIsDraft
        ? copy.stampReplacementDraftTitle
        : copy.stampUnconfirmedTitle,
      body: replacementIsDraft
        ? copy.stampReplacementDraftBody
        : copy.stampUnconfirmedBody,
      action: "open_replacement",
      ctaLabel: replacementIsDraft
        ? copy.stampReplacementDraftCta
        : copy.stampUnconfirmedCta,
    };
  }

  // 2 — sustituta con original sin cancelar (paso 2: reintento cancel)
  if (
    input.showSubstitutionCancelPendingOriginal &&
    invoice.status === "stamped"
  ) {
    const owns = input.canAdminManagerFiscal;
    const requesting = invoice.satCancellationStatus === "requesting";
    const reclaimAllowed = invoice.cancellationReclaimAllowed === true;
    const canResume = owns && !(requesting && !reclaimAllowed);
    const showConnectionBody =
      requesting &&
      reclaimAllowed &&
      invoice.satCancellationAttemptCode === "708";
    // Sin 708 no sabemos si el último envío llegó: consultar antes de reintentar.
    if (
      hasCancellationSatSubState(invoice) &&
      requesting &&
      reclaimAllowed &&
      !showConnectionBody
    ) {
      return {
        kind: "consult_sat",
        tone: "warning",
        title: copy.consultSatTitle,
        body: copy.requestingUnknownBody,
        action: input.canExecute ? "consult_sat" : "none",
        ctaLabel: input.canExecute ? copy.consultSatCta : null,
      };
    }
    return {
      kind: "resume_substitution_cancel",
      tone: "warning",
      title: copy.resumeCancelTitle,
      body: showConnectionBody
        ? invoicingCopy.detail.substitute.cancelFailedNoSatConnection
        : copy.resumeCancelBody,
      action: canResume ? "resume_cancel" : "none",
      ctaLabel: canResume ? copy.resumeCancelCta : null,
      ownerHint: owns ? null : copy.ownerHintAdminManager,
    };
  }

  // 3 — cancelación esperando al receptor → Consultar en el SAT (no reenviar)
  if (invoice.status === "cancellation_pending") {
    if (hasCancellationSatSubState(invoice)) {
      return resolvePendingReceiverWhatNext(input);
    }
    return {
      kind: "consult_sat",
      tone: "warning",
      title: copy.consultSatTitle,
      body: copy.consultSatBody(
        invoice.cancellationCode,
        invoice.satCancellationUpdatedAt,
      ),
      action: input.canExecute ? "consult_sat" : "none",
      ctaLabel: input.canExecute ? copy.consultSatCta : null,
    };
  }

  // Vista desde la sustituta: orientar al original
  if (input.showSubstitutionCancelPendingSubstitute) {
    return {
      kind: "resume_substitution_cancel",
      tone: "warning",
      title: copy.resumeCancelTitle,
      body: copy.resumeCancelBodySubstitute,
      action: "none",
      ctaLabel: null,
    };
  }

  // 4 — viaje en falso / post-cancel
  if (input.showFalseTripCancel || input.showPostCancelCancel) {
    const blocked =
      input.showFalseTripCancel
        ? input.falseTripCancelBlocked
        : input.postCancelCancelBlocked;
    if (blocked) {
      return {
        kind: "cancel_operation",
        tone: "warning",
        title: copy.cancelBlockedTitle,
        body: copy.cancelBlockedBody,
        action: "none",
        ctaLabel: null,
      };
    }
    {
      const owns = input.canAdminManagerFiscal;
      return {
        kind: "cancel_operation",
        tone: "warning",
        title: copy.cancelOpTitle,
        body: copy.cancelOpBody,
        action: owns ? "cancel" : "none",
        ctaLabel: owns ? copy.cancelOpCta : null,
        ownerHint: owns ? null : copy.ownerHintAdminManager,
        cancelCodeDefault: "03",
      };
    }
  }

  // 4b — PUE sin cobro tras el mes (rojo · Sustituir por PPD)
  const pue = puePhase(invoice);
  if (
    invoice.status === "stamped" &&
    pue?.phase === "overdue_unpaid"
  ) {
    const deadline = closedPueDeadline(invoice);
    return deadline
      ? pueClosedWhatNext(input, deadline, pue.deadlineFromOriginal === true)
      : puePartialWhatNext(input, "critical");
  }

  // 5 — atención fiscal mid-trip
  if (input.showTripFiscalAttention) {
    const owns = input.canAdminManagerFiscal;
    // Q-5: canSubstituteInvoice=false (cobros/REP) → explicar y llevar a Cobros.
    const canSubstitute =
      invoice.canSubstituteInvoice === true ||
      (invoice.canSubstituteInvoice == null &&
        invoice.totalPaid <= 0.009 &&
        invoice.payments.length === 0);
    if (!canSubstitute) {
      return {
        kind: "fiscal_attention_substitute",
        tone: "warning",
        title: copy.fiscalAttentionBlockedTitle,
        body: copy.fiscalAttentionBlockedBody,
        action: input.canExecute ? "view_payments" : "none",
        ctaLabel: input.canExecute ? copy.fiscalAttentionBlockedCta : null,
      };
    }
    return {
      kind: "fiscal_attention_substitute",
      tone: "warning",
      title: copy.fiscalAttentionTitle,
      // Body owned ya incluye «lo hace un gerente…»; no duplicar ownerHint.
      body: owns ? copy.fiscalAttentionBody : copy.fiscalAttentionBodyOwned,
      action: owns ? "substitute" : "none",
      ctaLabel: owns ? copy.fiscalAttentionCta : null,
    };
  }

  // 5b — PUE últimos 3 días (ámbar · Registrar cobro)
  if (invoice.status === "stamped" && pue?.phase === "approaching") {
    if (isPuePartiallyPaid(invoice)) {
      return puePartialWhatNext(input, "warning");
    }
    return {
      kind: "pue_approaching_collect",
      tone: "warning",
      title: copy.pueApproachingTitle,
      body: copy.pueApproachingBody(
        deadlineLabel(pue.deadline),
        pue.deadlineFromOriginal === true,
      ),
      action: input.canRegisterPayment ? "register_payment" : "none",
      ctaLabel: input.canRegisterPayment ? copy.pueApproachingCta : null,
    };
  }

  // Cancelada → fecha · motivo · desenlace (A1-19 / P2-20 / Q-4); acuse (Q-13)
  if (invoice.status === "cancelled") {
    const code = invoice.cancellationCode?.trim() || null;
    const tripCode = invoice.trips[0]?.tripCode?.trim() || null;
    const replacement = invoice.activeReplacement;
    const replacedByFolio =
      code === "01" && replacement
        ? `${replacement.serie}-${replacement.folio}`
        : null;
    // Q-4: «volvió a Por facturar» solo con motivo 02.
    const tripReturnedToPending = code === "02";
    return {
      kind: "cancelled_receipt",
      tone: "default",
      title: copy.cancelledTitle,
      body: copy.cancelledBody({
        dateLabel: invoice.cancelledAt
          ? formatDayMonth(invoice.cancelledAt)
          : null,
        code,
        tripCode,
        tripReturnedToPending,
        replacedByFolio,
      }),
      action: input.canExecute ? "download_receipt" : "none",
      ctaLabel: input.canExecute ? copy.cancelledCta : null,
    };
  }

  // 7 — enviar / cobrar
  if (invoice.status === "stamped") {
    const recipients = input.sendRecipients;
    const knownNoRecipients =
      recipients?.status === "ready" && recipients.count === 0;
    // D9 — factura global sin destinatarios: no pide envío.
    const sendNotRequired = knownNoRecipients && recipients.isGlobal;
    const needsSend = !invoice.dispatchSentAt && !sendNotRequired;
    const needsCollect = invoice.balanceDue > 0.009;
    const globalNote = sendNotRequired ? copy.globalNoSendNote : null;

    // D1–D3 — sin destinatarios: no proponer un envío que el panel bloquea.
    if (needsSend && knownNoRecipients) {
      const canEditClient = Boolean(input.canEditClient);
      const clientId = recipients.clientId;
      const canOpen = canEditClient && Boolean(clientId) && input.canExecute;
      return {
        kind: "send_no_recipients",
        tone: "warning",
        title: copy.noRecipientsTitle,
        body: copy.noRecipientsBody,
        action: canOpen ? "open_client" : "none",
        ctaLabel: canOpen ? copy.noRecipientsCta : null,
        ownerHint: canOpen ? null : copy.noRecipientsOwnerHint,
        clientId,
        secondaryLinkLabel:
          !canOpen && clientId ? copy.noRecipientsViewClient : null,
      };
    }

    if (needsSend) {
      return {
        kind: "send",
        tone: "default",
        title: copy.sendTitle,
        body: copy.sendBody,
        action: input.canExecute ? "send" : "none",
        ctaLabel: input.canExecute ? copy.sendCta : null,
      };
    }

    if (needsCollect && isPuePartiallyPaid(invoice)) {
      return { ...puePartialWhatNext(input, "default"), note: globalNote };
    }

    if (needsCollect) {
      const pueTerm =
        pue && "deadline" in pue && pue.deadline
          ? {
              deadline: deadlineLabel(pue.deadline),
              fromOriginal: pue.deadlineFromOriginal === true,
            }
          : null;
      let body = copy.collectPpdBody(formatMxCurrency(invoice.balanceDue));
      if (invoice.paymentMethod === "PUE") {
        body = pueTerm
          ? copy.collectPueBody(pueTerm.deadline, pueTerm.fromOriginal)
          : copy.collectPueFallbackBody(formatMxCurrency(invoice.balanceDue));
      }
      return {
        kind: "register_payment",
        tone: "default",
        title: copy.collectTitle,
        body,
        action: input.canRegisterPayment ? "register_payment" : "none",
        ctaLabel: input.canRegisterPayment ? copy.collectCta : null,
        note: globalNote,
      };
    }

    // D9 — global sin destinatarios y sin saldo: sin pendientes, con la línea.
    if (globalNote) {
      return {
        kind: "none",
        tone: "info",
        title: copy.noneTitle,
        body: copy.noneBody,
        action: "none",
        ctaLabel: null,
        note: globalNote,
      };
    }
  }

  void isClientFacingBlocked;
  return {
    kind: "none",
    tone: "default",
    title: copy.noneTitle,
    body: copy.noneBody,
    action: "none",
    ctaLabel: null,
  };
}
