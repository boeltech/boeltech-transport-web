import { describe, expect, it } from "vitest";

import type { TripChangePolicy } from "@features/trips/domain";
import {
  resolveTripChangeControl,
  resolveTripChangeControlChrome,
} from "./resolveTripChangeControl";

function policyFor(
  outcome: "allowed" | "defer" | "blocked",
  reasonCode: string | null = null,
): TripChangePolicy {
  return {
    invoice: {
      id: null,
      folio: null,
      state: "none",
      stampingState: null,
    },
    types: {
      fleet: {
        mode: "operational",
        outcome,
        requiresReason: false,
        reasonCode,
        action: outcome === "defer" ? "fix_fleet_fiscal" : null,
      },
    },
  };
}

describe("resolveTripChangeControl", () => {
  it("sin changePolicy → legacy habilitado", () => {
    const control = resolveTripChangeControl(null, "fleet");
    expect(control.outcome).toBe("legacy");
    expect(control.enabled).toBe(true);
    expect(control.visible).toBe(true);
  });

  it("FORBIDDEN oculta el control", () => {
    const control = resolveTripChangeControl(
      policyFor("blocked", "FORBIDDEN"),
      "fleet",
    );
    expect(control.visible).toBe(false);
    expect(control.enabled).toBe(false);
  });

  it("blocked visible deshabilitado con motivo", () => {
    const control = resolveTripChangeControl(
      policyFor("blocked", "INVOICE_STAMPING"),
      "fleet",
    );
    expect(control.visible).toBe(true);
    expect(control.enabled).toBe(false);
    expect(control.blockedMessage).toBeTruthy();
  });

  it("allowed activo", () => {
    const control = resolveTripChangeControl(policyFor("allowed"), "fleet");
    expect(control.enabled).toBe(true);
    expect(control.outcome).toBe("allowed");
  });
});

describe("resolveTripChangeControlChrome", () => {
  it("motor off: show ≡ canMutate", () => {
    expect(resolveTripChangeControlChrome(null, "fleet", true)).toEqual({
      show: true,
      disabled: false,
      blockedVisible: false,
    });
    expect(resolveTripChangeControlChrome(null, "fleet", false)).toEqual({
      show: false,
      disabled: true,
      blockedVisible: false,
    });
  });

  it("blocked visible: show aunque canMutate sea false", () => {
    const chrome = resolveTripChangeControlChrome(
      policyFor("blocked", "INVOICE_STAMPING"),
      "fleet",
      false,
    );
    expect(chrome).toEqual({
      show: true,
      disabled: true,
      blockedVisible: true,
    });
  });

  it("FORBIDDEN: no show", () => {
    const chrome = resolveTripChangeControlChrome(
      policyFor("blocked", "FORBIDDEN"),
      "fleet",
      false,
    );
    expect(chrome.show).toBe(false);
    expect(chrome.blockedVisible).toBe(false);
  });
});

