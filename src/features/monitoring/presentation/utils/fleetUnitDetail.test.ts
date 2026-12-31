import { describe, expect, it } from "vitest";
import type { FleetVehiclePosition } from "../../domain";
import { buildFleetUnitDetail, cleanFleetAddress } from "./fleetUnitDetail";
import { buildFleetUnits } from "./fleetUnits";

const nowMs = new Date("2027-01-12T14:20:00-06:00").getTime();
const minutesAgo = (n: number) => new Date(nowMs - n * 60_000).toISOString();

function detail(
  overrides: Partial<FleetVehiclePosition> = {},
  trackingDown = false,
) {
  const [unit] = buildFleetUnits({
    positions: [
      {
        vehicleId: "A",
        vehicleEconomicNumber: "ECO-203",
        latitude: 25.54,
        longitude: -100.95,
        recordedAt: minutesAgo(1),
        status: "online",
        movementStatus: "moving",
        speedKmh: 78,
        courseDeg: 90,
        batteryPct: 87.4,
        odometerKm: 84512.4,
        address: "Carretera 57 km 62, Ramos Arizpe, Coahuila, México",
        unreadAlertCount: 0,
        ...overrides,
      } as FleetVehiclePosition,
    ],
    alerts: [],
    trackingDown,
    nowMs,
  });
  return buildFleetUnitDetail({ unit, trackingDown, nowMs });
}

const stale = { status: "stale", recordedAt: minutesAgo(42) } as const;
const offline = {
  status: "offline",
  recordedAt: new Date("2027-01-10T18:05:00-06:00").toISOString(),
  batteryPct: null,
  odometerKm: null,
  address: null,
} as const;

describe("hora y aviso por situación", () => {
  it("en movimiento: dato actual, sin aviso", () => {
    expect(detail()).toMatchObject({
      isOld: false,
      time: "Datos de las 14:19 · hace 1 min",
      warning: null,
      copiedMessage: "Coordenadas copiadas",
    });
  });

  it("detenida en línea: dice de cuándo es el reporte, sin tono de aviso", () => {
    expect(
      detail({ movementStatus: "stopped", recordedAt: minutesAgo(42) }),
    ).toMatchObject({
      isOld: false,
      time: "Último reporte: 13:38 · hace 42 min",
      warning: null,
      copiedMessage: "Coordenadas copiadas. Son de las 13:38, hace 42 min.",
    });
  });

  it("detenida: hasta 5 min el aviso de copiado no lleva hora", () => {
    const copied = (minutes: number) =>
      detail({ movementStatus: "stopped", recordedAt: minutesAgo(minutes) })
        .copiedMessage;
    expect(copied(5)).toBe("Coordenadas copiadas");
    expect(copied(6)).toContain("hace 6 min");
  });

  it("intermitente", () => {
    expect(detail(stale)).toMatchObject({
      isOld: true,
      time: "Última señal: 13:38 · hace 42 min",
      warning: "No son datos actuales.",
      readings: { battery: "87%", odometer: "84,512 km" },
      copiedMessage: "Coordenadas copiadas. Son de las 13:38, hace 42 min.",
    });
  });

  it("sin señal: con fecha, y batería y odómetro sin datos", () => {
    const result = detail(offline);
    expect(result.time).toMatch(/^Última señal: 10 ene.?, 18:05 · hace 44 h$/);
    expect(result.warning).toBe("No son datos actuales.");
    expect(result.readings).toBe("noSignal");
    expect(result.copiedMessage).toMatch(/Son del 10 ene.?, 18:05, hace 44 h\./);
  });

  it("rastreo caído: lo último recibido, incluso batería y odómetro", () => {
    expect(
      detail({ recordedAt: minutesAgo(16), unreadAlertCount: 3 }, true),
    ).toMatchObject({
      isOld: true,
      time: "Último dato: 14:04 · hace 16 min",
      warning: "El rastreo no responde.",
      alerts: null,
      readings: { battery: "87%", odometer: "84,512 km" },
    });
  });

  it("sin primera señal: sin ubicación ni hora inventada", () => {
    expect(
      detail({
        status: "offline",
        recordedAt: null,
        latitude: null,
        longitude: null,
      }),
    ).toMatchObject({
      isOld: false,
      time: "Esperando la primera señal",
      location: null,
    });
  });
});

describe("datos", () => {
  it("coordenadas con 5 decimales", () => {
    expect(detail().location?.coordinates).toBe("25.54000, -100.95000");
  });

  it("un dato vacío no es 0 y un 0 real sí se muestra", () => {
    expect(detail({ batteryPct: null, odometerKm: null }).readings).toEqual({
      battery: null,
      odometer: null,
    });
    expect(detail({ batteryPct: 0, odometerKm: 0 }).readings).toEqual({
      battery: "0%",
      odometer: "0 km",
    });
  });

  it("alertas solo desde 2", () => {
    expect(detail({ unreadAlertCount: 1 }).alerts).toBeNull();
    expect(detail({ unreadAlertCount: 2 }).alerts).toBe("2 alertas sin leer");
  });

  it.each([
    ["Ramos Arizpe, Coahuila, México", "Ramos Arizpe, Coahuila"],
    ["Azcapotzalco, Ciudad de México", "Azcapotzalco, Ciudad de México"],
    ["Tlalnepantla, Estado de México, México", "Tlalnepantla, Estado de México"],
    ["   ", null],
    [null, null],
  ])("dirección %s", (raw, expected) => {
    expect(cleanFleetAddress(raw)).toBe(expected);
  });
});
