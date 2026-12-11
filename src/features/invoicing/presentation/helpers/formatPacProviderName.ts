/**
 * A1-15 — nombre propio del PAC en Expediente (p. ej. «finkok» → «Finkok»).
 */
export function formatPacProviderName(
  raw: string | null | undefined,
): string {
  const trimmed = raw?.trim();
  if (!trimmed) return "—";
  if (trimmed.toLowerCase() === "finkok") return "Finkok";
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 1) {
    return trimmed.charAt(0) + trimmed.slice(1).toLowerCase();
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
