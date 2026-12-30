import type { DriverSettlement } from "../../domain/entities";

/** «Tú no hiciste ninguno de esos pasos»: solo si es cierto en todos los pagos del lote. */
export function showsBatchSeparationNotice(input: {
  settlements: readonly DriverSettlement[];
  userId: string | null | undefined;
  armers: string;
  approvers: string;
}): boolean {
  const { settlements, userId, armers, approvers } = input;
  if (!armers || !approvers) return false;
  return !settlements.some(
    (s) =>
      Boolean(userId) &&
      (s.createdBy === userId || s.submittedBy === userId || s.approvedBy === userId),
  );
}
