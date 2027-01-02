import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { StopType, type CreateStopInput } from "@features/trips/domain";
import {
  segmentPairKey,
  type MatrixSegmentInput,
  type SegmentDistanceResult,
} from "@shared/geolocation";

import { tripDetailCopy } from "../../copy";
import type { StopFormData } from "../../pages/create/components/stopDialogAddressMapper";
import { planSegmentDistances } from "./segmentDistances";
import { TripStopSearchConfirmSheet } from "./TripStopSearchConfirmSheet";

const copy = tripDetailCopy.route;

const lookup = vi.hoisted(() => vi.fn());
vi.mock("@shared/geolocation/application/segmentDistanceLookup", async (original) => ({
  ...(await original<
    typeof import("@shared/geolocation/application/segmentDistanceLookup")
  >()),
  lookupSegmentDistances: lookup,
}));

/** Lo que el panel pinta y recibe de la hoja, sin su formulario. */
vi.mock("../../pages/create/components/StopFormSheet", () => ({
  StopFormSheet: ({
    initialData,
    onSubmit,
    onOpenChange,
    onPlaceChange,
    onChangeLocation,
    consequences,
    footerNotice,
    waitingLabel,
    primaryActionLabel,
  }: {
    initialData?: StopFormData;
    onSubmit: (data: StopFormData, meta?: object) => Promise<void>;
    onOpenChange: (open: boolean) => void;
    onPlaceChange?: (place: object) => void;
    onChangeLocation?: (appointment: object) => void;
    consequences: (live: object) => ReactNode;
    footerNotice?: ReactNode;
    waitingLabel?: string | null;
    primaryActionLabel?: string;
  }) => {
    const [latitude, setLatitude] = useState(initialData?.latitude ?? null);
    const locationName = initialData?.locationName ?? "";
    const longitude = initialData?.longitude ?? null;
    useEffect(() => {
      onPlaceChange?.({ locationName, latitude, longitude });
    }, [onPlaceChange, locationName, latitude, longitude]);
    const data = {
      ...initialData,
      latitude: latitude ?? undefined,
    } as StopFormData;
    return (
      <div>
        {consequences({ locationName, latitude, longitude, isDirty: false })}
        {footerNotice}
        <button type="button" onClick={() => setLatitude(21.5)}>
          mover-punto
        </button>
        <button type="button" onClick={() => onChangeLocation?.({})}>
          cambiar-lugar
        </button>
        <button type="button" onClick={() => onOpenChange(false)}>
          cancelar
        </button>
        <button
          type="button"
          onClick={() =>
            void onSubmit(data, { onlyAppointmentChanged: true }).catch(
              () => undefined,
            )
          }
        >
          guardar-solo-cita
        </button>
        <button
          type="button"
          disabled={Boolean(waitingLabel)}
          onClick={() => void onSubmit(data).catch(() => undefined)}
        >
          {waitingLabel ?? primaryActionLabel}
        </button>
      </div>
    );
  },
}));

vi.mock("@shared/ui/location", async (original) => ({
  ...(await original<typeof import("@shared/ui/location")>()),
  LocationPicker: () => null,
}));

const PATIO = { latitude: 20.58, longitude: -100.38 };
const PLANTA = { latitude: 21.12, longitude: -101.68 };
const NUEVA = { latitude: 21.02, longitude: -101.25 };

const savedStop = (
  id: string,
  locationName: string,
  extra: Partial<CreateStopInput>,
): CreateStopInput => ({
  sourceStopId: id,
  sequenceOrder: 1,
  stopType: [StopType.WAYPOINT],
  address: "Calle Uno 1",
  city: "Ciudad",
  locationName,
  ...extra,
});

const origin = savedStop("a", "Patio Norte", PATIO);
const saved = (km: number, source: CreateStopInput["distanceSource"]) => [
  origin,
  savedStop("b", "Planta Sur", {
    ...PLANTA,
    distanceFromPreviousKm: km,
    distanceSource: source,
  }),
];

const result = (
  distanceKm: number,
  outcome: SegmentDistanceResult["outcome"] = "map",
) =>
  ({
    distanceKm,
    outcome,
    provider: "mapbox",
    source: outcome === "map" ? "mapbox_matrix" : "haversine_fallback",
    confidence: outcome === "map" ? "high" : "low",
    computedAt: "2027-01-12T18:00:00.000Z",
  }) satisfies SegmentDistanceResult;

const answer = (
  segments: MatrixSegmentInput[],
  values: SegmentDistanceResult[],
) =>
  new Map(
    segments.map((segment, index) => [
      segmentPairKey(segment),
      values[index] ?? values[0]!,
    ]),
  );

type StopSubmit = Parameters<typeof TripStopSearchConfirmSheet>[0]["onSubmit"];

function renderPanel(options: {
  previous?: CreateStopInput[];
  planDistances?: Parameters<typeof TripStopSearchConfirmSheet>[0]["planDistances"];
  onSubmit?: Mock<StopSubmit>;
  place?: Partial<StopFormData>;
} = {}) {
  const previous = options.previous ?? saved(176.9, "mapbox_matrix");
  const onSubmit = options.onSubmit ?? vi.fn<StopSubmit>();
  function Host() {
    const [open, setOpen] = useState(true);
    return open ? (
      <TripStopSearchConfirmSheet
        open
        onOpenChange={setOpen}
        onSubmit={onSubmit}
        category="destination"
        consequenceFromLabel="Patio Norte"
        initialData={{
          stopCategory: "destination",
          stopType: ["destination", "delivery"],
          locationName: "Planta Oriente",
          ...NUEVA,
          ...options.place,
        }}
        planDistances={
          options.planDistances ??
          ((stop) =>
            planSegmentDistances(previous, [
              previous[0]!,
              {
                ...previous[1]!,
                locationName: stop.locationName,
                latitude: stop.latitude,
                longitude: stop.longitude,
              },
            ]))
        }
      />
    ) : null;
  }
  render(<Host />);
  return { onSubmit, user: userEvent.setup() };
}

const box = () => screen.getByTestId("trip-stop-confirm-consequences");
const primary = () =>
  screen.getByRole("button", { name: copy.panel.useAsDestination });

beforeEach(() => {
  lookup.mockReset();
});

describe("panel de parada: distancia", () => {
  it("consulta al elegir el lugar, lo anuncia y no repite al guardar", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(142.6)]),
    );
    const { user, onSubmit } = renderPanel();

    await waitFor(() =>
      expect(box()).toHaveTextContent("Distancia: 142.6 km, según el mapa."),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Distancia: 142.6 km, según el mapa.",
    );
    await user.click(primary());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect([
      ...onSubmit.mock.calls[0]![1]!.distances!.results.values(),
    ]).toEqual([result(142.6)]);
    expect(onSubmit.mock.calls[0]![1]!.distances!.unseen).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("si el mapa no respondió dice que se guarda la estimada", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(150.2, "no_response")]),
    );
    renderPanel();
    await waitFor(() =>
      expect(box()).toHaveTextContent(
        "No pudimos consultar el mapa. Se guarda una distancia estimada: 150.2 km.",
      ),
    );
  });

  it("si guarda mientras consulta, el botón espera y guarda una sola vez", async () => {
    let release!: () => void;
    lookup.mockImplementation(
      (segments) =>
        new Promise((resolve) => {
          release = () => resolve(answer(segments, [result(142.6)]));
        }),
    );
    const { user, onSubmit } = renderPanel();
    await user.click(primary());

    expect(
      screen.getByRole("button", { name: copy.distance.calculating }),
    ).toBeDisabled();
    expect(box()).toHaveTextContent(copy.distance.calculating);
    expect(onSubmit).not.toHaveBeenCalled();

    await act(async () => release());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![1]!.distances!.unseen).toBe(true);
  });

  it.each(["cancelar", "cambiar-lugar", "mover-punto"])(
    "%s mientras espera: la respuesta tardía no guarda nada",
    async (action) => {
      const releases: (() => void)[] = [];
      lookup.mockImplementation(
        (segments) =>
          new Promise((resolve) => {
            releases.push(() => resolve(answer(segments, [result(142.6)])));
          }),
      );
      const { user, onSubmit } = renderPanel();
      await user.click(primary());
      await user.click(screen.getByRole("button", { name: action }));
      await act(async () => releases.forEach((release) => release()));

      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

  it("con km a mano pregunta, con el nuevo elegido, y respeta «Conservar»", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(142.6)]),
    );
    const { user, onSubmit } = renderPanel({ previous: saved(205.3, "manual") });

    const question = await screen.findByRole("group", {
      name: "Patio Norte → Planta Sur tenía 205.3 km a mano y cambió una de sus paradas.",
    });
    expect(question).toBeInTheDocument();
    expect(question).not.toHaveTextContent("Se guarda la ruta");
    expect(
      screen.getByRole("radio", { name: "Usar 142.6 km, según el mapa" }),
    ).toBeChecked();
    expect(box()).not.toHaveTextContent("142.6");

    await user.click(
      screen.getByRole("radio", { name: "Conservar 205.3 km a mano" }),
    );
    await user.click(primary());
    expect(onSubmit.mock.calls[0]![1]!.distances!.kept.size).toBe(1);
  });

  it("la misma pregunta dice cuando el mapa no respondió", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(150.2, "no_response")]),
    );
    renderPanel({ previous: saved(205.3, "manual") });
    expect(
      await screen.findByRole("radio", {
        name: "Usar 150.2 km, distancia estimada",
      }),
    ).toBeChecked();
    expect(screen.getByRole("group")).toHaveTextContent(
      "No pudimos consultar el mapa.",
    );
  });

  it("si guardó antes de ver la pregunta, primero la muestra", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(142.6)]),
    );
    const { user, onSubmit } = renderPanel({ previous: saved(205.3, "manual") });
    await user.click(primary());

    await screen.findByRole("group");
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole("radio", { name: /Usar 142.6 km/ }),
      ).toHaveFocus(),
    );
    await user.click(primary());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("una escala dice cada tramo, uno del mapa y otro estimado", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(62.4), result(118.3, "no_response")]),
    );
    const previous = saved(176.9, "mapbox_matrix");
    renderPanel({
      planDistances: (stop) =>
        planSegmentDistances(previous, [
          previous[0]!,
          {
            ...origin,
            sourceStopId: undefined,
            locationName: "Bodega Centro",
            latitude: stop.latitude,
            longitude: stop.longitude,
          },
          previous[1]!,
        ]),
    });
    await waitFor(() =>
      expect(box()).toHaveTextContent(
        "Patio Norte → Bodega Centro: 62.4 km, según el mapa.",
      ),
    );
    expect(box()).toHaveTextContent(
      "Bodega Centro → Planta Sur: 118.3 km, distancia estimada.",
    );
  });

  it("si falta ubicar una parada dice cuál y no consulta", async () => {
    const previous = saved(176.9, "mapbox_matrix");
    previous[0] = { ...origin, latitude: undefined, longitude: undefined };
    const { user, onSubmit } = renderPanel({ previous });
    expect(box()).toHaveTextContent(
      "Para calcular la distancia, ubica Patio Norte en el mapa.",
    );
    await user.click(primary());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("sin ubicación dice los km a mano que se usan", () => {
    const previous = saved(205.3, "manual");
    previous[0] = { ...origin, latitude: undefined, longitude: undefined };
    renderPanel({ previous });
    expect(box()).toHaveTextContent(
      "Para calcular la distancia, ubica Patio Norte en el mapa.",
    );
    expect(box()).toHaveTextContent("Se usarán los 205.3 km anteriores.");
  });

  it("al agregar una escala, la pregunta dice el tramo nuevo", async () => {
    lookup.mockImplementation(async (segments) =>
      answer(segments, [result(62.4), result(118.3)]),
    );
    const previous = saved(205.3, "manual");
    renderPanel({
      planDistances: (stop) =>
        planSegmentDistances(previous, [
          previous[0]!,
          {
            ...origin,
            sourceStopId: undefined,
            locationName: "Bodega Centro",
            latitude: stop.latitude,
            longitude: stop.longitude,
          },
          previous[1]!,
        ]),
    });
    expect(await screen.findByRole("group")).toHaveTextContent(
      "Se guarda la ruta: Bodega Centro → Planta Sur.",
    );
  });

  it("si faltan las dos, lo dice así", () => {
    const previous = saved(176.9, "mapbox_matrix");
    previous[0] = { ...origin, latitude: undefined, longitude: undefined };
    renderPanel({
      previous,
      place: { latitude: undefined, longitude: undefined },
    });
    expect(box()).toHaveTextContent(
      "Para calcular la distancia, ubica las dos paradas en el mapa.",
    );
  });

  it("con el mismo punto no consulta ni habla de distancia", async () => {
    const { user, onSubmit } = renderPanel({ place: PLANTA });
    await user.click(primary());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(lookup).not.toHaveBeenCalled();
    expect(box()).not.toHaveTextContent("istancia");
  });

  it("guardar solo la cita no consulta", async () => {
    const { user, onSubmit } = renderPanel({ place: PLANTA });
    await user.click(screen.getByRole("button", { name: "guardar-solo-cita" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.anything(), {
      onlyAppointmentChanged: true,
    });
    expect(lookup).not.toHaveBeenCalled();
  });
});
