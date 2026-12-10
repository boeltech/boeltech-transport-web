import { useEffect, useMemo, useState } from "react";

import {
  detectPossibleDuplicates,
  type DuplicateCandidate,
  type DuplicateWarning,
} from "@shared/location/detectPossibleDuplicates";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { LocationCard, type LocationValue } from "@shared/ui/location";
import { cn } from "@shared/lib/utils/cn";

import { addressCatalogCopy } from "../../copy/addressCatalogCopy";

const copy = addressCatalogCopy.duplicate;

const DEBOUNCE_MS = 400;

export interface AddressCatalogDuplicateAlertProps {
  readonly draft: DuplicateCandidate;
  readonly existing: readonly DuplicateCandidate[];
  /** Map candidate id → LocationValue for the card preview. */
  readonly resolveCardValue?: (candidateId: string) => LocationValue | null;
  readonly onOpenRegistered?: (candidateId: string) => void;
  readonly className?: string;
}

function useDebouncedDraft(
  draft: DuplicateCandidate,
  delayMs: number,
): DuplicateCandidate {
  const [debounced, setDebounced] = useState(draft);
  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(draft), delayMs);
    return () => window.clearTimeout(handle);
  }, [draft, delayMs]);
  return debounced;
}

/**
 * R11: aviso de posible duplicado (no bloquea). Debounce sobre CP/calle/número/pin.
 */
export function AddressCatalogDuplicateAlert({
  draft,
  existing,
  resolveCardValue,
  onOpenRegistered,
  className,
}: AddressCatalogDuplicateAlertProps) {
  const debouncedDraft = useDebouncedDraft(draft, DEBOUNCE_MS);

  const warning: DuplicateWarning | null = useMemo(() => {
    const hits = detectPossibleDuplicates(debouncedDraft, existing);
    return hits[0] ?? null;
  }, [debouncedDraft, existing]);

  if (!warning) return null;

  const candidateId = warning.candidateId?.trim() || null;
  const cardValue =
    candidateId && resolveCardValue ? resolveCardValue(candidateId) : null;

  return (
    <Alert variant="warning" className={cn(className)}>
      <AlertTitle>{copy.title}</AlertTitle>
      <AlertDescription>
        <p>{copy.body}</p>
        {warning.message ? (
          <p className="mt-1 text-xs text-muted-foreground">{warning.message}</p>
        ) : null}
        {cardValue ? (
          <div className="mt-3">
            <LocationCard value={cardValue} variant="compact" />
          </div>
        ) : null}
        {candidateId && onOpenRegistered ? (
          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenRegistered(candidateId)}
            >
              {copy.openRegistered}
            </Button>
          </div>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
