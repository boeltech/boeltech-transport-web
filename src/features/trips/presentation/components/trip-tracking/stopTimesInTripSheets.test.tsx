/**
 * Horas por revisar y rechazos de hora en las hojas de registrar, cerrar y
 * declarar viaje en falso. API simulada con la forma del contrato.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mapApiStop } from "@features/trips/infrastructure/api/mappers";
import {
  apiEvent,
  apiStops,
  apiTimeline,
  EMPTY_TIME,
  inRouteTimes,
  mx,
  pendingReport,
  STOP_IDS,
  TRIP_ID,
} from "@features/trips/test/stopTimesFixture";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { renderWithProviders } from "@/test/renderWithProviders";
import { mockToast } from "@/test/mocks/toast";

import { trackingCopy } from "../../copy";
import { DeclareFalseTripSheet } from "./DeclareFalseTripSheet";
import { DepartOriginSheet } from "./DepartOriginSheet";
import { QuickCloseTripSheet } from "./QuickCloseTripSheet";
import { RegisterStopTrackingEventSheet } from "./RegisterStopTrackingEventSheet";
import { RegisterTripArrivalSheet } from "./RegisterTripArrivalSheet";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock("@shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/api")>();
  return { ...actual, apiClient: { ...actual.apiClient, ...api } };
});
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));
vi.mock("@features/vehicles/application", () => ({
  useVehicle: () => ({ data: undefined, isLoading: false }),
}));

const clean = () => {
  const times = inRouteTimes();
  return apiStops({
    ...times,
    third: { arrival: EMPTY_TIME, departure: EMPTY_TIME },
  }).map(mapApiStop);
};
const pending = () => apiStops(inRouteTimes()).map(mapApiStop);
const withoutTimes = () =>
  clean().map((stop) => ({ ...stop, times: undefined }));

const REJECTED =
  "La llegada no puede ser anterior a la salida de Bodega Lindero (10:30).";
const CORRECT_DEPARTURE = "Corregir hora de salida de Bodega Lindero";
const conflictDetails = {
  conflict: {
    reason: "before_previous",
    stop_id: STOP_IDS.second,
    stop_name: "Bodega Lindero",
    kind: "departure",
    at: mx("10:30"),
  },
};

function renderArrival(stops = clean()) {
  return renderWithProviders(
    <RegisterStopTrackingEventSheet
      tripId={TRIP_ID}
      mode="arrival"
      stop={stops[2]!}
      displayOrder={3}
      orderedStops={stops}
      open
      onOpenChange={vi.fn()}
    />,
  );
}
const hourField = () =>
  document.querySelector<HTMLInputElement>('input[type="time"]')!;
const confirm = () => screen.getByRole("button", { name: trackingCopy.action.confirmArrival });

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: apiTimeline() });
});

describe("registrar una llegada", () => {
  it("rechazada: mensaje en el campo, conserva la hora y corrige la otra", async () => {
    const user = userEvent.setup();
    renderArrival();
    fireEvent.change(hourField(), { target: { value: "10:15" } });
    api.post.mockRejectedValueOnce(
      new ApiError(REJECTED, 400, "TRIP_TIME_BEFORE_PREVIOUS", conflictDetails),
    );
    await user.click(confirm());
    expect(await screen.findByText(REJECTED)).toBeInTheDocument();
    expect(hourField()).toHaveValue("10:15");
    expect(mockToast.toast).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: CORRECT_DEPARTURE }));
    const sheet = within(screen.getAllByRole("dialog").at(-1)!);
    fireEvent.change(sheet.getByLabelText("Hora", { selector: "input" }), {
      target: { value: "09:50" },
    });
    await user.type(sheet.getByLabelText("Motivo"), "Se capturó tarde");
    api.post.mockResolvedValueOnce({ message: "Hora corregida", data: {} });
    await user.click(
      sheet.getByRole("button", { name: "Guardar corrección" }),
    );
    await waitFor(() => expect(screen.queryByText(REJECTED)).toBeNull());
    expect(api.post).toHaveBeenLastCalledWith(
      `/trips/${TRIP_ID}/stops/${STOP_IDS.second}/time-corrections`,
      expect.objectContaining({ corrected_at: mx("09:50") }),
    );
    expect(hourField()).toHaveValue("10:15");
  }, 20_000);

  it("sin permiso para corregir la otra hora, solo el mensaje", async () => {
    const user = userEvent.setup();
    const times = inRouteTimes();
    times.second.departure.correction = null;
    times.third.arrival = EMPTY_TIME;
    const stops = apiStops(times).map(mapApiStop);
    renderArrival(stops);
    api.post.mockRejectedValueOnce(
      new ApiError(REJECTED, 400, "TRIP_TIME_BEFORE_PREVIOUS", conflictDetails),
    );
    await user.click(confirm());
    expect(await screen.findByText(REJECTED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: CORRECT_DEPARTURE })).toBeNull();
  });

  it("ya registrada: en el campo con times; sin times, como hoy", async () => {
    const user = userEvent.setup();
    const message = "Ya hay una llegada el 11 ene a las 23:30, registrada por Irene Salas.";
    api.post.mockRejectedValue(
      new ApiError(message, 409, "STOP_ALREADY_ARRIVED", {
        conflict: {
          reason: null,
          stop_id: STOP_IDS.third,
          stop_name: "Almacén Sauce",
          kind: "arrival",
          at: mx("23:30", "2027-01-11"),
        },
      }),
    );
    const { unmount } = renderArrival();
    await user.click(confirm());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mockToast.toast).not.toHaveBeenCalled();
    unmount();

    renderArrival(withoutTimes());
    await user.click(confirm());
    await waitFor(() =>
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: "error" }),
      ),
    );
    api.post.mockReset();
  });

  it("guardada con aviso: muestra el mensaje de la API", async () => {
    const user = userEvent.setup();
    renderArrival();
    const message = "Es anterior a las cargas (07:10).";
    api.post.mockResolvedValueOnce({
      data: apiEvent({ stop_id: STOP_IDS.third }),
      warnings: [{ code: "TIME_BEFORE_CARGO", message }],
    });
    await user.click(confirm());
    await waitFor(() =>
      expect(mockToast.toast).toHaveBeenCalledWith({
        title: message,
        variant: "warning",
      }),
    );
  });

  it("si queda por revisar, no dice que se registró", async () => {
    const user = userEvent.setup();
    renderArrival();
    api.post.mockResolvedValueOnce({
      data: apiEvent({
        stop_id: STOP_IDS.third,
        occurred_at: mx("10:15"),
        review: { status: "pending" },
      }),
    });
    await user.click(confirm());
    await waitFor(() =>
      expect(mockToast.toast).toHaveBeenCalledWith({
        title: "Llegada por revisar: 10:15.",
        variant: "info",
      }),
    );
    expect(mockToast.toast).toHaveBeenCalledTimes(1);
  });
});

it("la salida del origen muestra el rechazo en su campo", async () => {
  const user = userEvent.setup();
  const stops = clean();
  const message = "La hora no puede ser futura. Escribe la hora en que ocurrió.";
  renderWithProviders(
    <DepartOriginSheet
      tripId={TRIP_ID}
      originStop={stops[0]!}
      orderedStops={stops}
      open
      onOpenChange={vi.fn()}
    />,
  );
  api.post.mockRejectedValueOnce(
    new ApiError(message, 400, "TRIP_TIME_IN_FUTURE", {
      conflict: { reason: "future" },
    }),
  );
  await user.click(screen.getByRole("button", { name: trackingCopy.action.departOrigin }));
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(mockToast.toast).not.toHaveBeenCalled();
});

describe("cerrar con horas por revisar", () => {
  const NOTICE =
    "Queda 1 hora por revisar. Después del cierre no podrás corregirla.";
  const arrival = (stops: ReturnType<typeof pending>) => (
    <RegisterTripArrivalSheet
      tripId={TRIP_ID}
      tripCode="TRP-270112-0001"
      orderedStops={stops}
      destinationStop={stops[3]!}
      open
      onOpenChange={vi.fn()}
    />
  );
  const quickClose = (stops: ReturnType<typeof pending>) => (
    <QuickCloseTripSheet
      tripId={TRIP_ID}
      tripCode="TRP-270112-0001"
      stops={stops}
      open
      onOpenChange={vi.fn()}
    />
  );

  it.each([
    ["llegada al destino", arrival],
    ["cierre rápido", quickClose],
  ])("%s: avisa cuántas quedan", (_name, build) => {
    const { unmount } = renderWithProviders(build(pending()));
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    unmount();
    renderWithProviders(build(clean()));
    expect(screen.queryByText(/por revisar/)).toBeNull();
  });
});

describe("viaje en falso", () => {
  const renderSheet = (stops: ReturnType<typeof pending>) =>
    renderWithProviders(
      <DeclareFalseTripSheet
        tripId={TRIP_ID}
        tripCode="TRP-270112-0001"
        stops={stops}
        open
        onOpenChange={vi.fn()}
      />,
    );
  const declare = () =>
    screen.getAllByRole("button", { name: /viaje en falso/i }).at(-1)!;

  it("con una llegada por revisar lleva a resolverla antes de declarar", async () => {
    const user = userEvent.setup();
    renderSheet(pending());
    expect(declare()).toBeDisabled();
    await user.click(
      screen.getByRole("button", {
        name: "Revisar hora de llegada a Almacén Sauce",
      }),
    );
    expect(
      within(screen.getAllByRole("dialog").at(-1)!).getByText(
        "Almacén Sauce · parada 3 de 4",
      ),
    ).toBeInTheDocument();
  });

  it("quien no resuelve ve el aviso sin enlace; sin pendientes, se declara", () => {
    const stops = apiStops({
      ...inRouteTimes(),
      third: {
        arrival: {
          ...EMPTY_TIME,
          report: pendingReport({ can_resolve: false, correction: null }),
        },
        departure: EMPTY_TIME,
      },
    }).map(mapApiStop);
    const { unmount } = renderSheet(stops);
    expect(declare()).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Revisar hora/ })).toBeNull();
    unmount();
    renderSheet(clean());
    expect(declare()).toBeEnabled();
  });
});
