import { describe, expect, it } from "vitest";
import type { TripChangePolicy } from "@features/trips/domain";
import { getTripDetailAccess } from "./tripDetailAccess";

function policyWithTypes(
  types: TripChangePolicy["types"],
  invoice: Partial<TripChangePolicy["invoice"]> = {},
): TripChangePolicy {
  return {
    invoice: {
      id: "inv-1",
      folio: "F-1",
      state: "none",
      stampingState: null,
      ...invoice,
    },
    types,
  };
}

const allAllowedTypes = {
  fleet: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: true,
    reasonCode: null,
    action: null,
  },
  route_replan: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: true,
    reasonCode: null,
    action: null,
  },
  route_replace: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: false,
    reasonCode: null,
    action: null,
  },
  schedule: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: true,
    reasonCode: null,
    action: null,
  },
  rate: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: true,
    reasonCode: null,
    action: null,
  },
  cargo: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: true,
    reasonCode: null,
    action: null,
  },
  route_type: {
    mode: "operational",
    outcome: "allowed" as const,
    requiresReason: false,
    reasonCode: null,
    action: null,
  },
};

describe("getTripDetailAccess", () => {
  const openPerms = {
    canUpdateTrip: true,
    canCreateExpense: true,
    canUpdateExpense: true,
    canDeleteExpense: true,
  };

  it("blocks everything when user has no update permission (legacy boolean)", () => {
    const access = getTripDetailAccess("scheduled", false);
    expect(access.canEditStructural).toBe(false);
    expect(access.canEditBaseRate).toBe(false);
    expect(access.canEditRouteType).toBe(false);
    expect(access.canManageExpenses).toBe(false);
    expect(access.canCreateExpenses).toBe(false);
  });

  it("allows structural edit and expenses for draft", () => {
    const access = getTripDetailAccess("draft", openPerms);
    expect(access.canEditStructural).toBe(true);
    expect(access.canEditBaseRate).toBe(true);
    expect(access.canEditRouteType).toBe(true);
    expect(access.canManageExpenses).toBe(true);
    expect(access.canCreateExpenses).toBe(true);
  });

  it("allows mid-trip gates but not structural edit for in_progress (ADR-0093)", () => {
    const access = getTripDetailAccess("in_progress", openPerms);
    expect(access.canEditStructural).toBe(false);
    expect(access.canEditBaseRate).toBe(true);
    expect(access.canEditRouteType).toBe(true);
    expect(access.canAppendCargo).toBe(true);
    expect(access.canReplanPendingStops).toBe(true);
    expect(access.canAppendStops).toBe(true);
    expect(access.canReassignFleet).toBe(true);
    expect(access.canManageExpenses).toBe(true);
    expect(access.controls.fleet.outcome).toBe("legacy");
  });

  it("con changePolicy: fleet allowed activa canReassignFleet", () => {
    const access = getTripDetailAccess("in_progress", {
      ...openPerms,
      changePolicy: policyWithTypes({
        ...allAllowedTypes,
        route_replace: {
          mode: "operational",
          outcome: "blocked",
          requiresReason: false,
          reasonCode: "TRIP_STATUS_NOT_ALLOWED",
          action: null,
        },
      }),
    });
    expect(access.canReassignFleet).toBe(true);
    expect(access.controls.fleet.outcome).toBe("allowed");
    expect(access.controls.fleet.requiresReason).toBe(true);
    expect(access.canEditStructural).toBe(false);
  });

  it("D-4: En Ruta + schedule allowed → canEditSchedule aunque route_replace blocked", () => {
    const access = getTripDetailAccess("in_progress", {
      ...openPerms,
      changePolicy: policyWithTypes({
        ...allAllowedTypes,
        route_replace: {
          mode: "operational",
          outcome: "blocked",
          requiresReason: false,
          reasonCode: "TRIP_STATUS_NOT_ALLOWED",
          action: null,
        },
        schedule: {
          mode: "operational",
          outcome: "allowed",
          requiresReason: true,
          reasonCode: null,
          action: null,
        },
      }),
    });
    expect(access.canEditStructural).toBe(false);
    expect(access.canEditSchedule).toBe(true);
    expect(access.controls.schedule.outcome).toBe("allowed");
  });

  it("D-5: INVOICE_STAMPING → canEdit* false pero controls route/rate visibles deshabilitados", () => {
    const blockedStamping = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    const access = getTripDetailAccess("scheduled", {
      ...openPerms,
      changePolicy: policyWithTypes(
        {
          ...allAllowedTypes,
          route_replace: blockedStamping,
          route_replan: blockedStamping,
          rate: blockedStamping,
          schedule: blockedStamping,
          fleet: blockedStamping,
          cargo: blockedStamping,
          route_type: blockedStamping,
        },
        { state: "stamping", stampingState: "in_progress" },
      ),
    });
    expect(access.canEditStructural).toBe(false);
    expect(access.canEditBaseRate).toBe(false);
    expect(access.canEditSchedule).toBe(false);
    expect(access.controls.routeReplace.visible).toBe(true);
    expect(access.controls.routeReplace.enabled).toBe(false);
    expect(access.controls.routeReplace.outcome).toBe("blocked");
    expect(access.controls.rate.visible).toBe(true);
    expect(access.controls.rate.enabled).toBe(false);
    expect(access.controls.rate.outcome).toBe("blocked");
  });

  it("sin motor: canEditSchedule ≡ canEditStructural", () => {
    const draft = getTripDetailAccess("draft", openPerms);
    expect(draft.canEditSchedule).toBe(draft.canEditStructural);
    expect(draft.canEditSchedule).toBe(true);
    const inProgress = getTripDetailAccess("in_progress", openPerms);
    expect(inProgress.canEditSchedule).toBe(inProgress.canEditStructural);
    expect(inProgress.canEditSchedule).toBe(false);
  });

  it("keeps draft structural + mid-trip replan/append/fleet/base rate", () => {
    const access = getTripDetailAccess("draft", openPerms);
    expect(access.canEditStructural).toBe(true);
    expect(access.canAppendCargo).toBe(true);
    expect(access.canReplanPendingStops).toBe(true);
    expect(access.canAppendStops).toBe(true);
    expect(access.canReassignFleet).toBe(true);
    expect(access.canEditBaseRate).toBe(true);
  });

  it("blocks canReplanPendingStops without trips.update", () => {
    const access = getTripDetailAccess("in_progress", {
      canUpdateTrip: false,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: true,
    });
    expect(access.canReplanPendingStops).toBe(false);
    expect(access.canAppendStops).toBe(false);
  });

  it("blocks canReplanPendingStops on completed", () => {
    const access = getTripDetailAccess("completed", {
      ...openPerms,
      closedAt: "2026-05-01T12:00:00.000Z",
      now: "2026-05-15T12:00:00.000Z",
      role: "admin",
    });
    expect(access.canReplanPendingStops).toBe(false);
    expect(access.canEditStructural).toBe(false);
  });

  it("hides pre-close Eliminar for operator with trips.update and without expenses.delete (D9)", () => {
    const access = getTripDetailAccess("in_progress", {
      canUpdateTrip: true,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: false,
      role: "operator",
    });
    expect(access.canCreateExpenses).toBe(true);
    expect(access.canUpdatePendingExpenses).toBe(true);
    expect(access.canDeletePendingExpenses).toBe(false);
  });

  it("keeps pre-close Eliminar for admin with expenses.delete (D9)", () => {
    const access = getTripDetailAccess("in_progress", {
      canUpdateTrip: true,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: true,
      role: "admin",
    });
    expect(access.canDeletePendingExpenses).toBe(true);
  });

  it("keeps pre-close expenses gated by trips.update even with expenses.create", () => {
    const access = getTripDetailAccess("in_progress", {
      canUpdateTrip: false,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: false,
    });
    expect(access.canCreateExpenses).toBe(false);
    expect(access.canUpdatePendingExpenses).toBe(false);
    expect(access.canDeletePendingExpenses).toBe(false);
    expect(access.canManageExpenses).toBe(false);
  });

  it("allows create on completed inside window with expenses.create without trips.update", () => {
    const access = getTripDetailAccess("completed", {
      canUpdateTrip: false,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: false,
      closedAt: "2026-05-01T12:00:00.000Z",
      now: "2026-05-15T12:00:00.000Z",
      role: "accountant",
    });
    expect(access.canEditStructural).toBe(false);
    expect(access.canCreateExpenses).toBe(true);
    expect(access.canUpdatePendingExpenses).toBe(true);
    expect(access.canDeletePendingExpenses).toBe(false);
    expect(access.expenseWindowOpen).toBe(true);
    expect(access.expenseWindowClosed).toBe(false);
  });

  it("blocks post-close create while auth role is unresolved", () => {
    const access = getTripDetailAccess("completed", {
      canUpdateTrip: false,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: true,
      closedAt: "2026-05-01T12:00:00.000Z",
      now: "2026-05-15T12:00:00.000Z",
      role: undefined,
    });
    expect(access.canCreateExpenses).toBe(false);
    expect(access.expenseWindowOpen).toBe(true);
  });

  it("hides post-close create CTA for operator while keeping pending mutate (PD-E)", () => {
    const access = getTripDetailAccess("completed", {
      canUpdateTrip: false,
      canCreateExpense: true,
      canUpdateExpense: true,
      canDeleteExpense: false,
      closedAt: "2026-05-01T12:00:00.000Z",
      now: "2026-05-15T12:00:00.000Z",
      role: "operator",
    });
    expect(access.canCreateExpenses).toBe(false);
    expect(access.canUpdatePendingExpenses).toBe(true);
    expect(access.expenseWindowOpen).toBe(true);
  });

  it("keeps post-close create for admin/manager/accountant (PD-E)", () => {
    for (const role of ["admin", "manager", "accountant"] as const) {
      const access = getTripDetailAccess("completed", {
        canUpdateTrip: false,
        canCreateExpense: true,
        canUpdateExpense: true,
        canDeleteExpense: true,
        closedAt: "2026-05-01T12:00:00.000Z",
        now: "2026-05-15T12:00:00.000Z",
        role,
      });
      expect(access.canCreateExpenses).toBe(true);
    }
  });

  it("locks expenses on completed outside the window", () => {
    const access = getTripDetailAccess("completed", {
      ...openPerms,
      closedAt: "2026-05-01T12:00:00.000Z",
      now: "2026-06-05T12:00:00.000Z",
    });
    expect(access.canCreateExpenses).toBe(false);
    expect(access.canManageExpenses).toBe(false);
    expect(access.expenseWindowOpen).toBe(false);
    expect(access.expenseWindowClosed).toBe(true);
  });

  it("locks expenses and structural edit for completed without closedAt", () => {
    const access = getTripDetailAccess("completed", openPerms);
    expect(access.canEditStructural).toBe(false);
    expect(access.canEditBaseRate).toBe(false);
    expect(access.canManageExpenses).toBe(false);
    expect(access.expenseWindowClosed).toBe(true);
  });
});
