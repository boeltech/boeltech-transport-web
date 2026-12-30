/**
 * Ajuste al volver a emitir un cobro anulado: motrices y descuento sobre el corte.
 * Misma aritmética entera que el API, que recalcula y rechaza si el total difiere.
 */
import type { PlatformReconciliationPreview, PlatformSaasInvoice } from "../../domain/entities";
import { platformCopy } from "../copy/platformCopy";
import { chargeTotals } from "./chargeTotals";

type CutCharges = Pick<
  PlatformReconciliationPreview,
  "monthlyPriceCents" | "modulesTotalCents" | "overageTotalCents"
> & { qFact: number };

export type ReissueAdjustmentResult =
  | {
      ok: true;
      billedMotrices?: number;
      discountPercent?: number;
      discountCents: number;
      subtotalCents: number;
      ivaCents: number;
      totalCents: number;
    }
  | { ok: false; field: "billedMotrices" | "discountPercent"; message: string };

/** Hay un cobro emitido y anulado del periodo, y ninguno activo. */
export function canAdjustReissue(
  invoices: readonly Pick<PlatformSaasInvoice, "periodKey" | "status" | "issuedAt">[],
  periodKey: string,
): boolean {
  const ofPeriod = invoices.filter((i) => i.periodKey === periodKey);
  return (
    ofPeriod.every((i) => i.status === "void") && ofPeriod.some((i) => i.issuedAt != null)
  );
}

/** `null` si no se usó ninguno de los dos campos. */
export function computeReissueAdjustment(
  cut: CutCharges,
  input: { billedMotrices: string; discountPercent: string },
): ReissueAdjustmentResult | null {
  const { errors } = platformCopy.ar.issue.adjustment;
  const hasMotrices = input.billedMotrices !== "";
  const hasDiscount = input.discountPercent !== "";
  if (!hasMotrices && !hasDiscount) return null;

  let motricesCents = cut.monthlyPriceCents;
  if (hasMotrices) {
    const fail = (message: string) => ({ ok: false, field: "billedMotrices", message }) as const;
    if (!/^\d+$/.test(input.billedMotrices)) return fail(errors.motricesFormat);
    const billed = Number(input.billedMotrices);
    if (billed > cut.qFact) return fail(errors.exceedsCut(cut.qFact));
    if (billed < 1 || (billed === cut.qFact && !hasDiscount)) return fail(errors.noEffect);
    if (cut.monthlyPriceCents % cut.qFact !== 0) return fail(errors.unitNotExact);
    motricesCents = (cut.monthlyPriceCents / cut.qFact) * billed;
  }

  let discountCents = 0;
  if (hasDiscount) {
    const fail = (message: string) => ({ ok: false, field: "discountPercent", message }) as const;
    if (!/^\d+(\.\d{1,2})?$/.test(input.discountPercent)) return fail(errors.discountFormat);
    const hundredths = Math.round(Number(input.discountPercent) * 100);
    discountCents = Math.round((motricesCents * hundredths) / 10_000);
    if (hundredths >= 10_000 || discountCents === 0) return fail(errors.noEffect);
  }

  const subtotalCents =
    motricesCents - discountCents + cut.modulesTotalCents + cut.overageTotalCents;
  const { taxCents: ivaCents, totalCents } = chargeTotals(subtotalCents);
  if (totalCents <= 0) {
    return {
      ok: false,
      field: hasDiscount ? "discountPercent" : "billedMotrices",
      message: errors.noEffect,
    };
  }
  return {
    ok: true,
    ...(hasMotrices ? { billedMotrices: Number(input.billedMotrices) } : {}),
    ...(hasDiscount ? { discountPercent: Number(input.discountPercent) } : {}),
    discountCents,
    subtotalCents,
    ivaCents,
    totalCents,
  };
}
