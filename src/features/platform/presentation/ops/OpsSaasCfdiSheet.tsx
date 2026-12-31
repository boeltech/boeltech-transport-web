/**
 * Hoja «Factura del cobro» (F5–F7 · artboard FacturaCobro).
 */
import { Fragment, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@shared/hooks";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { mapBackendError } from "@shared/utils/errorMapper";
import { formatTime24h } from "@shared/utils/dateUtils";
import {
  SAAS_CFDI_PAID_BEFORE_INVOICE_LABEL,
  formatSaasCfdiSeriesFolio,
  isSaasCfdiEmitterSetupError,
  saasCfdiDocumentLabel,
  isSaasCfdiComplementReceiverDiffers,
  saasCfdiInReviewNextStep,
  saasCfdiReviewText,
  parseSaasCfdiDocumentKind,
  saasCfdiStatusLabel,
  saasCfdiStatusTone,
  type SaasCfdiInReviewNextStep,
} from "@shared/saas-cfdi";
import { isPlatformOwner } from "../../domain/entities";
import {
  usePlatformInvoiceCfdis,
  useRequestPlatformFiscalReceiver,
  useRequeuePlatformSaasCfdiAfterOps,
  useResendPlatformSaasCfdi,
  useRetryPlatformSaasCfdi,
  useRetryPlatformSaasCfdiCancellation,
} from "../../application/hooks/usePlatformSaasCfdi";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import type {
  PlatformSaasCfdiCancellationOutcome,
  PlatformSaasCfdiDetail,
} from "../../domain/saasCfdi";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { formatCollectionsCents, formatCollectionsDate } from "./opsCollectionsCopy";
import { originalCheckWhen, platformCopy } from "../copy/platformCopy";
import { closedCfdiNotes } from "./externalCloseNotes";
import { OpsCloseExternalCfdiSheet } from "./OpsCloseExternalCfdiSheet";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsFiscalReceiverSheet } from "./OpsFiscalReceiverSheet";
import { OpsReleaseCfdiSheet } from "./OpsReleaseCfdiSheet";
import { OpsSaasCfdiCancellation } from "./OpsSaasCfdiCancellation";
import { OpsSaasCfdiDocumentDownloads } from "./OpsSaasCfdiDocumentDownloads";
import { chargeHoldText } from "./opsChargeDetailCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { formatTodayTime } from "./opsTodayCopy";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import {
  OpsAlert,
  OpsBadge,
  OpsButton,
  OpsSheet,
  OpsSheetContent,
  OpsSheetDescription,
  OpsSheetFooter,
  OpsSheetHeader,
  OpsSheetTitle,
} from "./ui";
import { OpsProductChip } from "./ui/OpsProductChip";

const TONE_COLOR = {
  muted: "var(--ops-fg)",
  warn: "var(--ops-warn)",
  danger: "var(--ops-danger)",
  ok: "var(--ops-ok)",
} as const;

const ASK_CLIENT_STEPS = [
  "Acuerda con el cliente la cancelación.",
  "Vuelve a solicitarla y pídele que la acepte en el Portal del SAT. Si no responde, la factura sigue vigente.",
];
const RESEND_STEPS = ["Vuelve a solicitar la cancelación."];

/** Lámina G6 «Cancelación no aceptada»: título y pasos por causa. */
function cancelReviewCopy(code: string | null | undefined): {
  title: string;
  nextSteps: string[];
} {
  switch ((code ?? "").trim().toUpperCase()) {
    case "CANCEL_REJECTED_BY_RECEIVER":
      return { title: "El cliente no aceptó la cancelación", nextSteps: ASK_CLIENT_STEPS };
    case "CANCEL_PENDING_TIMEOUT":
      return { title: "El cliente no respondió a tiempo", nextSteps: ASK_CLIENT_STEPS };
    case "CANCEL_RETRY_EXHAUSTED":
      return { title: "No se pudo enviar la cancelación", nextSteps: RESEND_STEPS };
    default:
      return { title: "La cancelación no se completó", nextSteps: RESEND_STEPS };
  }
}

const ATTEMPT_LABEL: Record<string, string> = {
  stamped: "Timbrado",
  recovered: "Timbre recuperado",
  rejected: "Rechazado",
  no_response: "Sin respuesta",
  cancel_requested: "Cancelación solicitada",
  cancelled: "Cancelado",
};

/** `cancel_rejected` cubre el rechazo y el vencimiento; los distingue el código. */
function attemptLabel({ outcome, pacCode }: PlatformSaasCfdiDetail["attempts"][number]): string {
  if (outcome === "cancel_rejected") {
    if (pacCode === "CANCEL_REJECTED_BY_RECEIVER") return "El cliente no aceptó la cancelación";
    if (pacCode === "CANCEL_PENDING_TIMEOUT") return "El cliente no respondió a la cancelación";
    return "Cancelación sin completar";
  }
  return ATTEMPT_LABEL[outcome] ?? outcome;
}

function reviewStep(doc: PlatformSaasCfdiDetail): SaasCfdiInReviewNextStep | null {
  if (doc.status !== "in_review" && doc.statusView !== "in_review") return null;
  return saasCfdiInReviewNextStep(
    doc.lastError?.kind,
    doc.lastError?.code,
    doc.lastError?.message,
    doc.reviewKind,
  );
}

/** El envío de la cancelación falló y el sistema lo repite solo; son códigos propios, no del PAC. */
function isCancelSendFailed(doc: PlatformSaasCfdiDetail): boolean {
  return (
    doc.status === "cancel_requested" &&
    ["CANCEL_RETRY_FAILED", "SAAS_CFDI_CANCEL_FAILED"].includes(doc.lastError?.code ?? "")
  );
}

const CANCEL_NOTICE_CODE = "CANCEL_PENDING_NOTICE";

/** Por qué la cancelación aún no se manda al SAT: falta una sustituta vigente. */
const UNSENT_CANCEL_TEXT: Record<string, string> = {
  SUBSTITUTE_NOT_STAMPED:
    "La cancelación se pide al SAT cuando se timbre la factura que la sustituye. Mientras tanto, esta factura sigue vigente.",
  SUBSTITUTE_NOT_VALID:
    "La factura que la sustituye ya no está vigente, así que la cancelación no se puede pedir con motivo 01. Esta factura sigue vigente. Atiéndelo con tu contador o en el portal del SAT.",
};

function unsentCancelText(doc: PlatformSaasCfdiDetail): string | null {
  if (doc.status !== "cancel_requested") return null;
  return UNSENT_CANCEL_TEXT[doc.lastError?.code ?? ""] ?? null;
}

/** Códigos que pone el sistema y no el PAC; el resto de la hoja ya los explica. */
const EXPLAINED_OWN_CODES: readonly string[] = [
  CANCEL_NOTICE_CODE,
  ...Object.keys(UNSENT_CANCEL_TEXT),
  "RECEIVER_RFC_CHANGED",
  "RECEIVER_INCOMPLETE",
  "CHARGE_RESULT_PENDING",
  "CHARGE_RESULT_UNKNOWN",
  "PLATFORM_EMITTER_INCOMPLETE",
  "PLATFORM_CSD_MISSING",
  "SAAS_CFDI_STAMP_UNCONFIRMED",
  "SAAS_CFDI_SIGNED_XML_UNREADABLE",
  "ORIGINAL_CANCELLED_UNCONFIRMED",
  "ORIGINAL_SAT_UNCONFIRMED",
  "ORIGINAL_CANCEL_IN_PROCESS",
];

const IN_QUEUE_TEXT = "En cola de timbrado.";

const isReleasedToday = (doc: PlatformSaasCfdiDetail) => doc.release?.status === "active";

/** Quién la liberó hoy. Si ya se envió y falta confirmarla, no se detiene: solo se dice eso. */
function releasedTodayText(doc: PlatformSaasCfdiDetail): string | null {
  if (doc.release?.status !== "active") return null;
  if (doc.lastError?.code === "SAAS_CFDI_STAMP_UNCONFIRMED") return null;
  const copy = platformCopy.ar.releaseCfdi;
  return doc.release.releasedByName
    ? copy.releasedToday(doc.release.releasedByName, formatTodayTime(doc.release.releasedAt))
    : copy.errors.alreadyReleased;
}

/** Factura sin timbrar y sin error que atender: qué está esperando. */
function emittingText(doc: PlatformSaasCfdiDetail): string {
  const code = doc.lastError?.code;
  if (code === "CHARGE_RESULT_PENDING") {
    return "Hay un cobro con tarjeta sin terminar. La factura espera a que se resuelva.";
  }
  if (doc.status === "pending" || isReleasedToday(doc)) {
    switch (code) {
      case "ORIGINAL_SAT_UNCONFIRMED":
        return `El SAT no confirmó el estado de la factura anterior. Esta sigue en espera; volveremos a consultar ${originalCheckWhen(doc.originalCheckMinutes)}.`;
      case "ORIGINAL_CANCEL_IN_PROCESS":
        return "La factura anterior tiene una cancelación en proceso en el SAT. Esta espera hasta saber si se cancela.";
      case "SAAS_CFDI_STAMP_UNCONFIRMED":
        return "El PAC no confirmó si la factura quedó timbrada. Se le vuelve a preguntar cada hora; no se timbra otra vez hasta saberlo.";
    }
  }
  return IN_QUEUE_TEXT;
}

/**
 * Otro error del sistema: se muestra, porque soporte lo necesita, pero no como respuesta del PAC.
 * Los nuestros son palabras con guion bajo (PAYMENT_FORM_UNKNOWN); los del PAC y el SAT llevan
 * números (701, CFDI40143). El tipo no los distingue: el PAC también manda `config`.
 */
const isOwnCode = (code: string | null | undefined) => /^[A-Z]+(_[A-Z]+)+$/.test(code ?? "");

/** Complemento o nota que se descartó antes de timbrarse: nunca existió ante el SAT. */
function isDiscardedRelated(doc: PlatformSaasCfdiDetail): boolean {
  return doc.kind !== "I" && doc.status === "cancelled" && !doc.uuid;
}

/** Cancelación pedida y sin respuesta final del SAT: la factura sigue vigente. */
function cancelPendingText(doc: PlatformSaasCfdiDetail): string {
  const text =
    doc.lastError?.code === CANCEL_NOTICE_CODE
      ? "La cancelación sigue sin respuesta final del SAT y la factura sigue vigente. Lo seguimos consultando. Los días festivos y las vacaciones del SAT pueden alargar la respuesta. Conviene pedir al cliente que revise su Buzón Tributario y responda la solicitud en el Portal del SAT."
      : "Pedimos la cancelación y esperamos la respuesta del SAT. La factura sigue vigente hasta que el SAT la cancele; lo consultamos solo.";
  return doc.cancellation?.requiresExplicitAcceptance
    ? `${text} El cliente no aceptó una solicitud anterior: si no responde a esta, la factura no se cancela sola. Tiene que aceptarla.`
    : text;
}

type SendAction = "retry" | "requeue" | "cancel";

/**
 * Factura a crédito vigente: en qué va su complemento, según el pago del cobro (HS-82).
 * Con varios complementos manda el que pide atención.
 */
function creditOpenText(
  invoice: PlatformSaasCfdiDetail,
  related: readonly PlatformSaasCfdiDetail[],
): string {
  if (!invoice.charge) return "Factura a crédito. Requiere complemento de pago.";
  if (invoice.charge.status === "void") {
    return "El cobro está anulado. No lleva complemento de pago.";
  }
  if (invoice.charge.status !== "paid") {
    return "Al registrar el pago se timbra el complemento de pago.";
  }
  const complements = related.filter((doc) => doc.kind === "P");
  const has = (match: (doc: PlatformSaasCfdiDetail) => boolean) => complements.some(match);
  const paid = "El pago ya está registrado.";
  if (has((doc) => doc.statusView === "in_review")) {
    return `${paid} El complemento de pago está en revisión; abajo está el motivo.`;
  }
  if (has((doc) => doc.status === "blocked_receiver")) {
    return `${paid} El complemento de pago espera los datos fiscales del cliente.`;
  }
  if (has((doc) => Boolean(doc.holdReason))) {
    return `${paid} El complemento de pago está en espera; abajo está el motivo.`;
  }
  if (has((doc) => doc.status === "retry_wait")) {
    return `${paid} El complemento de pago aún no se timbra; se reintenta solo.`;
  }
  if (has((doc) => doc.status === "pending" || doc.status === "stamping")) {
    return `${paid} El complemento de pago está por timbrarse.`;
  }
  if (has((doc) => doc.status === "stamped")) {
    return `${paid} Falta timbrar el complemento de una parte del pago.`;
  }
  if (has((doc) => doc.status === "cancelled")) {
    return `${paid} El complemento de pago se canceló y falta timbrar otro.`;
  }
  return `${paid} Falta timbrar el complemento de pago.`;
}

/** Sin complementos ni notas en la lista; `null` si el cobro está anulado o no se conoce. */
function missingComplementText(invoice: PlatformSaasCfdiDetail): string | null {
  if (invoice.statusView !== "credit_open" || !invoice.charge) return null;
  if (invoice.charge.status === "void") return null;
  return invoice.charge.status === "paid"
    ? "Complemento de pago: falta timbrarlo."
    : "Complemento de pago: se timbra al registrar el pago.";
}

const SEND_LABEL: Record<SendAction, string> = {
  retry: "Reintentar ahora",
  requeue: "Reencolar timbrado",
  cancel: "Volver a solicitar cancelación",
};

/** Qué envío ofrece cada paso. Solo la factura (I) puede volver a pedir su cancelación. */
function sendActionFor(
  step: SaasCfdiInReviewNextStep | null,
  kind: string,
): SendAction | null {
  switch (step) {
    case "retry":
    case "fix_receiver":
    case "fix_emitter":
    case "fix_data":
      return "retry";
    case "requeue_ops":
    case "fix_receiver_requeue":
      return "requeue";
    case "retry_cancel":
      return kind === "I" ? "cancel" : null;
    default:
      return null;
  }
}

const needsReceiver = (step: SaasCfdiInReviewNextStep | null) =>
  step === "fix_receiver" || step === "fix_receiver_requeue" || step === "fix_receiver_rfc";

const needsEmitter = (step: SaasCfdiInReviewNextStep | null, doc: PlatformSaasCfdiDetail) =>
  step === "fix_emitter" ||
  (step === "requeue_ops" && isSaasCfdiEmitterSetupError(doc.lastError?.kind, doc.lastError?.code));

function EmitterLink() {
  return (
    <Link to="/platform/billing/emitter" className="ops-type-caption ops-text-accent">
      Ir a Emisor fiscal
    </Link>
  );
}

const CANCEL_OUTCOME_VARIANT: Record<
  PlatformSaasCfdiCancellationOutcome,
  "success" | "info" | "warning"
> = {
  already_cancelled: "success",
  cancelled: "success",
  requested: "success",
  in_process: "info",
  request_failed: "warning",
};

export interface OpsSaasCfdiSheetProps {
  tenantId: string | null;
  invoiceId: string | null;
  accountId: string | null;
  folio: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function receiverLine(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return "Aún no se congela el receptor.";
  const name = String(snapshot.legal_name ?? snapshot.Nombre ?? "—");
  const rfc = String(snapshot.rfc ?? snapshot.Rfc ?? "");
  const cp = String(snapshot.postal_code ?? snapshot.DomicilioFiscalReceptor ?? "");
  const regime = String(snapshot.tax_regime ?? snapshot.RegimenFiscalReceptor ?? "");
  return [name, rfc, cp ? `CP ${cp}` : null, regime].filter(Boolean).join(" · ");
}

function relatedReason(doc: PlatformSaasCfdiDetail): string | null {
  if (reviewStep(doc)) {
    return saasCfdiReviewText(parseSaasCfdiDocumentKind(doc.kind), doc.lastError, doc.reviewKind);
  }
  const held = chargeHoldText(doc);
  if (held) return held;
  if (doc.status === "blocked_receiver") return "Faltan datos fiscales del cliente.";
  if (doc.status === "retry_wait") return "El último intento falló. Se reintenta solo.";
  return null;
}

/** Complemento de pago o nota: su estado, su error y sus propias acciones. */
function RelatedDocument({
  doc,
  canMutate,
  sending,
  onSend,
  onResend,
  onFixReceiver,
}: {
  doc: PlatformSaasCfdiDetail;
  canMutate: boolean;
  sending: boolean;
  onSend: (action: SendAction, id: string) => void;
  onResend: (id: string) => void;
  onFixReceiver: (() => void) | null;
}) {
  const kind = parseSaasCfdiDocumentKind(doc.kind);
  const kindLabel = saasCfdiDocumentLabel(kind);
  const seriesFolio = formatSaasCfdiSeriesFolio(doc.series, doc.folio);
  const step = reviewStep(doc);
  const reason = relatedReason(doc);
  const action = canMutate ? sendActionFor(step, doc.kind) : null;
  const fixReceiver =
    needsReceiver(step) || doc.status === "blocked_receiver" ? onFixReceiver : null;
  const canResend = canMutate && doc.status === "stamped";
  // Aquí reencolar sin corregir vuelve a detenerlo: corregir va primero.
  const fixFirst = fixReceiver != null && isSaasCfdiComplementReceiverDiffers(doc.lastError);
  // El folio distingue dos documentos del mismo tipo.
  const name = (label: string) => [label, kindLabel, seriesFolio].filter(Boolean).join(" · ");
  const sendButton = action ? (
    <OpsButton
      key="send"
      variant={fixFirst ? "ghost" : "outline"}
      size="sm"
      disabled={sending}
      aria-label={name(SEND_LABEL[action])}
      onClick={() => onSend(action, doc.id)}
    >
      {SEND_LABEL[action]}
    </OpsButton>
  ) : null;
  const fixButton = fixReceiver ? (
    <OpsButton
      key="fix"
      variant={fixFirst ? "outline" : "ghost"}
      size="sm"
      aria-label={name("Corregir receptor")}
      onClick={fixReceiver}
    >
      Corregir receptor
    </OpsButton>
  ) : null;
  return (
    <li className="space-y-1" data-testid={`ops-saas-cfdi-related-${doc.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="m-0 min-w-0 flex-1 text-[13px] ops-text-muted">
          {kindLabel}
          {": "}
          {saasCfdiStatusLabel(doc.statusView)}
          {seriesFolio ? ` · ${seriesFolio}` : ""}
        </p>
        <OpsSaasCfdiDocumentDownloads
          documents={[{ id: doc.id, kind, hasPdf: doc.hasPdf, hasXml: doc.hasXml }]}
          showKindLabel={false}
          align="end"
        />
      </div>
      {reason ? <p className="m-0 whitespace-pre-line text-[13px]">{reason}</p> : null}
      {reason && doc.lastError ? (
        <p className="ops-font-mono m-0 break-words text-[12px] ops-text-muted">
          {[doc.lastError.code, doc.lastError.message].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {needsEmitter(step, doc) ? <EmitterLink /> : null}
      {action || fixReceiver || canResend ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {fixFirst ? [fixButton, sendButton] : [sendButton, fixButton]}
          {canResend ? (
            <OpsButton
              variant="ghost"
              size="sm"
              disabled={sending}
              aria-label={name("Reenviar por correo")}
              onClick={() => onResend(doc.id)}
            >
              Reenviar por correo
            </OpsButton>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const BUTTON_NAMES: readonly string[] = [
  platformCopy.ar.closeExternal.submit,
  platformCopy.ar.releaseCfdi.submit,
];

/** Resalta los nombres de botón que mencione el texto, estén donde estén. */
function withButtonNames(text: string) {
  return text.split(/(?<=«)([^»]+)(?=»)/).map((part, index) =>
    BUTTON_NAMES.includes(part) ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

/** Detenida porque la anterior ya está cancelada: por qué, y qué hacer según lo que diga el SAT. */
function HeldInvoiceSteps({ doc }: { doc: PlatformSaasCfdiDetail }) {
  const copy = platformCopy.ar.releaseCfdi;
  return (
    <>
      <OpsAlert tone="danger" title={copy.heldTitle}>
        {saasCfdiReviewText(parseSaasCfdiDocumentKind(doc.kind), doc.lastError, doc.reviewKind)}
      </OpsAlert>
      {doc.release?.status === "expired" ? (
        <OpsAlert tone="warn">
          {copy.expired(formatCollectionsDate(doc.release.releasedAt))}
        </OpsAlert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <p className="ops-label m-0">{copy.nextLabel}</p>
        <ol className="m-0 list-decimal space-y-1.5 pl-5 text-[14px]">
          {[platformCopy.ar.heldCfdi.otherInvoiceStep, copy.releaseStep, copy.otherCaseStep].map(
            (step) => (
              <li key={step}>{withButtonNames(step)}</li>
            ),
          )}
        </ol>
        <p className="m-0 text-[13px] ops-text-muted">{copy.reasonSource}</p>
      </div>
    </>
  );
}

export function OpsSaasCfdiSheet({
  tenantId,
  invoiceId,
  accountId,
  folio,
  open,
  onOpenChange,
}: OpsSaasCfdiSheetProps) {
  const { toast } = useToast();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const query = usePlatformInvoiceCfdis(tenantId, invoiceId, open);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [closeExternalOpen, setCloseExternalOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [complementId, setComplementId] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  // Al volver, el teclado sigue en la factura y no al inicio de la página.
  const refocusSheet = () => setTimeout(() => sheetRef.current?.focus());
  const handleFiscalOpenChange = (next: boolean) => {
    setFiscalOpen(next);
    if (!next) refocusSheet();
  };
  const handleCloseExternalOpenChange = (next: boolean) => {
    setCloseExternalOpen(next);
    if (!next) refocusSheet();
  };
  const handleReleaseOpenChange = (next: boolean) => {
    setReleaseOpen(next);
    if (!next) refocusSheet();
  };
  const closeComplement = () => {
    setComplementId(null);
    refocusSheet();
  };
  const [busy, setBusy] = useState(false);

  const cfdis = useMemo(
    () => (query.data?.cfdis ?? []).filter((c) => !isDiscardedRelated(c)),
    [query.data],
  );
  const primary = useMemo(
    () => cfdis.find((c) => c.kind === "I") ?? cfdis[0] ?? null,
    [cfdis],
  );

  const related = useMemo(() => {
    if (!primary) return [];
    return cfdis.filter((c) => c.id !== primary.id);
  }, [primary, cfdis]);

  const retry = useRetryPlatformSaasCfdi({
    onSuccess: () => {
      toast({ title: "Reintento encolado", variant: "success" });
      void query.refetch();
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, "No se pudo reintentar"),
        variant: "error",
      });
    },
  });
  const retryCancel = useRetryPlatformSaasCfdiCancellation({
    onSuccess: (result) => {
      toast({
        title: result.message,
        variant: CANCEL_OUTCOME_VARIANT[result.cancellationOutcome] ?? "info",
      });
      void query.refetch();
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, "No se pudo solicitar la cancelación"),
        variant: "error",
      });
    },
  });
  const requeueOps = useRequeuePlatformSaasCfdiAfterOps({
    onSuccess: () => {
      toast({ title: "Timbrado reencolado", variant: "success" });
      void query.refetch();
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, "No se pudo reencolar"),
        variant: "error",
      });
    },
  });
  const resend = useResendPlatformSaasCfdi({
    onSuccess: () => toast({ title: "Correo reenviado", variant: "success" }),
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo reenviar", description: mapped.message, variant: "error" });
    },
  });
  const request = useRequestPlatformFiscalReceiver({
    onSuccess: () => toast({ title: "Solicitud enviada al administrador", variant: "success" }),
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudo pedir el dato",
        description: mapped.message,
        variant: "error",
      });
    },
  });

  const tone = primary ? saasCfdiStatusTone(primary.statusView) : "muted";
  const inReviewStep = primary ? reviewStep(primary) : null;
  const isCancelReview = inReviewStep === "retry_cancel";
  // En revisión manda el error de la factura.
  const heldText = inReviewStep || !primary ? null : chargeHoldText(primary);
  const cancelReview = cancelReviewCopy(primary?.lastError?.code);
  const primaryAction = canMutate && primary ? sendActionFor(inReviewStep, primary.kind) : null;
  const canFixReceiver = canMutate && Boolean(accountId);
  // Un envío a la vez en toda la hoja.
  const sending =
    retry.isPending ||
    retryCancel.isPending ||
    requeueOps.isPending ||
    resend.isPending ||
    request.isPending;
  const send = (action: SendAction, id: string) => {
    if (action === "retry") retry.mutate(id);
    else if (action === "requeue") requeueOps.mutate(id);
    else retryCancel.mutate(id);
  };
  // Detenida y liberable, aunque hoy algo impida liberarla. Con un API anterior, nunca.
  const isHeld = Boolean(primary?.canRelease);
  const account = usePlatformAccount(
    open && accountId && (isCancelReview || isHeld || primary?.canCloseExternal || closeExternalOpen)
      ? accountId
      : "",
  );
  const accountName = account.data?.displayName ?? primary?.releasePreview?.legalName ?? null;
  const chargeStatus = primary?.charge?.status;
  const heldSummary = [
    accountName,
    platformCopy.ar.releaseCfdi.summary(
      folio ?? primary?.charge?.folio ?? null,
      !chargeStatus || chargeStatus === "void"
        ? null
        : platformCopy.ar.releaseCfdi.charge[chargeStatus === "paid" ? "paid" : "unpaid"],
    ),
    primary?.totalCents == null ? null : formatCollectionsCents(primary.totalCents),
  ].filter(Boolean);
  const releasedText = primary ? releasedTodayText(primary) : null;
  const original = isHeld && primary?.original?.cancelled ? primary.original : null;
  const originalFolio = original ? formatSaasCfdiSeriesFolio(original.series, original.folio) : null;
  const clientEmail = isCancelReview ? account.data?.fiscalReceiver?.billingEmail : null;
  const seriesFolio = primary ? formatSaasCfdiSeriesFolio(primary.series, primary.folio) : null;
  const canDownload = Boolean(primary && (primary.hasPdf || primary.hasXml));
  const waiting = primary?.statusView === "waiting_receiver";

  const download = async () => {
    if (!primary) return;
    setBusy(true);
    try {
      if (primary.hasPdf) await platformSaasCfdiApi.downloadPdf(primary.id);
      if (primary.hasXml) await platformSaasCfdiApi.downloadXml(primary.id);
    } catch (error) {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo descargar", description: mapped.message, variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <OpsSheet
        open={open}
        onOpenChange={(next) => {
          // Estas hojas se abren encima y le quitan el foco: no es salir de la factura.
          if (!next && (fiscalOpen || closeExternalOpen || releaseOpen || complementId)) return;
          onOpenChange(next);
        }}
      >
        <OpsSheetContent
          ref={sheetRef}
          className="ops-sheet-wide"
          data-testid="ops-saas-cfdi-sheet"
        >
          <OpsSheetHeader>
            {isHeld ? (
              <>
                <OpsSheetTitle className="ops-pay-title">Factura del cobro</OpsSheetTitle>
                <OpsSheetDescription className="flex flex-wrap items-center gap-2">
                  <span>{heldSummary.join(" · ")}</span>
                  <OpsProductChip
                    name={OPS_PRODUCT_FALLBACK[0].name}
                    monogram={OPS_PRODUCT_FALLBACK[0].monogram}
                  />
                </OpsSheetDescription>
              </>
            ) : (
              <>
                <OpsSheetTitle>
                  Factura del cobro{folio ? ` · Folio de cobro ${folio}` : ""}
                </OpsSheetTitle>
                <OpsSheetDescription>
                  Estado, comprobante, receptor y acciones de la factura SaaS.
                </OpsSheetDescription>
              </>
            )}
          </OpsSheetHeader>

          {query.isLoading ? (
            <OpsEmptyState variant="loading" title="Cargando factura…" panel={false} />
          ) : query.isError ? (
            <OpsEmptyState
              variant="error"
              title="No se pudo cargar la factura"
              panel={false}
              action={
                <OpsButton variant="outline" size="sm" onClick={() => void query.refetch()}>
                  Reintentar
                </OpsButton>
              }
            />
          ) : !primary ? (
            <OpsEmptyState
              title="Sin factura todavía"
              description="Este cobro aún no tiene comprobante CFDI."
              panel={false}
            />
          ) : (
            <div className="space-y-4 px-1">
              {isCancelReview ? (
                <>
                  <OpsAlert tone="danger" title={cancelReview.title}>
                    La factura sigue vigente ante el SAT
                    {primary.totalCents != null
                      ? ` por ${formatCollectionsCents(primary.totalCents)}`
                      : ""}
                    {primary.charge?.status === "void"
                      ? ", aunque el cobro ya está anulado"
                      : ""}
                    . No es un error de timbrado: no hay nada que volver a timbrar.
                  </OpsAlert>
                  <div className="flex flex-col gap-1.5">
                    <p className="ops-label m-0">Qué sigue</p>
                    <ol className="m-0 list-decimal space-y-1.5 pl-5 text-[13px]">
                      {cancelReview.nextSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <p className="m-0 text-[13px] ops-text-muted">
                      Antes de pedirla, consultamos su estado en el SAT.
                    </p>
                  </div>
                </>
              ) : isHeld ? (
                <HeldInvoiceSteps doc={primary} />
              ) : (
                <div
                  className="flex gap-2.5 rounded-[3px] border p-3"
                  style={{
                    borderColor: tone === "warn" || tone === "danger" ? TONE_COLOR[tone] : "var(--ops-border)",
                    background: "var(--ops-surface)",
                  }}
                >
                  <span
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: TONE_COLOR[tone] }}
                    aria-hidden
                  />
                  <div className="min-w-0 break-words">
                    <p className="m-0 font-semibold ops-type-caption">
                      {saasCfdiStatusLabel(primary.statusView)}
                    </p>
                    {releasedText ? (
                      <p className="m-0 ops-type-caption ops-text-muted">{releasedText}</p>
                    ) : null}
                    {releasedText && !heldText && emittingText(primary) === IN_QUEUE_TEXT ? null : (
                      <p className="m-0 ops-type-caption ops-text-muted">
                        {heldText ??
                          (primary.statusView === "credit_open"
                          ? creditOpenText(primary, related)
                          : primary.statusView === "waiting_receiver"
                            ? "Se timbra sola en cuanto se completen los datos fiscales de la cuenta."
                            : primary.statusView === "in_review"
                              ? saasCfdiReviewText(
                                  parseSaasCfdiDocumentKind(primary.kind),
                                  primary.lastError,
                                  primary.reviewKind,
                                )
                              : primary.statusView === "emitting"
                                ? emittingText(primary)
                                : primary.status === "cancel_pending"
                                  ? cancelPendingText(primary)
                                  : primary.externalInvoice
                                    ? platformCopy.ar.closeExternal.closed(
                                        formatCollectionsDate(primary.externalInvoice.closedAt),
                                        primary.externalInvoice.uuid,
                                        primary.externalInvoice.paymentMethod,
                                      )
                                    : (unsentCancelText(primary) ?? "Comprobante del cobro SaaS."))}
                      </p>
                    )}
                    {closedCfdiNotes(primary, canMutate).map((note) => (
                      <p key={note} className="m-0 mt-1.5 ops-type-caption ops-text-muted">
                        {note}
                      </p>
                    ))}
                    {primary.externalComplement ? (
                      <OpsButton
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => setComplementId(primary.externalComplement!.id)}
                      >
                        {opsExternalComplementCopy.view}
                      </OpsButton>
                    ) : null}
                  </div>
                </div>
              )}

              {primary.externalInvoice ? (
                <div className="space-y-1">
                  <p className="ops-label m-0">{platformCopy.ar.closeExternal.reason}</p>
                  <p className="m-0 whitespace-pre-line break-words text-[13px]">
                    {primary.externalInvoice.reason}
                  </p>
                </div>
              ) : null}

              {primary.paidBeforeInvoice ? (
                <OpsBadge tone="muted">{SAAS_CFDI_PAID_BEFORE_INVOICE_LABEL}</OpsBadge>
              ) : null}

              {primary.lastError &&
              !EXPLAINED_OWN_CODES.includes(primary.lastError.code ?? "") &&
              !(isCancelReview && primary.cancellation) ? (
                <div className="space-y-1">
                  <p className="ops-label m-0">
                    {isCancelReview || isCancelSendFailed(primary)
                      ? "Último resultado de la cancelación"
                      : isOwnCode(primary.lastError.code)
                        ? "Detalle"
                        : "Qué respondió el PAC"}
                  </p>
                  <div className="ops-font-mono rounded-[3px] border border-[var(--ops-border)] bg-[var(--ops-surface)] p-2.5 text-[12.5px]">
                    {[primary.lastError.code, primary.lastError.message].filter(Boolean).join(" · ")}
                  </div>
                </div>
              ) : null}

              {needsEmitter(inReviewStep, primary) ? <EmitterLink /> : null}

              {primary.cancellation ? (
                <OpsSaasCfdiCancellation
                  cancellation={primary.cancellation}
                  sendFailed={isCancelSendFailed(primary)}
                  unsent={unsentCancelText(primary) !== null}
                />
              ) : null}

              <div>
                <p className="ops-label m-0 mb-1">Comprobante</p>
                <dl className="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 text-[13px]">
                  {folio ? (
                    <>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">
                        Folio de cobro
                      </dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                        {folio}
                      </dd>
                    </>
                  ) : null}
                  {originalFolio ? (
                    <>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">
                        {platformCopy.ar.releaseCfdi.replaces}
                      </dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5">
                        {platformCopy.ar.releaseCfdi.replacesValue(originalFolio)}
                      </dd>
                    </>
                  ) : null}
                  {isHeld && !primary.uuid ? null : (
                    <>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Serie y folio</dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5">
                        {formatSaasCfdiSeriesFolio(primary.series, primary.folio) ?? "—"}
                      </dd>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">UUID</dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                        {primary.uuid ?? "—"}
                      </dd>
                      <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Emitida</dt>
                      <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5">
                        {formatCollectionsDate(primary.stampedAt)}
                      </dd>
                    </>
                  )}
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Método</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                    {primary.paymentMethodSat ?? "—"}
                  </dd>
                  <dt className="border-b border-[var(--ops-border-subtle)] py-1.5 font-medium">Forma</dt>
                  <dd className="m-0 border-b border-[var(--ops-border-subtle)] py-1.5 ops-font-mono text-[12px]">
                    {primary.paymentFormSat ?? "—"}
                  </dd>
                </dl>
              </div>

              <div>
                <p className="ops-label m-0 mb-1">
                  Receptor{" "}
                  <span className="font-normal ops-text-muted">
                    · {primary.receiverSnapshot ? "copia al emitir" : "aún no se congela"}
                  </span>
                </p>
                <p className="m-0 text-[13px]">{receiverLine(primary.receiverSnapshot)}</p>
              </div>

              {related.length > 0 ? (
                <div>
                  <p className="ops-label m-0 mb-1">Complementos de pago y notas</p>
                  <ul className="m-0 list-none space-y-4 p-0">
                    {related.map((r) => (
                      <RelatedDocument
                        key={r.id}
                        doc={r}
                        canMutate={canMutate}
                        sending={sending}
                        onSend={send}
                        onResend={(id) => resend.mutate(id)}
                        onFixReceiver={canFixReceiver ? () => setFiscalOpen(true) : null}
                      />
                    ))}
                  </ul>
                </div>
              ) : missingComplementText(primary) ? (
                <div>
                  <p className="ops-label m-0 mb-1">Complementos de pago y notas</p>
                  <p className="m-0 text-[13px] ops-text-muted">
                    {missingComplementText(primary)}
                  </p>
                </div>
              ) : null}

              {primary.attempts.length > 0 ? (
                <div>
                  <p className="ops-label m-0 mb-1">Historial</p>
                  {primary.attempts.map((a) => (
                    <div key={a.id} className="flex gap-2.5 py-0.5 text-[12.5px]">
                      <span
                        className="ops-font-mono shrink-0 ops-text-muted flex w-[7.25rem] flex-col leading-tight"
                        data-testid={`ops-saas-cfdi-attempt-at-${a.id}`}
                      >
                        <span>{formatCollectionsDate(a.attemptedAt)}</span>
                        <span className="text-[11px]">
                          {formatTime24h(a.attemptedAt, { withZone: true })}
                        </span>
                      </span>
                      <span>
                        {attemptLabel(a)}
                        {a.message ? ` · ${a.message}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {!canMutate ? (
                <OpsAlert tone="notice" title="Solo lectura">
                  {isHeld
                    ? platformCopy.ar.heldCfdi.readOnly
                    : "Descargar y ver el detalle está disponible; reintentar o pedir datos lo hace un owner."}
                </OpsAlert>
              ) : null}
            </div>
          )}

          {!isHeld ? (
            <OpsSheetFooter className="flex-wrap gap-2">
              {canMutate && waiting && accountId ? (
                <OpsButton
                  variant="ghost"
                  size="sm"
                  disabled={sending}
                  onClick={() => request.mutate(accountId)}
                >
                  Pedir el dato al cliente
                </OpsButton>
              ) : null}
              {canMutate && primary?.status === "stamped" ? (
                <OpsButton
                  variant="ghost"
                  size="sm"
                  disabled={sending}
                  onClick={() => resend.mutate(primary.id)}
                >
                  Reenviar por correo
                </OpsButton>
              ) : null}
              <span className="flex-1" />
              {canMutate && primary?.canCloseExternal ? (
                <OpsButton
                  variant="outline"
                  disabled={sending}
                  onClick={() => setCloseExternalOpen(true)}
                >
                  {platformCopy.ar.closeExternal.submit}
                </OpsButton>
              ) : null}
              {waiting && accountId && canMutate ? (
                <OpsButton onClick={() => setFiscalOpen(true)}>Completar datos fiscales</OpsButton>
              ) : isCancelReview && primary ? (
                <>
                  {clientEmail ? (
                    <OpsButton variant="ghost" asChild>
                      <a
                        href={`mailto:${encodeURIComponent(clientEmail)}?subject=${encodeURIComponent(
                          `Cancelación de la factura${seriesFolio ? ` ${seriesFolio}` : ""}`,
                        )}`}
                      >
                        Escribir al cliente
                      </a>
                    </OpsButton>
                  ) : null}
                  <OpsButton variant="ghost" onClick={() => onOpenChange(false)}>
                    Cerrar
                  </OpsButton>
                  {primaryAction ? (
                    <OpsButton disabled={sending} onClick={() => send(primaryAction, primary.id)}>
                      {SEND_LABEL[primaryAction]}
                    </OpsButton>
                  ) : null}
                </>
              ) : primaryAction && primary ? (
                <>
                  {needsReceiver(inReviewStep) && canFixReceiver ? (
                    <OpsButton variant="ghost" size="sm" onClick={() => setFiscalOpen(true)}>
                      Corregir receptor
                    </OpsButton>
                  ) : null}
                  <OpsButton disabled={sending} onClick={() => send(primaryAction, primary.id)}>
                    {SEND_LABEL[primaryAction]}
                  </OpsButton>
                </>
              ) : inReviewStep === "fix_receiver_rfc" && canFixReceiver ? (
                <OpsButton onClick={() => setFiscalOpen(true)}>Corregir receptor</OpsButton>
              ) : canDownload ? (
                <OpsButton variant="outline" disabled={busy} onClick={() => void download()}>
                  Descargar PDF y XML
                </OpsButton>
              ) : (
                <OpsButton variant="ghost" onClick={() => onOpenChange(false)}>
                  Cerrar
                </OpsButton>
              )}
            </OpsSheetFooter>
          ) : canMutate ? (
            <OpsSheetFooter>
              <div className="flex w-full flex-col gap-2">
                <p className="m-0 ops-type-caption ops-text-muted">
                  {platformCopy.ar.heldCfdi.releaseHint}
                </p>
                <div className={primary?.canCloseExternal ? "grid gap-2 sm:grid-cols-2" : "grid"}>
                  {primary?.canCloseExternal ? (
                    <OpsButton variant="outline" onClick={() => setCloseExternalOpen(true)}>
                      {platformCopy.ar.closeExternal.submit}
                    </OpsButton>
                  ) : null}
                  <OpsButton variant="outline" onClick={() => setReleaseOpen(true)}>
                    {platformCopy.ar.releaseCfdi.submit}
                  </OpsButton>
                </div>
              </div>
            </OpsSheetFooter>
          ) : null}
        </OpsSheetContent>
      </OpsSheet>

      {canMutate && primary ? (
        <OpsCloseExternalCfdiSheet
          cfdiId={primary.id}
          folio={folio ?? primary.charge?.folio ?? null}
          accountName={accountName}
          open={closeExternalOpen}
          onOpenChange={handleCloseExternalOpenChange}
        />
      ) : null}

      {/* Tras un 409 la factura puede ya no estar detenida: la hoja sigue abierta con su error. */}
      {canMutate && primary && (isHeld || releaseOpen) ? (
        <OpsReleaseCfdiSheet
          cfdiId={primary.id}
          open={releaseOpen}
          onOpenChange={handleReleaseOpenChange}
          folio={folio ?? primary.charge?.folio ?? null}
          accountName={accountName}
          totalCents={primary.totalCents}
          preview={primary.releasePreview}
          blockedCode={primary.releaseBlockedCode}
        />
      ) : null}

      <OpsExternalComplementSheet complementId={complementId} onClose={closeComplement} canMutate={canMutate} />

      {accountId ? (
        <OpsFiscalReceiverSheet
          accountId={accountId}
          open={fiscalOpen}
          onOpenChange={handleFiscalOpenChange}
        />
      ) : null}
    </>
  );
}
