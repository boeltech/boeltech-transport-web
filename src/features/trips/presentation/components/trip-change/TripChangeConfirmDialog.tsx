import { useEffect, useId, useRef } from "react";

import type { Trip } from "@features/trips/domain";
import type {
  TripChangeConfirmDialogState,
  TripChangeConfirmKind,
} from "@features/trips/application/hooks/trip/useTripChange";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button } from "@shared/ui/button";
import { FiscalCorrectionReasonField } from "../trip-fiscal/sections/FiscalCorrectionReasonField";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { buildTripChangeInvoiceCopy } from "./buildTripChangeInvoiceCopy";

const copy = tripChangeCopy.dialog;

export type TripChangeConfirmDialogProps = {
  trip: Trip;
  state: TripChangeConfirmDialogState;
  onReasonChange: (reason: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  stopCount?: number;
  totalDistKm?: number | null;
};

function titleFor(kind: TripChangeConfirmKind): string {
  return copy.title[kind];
}

export function TripChangeConfirmDialog({
  trip,
  state,
  onReasonChange,
  onCancel,
  onConfirm,
  stopCount,
  totalDistKm,
}: TripChangeConfirmDialogProps) {
  const reasonId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const invoiceCopy = buildTripChangeInvoiceCopy({
    trip,
    kind: state.kind,
    preview: state.preview,
    previewFailed: state.previewFailed,
    stopCount,
    totalDistKm,
  });

  useEffect(() => {
    if (!state.open) return;
    const frame = requestAnimationFrame(() => {
      if (state.requiresReason) {
        const reasonField = document.getElementById(reasonId);
        if (reasonField instanceof HTMLElement) {
          reasonField.focus();
          return;
        }
      }
      confirmRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [reasonId, state.open, state.requiresReason]);

  return (
    <AlertDialog
      open={state.open}
      onOpenChange={(open) => {
        if (!open && !state.confirming) onCancel();
      }}
    >
      <AlertDialogContent className="max-h-[90vh] max-w-lg overflow-y-auto sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{titleFor(state.kind)}</AlertDialogTitle>
          {invoiceCopy.phrase ? (
            <AlertDialogDescription>{invoiceCopy.phrase}</AlertDialogDescription>
          ) : (
            <AlertDialogDescription className="sr-only">
              {titleFor(state.kind)}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>

        {state.diffs.length > 0 ? (
          <section className="space-y-2" aria-label={copy.changesHeading}>
            <h3 className="text-sm font-medium text-foreground">
              {copy.changesHeading}
            </h3>
            <ul className="space-y-2 text-sm">
              {state.diffs.map((diff) => (
                <li
                  key={`${diff.label}-${diff.before}-${diff.after}`}
                  className="rounded-md border border-border/60 bg-muted/30 px-3 py-2"
                >
                  <div className="font-medium text-foreground">{diff.label}</div>
                  <div className="mt-1 text-muted-foreground">
                    <span className="line-through">{diff.before}</span>
                    <span className="mx-2 text-foreground" aria-hidden>
                      →
                    </span>
                    <span className="text-foreground">{diff.after}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {invoiceCopy.effects.length > 0 ? (
          <section
            className="space-y-2"
            aria-label={copy.invoiceEffectsHeading}
          >
            <h3 className="text-sm font-medium text-foreground">
              {copy.invoiceEffectsHeading}
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {invoiceCopy.effects.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {state.previewFailed ? (
          <p className="text-sm text-muted-foreground" role="status">
            {copy.previewFailed}
          </p>
        ) : null}

        {state.requiresReason ? (
          <FiscalCorrectionReasonField
            id={reasonId}
            value={state.reason}
            onChange={onReasonChange}
            error={state.reasonError}
            disabled={state.confirming}
            label={copy.reasonLabel}
            placeholder={copy.reasonPlaceholder}
          />
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={state.confirming} onClick={onCancel}>
            {copy.cancel}
          </AlertDialogCancel>
          <Button
            ref={confirmRef}
            type="button"
            disabled={state.confirming}
            onClick={() => {
              void onConfirm();
            }}
          >
            {state.confirming ? copy.confirming : copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
