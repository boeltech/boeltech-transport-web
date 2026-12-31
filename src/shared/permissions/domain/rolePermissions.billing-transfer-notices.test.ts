import { describe, it, expect } from "vitest";
import { ROLES } from "@shared/constants/roles";
import { getPermissionsForRole } from "./rolePermissions";
import { checkPermission } from "./rules";

const ACTIONS = ["read", "create", "update"] as const;

describe("billing_transfer_notices lockstep con la API", () => {
  it.each([ROLES.ADMIN, ROLES.ACCOUNTANT])("%s puede avisar y ver", (role) => {
    const perms = role === ROLES.ADMIN ? [] : getPermissionsForRole(role);
    for (const action of ACTIONS) {
      expect(
        checkPermission(role, perms, "billing_transfer_notices", action)
          .allowed,
      ).toBe(true);
    }
  });

  it("ningún otro rol de la cuenta lo tiene en su lista", () => {
    const others = Object.values(ROLES).filter(
      (role) => role !== ROLES.ADMIN && role !== ROLES.ACCOUNTANT,
    );
    for (const role of others) {
      expect(
        getPermissionsForRole(role).filter((permission) =>
          permission.startsWith("billing_transfer_notices"),
        ),
      ).toEqual([]);
    }
  });
});
