import { useCallback, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  isTripChangeEngineOn,
  type Trip,
  type TripChangeEffect,
  type TripChangeMutationMeta,
  type TripChangePolicyTypeKey,
  type TripChangePreview,
} from "@features/trips/domain";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";

import {
  invalidateAfterTripChange,
  tripChangeSnapshotFromTrip,
  type InvalidateAfterTripChangeSnapshot,
} from "./invalidateAfterTripChange";

export type TripChangeConfirmKind =
  | "route"
  | "fleet"
  | "schedule"
  | "rate"
  | "cargo"
  | "route_type";

export type TripChangeDiffLine = {
  label: string;
  before: string;
  after: string;
};

export type TripChangeConfirmRequest = {
  kind: TripChangeConfirmKind;
  changeType: TripChangePolicyTypeKey | string;
  op?: "append" | "correct" | "delete";
  cargoId?: string;
  /** Valor `updatedAt` al abrir el formulario (ISO). */
  expectedUpdatedAt: string;
  diffs: TripChangeDiffLine[];
  execute: (meta: TripChangeMutationMeta) => Promise<unknown>;
  onBlocked?: (preview: TripChangePreview) => void;
  /**
   * Fuerza el diálogo aunque la vista previa no pida motivo ni haya efectos
   * (p. ej. «Quitar carga»: una sola confirmación, §D.5).
   */
  forceDialog?: boolean;
};

export type TripChangeConfirmDialogState = {
  open: boolean;
  kind: TripChangeConfirmKind;
  diffs: TripChangeDiffLine[];
  preview: TripChangePreview | null;
  previewFailed: boolean;
  requiresReason: boolean;
  reason: string;
  confirming: boolean;
  reasonError: string | null;
};

const EMPTY_DIALOG: TripChangeConfirmDialogState = {
  open: false,
  kind: "route",
  diffs: [],
  preview: null,
  previewFailed: false,
  requiresReason: false,
  reason: "",
  confirming: false,
  reasonError: null,
};

function effectIsNone(effects: TripChangeEffect[] | undefined): boolean {
  if (!effects || effects.length === 0) return true;
  return effects.every((effect) => effect.kind === "none");
}

function invoiceNeedsConfirm(
  trip: Trip,
  preview: TripChangePreview | null,
): boolean {
  const invoiceState =
    trip.changePolicy?.invoice.state ?? trip.invoicing?.invoiceStatus ?? "none";
  if (invoiceState !== "draft" && invoiceState !== "stamped" && invoiceState !== "stamping") {
    return false;
  }
  if (!preview) return true;
  return !effectIsNone(preview.effects);
}

/**
 * Orquestación M2-3: con motor apagado ejecuta directo (sin preview ni motivo).
 * Con motor encendido: preview → diálogo si aplica → meta en la mutación.
 */
export function useTripChange(trip: Trip | null | undefined) {
  const queryClient = useQueryClient();
  const engineOn = isTripChangeEngineOn(trip?.changePolicy);
  const [dialog, setDialog] =
    useState<TripChangeConfirmDialogState>(EMPTY_DIALOG);
  const pendingRef = useRef<TripChangeConfirmRequest | null>(null);

  const closeDialog = useCallback(() => {
    pendingRef.current = null;
    setDialog(EMPTY_DIALOG);
  }, []);

  const setReason = useCallback((reason: string) => {
    setDialog((prev) => ({
      ...prev,
      reason,
      reasonError: null,
    }));
  }, []);

  const run = useCallback(
    async (request: TripChangeConfirmRequest): Promise<boolean> => {
      if (!trip) return false;

      if (!engineOn) {
        await request.execute({});
        return true;
      }

      const policyType = trip.changePolicy?.types?.[request.changeType];
      if (policyType?.outcome === "blocked") {
        request.onBlocked?.({
          outcome: "blocked",
          requiresReason: policyType.requiresReason,
          reasonCode: policyType.reasonCode ?? undefined,
          action: policyType.action ?? undefined,
          effects: [],
          stampingState: policyType.stampingState,
        });
        return false;
      }

      let preview: TripChangePreview | null = null;
      let previewFailed = false;
      try {
        preview = await tripsApi.previewTripChange(trip.id, {
          type: request.changeType,
          ...(request.op !== undefined ? { op: request.op } : {}),
          ...(request.cargoId !== undefined
            ? { cargoId: request.cargoId }
            : {}),
        });
      } catch {
        previewFailed = true;
      }

      if (preview?.outcome === "blocked") {
        request.onBlocked?.(preview);
        return false;
      }

      const requiresReason =
        preview?.requiresReason === true ||
        policyType?.requiresReason === true ||
        (previewFailed && trip.status === "in_progress");

      const invoiceState = trip.changePolicy?.invoice.state ?? "none";
      const isDraftOrScheduled =
        trip.status === "draft" || trip.status === "scheduled";

      // Reserva/Programado sin factura → guarda directo (salvo forceDialog, p. ej. quitar carga).
      if (
        request.forceDialog !== true &&
        !previewFailed &&
        !requiresReason &&
        isDraftOrScheduled &&
        invoiceState === "none"
      ) {
        await request.execute({
          expectedUpdatedAt: request.expectedUpdatedAt,
        });
        return true;
      }

      const shouldOpen =
        request.forceDialog === true ||
        requiresReason ||
        previewFailed ||
        invoiceNeedsConfirm(trip, preview);

      if (!shouldOpen) {
        await request.execute({
          expectedUpdatedAt: request.expectedUpdatedAt,
        });
        return true;
      }

      pendingRef.current = request;
      setDialog({
        open: true,
        kind: request.kind,
        diffs: request.diffs,
        preview,
        previewFailed,
        requiresReason,
        reason: "",
        confirming: false,
        reasonError: null,
      });
      return false;
    },
    [engineOn, trip],
  );

  const confirm = useCallback(async (): Promise<boolean> => {
    const pending = pendingRef.current;
    if (!pending || !trip) return false;

    const reason = dialog.reason;
    if (dialog.requiresReason && reason.trim().length < 5) {
      setDialog((prev) => ({
        ...prev,
        reasonError: "El motivo debe tener al menos 5 caracteres.",
      }));
      return false;
    }

    setDialog((prev) => ({ ...prev, confirming: true, reasonError: null }));
    try {
      const meta: TripChangeMutationMeta = {
        expectedUpdatedAt: pending.expectedUpdatedAt,
        ...(dialog.requiresReason || reason.trim().length > 0
          ? { reason: reason.trim() }
          : {}),
      };
      await pending.execute(meta);
      closeDialog();
      return true;
    } catch (error) {
      setDialog((prev) => ({ ...prev, confirming: false }));
      throw error;
    }
  }, [closeDialog, dialog.reason, dialog.requiresReason, trip]);

  const invalidate = useCallback(
    async (opts?: {
      before?: InvalidateAfterTripChangeSnapshot | null;
      after?: InvalidateAfterTripChangeSnapshot | null;
      rateChanged?: boolean;
    }) => {
      if (!trip) return;
      await invalidateAfterTripChange(queryClient, trip.id, opts);
    },
    [queryClient, trip],
  );

  return useMemo(
    () => ({
      engineOn,
      dialog,
      run,
      confirm,
      cancel: closeDialog,
      setReason,
      invalidate,
      snapshot: () => tripChangeSnapshotFromTrip(trip),
    }),
    [
      closeDialog,
      confirm,
      dialog,
      engineOn,
      invalidate,
      run,
      setReason,
      trip,
    ],
  );
}

export type UseTripChangeResult = ReturnType<typeof useTripChange>;
