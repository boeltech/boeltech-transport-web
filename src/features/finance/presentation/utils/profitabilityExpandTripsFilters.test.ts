import { describe, expect, it } from "vitest";
import { buildProfitabilityTripsFiltersForExpand } from "./profitabilityExpandTripsFilters";

describe("buildProfitabilityTripsFiltersForExpand", () => {
  it("applies the period and scope to the trips of an opened group", () => {
    expect(
      buildProfitabilityTripsFiltersForExpand("client", "client-1", {
        scope: "operational",
        from: "2025-10-01",
        to: "2026-09-30",
      }),
    ).toMatchObject({
      clientId: "client-1",
      scope: "operational",
      from: "2025-10-01",
      to: "2026-09-30",
      profitabilityStatus: undefined,
      limit: 100,
    });
  });

  it("only filters loss trips (worst first) when the loss card is active", () => {
    expect(
      buildProfitabilityTripsFiltersForExpand("vehicle", "veh-1", { lossOnly: true }),
    ).toMatchObject({
      vehicleId: "veh-1",
      profitabilityStatus: ["loss"],
      operationalProfitabilityStatus: undefined,
      sortBy: "grossMarginPct",
      sortOrder: "asc",
    });
  });

  it("sorts and filters by the operational margin with operational basis, keeping the old filter", () => {
    expect(
      buildProfitabilityTripsFiltersForExpand("vehicle", "veh-1", {
        lossOnly: true,
        operational: true,
      }),
    ).toMatchObject({
      profitabilityStatus: ["loss"],
      operationalProfitabilityStatus: ["loss"],
      sortBy: "operationalMarginPct",
      sortOrder: "asc",
    });
    expect(
      buildProfitabilityTripsFiltersForExpand("vehicle", "veh-1", { operational: true }),
    ).toMatchObject({
      profitabilityStatus: undefined,
      operationalProfitabilityStatus: undefined,
      sortBy: "operationalMarginPct",
      sortOrder: "desc",
    });
  });

  it("asks for the trips without client in «Sin cliente»", () => {
    const filters = buildProfitabilityTripsFiltersForExpand("client", "unassigned");
    expect(filters).toMatchObject({ clientUnassigned: true });
    expect(filters).not.toHaveProperty("clientId");
  });

  it("sends the exact route key along with origin and destination", () => {
    expect(
      buildProfitabilityTripsFiltersForExpand("route", "Monterrey -> Saltillo"),
    ).toMatchObject({
      routeKey: "Monterrey -> Saltillo",
      origin: "Monterrey",
      destination: "Saltillo",
    });
    expect(buildProfitabilityTripsFiltersForExpand("route", "sin-separador")).toBeNull();
  });
});
