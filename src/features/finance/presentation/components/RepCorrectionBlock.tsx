/**
 * Corrección del complemento dentro del detalle del cobro: estado ante el SAT,
 * volver a pedir la cancelación y consultar. Qué se puede hacer lo decide el api.
 */

import { useEffect, useRef, type Ref } from "react";
import { Loader2 } from "lucide-react";
import {
  repCorrectionCannotCheckSat,
  repCorrectionCopy as copy,
  repCorrectionNeedsAttention,
  repCorrectionText,
  type RepCorrection,
} from "@shared/rep-correction";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { formatDateTime } from "@shared/utils/dateUtils";

export type RepCorrectionAction = "resend" | "check";

export interface RepCorrectionBlockProps {
  correction: RepCorrection | null;
  /** Pago atorado sin corrección: solo se puede consultar en el SAT. */
  satCheckAvailable: boolean;
  /** invoices.execute */
  canExecute: boolean;
  pendingAction: RepCorrectionAction | null;
  onAction: (action: RepCorrectionAction) => void;
  /** Para devolver el foco al cerrar la confirmación. */
  checkButtonRef?: Ref<HTMLButtonElement>;
}

function ActionButton({
  label,
  pendingLabel,
  busy,
  locked,
  onClick,
  buttonRef,
}: {
  label: string;
  pendingLabel: string;
  busy: boolean;
  locked: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  // aria-disabled y no disabled: el botón conserva el foco mientras responde.
  return (
    <Button
      ref={buttonRef}
      type="button"
      size="sm"
      variant="outline"
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      aria-disabled={locked}
      aria-busy={busy}
      onClick={() => {
        if (!locked) onClick();
      }}
    >
      {busy ? (
        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : null}
      {busy ? pendingLabel : label}
    </Button>
  );
}

export function RepCorrectionBlock({
  correction,
  satCheckAvailable,
  canExecute,
  pendingAction,
  onAction,
  checkButtonRef,
}: RepCorrectionBlockProps) {
  const cannotCheckSat =
    correction != null && repCorrectionCannotCheckSat(correction);
  const canAct = canExecute && !cannotCheckSat;
  const canResend = canAct && correction?.canResend === true;
  const canCheck =
    canAct && (correction?.canCheckSat === true || satCheckAvailable);

  // Si la respuesta quita el botón que tenía el foco, el foco pasa al estado nuevo.
  const statusRef = useRef<HTMLDivElement>(null);
  const actedRef = useRef(false);
  useEffect(() => {
    if (!actedRef.current || document.activeElement !== document.body) return;
    actedRef.current = false;
    statusRef.current?.focus();
  }, [canResend, canCheck]);
  const act = (action: RepCorrectionAction) => {
    actedRef.current = true;
    onAction(action);
  };

  if (!correction && !canCheck) return null;

  const hint = !canResend
    ? null
    : correction?.state === "rejected"
      ? copy.rejectedHint
      : correction?.state === "expired"
        ? copy.expiredHint
        : null;

  return (
    <div className="space-y-2 border-t border-border pt-2">
      {correction ? (
        <>
          <div
            ref={statusRef}
            role="status"
            tabIndex={-1}
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {repCorrectionNeedsAttention(correction) ? (
              <Alert variant="warning">
                <AlertDescription>{repCorrectionText(correction)}</AlertDescription>
              </Alert>
            ) : (
              <p className="text-sm text-foreground">
                {repCorrectionText(correction)}
              </p>
            )}
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            {correction.state === "review" && correction.satMessage ? (
              <p className="font-mono whitespace-pre-wrap">
                {correction.satMessage}
              </p>
            ) : null}
            {hint ? <p>{hint}</p> : null}
            {correction.blocksNext ? <p>{copy.blocksNext}</p> : null}
            {!cannotCheckSat &&
            correction.resendBlockCode === "CANCELLATION_NOT_REFLECTED_YET" &&
            correction.resendAvailableAt ? (
              <p>{copy.resendFrom(formatDateTime(correction.resendAvailableAt))}</p>
            ) : null}
            {correction.originalUuid ? (
              <p>
                {copy.original}:{" "}
                <span className="font-mono break-all">
                  {correction.originalUuid}
                </span>
              </p>
            ) : null}
            {correction.lastCheckedAt ? (
              <p>{copy.lastChecked(formatDateTime(correction.lastCheckedAt))}</p>
            ) : null}
          </div>
        </>
      ) : null}
      {canResend || canCheck ? (
        <div className="flex flex-wrap gap-2">
          {canResend ? (
            <ActionButton
              label={copy.resend}
              pendingLabel={copy.resending}
              busy={pendingAction === "resend"}
              locked={pendingAction != null}
              onClick={() => act("resend")}
            />
          ) : null}
          {canCheck ? (
            <ActionButton
              buttonRef={checkButtonRef}
              label={copy.checkSat}
              pendingLabel={copy.checking}
              busy={pendingAction === "check"}
              locked={pendingAction != null}
              onClick={() => act("check")}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
