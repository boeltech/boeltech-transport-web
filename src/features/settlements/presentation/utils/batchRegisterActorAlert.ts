import type { DriverSettlement } from "../../domain/entities";

function sessionParticipatedInActors(
  settlements: readonly DriverSettlement[],
  userId: string | null | undefined,
): boolean {
  if (!userId) return false;
  return settlements.some(
    (s) =>
      s.createdBy === userId ||
      s.submittedBy === userId ||
      s.approvedBy === userId,
  );
}

export type BatchRegisterActorAlertKind =
  | "separation_ok"
  | "sole_responsible"
  | "none";

export function resolveBatchRegisterActorAlertKind(input: {
  settlements: readonly DriverSettlement[];
  userId: string | null | undefined;
  armers: string;
  approvers: string;
}): BatchRegisterActorAlertKind {
  if (!input.armers || !input.approvers) return "none";
  if (sessionParticipatedInActors(input.settlements, input.userId)) {
    return "sole_responsible";
  }
  return "separation_ok";
}
