import { describe, expect, it } from "vitest";
import type { FleetVehiclePosition, GpsAlert } from "../../domain";
import {
  buildFleetUnits,
  countFleetSignals,
  filterFleetUnits,
  fleetMarkerLabel,
  groupFleetUnits,
  searchFleetUnits,
} from "./fleetUnits";

const now = new Date("2027-01-12T14:20:00-06:00");
const nowMs = now.getTime();
const minutesAgo = (n: number) => new Date(nowMs - n * 60_000).toISOString();

function position(
  name: string,
  overrides: Partial<FleetVehiclePosition> = {},
): FleetVehiclePosition {
  return {
    vehicleId: name,
    vehicleEconomicNumber: name,
    vehiclePlate: `EJ-${name}`,
    vehicleBrand: "Kenworth",
    vehicleModel: "T680",
    imei: "000000000000000",
    latitude: 19.5,
    longitude: -99.1,
    altitudeM: null,
    speedKmh: 78,
    courseDeg: 90,
    recordedAt: minutesAgo(2),
    source: "traccar",
    stale: false,
    status: "online",
    movementStatus: "moving",
    satellites: null,
    batteryPct: null,
    phone: null,
    odometerKm: null,
    address: null,
    addressStatus: "skipped",
    unreadAlertCount: 0,
    ...overrides,
  };
}

function alert(vehicleId: string, overrides: Partial<GpsAlert> = {}): GpsAlert {
  return {
    id: `${vehicleId}-alert`,
    alertType: "long_stop",
    vehicleId,
    vehicleEconomicNumber: vehicleId,
    vehiclePlate: "",
    title: "",
    description: "",
    occurredAt: minutesAgo(52),
    latitude: null,
    longitude: null,
    address: null,
    addressStatus: "skipped",
    readAt: null,
    payload: {},
    episodeStatus: "open",
    ...overrides,
  };
}

const stale = { status: "stale", stale: true, recordedAt: minutesAgo(42) } as const;
const offline = {
  status: "offline",
  stale: true,
  recordedAt: new Date("2027-01-10T18:05:00-06:00").toISOString(),
} as const;
const waiting = {
  status: "offline",
  recordedAt: null,
  latitude: null,
  longitude: null,
  movementStatus: null,
} as const;

function build(
  positions: FleetVehiclePosition[],
  alerts: GpsAlert[] = [],
  trackingDown = false,
) {
  return buildFleetUnits({ positions, alerts, trackingDown, nowMs });
}

describe("orden y grupos", () => {
  const units = build([
    position("ECO-218", offline),
    position("ECO-20"),
    position("ECO-207", stale),
    position("ECO-9"),
    position("ECO-203", { unreadAlertCount: 1 }),
    position("ECO-300", waiting),
  ]);
  const names = (list: typeof units) => list.map((u) => u.name);

  it("alertas sin leer e intermitentes primero; cada grupo por número", () => {
    const groups = groupFleetUnits(units);
    expect(names(groups.attention)).toEqual(["ECO-203", "ECO-207"]);
    expect(names(groups.rest)).toEqual(["ECO-9", "ECO-20", "ECO-218"]);
    expect(names(groups.waiting)).toEqual(["ECO-300"]);
  });

  it("no cuenta la que espera su primera señal como sin señal", () => {
    expect(countFleetSignals(units)).toEqual({
      online: 3,
      stale: 1,
      offline: 1,
      waiting: 1,
    });
    expect(names(filterFleetUnits(units, "offline"))).toEqual(["ECO-218"]);
    expect(units.find((u) => u.name === "ECO-300")?.hasLocation).toBe(false);
  });

  it("busca por número o placa", () => {
    expect(names(searchFleetUnits(units, " eco-20 "))).toEqual([
      "ECO-20",
      "ECO-203",
      "ECO-207",
    ]);
    expect(names(searchFleetUnits(units, "ej-eco-9"))).toEqual(["ECO-9"]);
  });
});

describe("motivo de atención", () => {
  const detail = (
    overrides: Partial<FleetVehiclePosition>,
    alerts: GpsAlert[],
  ) =>
    build([position("A", { unreadAlertCount: 1, ...overrides })], alerts)[0]
      .detail;

  it("episodio abierto: tipo y cifra", () => {
    expect(detail({}, [alert("A")])).toBe("Parada prolongada · 50 min");
    expect(
      detail({}, [
        alert("A", { alertType: "overspeed", payload: { speed_kmh: 96.4 } }),
      ]),
    ).toBe("Exceso de velocidad · máx. 96 km/h");
  });

  it.each(["closed", null, undefined] as const)(
    "episodio %s: solo el tipo",
    (episodeStatus) => {
      expect(detail({}, [alert("A", { episodeStatus })])).toBe(
        "Parada prolongada",
      );
    },
  );

  it("la parada se mide hasta el último reporte, no hasta ahora", () => {
    const stopped = { movementStatus: "stopped" } as const;
    const longStop = alert("A", { occurredAt: minutesAgo(180) });
    expect(
      detail({ ...stopped, recordedAt: minutesAgo(120) }, [longStop]),
    ).toBe("Parada prolongada · 1 h");
    expect(
      detail({ ...stopped, recordedAt: minutesAgo(180) }, [longStop]),
    ).toBe("Parada prolongada");
  });

  it("sin señal no afirma cuánto lleva detenida", () => {
    expect(detail(offline, [alert("A")])).toBe("Parada prolongada");
  });

  it("toma la alerta más reciente de la unidad", () => {
    expect(
      detail({}, [
        alert("A"),
        alert("A", { alertType: "low_battery", occurredAt: minutesAgo(1) }),
        alert("B", { alertType: "signal_lost", occurredAt: minutesAgo(0) }),
      ]),
    ).toBe("Batería baja");
  });

  it("sin el tipo a la mano, dice cuántas hay", () => {
    expect(detail({}, [])).toBe("1 alerta sin leer");
    expect(detail({ unreadAlertCount: 3 }, [])).toBe("3 alertas sin leer");
  });

  it("la señal intermitente gana sobre la alerta", () => {
    expect(detail(stale, [alert("A")])).toBe(
      "Señal intermitente · última 13:38",
    );
  });

  it("si la última señal es de ayer, lleva la fecha", () => {
    const recordedAt = new Date("2027-01-11T18:05:00-06:00").toISOString();
    expect(detail({ ...stale, recordedAt }, [])).toMatch(/última 11 ene.?, 18:05/);
  });
});

describe("dato viejo", () => {
  it("solo la unidad en movimiento y en línea muestra velocidad y rumbo", () => {
    const [unit] = build([position("A")]);
    expect(unit.detail).toBe("En movimiento · 78 km/h");
    expect(unit.courseDeg).toBe(90);
    expect(fleetMarkerLabel(unit)).toBe("A, En movimiento, 78 km/h, hace 2 min");
  });

  it("detenida en línea: dice la hora de su último reporte, con fecha si no es de hoy", () => {
    const detailOf = (recordedAt: string) =>
      build([position("A", { movementStatus: "stopped", recordedAt })])[0]
        .detail;
    expect(detailOf(minutesAgo(42))).toBe("Detenida · último reporte 13:38");
    expect(detailOf(new Date("2027-01-11T23:50:00-06:00").toISOString())).toMatch(
      /^Detenida · último reporte 11 ene.?, 23:50$/,
    );
  });

  it.each([
    ["intermitente", stale, false],
    ["sin señal", offline, false],
    ["rastreo caído", {}, true],
  ] as const)("%s: sin velocidad ni rumbo", (_name, overrides, trackingDown) => {
    const [unit] = build(
      [position("A", { ...overrides, unreadAlertCount: 1 })],
      [],
      trackingDown,
    );
    expect(unit.courseDeg).toBeNull();
    expect(`${unit.detail} ${fleetMarkerLabel(unit)}`).not.toContain("km/h");
  });

  it("rastreo caído: todas como última posición, sin grupo de atención", () => {
    const units = build(
      [position("A", { unreadAlertCount: 2 }), position("B", stale)],
      [alert("A")],
      true,
    );
    expect(units.map((u) => u.signal)).toEqual(["offline", "offline"]);
    expect(units[0].detail).toBe("Última posición · 14:18");
    expect(groupFleetUnits(units).attention).toEqual([]);
  });
});
