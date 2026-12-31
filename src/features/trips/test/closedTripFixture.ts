/** Viaje inventado, cerrado a las 18:30; la hora del viaje es la del cierre. */
import { TripStatus, type Trip } from "../domain";
import { mapApiStop } from "../infrastructure/api/mappers";
import type {
  ApiStopTime,
  ApiStopTimes,
} from "../infrastructure/api/stop-times-mappers";
import {
  apiStops,
  EMPTY_TIME,
  inRouteTimes,
  mx,
  registeredTime,
} from "./stopTimesFixture";

export const atClose = (source: ApiStopTime["source"]): ApiStopTime => ({
  ...EMPTY_TIME,
  at: mx("18:30"),
  source,
});

export function closedTripFields(
  arrival: ApiStopTime,
  departure: ApiStopTime = registeredTime("07:30", "Tomás Vega"),
  between: Partial<ReturnType<typeof inRouteTimes>> = {},
): Partial<Trip> {
  const times = { ...inRouteTimes(), ...between };
  return {
    status: TripStatus.COMPLETED,
    scheduledDeparture: new Date(mx("07:00")),
    scheduledArrival: new Date(mx("15:20")),
    actualDeparture: new Date(mx("07:10")),
    actualArrival: new Date(mx("18:30")),
    stops: apiStops(
      {
        ...times,
        origin: { ...times.origin, departure },
        destination: { arrival, departure: EMPTY_TIME },
      },
      "completed",
    ).map(mapApiStop),
  };
}

/** Con el interruptor apagado la API manda el origen, pero no aparta horas por revisar. */
export function switchOffClosedFields(): Partial<Trip> {
  const registered = (clock: string): ApiStopTime =>
    registeredTime(clock, "Darío Montes", { correction: null });
  const stop = (arrival: string, departure: string): ApiStopTimes => ({
    arrival: registered(arrival),
    departure: registered(departure),
  });
  return closedTripFields(atClose("trip_close"), registered("07:30"), {
    second: stop("09:25", "10:30"),
    third: stop("10:15", "10:20"),
  });
}
