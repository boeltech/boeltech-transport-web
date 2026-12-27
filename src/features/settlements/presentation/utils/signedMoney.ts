import { formatMxCurrency } from "@shared/utils/formatMxCurrency";

/** `+$1,300.00`, `−$1,500.00` o `$0.00`. */
export function signedMoney(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatMxCurrency(Math.abs(value))}`;
}
