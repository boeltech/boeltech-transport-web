/**
 * Datos de la transferencia: concepto, monto y CLABE.
 * Funciones puras. La CLABE llega del API; aquí solo se formatea.
 */

export interface BankTransferCharge {
  periodKey: string;
  issuedAt: string | null;
  folio?: string | null;
}

/** Cargo más antiguo: menor periodKey; empate, menor issuedAt. */
export function oldestOpenCharge<T extends BankTransferCharge>(
  invoices: readonly T[],
): T | null {
  if (invoices.length === 0) return null;
  return [...invoices].sort((a, b) => {
    const byPeriod = a.periodKey.localeCompare(b.periodKey);
    if (byPeriod !== 0) return byPeriod;
    return (a.issuedAt ?? "").localeCompare(b.issuedAt ?? "");
  })[0] ?? null;
}

/** Folio sin guiones, solo letras y dígitos, en mayúsculas. */
export function transferConceptFromFolio(folio: string): string {
  return folio.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** Nombre de la cuenta sin acentos ni signos, máximo 40 caracteres. */
export function transferConceptFromAccountName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

export function resolveTransferConcept(
  invoices: readonly BankTransferCharge[],
  accountName: string,
): string {
  const oldest = oldestOpenCharge(invoices);
  const folio = oldest?.folio?.trim() ?? "";
  if (folio) return transferConceptFromFolio(folio);
  return transferConceptFromAccountName(accountName);
}

/** Monto a copiar: `2590.28`, sin signo ni comas. */
export function transferAmountToCopy(totalOpenCents: number): string {
  return (totalOpenCents / 100).toFixed(2);
}

/** CLABE visible en grupos 3-3-11-1. */
export function formatClabeDisplay(clabe: string): string {
  const digits = clabe.replace(/\s/g, "");
  if (digits.length !== 18) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 17)} ${digits.slice(17)}`;
}

/** CLABE a copiar: 18 dígitos, sin espacios. */
export function clabeToCopy(clabe: string): string {
  return clabe.replace(/\s/g, "");
}

export function receiptMailto(email: string, folio: string | null): string {
  const subject = folio?.trim() ?? "";
  if (!subject) return `mailto:${email}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}
