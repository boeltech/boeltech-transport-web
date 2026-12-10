import type {
  OperatorPaymentAttentionFilter,
  OperatorPaymentListChip,
  OperatorPaymentStatusFilter,
} from "../../domain/enums";

export interface OperatorListQueryFilter {
  readonly attention: OperatorPaymentAttentionFilter;
  readonly status?: OperatorPaymentStatusFilter;
}

/** Chip de la tira → params de `GET /settlements/operators`. */
export function chipToOperatorsQuery(
  chip: OperatorPaymentListChip,
): OperatorListQueryFilter {
  switch (chip) {
    case "no_template":
      return { attention: "all", status: "no_template" };
    case "scheduled":
      return { attention: "all", status: "scheduled" };
    case "needs_attention":
      return { attention: "needs_attention" };
    case "all":
    default:
      return { attention: "all" };
  }
}
