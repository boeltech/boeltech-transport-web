import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategoryType,
} from "@features/trips/domain";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { ApprovableItem } from "../../domain";
import { approvalsCopy } from "../copy/approvalsCopy";

const copy = approvalsCopy.inbox.actions;

export function formatApprovableApproveConfirmDescription(
  item: ApprovableItem | null,
): string {
  if (!item) return copy.approveConfirmDescription("trip_expense");

  if (item.context.approvableType === "trip_expense") {
    const ctx = item.context;
    const categoryLabel =
      EXPENSE_CATEGORY_LABELS[ctx.expenseCategory as ExpenseCategoryType] ??
      item.category;

    return copy.approveConfirmDescriptionContext({
      tripCode: ctx.tripCode,
      category: categoryLabel,
      amount: formatMxCurrency(item.amount),
      description: ctx.description?.trim() || undefined,
    });
  }

  if (item.context.approvableType === "driver_advance_request") {
    const ctx = item.context;
    const parts = [
      ctx.folio ?? "Anticipo",
      ctx.employeeFullName ?? "Operador",
      formatMxCurrency(item.amount),
    ];
    if (ctx.tripCode) parts.push(`Viaje: ${ctx.tripCode}`);
    if (ctx.notes) parts.push(ctx.notes.trim());

    return `${parts.join(" · ")}. ${copy.approveConfirmDescription("driver_advance_request")}`;
  }

  if (item.context.approvableType === "internal_staff_compensation") {
    const ctx = item.context;
    // El importe, el motivo y el aviso de un ajuste van en su propio bloque del diálogo.
    if (ctx.settlementKind === "adjustment") {
      return [ctx.settlementNumber ?? "Ajuste", ctx.employeeFullName ?? "Operador"].join(" · ");
    }
    const parts = [
      ctx.settlementNumber ?? "Liquidación",
      ctx.employeeFullName ?? "Operador",
      formatMxCurrency(item.amount),
    ];
    if (typeof ctx.tripsCount === "number") {
      parts.push(`${ctx.tripsCount} viajes`);
    }

    return `${parts.join(" · ")}. ${copy.approveConfirmDescription("internal_staff_compensation")}`;
  }

  return copy.approveConfirmDescription(item.approvableType);
}
