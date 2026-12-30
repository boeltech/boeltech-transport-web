/** IVA de los cobros del SaaS. Mismo redondeo que `computeCommercialTotals` del API. */
const IVA_RATE = 0.16;

export interface ChargeTotals {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
}

/** Vista previa del total: el API recalcula y rechaza si no coincide. */
export function chargeTotals(subtotalCents: number): ChargeTotals {
  const taxCents = Math.round(subtotalCents * IVA_RATE);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}
