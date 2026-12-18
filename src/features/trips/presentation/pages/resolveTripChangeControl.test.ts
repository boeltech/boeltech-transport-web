import { describe, expect, it } from "vitest";

import type {
  TripChangePolicy,
  TripChangePolicyTypeKey,
} from "@features/trips/domain";
import {
  resolveTripChangeControl,
  resolveTripChangeControlChrome,
} from "./resolveTripChangeControl";

const COMPLETED_ROUTE_REASON =
  "La ruta de un viaje completado no se puede cambiar desde aquí.";
const GENERIC_BLOCKED_REASON = "Este cambio no está disponible ahora.";

function policyFor(
  outcome: "allowed" | "defer" | "blocked",
  reasonCode: string | null = null,
  type: TripChangePolicyTypeKey = "fleet",
): TripChangePolicy {
  return {
    invoice: {
      id: null,
      folio: null,
      state: "none",
      stampingState: null,
    },
    types: {
      [type]: {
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

  it.each(["schedule", "route_replace", "route_replan"] as const)(
    "F-3: %s + CORRECTION_TYPE_RESERVED → frase de Completado",
    (type) => {
      const control = resolveTripChangeControl(
        policyFor("blocked", "CORRECTION_TYPE_RESERVED", type),
        type,
      );
      expect(control.visible).toBe(true);
      expect(control.enabled).toBe(false);
      expect(control.blockedMessage).toBe(COMPLETED_ROUTE_REASON);
    },
  );

  it.each(["schedule", "route_replace", "route_replan"] as const)(
    "F-3 legado: %s + TRIP_STATUS_NOT_ALLOWED → misma frase de Completado",
    (type) => {
      const control = resolveTripChangeControl(
        policyFor("blocked", "TRIP_STATUS_NOT_ALLOWED", type),
        type,
      );
      expect(control.blockedMessage).toBe(COMPLETED_ROUTE_REASON);
    },
  );

  it("F-3: INVOICE_STAMPING no devuelve la frase de Completado", () => {
    const control = resolveTripChangeControl(
      policyFor("blocked", "INVOICE_STAMPING", "schedule"),
      "schedule",
    );
    expect(control.blockedMessage).toBe(GENERIC_BLOCKED_REASON);
    expect(control.blockedMessage).not.toBe(COMPLETED_ROUTE_REASON);
  });

  it("F-3: CORRECTION_TYPE_RESERVED en flota sigue en el genérico", () => {
    const control = resolveTripChangeControl(
      policyFor("blocked", "CORRECTION_TYPE_RESERVED", "fleet"),
      "fleet",
    );
    expect(control.blockedMessage).toBe(GENERIC_BLOCKED_REASON);
  });

  it("F-3: FORBIDDEN en horario oculta el control y no deja motivo", () => {
    const control = resolveTripChangeControl(
      policyFor("blocked", "FORBIDDEN", "schedule"),
      "schedule",
    );
    expect(control.visible).toBe(false);
    expect(control.blockedMessage).toBeNull();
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

