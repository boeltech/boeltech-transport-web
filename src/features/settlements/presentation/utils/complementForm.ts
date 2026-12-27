import { z } from "zod";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { roundCents } from "../../domain/settlementTotals";
import type { CreateComplementPayload } from "../../infrastructure/settlementsApi";
import { outOfCycleCopy } from "../copy/outOfCycleCopy";

const copy = outOfCycleCopy.complement.errors;

export const COMPLEMENT_ITEMS_MAX = 50;
export const COMPLEMENT_CONCEPT_MAX = 255;
const NOTES_MAX = 1000;

export interface ComplementItemValues {
  description: string;
  tripId: string | null;
  amount?: number;
}

export interface ComplementFormValues {
  employeeId: string;
  items: ComplementItemValues[];
  notes: string;
}

export const EMPTY_COMPLEMENT_ITEM: ComplementItemValues = { description: "", tripId: null };

function isBlank(item: ComplementItemValues): boolean {
  return item.description.trim() === "" && item.amount === undefined && item.tripId === null;
}

/** Los renglones sin tocar no cuentan, salvo que no haya otro. */
function writtenItems<T extends ComplementItemValues>(items: readonly T[]) {
  const rows = items.map((item, index) => ({ item, index }));
  const written = rows.filter(({ item }) => !isBlank(item));
  return written.length > 0 ? written : rows.slice(0, 1);
}

export const complementFormSchema: z.ZodType<ComplementFormValues, ComplementFormValues> = z
  .object({
    employeeId: z.string().min(1, copy.employee),
    items: z
      .array(
        z.object({
          description: z.string(),
          tripId: z.string().nullable(),
          amount: z.number().optional(),
        }),
      )
      .min(1)
      .max(COMPLEMENT_ITEMS_MAX),
    notes: z.string().max(NOTES_MAX, copy.notesMax),
  })
  .superRefine(({ items }, ctx) => {
    for (const { item, index } of writtenItems(items)) {
      const issue = (field: string, message: string) =>
        ctx.addIssue({ code: "custom", path: ["items", index, field], message });
      const concept = item.description.trim();
      if (concept === "") issue("description", copy.concept);
      else if (concept.length > COMPLEMENT_CONCEPT_MAX) issue("description", copy.conceptMax);
      if (roundCents(item.amount ?? 0) <= 0) issue("amount", copy.amount);
    }
  });

export function complementTotal(items: readonly ComplementItemValues[]): number {
  return roundCents(items.reduce((sum, item) => sum + roundCents(item.amount ?? 0), 0));
}

export function toComplementPayload(
  values: ComplementFormValues,
  extra: Pick<
    CreateComplementPayload,
    "periodStart" | "periodEnd" | "motive" | "submitForApproval"
  >,
): CreateComplementPayload {
  return {
    employeeId: values.employeeId,
    ...extra,
    items: writtenItems(values.items).map(({ item }) => ({
      description: item.description.trim(),
      amount: roundCents(item.amount ?? 0),
      tripId: item.tripId,
    })),
    notes: values.notes.trim() || null,
  };
}

/**
 * Una llave por contenido: reintentar el mismo envío, aunque en medio se probara otro, no crea
 * dos pagos; cambiar algo es un pago distinto.
 */
export function createIdempotencyKeys(newKey: () => string = () => crypto.randomUUID()) {
  const keys = new Map<string, string>();
  return (payload: object): string => {
    const content = JSON.stringify(payload);
    const key = keys.get(content) ?? newKey();
    keys.set(content, key);
    return key;
  };
}

/** El API no alcanzó a responder: lo que se envió pudo guardarse. */
export function isUncertainError(error: unknown): boolean {
  return !isApiError(error) || error.isNetworkError || error.status >= 500;
}
