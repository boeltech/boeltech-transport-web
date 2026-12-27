import { isApiError } from "@shared/api/interceptors/error-handler";
import type { PeriodNotice, SettlementPreview } from "../../domain/entities";
import { mapPeriodNotice } from "../../infrastructure/mappers";

/**
 * El aviso que gana para el periodo. Lo decide el API; con un API anterior se deduce de lo que
 * ya mandaba, en el mismo orden: pagada, en proceso, pagada fuera, sin tarifa, libre.
 */
export function resolvePeriodNotice(
  preview: SettlementPreview | undefined,
  previewError: unknown,
  tariffReady: boolean,
): PeriodNotice {
  const fromApi =
    preview?.periodNotice ??
    (isApiError(previewError)
      ? mapPeriodNotice(
          (previewError.details as Record<string, unknown> | undefined)?.period_notice,
        )
      : undefined);
  if (fromApi) return fromApi;

  const block = preview?.periodicBlock;
  if (block?.settlement && block.status === "excluded_contained") {
    const { settlementId, settlementNumber, status } = block.settlement;
    return {
      code: status === "disbursed" ? "already_paid" : "in_process",
      settlement: { id: settlementId, settlementNumber, status },
    };
  }
  if (block?.status === "excluded_external") return { code: "paid_outside", settlement: null };
  return { code: tariffReady ? "clear" : "no_template", settlement: null };
}
