import { z } from "zod";
import {
  PAY_RUN_CUSTOM_ITEMS_MAX,
  type PayRunLineAdjustment,
} from "../../domain/payRunAdjustments";
import { roundCents } from "../../domain/payRunAdvances";
import { payRunCopy } from "../copy/payRunCopy";

const copy = payRunCopy.adjust;
const CONCEPT_MAX = 255;

export interface AdjustmentItemValues {
  kind: "add" | "subtract";
  description: string;
  amount?: number;
  /** Lugar que ocupa en lo ya guardado; sin él, es un concepto nuevo. */
  savedIndex?: number;
}

export interface AdjustmentFormValues {
  included: boolean;
  items: AdjustmentItemValues[];
}

export const EMPTY_ADJUSTMENT_ITEM: AdjustmentItemValues = { kind: "add", description: "" };

/** Un renglón sin tocar no cuenta ni marca error. */
function isBlank(item: AdjustmentItemValues): boolean {
  return item.description.trim() === "" && item.amount === undefined;
}

export const adjustmentFormSchema: z.ZodType<AdjustmentFormValues, AdjustmentFormValues> = z
  .object({
    included: z.boolean(),
    items: z
      .array(
        z.object({
          kind: z.enum(["add", "subtract"]),
          description: z.string(),
          amount: z.number().optional(),
          savedIndex: z.number().optional(),
        }),
      )
      .max(PAY_RUN_CUSTOM_ITEMS_MAX),
  })
  .superRefine(({ included, items }, ctx) => {
    if (!included) return;
    items.forEach((item, index) => {
      if (isBlank(item)) return;
      const issue = (field: string, message: string) =>
        ctx.addIssue({ code: "custom", path: ["items", index, field], message });
      const concept = item.description.trim();
      if (concept === "") issue("description", copy.conceptRequired);
      else if (concept.length > CONCEPT_MAX) issue("description", copy.conceptMax);
      if (roundCents(item.amount ?? 0) <= 0) issue("amount", copy.amountRequired);
    });
  });

export function adjustmentFormDefaults(saved: PayRunLineAdjustment | null): AdjustmentFormValues {
  return {
    included: saved?.exclude !== true,
    items: saved?.customItems?.length
      ? saved.customItems.map((item, savedIndex) => ({
          kind: item.itemType === "bonus" ? "add" : "subtract",
          description: item.description,
          amount: item.amount,
          savedIndex,
        }))
      : [EMPTY_ADJUSTMENT_ITEM],
  };
}

/** Lo escrito como ajuste: `null` = sin ajuste; `undefined` = falta completar algo. */
export function toLineAdjustment(
  values: AdjustmentFormValues,
  line: { employeeId: string; periodStart: string; periodEnd: string },
): PayRunLineAdjustment | null | undefined {
  if (!adjustmentFormSchema.safeParse(values).success) return undefined;
  const period = {
    employeeId: line.employeeId,
    periodStart: line.periodStart,
    periodEnd: line.periodEnd,
  };
  if (!values.included) return { ...period, exclude: true };
  const customItems = values.items
    .filter((item) => !isBlank(item))
    .map((item) => ({
      itemType: item.kind === "add" ? ("bonus" as const) : ("adjustment" as const),
      description: item.description.trim(),
      amount: roundCents(item.amount ?? 0),
      ...(item.kind === "subtract" ? { isDeduction: true } : {}),
    }));
  return customItems.length > 0 ? { ...period, customItems } : null;
}
