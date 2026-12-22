import { platformCopy } from "../copy/platformCopy";
import { OpsButton } from "./ui/OpsButton";

interface OpsArRowActionsProps {
  isDraft?: boolean;
  canChargeStripe?: boolean;
  canRequestNewCard?: boolean;
  requestNewCardLabel?: string;
  requestNewCardDisabled?: boolean;
  onIssueDraft?: () => void;
  issueDraftPending?: boolean;
  onCharge?: () => void;
  onRequestNewCard?: () => void;
  onMarkPaid?: () => void;
  onVoid?: () => void;
}

/** Acciones densas de fila AR — OpsButton (fork de PlatformArRowActions buttons). */
export function OpsArRowActions({
  isDraft = false,
  canChargeStripe = false,
  canRequestNewCard = false,
  requestNewCardLabel,
  requestNewCardDisabled = false,
  onIssueDraft,
  issueDraftPending = false,
  onCharge,
  onRequestNewCard,
  onMarkPaid,
  onVoid,
}: OpsArRowActionsProps) {
  const copy = platformCopy.ar.actions;

  if (isDraft) {
    if (!onIssueDraft && !onVoid) return null;
    return (
      <div className="flex flex-wrap gap-1">
        {onIssueDraft ? (
          <OpsButton
            size="sm"
            variant="primary"
            disabled={issueDraftPending}
            onClick={onIssueDraft}
          >
            {issueDraftPending ? copy.issueDraftSubmitting : copy.issueDraft}
          </OpsButton>
        ) : null}
        {onVoid ? (
          <OpsButton size="sm" variant="danger" onClick={onVoid}>
            {copy.void}
          </OpsButton>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
      {canChargeStripe && onCharge ? (
        <OpsButton size="sm" variant="ghost" onClick={onCharge}>
          {copy.chargeStripe}
        </OpsButton>
      ) : null}
      {canRequestNewCard && onRequestNewCard ? (
        <OpsButton
          size="sm"
          variant="outline"
          disabled={requestNewCardDisabled}
          onClick={onRequestNewCard}
        >
          {requestNewCardLabel}
        </OpsButton>
      ) : null}
      {onMarkPaid ? (
        <OpsButton size="sm" variant="primary" onClick={onMarkPaid}>
          {copy.markPaid}
        </OpsButton>
      ) : null}
      {onVoid ? (
        <OpsButton size="sm" variant="danger" onClick={onVoid}>
          {copy.void}
        </OpsButton>
      ) : null}
    </div>
  );
}
