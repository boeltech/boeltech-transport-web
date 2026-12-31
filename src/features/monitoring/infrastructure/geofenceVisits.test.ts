import { beforeEach, describe, expect, it, vi } from "vitest";

const { client } = vi.hoisted(() => ({ client: { get: vi.fn() } }));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: client,
}));

import {
  PLACES,
  unitId,
  VISIT_FILTERS,
  VISIT_ROWS,
  visitsEnvelope,
} from "./geofenceVisits.fixture";
import { mapFleetVehiclePosition, type ApiFleetVehiclePosition } from "./mappers";
import { monitoringApi } from "./monitoringApi";

describe("entradas y salidas en monitoringApi", () => {
  beforeEach(() => client.get.mockReset());

  it("manda los filtros del contrato y lee la respuesta", async () => {
    client.get.mockResolvedValue(
      visitsEnvelope(VISIT_ROWS, {
        tracking: { available: false, data_until: "2027-01-12T20:15:00.000Z" },
      }),
    );
    const list = await monitoringApi.getGeofenceVisits({
      vehicleId: unitId("V-15"),
      geofenceId: PLACES.vallarin.geofence_id,
      type: "client",
      from: "2027-01-06",
      to: "2027-01-12",
      page: 2,
      pageSize: 50,
    });

    expect(client.get).toHaveBeenCalledWith("/monitoring/geofences/visits", {
      params: {
        vehicle_id: unitId("V-15"),
        geofence_id: PLACES.vallarin.geofence_id,
        type: "client",
        from: "2027-01-06",
        to: "2027-01-12",
        page: 2,
        page_size: 50,
      },
    });
    expect(list.items).toHaveLength(13);
    expect(list.items[0]).toEqual({
      id: "1",
      vehicle: { id: unitId("V-15"), economicNumber: "V-15" },
      place: {
        geofenceId: PLACES.vallarin.geofence_id,
        name: "CEDIS Vallarín",
        type: "client",
        deleted: false,
      },
      status: "inside",
      entry: {
        at: "2027-01-12T17:30:00.000Z",
        approximate: true,
        notBefore: "2027-01-12T17:05:00.000Z",
      },
      exit: null,
      lastInsideAt: "2027-01-12T20:15:00.000Z",
      closedAt: null,
      closeReason: null,
      durationMin: 165,
      durationApproximate: true,
      hasGap: false,
      isCorrected: false,
    });
    expect(list.pagination).toEqual({
      page: 1,
      pageSize: 50,
      total: 13,
      totalPages: 1,
    });
    expect(list.tracking).toEqual({
      available: false,
      dataUntil: "2027-01-12T20:15:00.000Z",
    });
    expect(list.emptyReason).toBeNull();
    expect(list.recordingEnabled).toBe(true);
  });

  it.each([
    [false, false],
    [undefined, true],
  ])("`recording_enabled` %s se lee como %s", async (sent, read) => {
    client.get.mockResolvedValue(
      visitsEnvelope(VISIT_ROWS, { recording_enabled: sent }),
    );
    const list = await monitoringApi.getGeofenceVisits({
      from: "2027-01-06",
      to: "2027-01-12",
    });
    expect(list.recordingEnabled).toBe(read);
  });

  it("lee las opciones de los filtros, también las eliminadas", async () => {
    client.get.mockResolvedValue({ data: VISIT_FILTERS });
    const options = await monitoringApi.getGeofenceVisitFilters();

    expect(client.get).toHaveBeenCalledWith(
      "/monitoring/geofences/visits/filters",
    );
    expect(options.vehicles).toContainEqual({
      id: unitId("V-14"),
      economicNumber: "V-14",
    });
    expect(options.places).toContainEqual({
      geofenceId: PLACES.olmo.geofence_id,
      name: "Pensión Olmo",
      type: "yard",
      deleted: true,
    });
  });

  it("lee `place.since`; ausente o nulo no se inventa", () => {
    const place = {
      geofence_id: "g1",
      name: "Planta Sur",
      type: "client",
      more_count: 0,
      basis: "current" as const,
    };
    const since = { at: "2027-01-12T16:05:00.000Z", approximate: false };
    const map = (value: object) =>
      mapFleetVehiclePosition({ place: value } as ApiFleetVehiclePosition).place
        ?.since;

    expect(map({ ...place, since })).toEqual(since);
    expect(map({ ...place, since: null })).toBeNull();
    expect(map(place)).toBeNull();
  });
});
