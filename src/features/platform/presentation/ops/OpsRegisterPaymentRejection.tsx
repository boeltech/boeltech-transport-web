/** Depósito que no se registró: por qué, qué pasó con la tarjeta y, si la clave se repite, cómo seguir. */
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PaymentRejection } from "../../domain/externalComplements";
import { chargeDetailHref } from "./chargeDetailHref";
import { opsRegisterPaymentCopy } from "./opsCollectionsCopy";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsFolioText } from "./OpsFolioText";
import { describeCardPause, joinProductNames } from "./registerPaymentForm";
import { OpsAlert, OpsCheckbox, OpsFieldError, OpsLabel, OpsRadio, OpsTextarea } from "./ui";

const copy = opsRegisterPaymentCopy.rejection;
const split = opsRegisterPaymentCopy.split;

export interface RejectedCharge {
  id: string;
  tenantId: string;
  folio: string | null;
}

function ChargeLink({ charge, onLeave }: { charge: RejectedCharge | undefined; onLeave: () => void }) {
  if (!charge) return null;
  return (
    <div className="mt-1.5">
      <Link
        to={chargeDetailHref(charge.tenantId, charge.id)}
        onClick={onLeave}
        className="inline-flex min-h-11 items-center font-medium text-inherit underline sm:min-h-0"
      >
        {copy.viewCharge}
      </Link>
    </div>
  );
}

export function PaymentRejectionPanel({
  rejection,
  charges,
  onLeave,
  onViewComplement,
  children,
}: {
  rejection: PaymentRejection;
  /** Los cobros como estaban al rechazarse. */
  charges: readonly RejectedCharge[];
  onLeave: () => void;
  onViewComplement: (id: string) => void;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Cada rechazo es un objeto nuevo: también el segundo seguido recibe el foco.
  useEffect(() => ref.current?.focus(), [rejection]);

  const chargeOf = (id: string) => charges.find((c) => c.id === id);
  const folioOf = (id: string) => chargeOf(id)?.folio ?? copy.noFolio;
  const folios = (ids: readonly string[]) => joinProductNames(ids.map(folioOf));

  const waiting = rejection.code === "SAAS_CHARGE_IN_FLIGHT";
  const { deadline, daysLeft, split: repeated } = rejection;
  // Sin fecha no lleva complemento; si es el mismo depósito, el plazo lo dice la opción de sumarlo.
  const deadlineText =
    repeated || deadline === null || daysLeft === null ? null : daysLeft < 0 ? copy.overdue : copy.deadline(deadline);
  const capturedId = repeated?.reason === "folio_captured" ? repeated.complement?.id : null;
  const held = rejection.code === "SAAS_PAYMENT_INVOICE_HELD" ? chargeOf(rejection.invoiceIds[0] ?? "") : undefined;

  return (
    <div className="flex flex-col gap-3" data-testid="ops-pay-rejection">
      <div ref={ref} tabIndex={-1} className="outline-none">
        <OpsAlert tone="danger" title={copy.title}>
          <OpsFolioText>{held?.folio ? copy.held(held.folio) : copy.body(rejection.message)}</OpsFolioText>
          {deadlineText ? <strong className="mt-1.5 block font-semibold">{deadlineText}</strong> : null}
          <ChargeLink charge={held} onLeave={onLeave} />
          {capturedId ? (
            <button
              type="button"
              className="ops-ring-accent mt-1.5 flex min-h-11 items-center border-0 bg-transparent p-0 font-medium text-inherit underline sm:min-h-0"
              onClick={() => onViewComplement(capturedId)}
            >
              {opsExternalComplementCopy.view}
            </button>
          ) : null}
        </OpsAlert>
      </div>
      {children}
      {describeCardPause(rejection.pause, waiting).map((notice) => {
        if (notice.kind === "paused") {
          return (
            <OpsAlert key="paused" tone="notice" title={copy.paused.title}>
              <OpsFolioText>
                {(waiting ? copy.paused.waiting : copy.paused.body)(folios(notice.ids), notice.ids.length)}
              </OpsFolioText>
            </OpsAlert>
          );
        }
        if (notice.kind === "failed") {
          return (
            <OpsAlert key={`failed-${notice.id}`} tone="danger" title={copy.failed.title(folioOf(notice.id))}>
              {copy.failed.body}
            </OpsAlert>
          );
        }
        return (
          <OpsAlert key={`flight-${notice.id}`} tone="warn" title={copy.inFlight.title(folioOf(notice.id))}>
            <OpsFolioText>
              {copy.inFlight.body + copy.inFlight.paused(folios(notice.pausedIds), notice.pausedIds.length)}
            </OpsFolioText>
            <ChargeLink charge={chargeOf(notice.id)} onLeave={onLeave} />
          </OpsAlert>
        );
      })}
    </div>
  );
}

export type SplitAnswer = "same" | "other" | null;

/** Con `can_join` se pregunta si es el mismo depósito; en las demás solo se puede decir que es otro. */
export function SameDepositQuestion({
  id,
  canJoin,
  answer,
  onAnswer,
  answerInvalid,
  reason,
  onReason,
  reasonInvalid,
  joinText,
  children,
}: {
  id: string;
  canJoin: boolean;
  answer: SplitAnswer;
  onAnswer: (answer: SplitAnswer) => void;
  answerInvalid: boolean;
  reason: string;
  onReason: (reason: string) => void;
  reasonInvalid: boolean;
  joinText: string | null;
  /** Campo del responsable, cuando falta. */
  children?: ReactNode;
}) {
  const reasonId = `${id}-reason`;
  const reasonField =
    answer === "other" ? (
      <div className="ops-pay-field ml-[26px]">
        <OpsLabel htmlFor={reasonId}>{split.reason.label}</OpsLabel>
        <OpsTextarea
          id={reasonId}
          rows={2}
          maxLength={500}
          value={reason}
          error={reasonInvalid}
          aria-invalid={reasonInvalid}
          aria-describedby={reasonInvalid ? `${reasonId}-hint ${reasonId}-error` : `${reasonId}-hint`}
          onChange={(e) => onReason(e.target.value)}
        />
        <p id={`${reasonId}-hint`} className="ops-pay-hint">
          {split.reason.hint}
        </p>
        <OpsFieldError fieldId={reasonId} message={reasonInvalid ? split.reason.error : undefined} />
      </div>
    ) : null;

  if (!canJoin) {
    return (
      <div className="flex flex-col gap-2" data-testid="ops-pay-split">
        <OpsCheckbox
          id={`${id}-other`}
          checked={answer === "other"}
          onChange={(e) => onAnswer(e.target.checked ? "other" : null)}
          label={split.otherCheck}
        />
        {reasonField}
      </div>
    );
  }
  return (
    <fieldset
      className="ops-pay-fieldset"
      aria-describedby={answerInvalid ? `${id}-error` : undefined}
      data-testid="ops-pay-split"
    >
      <legend className="ops-label ops-pay-legend">{split.question}</legend>
      <OpsRadio
        id={`${id}-same`}
        name={id}
        checked={answer === "same"}
        onChange={() => onAnswer("same")}
        aria-invalid={answerInvalid || undefined}
        label={split.same}
      />
      {answer === "same" ? (
        <div className="ml-[26px] flex flex-col gap-2.5">
          {joinText ? (
            <p className="m-0 text-[13px]">
              <OpsFolioText>{joinText}</OpsFolioText>
            </p>
          ) : null}
          {children}
        </div>
      ) : null}
      <OpsRadio
        name={id}
        checked={answer === "other"}
        onChange={() => onAnswer("other")}
        aria-invalid={answerInvalid || undefined}
        label={split.other}
      />
      {reasonField}
      <OpsFieldError fieldId={id} message={answerInvalid ? split.questionError : undefined} />
    </fieldset>
  );
}
