import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { settlementsQueryKeys } from "../../domain";
import {
  needsDeductionNotice,
  type AdjustmentAmounts,
  type AdjustmentWritePayload,
  type DeductionNoticeRef,
} from "../../domain/settlementAdjustments";
import type { DriverSettlement } from "../../domain/entities";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { invalidateSettlementQueries } from "../invalidateSettlementsQueries";
import { useSettlementDetail } from "./useSettlements";

/** Partidas y total vigente del pago que se corrige. */
export function useAdjustmentContext(settlementId: string, enabled = true) {
  return useQuery({
    queryKey: settlementsQueryKeys.adjustmentContext(settlementId),
    queryFn: () => settlementsApi.getAdjustmentContext(settlementId),
    enabled: enabled && settlementId !== "",
    // La huella del total debe ser la de ahora, no la de una visita anterior.
    staleTime: 0,
    // Recargarla con la hoja abierta cambiaría los importes bajo los dedos de quien captura.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * Lo escrito va en la llave: una respuesta que llega tarde queda en la suya y nunca se muestra
 * como la de otros importes. `null` = todavía no hay nada que calcular.
 */
export function useAdjustmentPreview(settlementId: string, amounts: AdjustmentAmounts | null) {
  return useQuery({
    queryKey: settlementsQueryKeys.adjustmentPreview(settlementId, amounts),
    queryFn: () => settlementsApi.previewAdjustment(settlementId, amounts!),
    enabled: amounts !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** Crea el ajuste o, con `adjustmentId`, corrige el borrador. */
export function useSaveAdjustment(settlementId: string, adjustmentId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: AdjustmentWritePayload;
      idempotencyKey: string;
    }) =>
      adjustmentId
        ? settlementsApi.updateAdjustment(adjustmentId, payload)
        : settlementsApi.createAdjustment(settlementId, payload, idempotencyKey),
    onSuccess: () => {
      invalidateSettlementQueries(queryClient, settlementId);
    },
  });
}

export interface AdjustmentApproval {
  /** `error` = sin el detalle o el aviso no se puede autorizar. */
  readonly status: "idle" | "loading" | "error" | "ready";
  readonly adjustment: DriverSettlement | null;
  /** Solo en un descuento por pago de más: el aviso que se debe mostrar y registrar. */
  readonly notice: DeductionNoticeRef | null;
  readonly refetch: () => void;
}

/**
 * Lo que hay que ver antes de autorizar un ajuste. El aviso legal sale del contexto del pago
 * original: el API rechaza con 422 si no se manda el que está vigente.
 */
export function useAdjustmentApproval(adjustmentId: string | null): AdjustmentApproval {
  const detail = useSettlementDetail(adjustmentId ?? "");
  const adjustment = adjustmentId ? (detail.data ?? null) : null;
  const needsNotice = adjustment !== null && needsDeductionNotice(adjustment);
  const originalId = needsNotice ? (adjustment.adjusts?.id ?? "") : "";
  const context = useAdjustmentContext(originalId);
  const notice =
    originalId !== "" && !context.isFetching ? (context.data?.deductionNotice ?? null) : null;

  let status: AdjustmentApproval["status"] = "loading";
  if (adjustmentId === null) status = "idle";
  else if (!adjustment) status = detail.isError && !detail.isFetching ? "error" : "loading";
  else if (!needsNotice || notice) status = "ready";
  else if (originalId === "" || (context.isError && !context.isFetching)) status = "error";

  return {
    status,
    adjustment,
    notice,
    refetch: () => {
      void detail.refetch();
      if (originalId) void context.refetch();
    },
  };
}
