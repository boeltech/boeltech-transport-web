import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { TripStop } from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";

import { trackingCopy } from "../../copy";
import { DeclareFalseTripSheet } from "./DeclareFalseTripSheet";
import { QuickCloseTripSheet } from "./QuickCloseTripSheet";
import { RegisterTripArrivalSheet } from "./RegisterTripArrivalSheet";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  toast: vi.fn(),
  options: {} as {
    onError?: (error: Error) => void;
    onSuccess?: (result: { warnings?: { code: string; message: string }[] }) => void;
  },
}));

vi.mock("@features/trips/application", () => ({
  useRegisterTrackingEvent: (options: typeof mocks.options) => {
    mocks.options = options;
    return { mutate: mocks.mutate, isPending: false };
  },
}));
vi.mock("@features/vehicles/application", () => ({
  useVehicle: () => ({ data: undefined, isLoading: false }),
}));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast: mocks.toast }) }));

const stops = [
  {
    id: "origin",
    stopType: ["origin"],
    actualArrival: new Date("2026-12-28T20:10:00-06:00"),
    actualDeparture: null,
  },
] as unknown as TripStop[];
const base = {
  tripId: "trip-1",
  tripCode: "V-1",
  tripStartMileage: 100,
  open: true,
  onOpenChange: vi.fn(),
};

const SHEETS: [string, ReactElement, string, string][] = [
  [
    "viaje en falso",
    <DeclareFalseTripSheet {...base} stops={stops} />,
    "false-trip-occurred-at",
    trackingCopy.action.declareFalseTrip,
  ],
  [
    "cierre rápido",
    <QuickCloseTripSheet {...base} stops={stops} />,
    "quick-close-occurred-at",
    trackingCopy.action.quickClose,
  ],
  [
    "llegada al destino",
    <RegisterTripArrivalSheet {...base} orderedStops={stops} />,
    "trip-arrival-occurred-at",
    trackingCopy.action.close,
  ],
];

describe.each(SHEETS)("hora del cierre · %s", (name, sheet, fieldId, submit) => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T20:30:00-06:00"));
    render(<MemoryRouter>{sheet}</MemoryRouter>);
    fireEvent.change(screen.getByLabelText(trackingCopy.label.endMileage), {
      target: { value: "150" },
    });
    const cause = screen.queryByLabelText(trackingCopy.sheet.declareFalseTripCauseLabel);
    if (cause) fireEvent.change(cause, { target: { value: "El cliente canceló en sitio" } });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const confirm = (time?: string) => {
    if (time) {
      fireEvent.change(document.getElementById(`${fieldId}-time`)!, {
        target: { value: time },
      });
    }
    fireEvent.click(screen.getByRole("button", { name: submit }));
  };
  const fieldError = () => document.getElementById(`${fieldId}-error`);

  it("acepta la hora actual y la tolerancia", () => {
    confirm();
    confirm("20:40");
    expect(mocks.mutate).toHaveBeenCalledTimes(2);
  });

  it("rechaza futura y anterior a la última llegada, en el campo", () => {
    confirm("21:01");
    expect(fieldError()).toHaveTextContent(trackingCopy.validation.closureInFuture);
    confirm("20:09");
    expect(fieldError()).toHaveTextContent(
      name === "viaje en falso"
        ? /anterior a lo último registrado en una parada/
        : /al menos un minuto después de la llegada al origen/,
    );
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("el rechazo de la API sale en el campo, sin aviso aparte", () => {
    act(() =>
      mocks.options.onError?.(
        new ApiError("Hora anterior al despacho.", 400, "CLOSE_TIME_BEFORE_FLOOR"),
      ),
    );
    expect(fieldError()).toHaveTextContent("Hora anterior al despacho.");
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

describe("salida y cierre en el mismo minuto (QT-1)", () => {
  const departed = {
    ...base,
    actualDeparture: new Date("2026-12-28T20:30:05-06:00"),
  };
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T20:30:40-06:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [
      "cierre rápido",
      <QuickCloseTripSheet {...departed} stops={stops} />,
      "quick-close-occurred-at",
      trackingCopy.action.quickClose,
    ],
    [
      "llegada al destino",
      <RegisterTripArrivalSheet {...departed} orderedStops={stops} />,
      "trip-arrival-occurred-at",
      trackingCopy.action.close,
    ],
  ])("%s: propone el minuto siguiente y rechaza el mismo", (_name, sheet, id, submit) => {
    render(<MemoryRouter>{sheet}</MemoryRouter>);
    fireEvent.change(screen.getByLabelText(trackingCopy.label.endMileage), {
      target: { value: "150" },
    });
    const time = document.getElementById(`${id}-time`)!;
    expect(time).toHaveValue("20:31");
    fireEvent.click(screen.getByRole("button", { name: submit }));
    expect(mocks.mutate).toHaveBeenCalledTimes(1);

    fireEvent.change(time, { target: { value: "20:30" } });
    fireEvent.click(screen.getByRole("button", { name: submit }));
    expect(document.getElementById(`${id}-error`)).toHaveTextContent(
      /al menos un minuto después de la salida real/,
    );
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });
});

describe("cierre del Conductor", () => {
  it.each([
    [true, 1],
    [false, 2],
  ])("atención fiscal (conductor: %s)", (isDriverPortal, toasts) => {
    vi.clearAllMocks();
    render(<QuickCloseTripSheet {...base} isDriverPortal={isDriverPortal} />);
    act(() =>
      mocks.options.onSuccess?.({
        warnings: [{ code: "FISCAL_ATTENTION_PENDING", message: "Atención fiscal" }],
      }),
    );
    expect(mocks.toast).toHaveBeenCalledTimes(toasts);
  });
});
