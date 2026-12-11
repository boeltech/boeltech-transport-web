/**
 * Folios de Operate-Pag-Registrar: «PAG-0601 a 0603» / «PAG-0604, 0605» / «PAG-0611».
 */

export function formatSettlementFolioRange(
  settlementNumbers: readonly string[],
): string {
  const cleaned = settlementNumbers
    .map((n) => n.trim())
    .filter(Boolean);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) return cleaned[0]!;

  const parsed = cleaned.map((raw) => {
    const match = raw.match(/^(.*?)(\d+)$/);
    if (!match) return { raw, prefix: raw, num: NaN, width: 0 };
    return {
      raw,
      prefix: match[1] ?? "",
      num: Number(match[2]),
      width: match[2]?.length ?? 0,
    };
  });

  const samePrefix =
    parsed.every((p) => p.prefix === parsed[0]!.prefix) &&
    parsed.every((p) => Number.isFinite(p.num));
  if (!samePrefix) return cleaned.join(", ");

  const sorted = [...parsed].sort((a, b) => a.num - b.num);
  const nums = sorted.map((p) => p.num);
  const consecutive = nums.every(
    (n, i) => i === 0 || n === nums[i - 1]! + 1,
  );
  const prefix = sorted[0]!.prefix;
  const pad = (n: number, width: number) => String(n).padStart(width, "0");

  if (consecutive && sorted.length > 2) {
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    return `${prefix}${pad(first.num, first.width)} a ${pad(last.num, last.width)}`;
  }

  return sorted
    .map((p, i) =>
      i === 0 ? `${prefix}${pad(p.num, p.width)}` : pad(p.num, p.width),
    )
    .join(", ");
}

/** Subtítulo de fila: «3 semanas · PAG-0601 a 0603» o «PAG-0611». */
export function formatOperatorSettlementMeta(input: {
  weekCount: number;
  settlementNumbers: readonly string[];
  weeksLabel: (n: number) => string;
}): string {
  const folios = formatSettlementFolioRange(input.settlementNumbers);
  if (input.weekCount > 1) {
    const weeks = input.weeksLabel(input.weekCount);
    return folios ? `${weeks} · ${folios}` : weeks;
  }
  return folios;
}
