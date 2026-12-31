import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiFleetVehiclePosition, ApiGeofence } from "./mappers";

const { client } = vi.hoisted(() => ({
  client: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: client,
}));

import { mapFleetVehiclePosition } from "./mappers";
import { monitoringApi } from "./monitoringApi";

const raw: ApiGeofence = {
  id: "g1",
  name: "Planta Sur",
  type: "client",
  latitude: 25.54,
  longitude: -100.95,
  radius_m: 200,
  version: 3,
  source_address: { id: "a1", label: "Planta Sur" },
  created_at: "2027-01-11T18:00:00Z",
  created_by_name: "Rosa Arce",
  updated_at: "2027-01-12T18:00:00Z",
  updated_by_name: null,
};
const payload = {
  name: "Planta Sur",
  type: "client",
  latitude: 25.54,
  longitude: -100.95,
  radiusM: 200,
  sourceAddressId: "a1",
} as const;
const body = {
  name: "Planta Sur",
  type: "client",
  latitude: 25.54,
  longitude: -100.95,
  radius_m: 200,
  source_address_id: "a1",
};

describe("geocercas en monitoringApi", () => {
  beforeEach(() => {
    client.get.mockReset();
    client.post.mockReset().mockResolvedValue({ data: raw });
    client.put.mockReset().mockResolvedValue({ data: raw });
    client.delete.mockReset().mockResolvedValue({ data: null });
  });

  it("lee la lista y omite un tipo que no conoce", async () => {
    client.get.mockResolvedValue({
      data: {
        geofences: [raw, { ...raw, id: "g2", type: "risk_zone" }],
        limit: 200,
      },
    });
    const { geofences, limit } = await monitoringApi.getGeofences();
    expect(client.get).toHaveBeenCalledWith("/monitoring/geofences");
    expect(limit).toBe(200);
    expect(geofences).toHaveLength(1);
    expect(geofences[0]).toMatchObject({
      radiusM: 200,
      version: 3,
      sourceAddress: { id: "a1", label: "Planta Sur" },
      createdByName: "Rosa Arce",
      updatedByName: null,
    });
  });

  it("crea, cambia con la versión que se abrió y elimina", async () => {
    await monitoringApi.createGeofence(payload);
    expect(client.post).toHaveBeenCalledWith("/monitoring/geofences", body);

    await monitoringApi.updateGeofence("g1", { ...payload, expectedVersion: 3 });
    expect(client.put).toHaveBeenCalledWith("/monitoring/geofences/g1", {
      ...body,
      expected_version: 3,
    });

    await monitoringApi.deleteGeofence("g1");
    expect(client.delete).toHaveBeenCalledWith("/monitoring/geofences/g1");
  });
});

describe("lugar de cada unidad en la flota", () => {
  const unit = { vehicle_id: "v1", status: "online" } as ApiFleetVehiclePosition;

  it("mapea place y conserva la diferencia entre ninguna y no se pudo leer", () => {
    const mapped = mapFleetVehiclePosition({
      ...unit,
      place: {
        geofence_id: "g1",
        name: "Planta Sur",
        type: "client",
        more_count: 1,
        basis: "current",
      },
      geofence_ids: [],
    });
    expect(mapped.place).toEqual({
      geofenceId: "g1",
      name: "Planta Sur",
      type: "client",
      moreCount: 1,
      basis: "current",
      since: null,
    });
    expect(mapped.geofenceIds).toEqual([]);
  });

  it("con la API anterior no hay lugar ni cifras", () => {
    expect(mapFleetVehiclePosition(unit)).toMatchObject({
      place: null,
      geofenceIds: null,
    });
  });
});
