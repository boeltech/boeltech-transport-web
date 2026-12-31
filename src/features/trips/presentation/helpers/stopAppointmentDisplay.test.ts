import { describe, expect, it } from "vitest";

import {
  appointmentFromFormValues,
  formatAppointment,
  formatAppointmentHours,
  isAppointmentToInvalid,
  lostAppointmentLabel,
} from "./stopAppointmentDisplay";

/** Hora de México explícita: la prueba no depende de la zona del equipo. */
const mx = (local: string) => new Date(`${local}:00-06:00`);

describe("texto de la cita (hora de México)", () => {
  it.each([
    ["2027-01-12T11:00", "2027-01-12T12:00", "12 ene, 11:00 a 12:00"],
    ["2027-01-12T09:00", null, "12 ene, 09:00"],
    ["2027-01-12T22:00", "2027-01-13T02:00", "12 ene, 22:00 a 13 ene, 02:00"],
  ])("%s a %s", (from, to, expected) => {
    expect(formatAppointment({ from: mx(from), to: to ? mx(to) : null })).toBe(
      expected,
    );
  });

  it("solo horas el mismo día; con fecha si es otro", () => {
    const cita = { from: mx("2027-01-12T15:00"), to: mx("2027-01-12T16:00") };
    expect(formatAppointmentHours(cita, mx("2027-01-12T23:30"))).toBe(
      "15:00 a 16:00",
    );
    expect(formatAppointmentHours(cita, mx("2027-01-11T23:30"))).toBe(
      "12 ene, 15:00 a 16:00",
    );
  });

  it("dice qué cita se pierde", () => {
    expect(
      lostAppointmentLabel({
        stopName: "Almacén Sauce",
        appointment: {
          from: mx("2027-01-12T11:00"),
          to: mx("2027-01-12T12:00"),
        },
      }),
    ).toBe("Se perderá la cita de Almacén Sauce: 11:00 a 12:00.");
  });

  it("lee el formulario en hora de México y exige «A» posterior", () => {
    expect(
      appointmentFromFormValues({ appointmentFrom: "2027-01-12T11:00:00" })
        ?.from.toISOString(),
    ).toBe("2027-01-12T17:00:00.000Z");
    expect(appointmentFromFormValues({ appointmentTo: "2027-01-12T11:00:00" })).toBeNull();
    const from = "2027-01-12T11:00:00";
    expect(isAppointmentToInvalid({ appointmentFrom: from, appointmentTo: from })).toBe(true);
    expect(isAppointmentToInvalid({ appointmentFrom: from })).toBe(false);
  });
});
