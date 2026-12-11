import { describe, expect, it } from "vitest";
import {
  buildCartaPorteFixTripHref,
  resolveCartaPorteFixTripTab,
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
