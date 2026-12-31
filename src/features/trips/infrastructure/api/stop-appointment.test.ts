import { afterEach, describe, expect, it, vi } from "vitest";

import type { CreateStopInput } from "@features/trips/domain";
import { apiClient } from "@shared/api";
import { deepToSnake } from "@shared/api/utils/case-transformer";

import type { ApiStopResponse } from "./api-types";
import { mapApiStop } from "./mappers";
import { tripsApi } from "./tripsApi";

const api = (extra: Partial<ApiStopResponse>) =>
  ({
    id: "s1",
    stop_type: "destination",
    created_at: "2027-01-01T00:00:00.000Z",
    updated_at: "2027-01-01T00:00:00.000Z",
    ...extra,
  }) as unknown as ApiStopResponse;

describe("cita en la respuesta de la API", () => {
  it("sin las claves la cita queda ausente, no vacía", () => {
    const stop = mapApiStop(api({}));
    expect(stop).not.toHaveProperty("appointmentFrom");
    expect(stop).not.toHaveProperty("punctuality");
  });

  it("lee la cita y la puntualidad que decidió la API", () => {
    expect(
      mapApiStop(
        api({
          appointment_from: "2027-01-12T17:00:00.000Z",
          appointment_to: null,
          punctuality: {
            status: "late",
            late_minutes: 25,
            due_at: "2027-01-12T17:00:00.000Z",
          },
        }),
      ),
    ).toMatchObject({
      appointmentFrom: new Date("2027-01-12T17:00:00.000Z"),
      appointmentTo: null,
      punctuality: {
        status: "late",
        lateMinutes: 25,
        dueAt: new Date("2027-01-12T17:00:00.000Z"),
      },
    });
  });
});

describe("guardar la cita", () => {
  afterEach(() => vi.restoreAllMocks());

  it("al reemplazar la ruta viaja `source_stop_id`", async () => {
    const put = vi
      .spyOn(apiClient, "put")
      .mockResolvedValue({ data: { trip: {} } } as never);
    await tripsApi
      .replaceStops("t1", [{ sourceStopId: "s1" } as CreateStopInput])
      .catch(() => undefined);
    expect(deepToSnake(put.mock.calls[0]![1])).toEqual({
      stops: [{ source_stop_id: "s1" }],
    });
  });

  it("usa la ruta propia de la cita", async () => {
    const put = vi.spyOn(apiClient, "put").mockResolvedValue({} as never);
    const input = { appointmentFrom: null, appointmentTo: null, reason: "Motivo" };
    await tripsApi.setStopAppointment("t1", "s1", input);
    expect(put).toHaveBeenCalledWith("/trips/t1/stops/s1/appointment", input);
  });
});
