import { describe, expect, it } from "vitest";
import {
  buildCartaPorteFixTripHref,
  resolveCartaPorteFixTripTab,
  resolveCartaPorteIssueAction,
} from "./cartaPorteReadiness";

describe("resolveCartaPorteFixTripTab (A1-F1)", () => {
  it("mapea stop/route → route, cargo → cargo, flota → overview", () => {
    expect(resolveCartaPorteFixTripTab("stop")).toBe("route");
    expect(resolveCartaPorteFixTripTab("route")).toBe("route");
    expect(resolveCartaPorteFixTripTab("cargo")).toBe("cargo");
    expect(resolveCartaPorteFixTripTab("vehicle")).toBe("overview");
    expect(resolveCartaPorteFixTripTab("driver")).toBe("overview");
  });

  it("arma el href del viaje con tab", () => {
    expect(buildCartaPorteFixTripHref("trip-1", "cargo")).toBe(
      "/trips/trip-1?tab=cargo",
    );
    expect(buildCartaPorteFixTripHref("trip-1", "stop")).toBe(
      "/trips/trip-1?tab=route",
    );
  });
});

describe("resolveCartaPorteIssueAction (A1-F1b)", () => {
  it("sin action (API vieja) → open_trip_tab (F1)", () => {
    expect(resolveCartaPorteIssueAction({})).toBe("open_trip_tab");
    expect(resolveCartaPorteIssueAction(undefined)).toBe("open_trip_tab");
  });

  it("respeta open_trip_tab, fix_stop_fiscal y null", () => {
    expect(
      resolveCartaPorteIssueAction({ action: "open_trip_tab" }),
    ).toBe("open_trip_tab");
    expect(
      resolveCartaPorteIssueAction({ action: "fix_stop_fiscal" }),
    ).toBe("fix_stop_fiscal");
    expect(resolveCartaPorteIssueAction({ action: null })).toBeNull();
  });
});
