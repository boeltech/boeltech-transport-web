import type { CartaPorteReadiness } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.checklist;

/** Hint ✓ cuando la Carta Porte aplica y está lista. */
export function formatCartaPorteReadyHint(
  readiness: Pick<CartaPorteReadiness, "summary">,
): string {
  const { stopsTotal, cargosTotal } = readiness.summary;
  return copy.cartaPorteSummary(stopsTotal, cargosTotal);
}

/** Primer faltante, con la parada o carga a la que pertenece. */
export function firstCartaPorteReason(
  readiness: Pick<CartaPorteReadiness, "issues">,
): string {
  const first = readiness.issues[0];
  return first?.target.label && first.message
    ? `${first.target.label}: ${first.message}`
    : (first?.message ?? first?.target.label ?? "datos incompletos");
}

/** Hint ⚠ con el primer issue y «+N más». */
export function formatCartaPortePendingHint(
  readiness: Pick<CartaPorteReadiness, "issues">,
): string {
  const base = copy.cartaPorteMissing(firstCartaPorteReason(readiness));
  const extra = readiness.issues.length - 1;
  if (extra <= 0) return base;
  return `${base} · ${copy.cartaPorteMore(extra)}`;
}
