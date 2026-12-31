import { useCallback, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  isTripChangeBlockedError,
  isTripChangeEngineOn,
  resolveTripChangeBlockedToastMessage,
  tripQueryKeys,
  type Trip,
  type TripChangeEffect,
  type TripChangeMutationMeta,
  type TripChangePolicyTypeKey,
  type TripChangePreview,
} from "@features/trips/domain";
import { tripsApi } from "@features/trips/infrastructure/api/tripsApi";
import { useToast } from "@shared/hooks";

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
  /** Motivo que la persona ya escribió en un paso anterior del mismo guardado. */
  initialReason?: string;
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

function readBlockedErrorDetails(error: unknown): {
  reasonCode?: string;
  stampingState?: string;
} {
  if (error == null || typeof error !== "object" || !("details" in error)) {
    return {};
  }
  const details = (error as { details?: unknown }).details;
  if (details == null || typeof details !== "object" || Array.isArray(details)) {
    return {};
  }
  const record = details as Record<string, unknown>;
  const reasonCode =
    typeof record.reason_code === "string"
      ? record.reason_code
      : typeof record.reasonCode === "string"
        ? record.reasonCode
        : undefined;
  const stampingState =
    typeof record.stamping_state === "string"
      ? record.stamping_state
      : typeof record.stampingState === "string"
        ? record.stampingState
        : undefined;
  return { reasonCode, stampingState };
}

const TRIP_CHANGED_CONCURRENTLY_CODE = "TRIP_CHANGED_CONCURRENTLY";

function isTripChangedConcurrentlyError(error: unknown): boolean {
  if (error == null || typeof error !== "object" || !("code" in error)) {
    return false;
  }
  return (
    String((error as { code?: unknown }).code) === TRIP_CHANGED_CONCURRENTLY_CODE
  );
}

function tripUpdatedAtIso(
  value: Date | string | null | undefined,
): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function blockedPreviewFromPolicy(
  trip: Trip,
  changeType: string,
): TripChangePreview {
  const policyType = trip.changePolicy?.types?.[changeType];
  return {
    outcome: "blocked",
    requiresReason: policyType?.requiresReason ?? false,
    reasonCode: policyType?.reasonCode ?? undefined,
    action: policyType?.action ?? undefined,
    effects: [],
    stampingState: policyType?.stampingState,
  };
}

/**
 * Orquestación M2-3: con motor apagado ejecuta directo (sin preview ni motivo).
 * Con motor encendido: preview → diálogo si aplica → meta en la mutación.
 * F-2: si política o preview dicen blocked, avisa y recarga; no manda el PUT.
 */
export function useTripChange(trip: Trip | null | undefined) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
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

  const refetchTripDetail = useCallback(async () => {
    if (!trip) return;
    await queryClient.invalidateQueries({
      queryKey: tripQueryKeys.detail(trip.id),
    });
  }, [queryClient, trip]);

  const refreshConcurrentExpectedUpdatedAt = useCallback(async () => {
    if (!trip) return null;
    await queryClient.refetchQueries({
      queryKey: tripQueryKeys.detail(trip.id),
    });
    const cached = queryClient.getQueryData<Trip>(
      tripQueryKeys.detail(trip.id),
    );
    return (
      tripUpdatedAtIso(cached?.updatedAt) ?? tripUpdatedAtIso(trip.updatedAt)
    );
  }, [queryClient, trip]);

  const executeTripChange = useCallback(
    async (
      request: TripChangeConfirmRequest,
      meta: TripChangeMutationMeta,
    ) => {
      try {
        await request.execute(meta);
      } catch (error) {
        if (isTripChangedConcurrentlyError(error)) {
          const next = await refreshConcurrentExpectedUpdatedAt();
          if (next && pendingRef.current) {
            pendingRef.current = {
              ...pendingRef.current,
              expectedUpdatedAt: next,
            };
          }
        }
        throw error;
      }
    },
    [refreshConcurrentExpectedUpdatedAt],
  );

  const announceBlocked = useCallback(
    (input: {
      reasonCode?: string | null;
      stampingState?: string | null;
      changeType: string;
    }) => {
      toast({
        title: resolveTripChangeBlockedToastMessage(input),
        variant: "warning",
      });
    },
    [toast],
  );

  const run = useCallback(
    async (request: TripChangeConfirmRequest): Promise<boolean> => {
      if (!trip) return false;

      if (!engineOn) {
        await request.execute({});
        return true;
      }

      const policyType = trip.changePolicy?.types?.[request.changeType];
      if (policyType?.outcome === "blocked") {
        const blockedPreview: TripChangePreview = {
          outcome: "blocked",
          requiresReason: policyType.requiresReason,
          reasonCode: policyType.reasonCode ?? undefined,
          action: policyType.action ?? undefined,
          effects: [],
          stampingState: policyType.stampingState,
        };
        announceBlocked({
          reasonCode: policyType.reasonCode,
          stampingState:
            policyType.stampingState ??
            trip.changePolicy?.invoice.stampingState,
          changeType: request.changeType,
        });
        await refetchTripDetail();
        request.onBlocked?.(blockedPreview);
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
        announceBlocked({
          reasonCode: preview.reasonCode,
          stampingState:
            preview.stampingState ?? trip.changePolicy?.invoice.stampingState,
          changeType: request.changeType,
        });
        await refetchTripDetail();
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
        await executeTripChange(request, {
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
        await executeTripChange(request, {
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
        reason: request.initialReason ?? "",
        confirming: false,
        reasonError: null,
      });
      return false;
    },
    [announceBlocked, engineOn, executeTripChange, refetchTripDetail, trip],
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
      await executeTripChange(pending, meta);
      closeDialog();
      return true;
    } catch (error) {
      if (isTripChangeBlockedError(error)) {
        closeDialog();
        await refetchTripDetail();
        const cached = queryClient.getQueryData<Trip>(
          tripQueryKeys.detail(trip.id),
        );
        const details = readBlockedErrorDetails(error);
        const cachedPreview = blockedPreviewFromPolicy(
          cached ?? trip,
          pending.changeType,
        );
        announceBlocked({
          reasonCode:
            details.reasonCode ??
            cachedPreview.reasonCode ??
            dialog.preview?.reasonCode,
          stampingState:
            details.stampingState ??
            cachedPreview.stampingState ??
            cached?.changePolicy?.invoice.stampingState ??
            dialog.preview?.stampingState ??
            trip.changePolicy?.invoice.stampingState,
          changeType: pending.changeType,
        });
        pending.onBlocked?.(
          dialog.preview?.outcome === "blocked"
            ? dialog.preview
            : cachedPreview,
        );
        return false;
      }
      setDialog((prev) => ({ ...prev, confirming: false }));
      throw error;
    }
  }, [
    announceBlocked,
    closeDialog,
    dialog.preview,
    dialog.reason,
    dialog.requiresReason,
    executeTripChange,
    queryClient,
    refetchTripDetail,
    trip,
  ]);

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
      refreshExpectedUpdatedAt: refreshConcurrentExpectedUpdatedAt,
    }),
    [
      closeDialog,
      confirm,
      dialog,
      engineOn,
      invalidate,
      refreshConcurrentExpectedUpdatedAt,
      run,
      setReason,
      trip,
    ],
  );
}

export type UseTripChangeResult = ReturnType<typeof useTripChange>;
