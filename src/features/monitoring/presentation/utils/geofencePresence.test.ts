import { describe, expect, it } from "vitest";
import type { FleetVehiclePosition } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { countGeofencePresence } from "./geofencePresence";

const position = (overrides: Partial<FleetVehiclePosition>) =>
  ({
    latitude: 19.5,
    longitude: -99.18,
    recordedAt: "2027-01-12T20:16:00Z",
    status: "online",
    movementStatus: "stopped",
    geofenceIds: ["g"],
    ...overrides,
  }) as FleetVehiclePosition;

describe("countGeofencePresence", () => {
  it("separa las detenidas, las que están dentro y las que perdieron la señal", () => {
    expect(
      countGeofencePresence(
        [
          position({}),
          position({}),
          position({ movementStatus: "moving" }),
          position({ status: "stale", recordedAt: "2027-01-12T17:20:00Z" }),
          position({ status: "offline", recordedAt: "2027-01-10T17:20:00Z" }),
          position({ geofenceIds: [] }),
        ],
        "g",
      ),
    ).toEqual({
      inside: 3,
      stopped: 2,
      lastKnown: 2,
      lastKnownAt: "2027-01-12T17:20:00Z",
    });
  });

  it("sin lectura de geocercas no da cifras; una unidad que nunca reportó no cuenta", () => {
    expect(
      countGeofencePresence([position({}), position({ geofenceIds: null })], "g"),
    ).toBeNull();
    expect(
      countGeofencePresence(
        [position({}), position({ geofenceIds: null, recordedAt: null })],
        "g",
      ),
    ).toMatchObject({ stopped: 1 });
  });
});

describe("renglón de última posición", () => {
  const { lastKnown } = monitoringCopy.geofences.detail;
  it.each([
    [1, true, "1 más tiene aquí su última posición conocida, de hace 3 h. No sabemos si sigue."],
    [3, true, "3 más tienen aquí su última posición conocida. No sabemos si siguen."],
    [1, false, "1 unidad tiene aquí su última posición conocida, de hace 3 h. No sabemos si sigue."],
    [3, false, "3 unidades tienen aquí su última posición conocida. No sabemos si siguen."],
  ])("%i, extra %s", (n, isExtra, text) => {
    expect(lastKnown(n, "hace 3 h", isExtra)).toBe(text);
  });
});
