import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();

vi.mock("@shared/api", () => ({
  apiClient: { get: (...args: unknown[]) => get(...args) },
}));

import { financeApi } from "./financeApi";

function requestedParams(): URLSearchParams {
  const [url] = get.mock.calls[0] as [string];
  return new URLSearchParams(url.split("?")[1]);
}

describe("financeApi profitability params", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockResolvedValue({ data: [] });
  });

  it("sends the new filters together with the ones a previous API understands", async () => {
    await financeApi.getProfitabilityTrips({
      routeKey: "León -> Celaya",
      origin: "León",
      destination: "Celaya",
      profitabilityStatus: ["loss"],
      operationalProfitabilityStatus: ["loss"],
      sortBy: "operationalMarginPct",
    });
    const params = requestedParams();
    expect(params.get("route_key")).toBe("León -> Celaya");
    expect(params.get("origin")).toBe("León");
    expect(params.get("destination")).toBe("Celaya");
    expect(params.get("profitability_status")).toBe("loss");
    expect(params.get("operational_profitability_status")).toBe("loss");
    expect(params.get("sort_by")).toBe("operational_margin_pct");
    expect(params.has("client_unassigned")).toBe(false);
  });

  it("sends client_unassigned without client_id", async () => {
    await financeApi.getProfitabilityTrips({ clientUnassigned: true });
    const params = requestedParams();
    expect(params.get("client_unassigned")).toBe("true");
    expect(params.has("client_id")).toBe(false);
  });

  it("filters the grouping by unit only when asked", async () => {
    await financeApi.getProfitabilityAggregate({ dimension: "vehicle", vehicleId: "v1" });
    expect(requestedParams().get("vehicle_id")).toBe("v1");
    get.mockClear();
    await financeApi.getProfitabilityAggregate({ dimension: "vehicle" });
    expect(requestedParams().has("vehicle_id")).toBe(false);
  });

  it("omits sort_by when grouping and returns the basis", async () => {
    get.mockResolvedValue({ data: [], meta: { margin_basis: "operational" } });
    await expect(
      financeApi.getProfitabilityAggregate({ dimension: "client", sortOrder: "desc" }),
    ).resolves.toEqual({ items: [], marginBasis: "operational" });
    expect(requestedParams().has("sort_by")).toBe(false);
  });
});
