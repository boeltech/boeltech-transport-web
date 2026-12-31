import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import { StopType, TripStatus, type Trip, type TripStop } from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TooltipProvider } from "@shared/ui/tooltip";

import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { appointmentCopy } from "../../copy/tripDetail/appointmentCopy";
import { TripDetailRouteTab } from "./TripDetailRouteTab";

const copy = tripDetailCopy.route;
const dialogCopy = tripChangeCopy.dialog;

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  replan: vi.fn(),
  setAppointment: vi.fn(),
  preview: vi.fn(),
  toast: vi.fn(),
  submitPatch: {} as Record<string, unknown>,
  submitMeta: undefined as unknown,
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("@features/trips/infrastructure/api/tripsApi", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@features/trips/infrastructure/api/tripsApi")
    >();
  return {
    ...actual,
    tripsApi: { ...actual.tripsApi, previewTripChange: mocks.preview },
  };
});

vi.mock("@features/trips/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/trips/application")>()),
  useReplaceTripStops: () => ({ mutateAsync: mocks.replace, isPending: false }),
  useReplanTripStops: () => ({ mutateAsync: mocks.replan, isPending: false }),
  useSetStopAppointment: () => ({
    mutateAsync: mocks.setAppointment,
    isPending: false,
  }),
  useClientCorridors: () => ({ data: [], isLoading: false }),
}));

vi.mock("./TripRouteMapPanel", () => ({ TripRouteMapPanel: () => null }));

vi.mock("./TripStopSearchConfirmSheet", () => ({
  TripStopSearchConfirmSheet: ({
    initialData,
    onSubmit,
    showAppointment,
  }: {
    initialData?: Record<string, unknown>;
    onSubmit: (data: unknown, meta?: unknown) => Promise<void>;
    showAppointment?: boolean;
  }) => (
    <div data-testid="stop-sheet" data-show-appointment={String(showAppointment)}>
      <button
        type="button"
        onClick={() =>
          void onSubmit(
            { ...initialData, ...mocks.submitPatch },
            mocks.submitMeta,
          ).catch(() => undefined)
        }
      >
        submit-stop
      </button>
    </div>
  ),
}));

/** Hora de México explícita. */
const mx = (clock: string) => new Date(`2027-01-12T${clock}:00-06:00`);

const baseStop = {
  tenantId: "tenant-1",
  tripId: "trip-1",
  addressId: null,
  clientId: null,
  clientAddressId: null,
  sourceAddressId: null,
  address: "",
  city: "Monterrey",
  state: "NLE",
  postalCode: "64000",
  latitude: 25.67,
  longitude: -100.32,
  estimatedArrival: null,
  estimatedDeparture: null,
  actualArrival: null,
  actualDeparture: null,
  status: "pending",
  notes: null,
  street: "Calle Uno",
  exteriorNumber: "1",
  satCountryCode: "MEX",
  satEstadoCode: "NLE",
  satMunicipioCode: "039",
  distanceFromPreviousKm: 10,
  appointmentFrom: null,
  appointmentTo: null,
} as const;

const stops = [
  {
    ...baseStop,
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN, StopType.PICKUP],
    locationName: "Bodega Lindero",
  },
  {
    ...baseStop,
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.WAYPOINT, StopType.DELIVERY],
    locationName: "Almacén Sauce",
    street: "Calle Dos",
    appointmentFrom: mx("11:00"),
    appointmentTo: mx("12:00"),
  },
  {
    ...baseStop,
    id: "s3",
    sequenceOrder: 3,
    stopType: [StopType.DESTINATION, StopType.DELIVERY],
    locationName: "CEDIS Tres Palmas",
    street: "Calle Tres",
    estimatedArrival: mx("13:00"),
    appointmentFrom: mx("14:00"),
    appointmentTo: mx("15:00"),
  },
] as unknown as TripStop[];

const baseTrip = {
  id: "trip-1",
  tripCode: "TR-001",
  status: TripStatus.SCHEDULED,
  clientId: null,
  originBranchId: null,
  cfdiDocumentIntent: "ingreso",
  scheduledDeparture: mx("06:00"),
  actualDeparture: null,
  originCity: "",
  destinationCity: "",
  updatedAt: mx("05:00"),
} as unknown as Trip;

/** Motor encendido, con factura en borrador: la ruta sí habla de la factura. */
const engineTrip = {
  ...baseTrip,
  changePolicy: {
    invoice: { id: "i1", folio: "A-1", state: "draft", stampingState: null },
    types: {
      route_replace: {
        mode: "allow",
        outcome: "allowed",
        requiresReason: false,
        reasonCode: null,
        action: null,
      },
    },
  },
  costs: { baseRate: 1000 },
} as unknown as Trip;

const LOST_ERROR = new ApiError(
  "Se perderá la cita de Almacén Sauce: 11:00 a 12:00.",
  409,
  "TRIP_APPOINTMENTS_WOULD_BE_LOST",
  {
    lost_appointments: [
      {
        stop_id: "s2",
        stop_name: "Almacén Sauce",
        sequence_order: 2,
        appointment_from: mx("11:00").toISOString(),
        appointment_to: mx("12:00").toISOString(),
      },
    ],
  },
);
const LOST_TEXT = "Se perderá la cita de Almacén Sauce: 11:00 a 12:00.";

function renderTab({
  trip = baseTrip,
  orderedStops = stops,
  ...props
}: Partial<Parameters<typeof TripDetailRouteTab>[0]> = {}) {
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TooltipProvider>
          <TripDetailRouteTab
            trip={trip}
            tripStatus={trip.status}
            orderedStops={orderedStops}
            progress={0}
            canEditStructural
            {...props}
          />
        </TooltipProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

type User = ReturnType<typeof userEvent.setup>;

/** Abre «Editar parada» de la última parada (destino) y guarda lo preparado. */
async function submitDestination(
  user: User,
  patch: Record<string, unknown>,
  meta?: unknown,
) {
  mocks.submitPatch = patch;
  mocks.submitMeta = meta;
  const edit = screen.getAllByRole("button", { name: copy.action.editStop });
  await user.click(edit[edit.length - 1]!);
  await user.click(screen.getByText("submit-stop"));
}

const ONLY = { onlyAppointmentChanged: true };

describe("TripDetailRouteTab · cita del cliente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.replace.mockResolvedValue({});
    mocks.replan.mockResolvedValue({});
    mocks.setAppointment.mockResolvedValue(undefined);
    mocks.preview.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "resync_draft" }],
    });
  });

  it("muestra la cita de cada parada que la tiene", () => {
    renderTab();
    expect(screen.getAllByTestId("stop-appointment-line").map((e) => e.textContent)).toEqual([
      "Cita: 12 ene, 11:00 a 12:00",
      "Cita: 12 ene, 14:00 a 15:00",
    ]);
  });

  it("solo la cita: pide motivo y la guarda aparte, sin el motor ni la factura", async () => {
    const user = renderTab({ trip: engineTrip });
    await submitDestination(
      user,
      {
        appointmentFrom: "2027-01-12T15:00:00",
        appointmentTo: "2027-01-12T16:00:00",
      },
      ONLY,
    );

    const dialog = await screen.findByRole("alertdialog", {
      name: appointmentCopy.confirm.title,
    });
    expect(dialog).toHaveTextContent(
      "CEDIS Tres Palmas: 12 ene, 14:00 a 15:00 → 12 ene, 15:00 a 16:00",
    );
    expect(dialog).not.toHaveTextContent(dialogCopy.invoiceEffectsHeading);

    await user.type(within(dialog).getByLabelText(dialogCopy.reasonLabel), "abc");
    await user.click(within(dialog).getByRole("button", { name: dialogCopy.confirm }));
    expect(within(dialog).getByText(dialogCopy.reasonTooShort)).toBeInTheDocument();
    expect(mocks.setAppointment).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText(dialogCopy.reasonLabel), "defg");
    await user.click(within(dialog).getByRole("button", { name: dialogCopy.confirm }));
    await waitFor(() =>
      expect(mocks.setAppointment).toHaveBeenCalledWith({
        stopId: "s3",
        appointmentFrom: mx("15:00").toISOString(),
        appointmentTo: mx("16:00").toISOString(),
        reason: "abcdefg",
      }),
    );
    expect(mocks.preview).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByTestId("stop-sheet")).not.toBeInTheDocument(),
    );
  });

  it("en borrador no pide motivo; quitarla manda null", async () => {
    const user = renderTab({ trip: { ...baseTrip, status: TripStatus.DRAFT } as Trip });
    await submitDestination(
      user,
      { appointmentFrom: undefined, appointmentTo: undefined },
      ONLY,
    );
    await waitFor(() =>
      expect(mocks.setAppointment).toHaveBeenCalledWith({
        stopId: "s3",
        appointmentFrom: null,
        appointmentTo: null,
      }),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("cancelar el motivo no guarda y deja la hoja abierta", async () => {
    const user = renderTab();
    await submitDestination(user, { appointmentTo: undefined }, ONLY);
    await user.click(await screen.findByRole("button", { name: dialogCopy.cancel }));
    expect(mocks.setAppointment).not.toHaveBeenCalled();
    expect(screen.getByTestId("stop-sheet")).toBeInTheDocument();
  });

  it("cita y domicilio: pide el motivo una vez y lo manda con la ruta", async () => {
    const user = renderTab();
    await submitDestination(user, {
      street: "Otra calle",
      appointmentFrom: undefined,
      appointmentTo: undefined,
    });
    await user.type(await screen.findByLabelText(dialogCopy.reasonLabel), "Cambió el andén");
    await user.click(screen.getByRole("button", { name: dialogCopy.confirm }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(1));
    const body = mocks.replace.mock.calls[0]![0];
    expect(body.meta).toMatchObject({
      reason: "Cambió el andén",
      confirmLostAppointments: true,
    });
    expect(body.stops[2]).toMatchObject({
      street: "Otra calle",
      appointmentFrom: null,
      appointmentTo: null,
    });
    // Las demás paradas reenvían su cita.
    expect(body.stops[1].appointmentFrom).toBe(mx("11:00").toISOString());
    expect(mocks.setAppointment).not.toHaveBeenCalled();
  });

  it("otro cambio con la misma cita no pide el motivo de la cita y la reenvía", async () => {
    const user = renderTab();
    await submitDestination(user, { street: "Otra calle" });
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(1));
    const [first] = mocks.replace.mock.calls[0]!;
    const sent = Array.isArray(first) ? first : first.stops;
    expect(sent[2].appointmentFrom).toBe(mx("14:00").toISOString());
    expect(sent[2].appointmentTo).toBe(mx("15:00").toISOString());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("si se perdería una cita, avisa antes y repite solo si se confirma", async () => {
    mocks.replace.mockRejectedValueOnce(LOST_ERROR);
    const user = renderTab();
    await submitDestination(user, { street: "Otra calle" });
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(LOST_TEXT);
    await user.click(within(dialog).getByRole("button", { name: dialogCopy.confirm }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(2));
    const [first, second] = mocks.replace.mock.calls.map(([arg]) => arg);
    expect(second.meta).toMatchObject({ confirmLostAppointments: true });
    expect(second.stops).toEqual(Array.isArray(first) ? first : first.stops);
  });

  it("eliminar una escala que ganó cita mientras tanto también avisa antes", async () => {
    mocks.replace.mockRejectedValueOnce(LOST_ERROR);
    const user = renderTab({
      orderedStops: [
        stops[0]!,
        { ...stops[1]!, appointmentFrom: null, appointmentTo: null },
        stops[2]!,
      ],
    });
    await user.click(screen.getByRole("button", { name: copy.action.removeWaypoint }));
    await user.click(
      screen.getByRole("button", { name: copy.action.confirmRemoveWaypoint }),
    );
    expect(await screen.findByText(LOST_TEXT)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: dialogCopy.confirm }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledTimes(2));
    expect(mocks.replace.mock.calls[1]![0].meta).toMatchObject({
      confirmLostAppointments: true,
    });
  });

  it("cancelar ese aviso no guarda ni muestra un error", async () => {
    mocks.replace.mockRejectedValueOnce(LOST_ERROR);
    const user = renderTab();
    await submitDestination(user, { street: "Otra calle" });
    await user.click(await screen.findByRole("button", { name: dialogCopy.cancel }));
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.getByTestId("stop-sheet")).toBeInTheDocument();
  });

  it("no avisa del orden cuando las citas van en orden", () => {
    renderTab();
    expect(screen.queryByText(appointmentCopy.orderMismatch)).not.toBeInTheDocument();
  });

  it("avisa del orden contradictorio", () => {
    renderTab({
      orderedStops: [
        stops[0]!,
        stops[1]!,
        { ...stops[2]!, appointmentFrom: mx("08:00"), appointmentTo: mx("09:00") },
      ],
    });
    expect(screen.getByText(appointmentCopy.orderMismatch)).toBeInTheDocument();
  });

  it("si la API no manda la cita, no se muestra ni se captura", async () => {
    const hidden = stops.map((stop) => {
      const next = { ...stop } as Record<string, unknown>;
      delete next.appointmentFrom;
      delete next.appointmentTo;
      return next as unknown as TripStop;
    });
    const user = renderTab({ orderedStops: hidden });
    expect(screen.queryByText(/Cita: /)).not.toBeInTheDocument();
    const edit = screen.getAllByRole("button", { name: copy.action.editStop });
    await user.click(edit[0]!);
    expect(screen.getByTestId("stop-sheet")).toHaveAttribute(
      "data-show-appointment",
      "false",
    );
  });
});
