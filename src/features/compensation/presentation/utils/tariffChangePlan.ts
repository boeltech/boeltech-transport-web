import type { TemplateDeactivationImpact } from "../../domain/entities";

/**
 * «Cambiar de tarifa» para varios operadores (addendum ADR-0085 F8, PRD D12): cada
 * operador conserva su «Desde» sugerido (día siguiente al último día pagado). Como el
 * lote del API lleva una sola fecha, se arma un lote por fecha.
 */

export interface TariffChangeGroup {
  readonly effectiveFrom: string;
  readonly employeeIds: readonly string[];
}

/**
 * @param employeeIds operadores en el orden elegido
 * @param suggested «Desde» sugerido por operador (del preview); falta = `fallback`
 * @param override fecha que la persona escribió para todos; `null` = la sugerida de cada uno
 */
export function planTariffChange(
  employeeIds: readonly string[],
  suggested: ReadonlyMap<string, string | null>,
  override: string | null,
  fallback: string,
): TariffChangeGroup[] {
  const byDate = new Map<string, string[]>();
  for (const id of new Set(employeeIds)) {
    const date = override ?? suggested.get(id) ?? fallback;
    const list = byDate.get(date) ?? [];
    list.push(id);
    byDate.set(date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([effectiveFrom, ids]) => ({ effectiveFrom, employeeIds: ids }));
}

/** Una fecha que la persona escribe no puede caer antes del sugerido de nadie (días pagados). */
export function overrideTooEarly(
  override: string | null,
  suggested: ReadonlyMap<string, string | null>,
): boolean {
  if (!override) return false;
  for (const date of suggested.values()) {
    if (date && override < date) return true;
  }
  return false;
}

export interface TariffChangeOperatorRef {
  readonly employeeId: string;
  readonly fullName: string | null;
}

/** Operadores que se quedan sin tarifa al desactivar (vigentes y programados), sin repetir. */
export function operatorsLeftWithoutTariff(impact: TemplateDeactivationImpact): TariffChangeOperatorRef[] {
  const seen = new Set<string>();
  const operators: TariffChangeOperatorRef[] = [];
  for (const row of [...impact.active, ...impact.scheduled]) {
    if (seen.has(row.employeeId)) continue;
    seen.add(row.employeeId);
    operators.push({ employeeId: row.employeeId, fullName: row.employeeFullName });
  }
  return operators;
}
