import type { TemplateDeduction, TemplateFixedAllowance } from "../../domain/entities";
import { FIXED_ALLOWANCE_TYPE_LABELS, TEMPLATE_DEDUCTION_TYPE_LABELS } from "../../domain/enums";

type TemplateConcept = Pick<TemplateFixedAllowance, "label" | "amount" | "period">;

export interface TemplateConceptPair<T> {
  previous: T | null;
  current: T | null;
  /** Posición en la lista original; -1 si esa versión no lo tiene. */
  previousIndex: number;
  currentIndex: number;
  renamed: boolean;
}

interface PairOptions<T> {
  getType: (item: T) => string;
  /** Tipo comodín: solo es el mismo concepto renombrado si el importe coincide. */
  genericType: string;
}

interface Entry<T> {
  item: T;
  index: number;
}

/** Importe capturado o 0 (el formulario puede tenerlo vacío mientras se escribe). */
export function conceptAmount(item: Pick<TemplateConcept, "amount">): number {
  return typeof item.amount === "number" && Number.isFinite(item.amount) ? item.amount : 0;
}

export function allowanceLabel(item: TemplateFixedAllowance): string {
  return item.label?.trim() || FIXED_ALLOWANCE_TYPE_LABELS[item.allowanceType];
}

export function deductionLabel(item: TemplateDeduction): string {
  return item.label?.trim() || TEMPLATE_DEDUCTION_TYPE_LABELS[item.deductionType];
}

function toEntries<T>(items: readonly T[] | undefined): Entry<T>[] {
  return (items ?? []).map((item, index) => ({ item, index })).filter(({ item }) => Boolean(item));
}

/**
 * Empareja fijos o descuentos de dos versiones, nunca por posición. Lo usan la
 * semana de ejemplo y el diff, para que no se contradigan. Orden de salida: el
 * del borrador y luego los quitados.
 */
export function pairTemplateConcepts<T extends TemplateConcept>(
  active: readonly T[] | undefined,
  draft: readonly T[] | undefined,
  { getType, genericType }: PairOptions<T>,
): TemplateConceptPair<T>[] {
  const draftEntries = toEntries(draft);
  const pendingActive = toEntries(active);
  const matches = new Map<number, Entry<T> & { renamed: boolean }>();

  const matchDraft = (isSame: (previous: T, current: T) => boolean) => {
    for (const { item, index } of draftEntries) {
      if (matches.has(index)) continue;
      const found = pendingActive.findIndex((entry) => isSame(entry.item, item));
      if (found < 0) continue;
      matches.set(index, { ...pendingActive.splice(found, 1)[0]!, renamed: false });
    }
  };

  const sameName = (a: T, b: T) =>
    getType(a) === getType(b) && (a.label ?? "").trim() === (b.label ?? "").trim();
  const sameAmount = (a: T, b: T) => conceptAmount(a) === conceptAmount(b);

  matchDraft((a, b) => sameName(a, b) && sameAmount(a, b) && a.period === b.period);
  matchDraft(sameName);

  // Uno sobrante de ese tipo por lado = el mismo concepto con otro nombre.
  const pendingDraft = draftEntries.filter(({ index }) => !matches.has(index));
  for (const { item, index } of pendingDraft) {
    const type = getType(item);
    const candidates = pendingActive.filter((entry) => getType(entry.item) === type);
    const rivals = pendingDraft.filter((entry) => getType(entry.item) === type);
    const candidate = candidates[0];
    if (!candidate || candidates.length !== 1 || rivals.length !== 1) continue;
    if (type === genericType && !sameAmount(candidate.item, item)) continue;
    pendingActive.splice(pendingActive.indexOf(candidate), 1);
    matches.set(index, { ...candidate, renamed: true });
  }

  return [
    ...draftEntries.map(({ item, index }) => {
      const match = matches.get(index);
      return {
        previous: match?.item ?? null,
        current: item,
        previousIndex: match?.index ?? -1,
        currentIndex: index,
        renamed: match?.renamed ?? false,
      };
    }),
    ...pendingActive.map(({ item, index }) => ({
      previous: item,
      current: null,
      previousIndex: index,
      currentIndex: -1,
      renamed: false,
    })),
  ];
}

export function pairAllowances(
  active: readonly TemplateFixedAllowance[] | undefined,
  draft: readonly TemplateFixedAllowance[] | undefined,
) {
  return pairTemplateConcepts(active, draft, {
    getType: (item) => item.allowanceType,
    genericType: "other",
  });
}

export function pairDeductions(
  active: readonly TemplateDeduction[] | undefined,
  draft: readonly TemplateDeduction[] | undefined,
) {
  return pairTemplateConcepts(active, draft, {
    getType: (item) => item.deductionType,
    genericType: "other_deduction",
  });
}
