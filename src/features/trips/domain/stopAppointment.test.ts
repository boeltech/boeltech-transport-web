import { describe, expect, it } from "vitest";

import {
  getStopAppointment,
  isStopOrderAgainstAppointments,
  readLostAppointments,
  stopsReportAppointments,
} from "./stopAppointment";

const at = (clock: string) => new Date(`2027-01-12T${clock}:00-06:00`);
const cita = (from: string, to?: string) => ({
  from: at(from),
  to: to ? at(to) : null,
});

describe("cita de la parada", () => {
  it("sin «De» no hay cita", () => {
    expect(getStopAppointment({ appointmentFrom: null })).toBeNull();
    expect(getStopAppointment({})).toBeNull();
    expect(getStopAppointment({ appointmentFrom: at("11:00") })).toEqual(
      cita("11:00"),
    );
  });

  it("distingue «sin cita» de «no la recibo»", () => {
    expect(stopsReportAppointments([{ appointmentFrom: null }])).toBe(true);
    expect(stopsReportAppointments([{}])).toBe(false);
  });

  it.each([
    ["en orden", [cita("09:00", "10:00"), cita("11:00")], false],
    ["ventanas que se cruzan", [cita("09:00", "12:00"), cita("10:00", "11:00")], false],
    ["la segunda vence antes", [cita("11:00"), null, cita("09:00", "10:00")], true],
    ["una sola cita", [null, cita("09:00"), null], false],
  ])("orden contra citas: %s", (_, appointments, expected) => {
    expect(isStopOrderAgainstAppointments(appointments)).toBe(expected);
  });

  it("lee las citas que se perderían solo del código que las nombra", () => {
    const details = {
      lost_appointments: [
        {
          stop_name: "Almacén Sauce",
          appointment_from: at("11:00").toISOString(),
          appointment_to: null,
        },
      ],
    };
    expect(
      readLostAppointments({ code: "TRIP_APPOINTMENTS_WOULD_BE_LOST", details }),
    ).toEqual([{ stopName: "Almacén Sauce", appointment: cita("11:00") }]);
    expect(readLostAppointments({ code: "OTRO", details })).toEqual([]);
  });
});
