import { z } from "zod";
import {
  ADJUSTMENT_REASON_MAX,
  ADJUSTMENT_REASON_MIN,
  adjustmentDirection,
  type AdjustmentAmounts,
  type AdjustmentContext,
  type AdjustmentWritePayload,
} from "../../domain/settlementAdjustments";
import type { DriverSettlement } from "../../domain/entities";
import { roundCents } from "../../domain/settlementTotals";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { COMPLEMENT_CONCEPT_MAX } from "./complementForm";

const copy = adjustmentCopy.errors;

export const ADJUSTMENT_NEW_ITEMS_MAX = 20;
/** Mínimo que acepta el API; con menos, la vista previa responde 400. */
export const ADJUSTMENT_CONCEPT_MIN = 3;

export interface AdjustmentLineValues {
  itemId: string;
  /** Total vigente al cargar: contra él se mide la diferencia. */
  current: number;
  editable: boolean;
  isDeduction: boolean;
  amount?: number;
}

export interface AdjustmentNewItemValues {
  description: string;
  tripId: string | null;
  amount?: number;
  /** Solo si el borrador ya lo traía; aquí no se capturan descuentos nuevos. */
  isDeduction?: boolean;
}

export interface AdjustmentFormValues {
  lines: AdjustmentLineValues[];
  items: AdjustmentNewItemValues[];
  payWhen: "separate_payment" | "next_cut";
  deductHow: "parts" | "full";
  cap?: number;
  agreedOn: string;
  reason: string;
}

export const EMPTY_NEW_ITEM: AdjustmentNewItemValues = { description: "", tripId: null };

const cents = (value: number | undefined) => roundCents(value ?? 0);

export function isNewItemComplete(item: AdjustmentNewItemValues): boolean {
  return item.description.trim().length >= ADJUSTMENT_CONCEPT_MIN && cents(item.amount) > 0;
}

function newItems(values: Pick<AdjustmentFormValues, "items">): AdjustmentAmounts["newItems"] {
  return values.items.map((item) => ({
    description: item.description.trim(),
    amount: cents(item.amount),
    ...(item.isDeduction ? { isDeduction: true } : {}),
    ...(item.tripId ? { tripId: item.tripId } : {}),
  }));
}

export function formDirection(values: Pick<AdjustmentFormValues, "lines" | "items">) {
  return adjustmentDirection(
    values.lines.map((line) => ({
      isDeduction: line.isDeduction,
      from: line.current,
      to: line.amount ?? line.current,
    })),
    newItems(values),
  );
}

export const adjustmentFormSchema: z.ZodType<AdjustmentFormValues, AdjustmentFormValues> = z
  .object({
    lines: z.array(
      z.object({
        itemId: z.string(),
        current: z.number(),
        editable: z.boolean(),
        isDeduction: z.boolean(),
        amount: z.number().optional(),
      }),
    ),
    items: z
      .array(
        z.object({
          description: z.string(),
          tripId: z.string().nullable(),
          amount: z.number().optional(),
          isDeduction: z.boolean().optional(),
        }),
      )
      .max(ADJUSTMENT_NEW_ITEMS_MAX),
    payWhen: z.enum(["separate_payment", "next_cut"]),
    deductHow: z.enum(["parts", "full"]),
    cap: z.number().optional(),
    agreedOn: z.string(),
    reason: z
      .string()
      .trim()
      .min(ADJUSTMENT_REASON_MIN, copy.reasonMin)
      .max(ADJUSTMENT_REASON_MAX, copy.reasonMax),
  })
  .superRefine((values, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    values.lines.forEach((line, index) => {
      if (line.editable && line.amount === undefined) issue(["lines", index, "amount"], copy.amount);
    });
    values.items.forEach((item, index) => {
      const concept = item.description.trim();
      if (concept.length < ADJUSTMENT_CONCEPT_MIN) {
        issue(["items", index, "description"], concept ? copy.conceptMin : copy.concept);
      }
      else if (concept.length > COMPLEMENT_CONCEPT_MAX) {
        issue(["items", index, "description"], copy.conceptMax);
      }
      if (cents(item.amount) <= 0) issue(["items", index, "amount"], copy.newAmount);
    });
    if (
      formDirection(values) === "overpaid" &&
      values.deductHow === "parts" &&
      cents(values.cap) <= 0
    ) {
      issue(["cap"], copy.cap);
    }
  });

/** Partidas del pago como van hoy; con un borrador, como quedaron escritas en él. */
export function adjustmentFormDefaults(
  context: AdjustmentContext,
  draft: DriverSettlement | null,
): AdjustmentFormValues {
  const items = (draft?.items ?? []).filter((item) => item.itemType === "adjustment");
  const corrected = new Map(
    items.flatMap((item) => {
      const amount = Number(
        (item.calculationDetails as { correctedAmount?: unknown } | null)?.correctedAmount,
      );
      return item.adjustsItemId && Number.isFinite(amount) ? [[item.adjustsItemId, amount]] : [];
    }),
  );
  const info = draft?.adjustment ?? null;
  return {
    lines: context.lines.map((line) => ({
      itemId: line.itemId,
      current: line.currentAmount,
      editable: line.editable,
      isDeduction: line.isDeduction,
      amount: (line.editable ? corrected.get(line.itemId) : undefined) ?? line.currentAmount,
    })),
    items: items
      .filter((item) => !item.adjustsItemId)
      .map((item) => ({
        description: item.description,
        tripId: item.tripId,
        amount: item.amount,
        ...(item.isDeduction ? { isDeduction: true } : {}),
      })),
    payWhen:
      info?.resolution === "next_cut" && context.nextCut.available
        ? "next_cut"
        : "separate_payment",
    // «Completo» solo aparece marcado si la persona ya lo había elegido en este borrador.
    deductHow: info?.resolution === "deduct" && info.periodCap === null ? "full" : "parts",
    cap: info?.periodCap ?? undefined,
    agreedOn: info?.agreedOn ?? "",
    reason: info?.reason ?? "",
  };
}

/** El total vigente cambió: lo que la persona escribió se conserva; lo demás toma el importe nuevo. */
export function rebaseLines(
  lines: readonly AdjustmentLineValues[],
  context: AdjustmentContext,
): AdjustmentLineValues[] {
  const before = new Map(lines.map((line) => [line.itemId, line]));
  return context.lines.map((line) => {
    const written = before.get(line.itemId);
    const touched = written && line.editable && written.amount !== written.current;
    return {
      itemId: line.itemId,
      current: line.currentAmount,
      editable: line.editable,
      isDeduction: line.isDeduction,
      amount: touched ? written.amount : line.currentAmount,
    };
  });
}

/** Importes por calcular; `null` si falta completar algo o no hay diferencia. */
export function toAdjustmentAmounts(
  values: Pick<AdjustmentFormValues, "lines" | "items" | "payWhen" | "deductHow" | "cap">,
  baselineRevision: string,
  plan: "chosen" | "full" = "chosen",
): AdjustmentAmounts | null {
  if (values.lines.some((line) => line.editable && line.amount === undefined)) return null;
  if (!values.items.every(isNewItemComplete)) return null;
  const direction = formDirection(values);
  if (direction === "same") return null;
  const amounts = {
    baselineRevision,
    lines: values.lines.flatMap((line) =>
      line.editable && cents(line.amount) !== cents(line.current)
        ? [{ itemId: line.itemId, correctedAmount: cents(line.amount) }]
        : [],
    ),
    newItems: newItems(values),
  };
  if (direction === "owed") return { ...amounts, resolution: values.payWhen };
  if (plan === "full" || values.deductHow === "full") {
    return { ...amounts, resolution: "deduct", periodDeductionCap: null };
  }
  const cap = cents(values.cap);
  return cap > 0 ? { ...amounts, resolution: "deduct", periodDeductionCap: cap } : null;
}

export function toAdjustmentPayload(
  values: AdjustmentFormValues,
  context: AdjustmentContext,
  submitForApproval: boolean,
): AdjustmentWritePayload | null {
  const amounts = toAdjustmentAmounts(values, context.baselineRevision);
  if (!amounts) return null;
  return {
    ...amounts,
    reason: values.reason.trim(),
    ...(amounts.resolution === "deduct"
      ? {
          agreedOn: values.agreedOn || null,
          deductionNoticeSeen: {
            code: context.deductionNotice.code,
            version: context.deductionNotice.version,
          },
        }
      : {}),
    submitForApproval,
  };
}
