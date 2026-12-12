import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  CargoStatus,
  StopType,
  TripStatus,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";

import { CargoActionInline } from "./CargoActionInline";
import { getCargoActionsForStopLink } from "./operateCargoActions";
import { resolveReturnStopVisitMap } from "./planReturnHelpers";
import { StopActionInline } from "./StopActionInline";
import {
  CARGO_TRANSITION_COPY,
  STOP_TRANSITION_COPY,
} from "./transitionCopy";
import type { StopCargoLink } from "../../utils/stopCargoCorrelation";
import {
  resolveTrackingPrimaryAction,
  resolveTrackingPrimaryCtaLabel,
} from "./trackingNextAction";
import { TripTrackingStopsCargosMasterDetail } from "./TripTrackingStopsCargosMasterDetail";
import { TripTrackingNextActionCard } from "./TripTrackingNextActionCard";
import { TripTrackingItineraryRail } from "./TripTrackingItineraryRail";
import { TripTrackingIncidentStrip } from "./TripTrackingIncidentStrip";
import { TripTrackingNowPanel } from "./TripTrackingNowPanel";
import { TripTrackingObjectiveHub } from "./TripTrackingObjectiveHub";
import { TripTrackingProgressStrip } from "./TripTrackingProgressStrip";
import { trackingCopy } from "../../copy";
import { cfdiEmissionIntentCopy } from "../../copy/cfdiEmissionIntentCopy";

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useMediaQuery: vi.fn(() => false),
  };
});

const STOP_DEFAULTS = {
  tenantId: "tenant-1",
  tripId: "trip-1",
  addressId: null,
  clientId: null,
  clientAddressId: null,
  address: "",
  city: "",
  state: null,
  postalCode: null,
  latitude: null,
  longitude: null,
  locationName: null,
  contactName: null,
  contactPhone: null,
  estimatedArrival: null,
  actualArrival: null,
  estimatedDeparture: null,
  actualDeparture: null,
  status: "pending" as const,
  notes: null,
  idUbicacion: null,
  rfcRemitenteDestinatario: null,
  distanceFromPreviousKm: null,
  distanceSource: null,
} as const;

function stop(
  overrides: Partial<TripStop> & Pick<TripStop, "id" | "sequenceOrder" | "stopType">,
): TripStop {
  return { ...STOP_DEFAULTS, ...overrides } as TripStop;
}

function cargo(
  overrides: Partial<TripCargo> & Pick<TripCargo, "id">,
): TripCargo {
  const { id, ...rest } = overrides;
  return {
    id,
    tenantId: "tenant-1",
    tripId: "trip-1",
    clientId: "client-1",
    description: "Zapatos",
    productType: null,
    weight: 120,
    volume: null,
    units: 10,
    declaredValue: null,
    aseguraCarga: null,
    polizaCarga: null,
    rate: 0,
    currency: "MXN",
    movements: [],
    status: CargoStatus.PENDING,
    pickedUpAt: null,
    deliveredAt: null,
    notes: null,
    specialInstructions: null,
    satProductCode: null,
    satProductDescription: null,
    satUnitCode: null,
    satUnitName: null,
    weightInKg: null,
    dimensions: null,
    hazardousMaterial: null,
    requiresHazmat: false,
    hazardousMaterialCode: null,
    packagingType: null,
    packagingDescription: null,
    ...rest,
  } as TripCargo;
}

const defaultProps = {
  getCargoStatusVariant: () => "outline" as const,
  onCargoAction: vi.fn(),
};

describe("trackingNextAction", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
  });
  const waypoint = stop({
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.WAYPOINT],
  });
  const destination = stop({
    id: "s3",
    sequenceOrder: 3,
    stopType: [StopType.DESTINATION],
  });

  it("prioriza dispatch cuando está programado", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.SCHEDULED, [origin, waypoint]);
    expect(action.kind).toBe("dispatch");
    expect(action.transitionText).toBe(STOP_TRANSITION_COPY.dispatch);
  });

  it("sigue en dispatch programado aunque no haya parada origen", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.SCHEDULED, []);
    expect(action.kind).toBe("dispatch");
    expect(action.title).toBe(trackingCopy.action.start);
    expect(action.stop).toBeUndefined();
  });

  it("prioriza llegada a origen tras dispatch", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.IN_PROGRESS, [
      origin,
      waypoint,
      destination,
    ]);
    expect(action.kind).toBe("arrive");
    expect(action.stop?.id).toBe("s1");
    expect(action.transitionText).toBe(STOP_TRANSITION_COPY.arrive);
  });

  it("P2-1: CTA corto ≠ título contextual con parada", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.IN_PROGRESS, [
      {
        ...origin,
        actualArrival: new Date("2026-01-01T09:00:00Z"),
        actualDeparture: new Date("2026-01-01T10:00:00Z"),
        status: "completed",
      },
      {
        ...waypoint,
        actualArrival: new Date("2026-01-01T11:00:00Z"),
        status: "in_progress",
      },
      destination,
    ]);
    expect(action.kind).toBe("depart");
    expect(action.title).toMatch(/—/);
    expect(resolveTrackingPrimaryCtaLabel(action)).toBe("Registrar salida");
    expect(resolveTrackingPrimaryCtaLabel(action)).not.toBe(action.title);
  });

  it("prioriza salida de origen tras llegada en origen", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.IN_PROGRESS, [
      {
        ...origin,
        actualArrival: new Date("2026-01-01T09:00:00Z"),
        status: "in_progress",
      },
      waypoint,
      destination,
    ]);
    expect(action.kind).toBe("depart_origin");
    expect(action.transitionText).toBe(STOP_TRANSITION_COPY.departOrigin);
  });

  it("F3b: origin_no_cargo bloquea salida y ofrece desenlace", () => {
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [
        {
          ...origin,
          actualArrival: new Date("2026-01-01T09:00:00Z"),
          status: "in_progress",
        },
        waypoint,
        destination,
      ],
      [],
      { originNoCargoPendingOutcome: true },
    );
    expect(action.kind).toBe("origin_outcome");
    expect(action.title).toBe(trackingCopy.hint.originNoCargoOutcomeTitle);
    expect(action.transitionText).toBe(
      trackingCopy.hint.originNoCargoOutcomeBody,
    );
  });

  it("F3b: origin_outcome Sin factura + canRegularize → guía (a)", () => {
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [
        {
          ...origin,
          actualArrival: new Date("2026-01-01T09:00:00Z"),
          status: "in_progress",
        },
        waypoint,
        destination,
      ],
      [],
      {
        originNoCargoPendingOutcome: true,
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        canRegularizeSinCfdi: true,
      },
    );
    expect(action.kind).toBe("origin_outcome");
    expect(action.transitionText).toBe(
      trackingCopy.hint.originNoCargoOutcomeBodySinCfdi,
    );
    expect(action.transitionText).not.toBe(
      trackingCopy.hint.originNoCargoOutcomeBody,
    );
    expect(action.transitionText).toMatch(/Con factura/i);
  });

  it("F3b: origin_outcome Sin factura + !canRegularize → pérdida sin Con factura", () => {
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [
        {
          ...origin,
          actualArrival: new Date("2026-01-01T09:00:00Z"),
          status: "in_progress",
        },
        waypoint,
        destination,
      ],
      [],
      {
        originNoCargoPendingOutcome: true,
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        canRegularizeSinCfdi: false,
      },
    );
    expect(action.kind).toBe("origin_outcome");
    expect(action.transitionText).toBe(
      trackingCopy.hint.originNoCargoOutcomeBodySinCfdiNoRegularize,
    );
    expect(action.transitionText).not.toMatch(/Con factura|Pasar a|regulariz/i);
    expect(action.transitionText).toMatch(/pérdida/i);
  });

  it("F3b: return_replan bloquea cierre con plan_return", () => {
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [
        {
          ...origin,
          actualArrival: new Date("2026-01-01T09:00:00Z"),
          actualDeparture: new Date("2026-01-01T10:00:00Z"),
          status: "completed",
        },
        {
          ...waypoint,
          actualArrival: new Date("2026-01-01T11:00:00Z"),
          actualDeparture: new Date("2026-01-01T12:00:00Z"),
          status: "completed",
        },
        {
          ...destination,
          actualArrival: new Date("2026-01-01T13:00:00Z"),
          status: "in_progress",
        },
      ],
      [],
      { returnReplanRequired: true },
    );
    expect(action.kind).toBe("plan_return");
    expect(action.title).toMatch(/Planear el retorno/i);
    expect(resolveTrackingPrimaryCtaLabel(action)).toBe(
      trackingCopy.action.planReturn,
    );
  });

  it("prioriza llegada a escala tras salida de origen", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.IN_PROGRESS, [
      {
        ...origin,
        actualArrival: new Date("2026-01-01T09:00:00Z"),
        actualDeparture: new Date("2026-01-01T10:00:00Z"),
        status: "completed",
      },
      waypoint,
      destination,
    ]);
    expect(action.kind).toBe("arrive");
    expect(action.stop?.id).toBe("s2");
  });

  it("prioriza cierre en destino cuando el itinerario está completo salvo trip_arrived", () => {
    const action = resolveTrackingPrimaryAction(TripStatus.IN_PROGRESS, [
      {
        ...origin,
        actualArrival: new Date("2026-01-01T09:00:00Z"),
        actualDeparture: new Date("2026-01-01T10:00:00Z"),
        status: "completed",
      },
      {
        ...waypoint,
        actualArrival: new Date("2026-01-01T11:00:00Z"),
        actualDeparture: new Date("2026-01-01T11:30:00Z"),
        status: "completed",
      },
      {
        ...destination,
        actualArrival: new Date("2026-01-01T12:00:00Z"),
        status: "completed",
      },
    ]);
    expect(action.kind).toBe("close");
    expect(action.transitionText).toBe(STOP_TRANSITION_COPY.close);
  });

  it("muestra cargo_blocked cuando origen tiene cargas pendientes tras llegada", () => {
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };
    const pendingCargo = cargo({
      id: "c1",
      movements: [
        {
          id: "m1",
          movementType: "pickup",
          stopId: "s1",
          stopIndex: 1,
          completedAt: null,
          weight: null,
          units: null,
          notes: null,
        },
      ],
    });
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [originArrived, waypoint, destination],
      [pendingCargo],
    );
    expect(action.kind).toBe("cargo_blocked");
    expect(action.stop?.id).toBe("s1");
    expect(action.title).toMatch(/Completa las cargas/i);
  });

  it("cargo_blocked sin trips.update escala a patio (D11)", () => {
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };
    const pendingCargo = cargo({
      id: "c1",
      movements: [
        {
          id: "m1",
          movementType: "pickup",
          stopId: "s1",
          stopIndex: 1,
          completedAt: null,
          weight: null,
          units: null,
          notes: null,
        },
      ],
    });
    const action = resolveTrackingPrimaryAction(
      TripStatus.IN_PROGRESS,
      [originArrived, waypoint, destination],
      [pendingCargo],
      { canMutateCargo: false },
    );
    expect(action.kind).toBe("cargo_blocked");
    expect(action.title).toMatch(/Operación registra la carga/i);
    expect(action.title).not.toMatch(/Completa las cargas/i);
    expect(action.transitionText).toMatch(/Avísales/i);
  });
});

describe("StopActionInline", () => {
  it("renderiza label, transición y aria-describedby", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <StopActionInline
        label="Registrar salida — Parada 2 · Escala"
        action="depart"
        onClick={onClick}
      />,
    );

    expect(screen.getByText(STOP_TRANSITION_COPY.depart)).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: /Registrar salida/,
    });
    expect(button).toHaveAttribute(
      "aria-describedby",
      expect.stringMatching(/./),
    );

    await user.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("CargoActionInline", () => {
  it("renderiza acción de entrega con transición explícita", () => {
    render(
      <CargoActionInline action="deliver" onClick={() => undefined} />,
    );

    expect(screen.getByText(CARGO_TRANSITION_COPY.deliver)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Entregar aquí/i }),
    ).toBeInTheDocument();
  });

  it("L-D4′: Entregar/Recoger meta = outline (hub overridea a default)", () => {
    const { rerender } = render(
      <CargoActionInline action="deliver" onClick={() => undefined} />,
    );
    expect(
      screen.getByRole("button", { name: /Entregar aquí/i }).className,
    ).not.toMatch(/bg-primary/);

    rerender(
      <CargoActionInline action="pickup" onClick={() => undefined} />,
    );
    expect(
      screen.getByRole("button", { name: /Recoger aquí/i }).className,
    ).not.toMatch(/bg-primary/);
  });

  it("F4c: label de entrega sigue «Entregar aquí» (no «Recibir»)", () => {
    render(<CargoActionInline action="deliver" onClick={() => undefined} />);
    expect(
      screen.getByRole("button", { name: /^Entregar aquí$/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Recibir/i })).not.toBeInTheDocument();
  });
});

describe("F4c CTAs parada R7 (trackingRedesign)", () => {
  const origin = stop({
    id: "origin",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN, StopType.PICKUP],
    locationName: "CEDIS Monterrey",
    city: "Monterrey",
    sourceAddressId: "addr-mty",
    latitude: 25.67,
    longitude: -100.31,
    status: "completed",
    actualArrival: new Date("2026-11-12T11:40:00.000Z"),
    actualDeparture: new Date("2026-11-12T12:10:00.000Z"),
  });
  const returnAtStop = stop({
    id: "return-mty",
    sequenceOrder: 2,
    stopType: [StopType.DESTINATION, StopType.DELIVERY],
    locationName: "CEDIS Monterrey",
    city: "Monterrey",
    sourceAddressId: "addr-mty",
    latitude: 25.67,
    longitude: -100.31,
    status: "in_progress",
    actualArrival: new Date("2026-11-12T16:00:00.000Z"),
  });

  it("returned en R7 → cero CTAs; in_transit compañera → descarga normal", () => {
    const returned = cargo({
      id: "c-returned",
      description: "Harina",
      status: CargoStatus.RETURNED,
      movements: [
        {
          id: "mov-pick",
          stopId: "origin",
          stopIndex: 0,
          movementType: "pickup",
          weight: 100,
          units: 1,
          completedAt: new Date("2026-11-12T12:00:00.000Z"),
          notes: null,
        },
        {
          id: "mov-ret",
          stopId: "return-mty",
          stopIndex: 1,
          movementType: "delivery",
          weight: 100,
          units: 1,
          completedAt: null,
          notes: null,
        },
      ],
    });
    const companion = cargo({
      id: "c-companion",
      description: "Abarrotes",
      status: CargoStatus.IN_TRANSIT,
      movements: [
        {
          id: "mov-c-del",
          stopId: "return-mty",
          stopIndex: 1,
          movementType: "delivery",
          weight: 50,
          units: 2,
          completedAt: null,
          notes: null,
        },
      ],
    });
    const ordered = [origin, returnAtStop];
    const map = resolveReturnStopVisitMap([returned, companion], ordered);
    const returnedLink: StopCargoLink = {
      cargo: returned,
      movementType: "delivery",
      movement: returned.movements![1]!,
    };
    const companionLink: StopCargoLink = {
      cargo: companion,
      movementType: "delivery",
      movement: companion.movements![0]!,
    };
    expect(
      getCargoActionsForStopLink(returnedLink, true, returnAtStop, {
        returnVisitMap: map,
      }),
    ).toEqual([]);
    expect(
      getCargoActionsForStopLink(companionLink, true, returnAtStop, {
        returnVisitMap: map,
      }),
    ).toEqual(["deliver", "return", "cancel"]);
  });
});

describe("TripTrackingStopsCargosMasterDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
  });
  const waypoint = stop({
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.WAYPOINT],
    locationName: "Escala MTY",
  });
  const destination = stop({
    id: "s3",
    sequenceOrder: 3,
    stopType: [StopType.DESTINATION],
    locationName: "Cliente CDMX",
  });

  it("renderiza filas de paradas con contador de cargas", () => {
    const cargos = [
      cargo({
        id: "c1",
        movements: [
          {
            id: "m1",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
      />,
    );

    expect(screen.getByText("Paradas y cargas")).toBeInTheDocument();
    expect(screen.getAllByText("1 carga").length).toBeGreaterThan(0);
    expect(screen.getByText("Zapatos")).toBeInTheDocument();
    expect(screen.getByText("120 kg · 10 uds")).toBeInTheDocument();
    expect(screen.queryByText(/Producto/)).not.toBeInTheDocument();
  });

  it("riel: plan vs real y chip En espera derivado (sin inventar status)", () => {
    const departedOrigin = stop({
      ...origin,
      status: "completed",
      actualDeparture: new Date("2026-07-12T10:00:00.000Z"),
      estimatedDeparture: new Date("2026-07-12T09:45:00.000Z"),
    });
    const atWaypoint = stop({
      ...waypoint,
      status: "in_progress",
      estimatedArrival: new Date("2026-07-12T12:00:00.000Z"),
      actualArrival: new Date("2026-07-12T12:20:00.000Z"),
      estimatedDeparture: new Date("2026-07-12T13:00:00.000Z"),
      actualDeparture: null,
      locationName: "Escala Querétaro",
    });

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[departedOrigin, atWaypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
      />,
    );

    expect(
      screen.getAllByText(trackingCopy.label.waitingPhase).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(trackingCopy.label.stopStatus.in_progress).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/Llegada plan /).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Salida plan /).length).toBeGreaterThan(0);
    expect(
      screen.queryByText("en_espera"),
    ).not.toBeInTheDocument();
  });

  it("coloca Actualizar y meta de frescura en el header de Paradas y cargas", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        showLiveBadge
        updatedAgoLabel="3 min"
        onRefresh={onRefresh}
      />,
    );

    const hub = document.getElementById("tracking-stops-cargos");
    expect(hub).toBeTruthy();
    const refresh = screen.getByRole("button", {
      name: trackingCopy.action.refresh,
    });
    expect(hub).toContainElement(refresh);
    expect(screen.getByText(trackingCopy.state.live)).toBeInTheDocument();
    expect(
      screen.getByText(trackingCopy.hint.updatedAgo("3 min")),
    ).toBeInTheDocument();

    await user.click(refresh);
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("muestra peligroso en la carga del hub sin clave SAT", () => {
    const cargos = [
      cargo({
        id: "c1",
        requiresHazmat: true,
        satProductCode: "10101500",
        movements: [
          {
            id: "m1",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
      />,
    );

    expect(screen.getByText(trackingCopy.label.hazardous)).toBeInTheDocument();
    expect(screen.queryByText("10101500")).not.toBeInTheDocument();
  });

  it("preselecciona la parada objetivo y muestra acción de llegada en la cabecera del hub", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onArrive={vi.fn()}
      />,
    );

    expect(screen.getByText("Qué sigue")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Registrar llegada/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(STOP_TRANSITION_COPY.arrive),
    ).not.toBeInTheDocument();
  });

  it("tras llegada en origen muestra CTA secundario de viaje en falso y conserva Salida de origen", async () => {
    const onDeclareFalseTrip = vi.fn();
    const user = userEvent.setup();
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[originArrived, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking
        onDepartOrigin={vi.fn()}
        onDeclareFalseTrip={onDeclareFalseTrip}
      />,
    );

    expect(screen.getByText("Qué sigue")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: new RegExp(trackingCopy.action.departOrigin) }),
    ).toBeInTheDocument();
    const declareCta = screen.getByRole("button", {
      name: trackingCopy.action.declareFalseTrip,
    });
    expect(declareCta).toBeInTheDocument();
    expect(
      screen.getByText(STOP_TRANSITION_COPY.declareFalseTrip),
    ).toBeInTheDocument();

    await user.click(declareCta);
    expect(onDeclareFalseTrip).toHaveBeenCalledOnce();
  });

  it("driver: CTA falso sin facturar ni Costos (D12)", () => {
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[originArrived, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking
        isDriverPortal
        onDepartOrigin={vi.fn()}
        onDeclareFalseTrip={vi.fn()}
      />,
    );

    expect(
      screen.getByText(STOP_TRANSITION_COPY.declareFalseTripDriver),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(STOP_TRANSITION_COPY.declareFalseTrip),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/facturar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dinero del viaje|\bCostos\b/i)).not.toBeInTheDocument();
  });

  it("con prorrateo activo oculta CTA de viaje en falso y muestra hint (T4-043)", () => {
    const onDeclareFalseTrip = vi.fn();
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[originArrived, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking
        hasActiveSplit
        onDepartOrigin={vi.fn()}
        onDeclareFalseTrip={onDeclareFalseTrip}
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: trackingCopy.action.declareFalseTrip,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(trackingCopy.hint.declareFalseTripBlockedBySplit),
    ).toBeInTheDocument();
    expect(onDeclareFalseTrip).not.toHaveBeenCalled();
  });

  it("en programado muestra Despachar… deshabilitado si no hay paradas", async () => {
    const user = userEvent.setup();
    const onStartTrip = vi.fn();
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        onStartTrip={onStartTrip}
      />,
    );

    const startButton = screen.getByRole("button", {
      name: /Despachar/i,
    });
    expect(startButton).toBeDisabled();
    expect(
      screen.getByText(
        "Se requieren paradas de origen y destino para iniciar el viaje.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(trackingCopy.state.readOnly),
    ).not.toBeInTheDocument();
    await user.click(startButton);
    expect(onStartTrip).not.toHaveBeenCalled();
  });

  it("driver: Iniciar bloqueado conserva copy de ruta y escala a patio (D10)", async () => {
    const user = userEvent.setup();
    const onStartTrip = vi.fn();
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        isDriverPortal
        onStartTrip={onStartTrip}
      />,
    );

    const startButton = screen.getByRole("button", {
      name: /Despachar/i,
    });
    expect(startButton).toBeDisabled();
    expect(
      screen.getByText(
        /Se requieren paradas de origen y destino para iniciar el viaje\. Avisa a operación\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/asignar|Confirmar la reserva/i)).not.toBeInTheDocument();
    await user.click(startButton);
    expect(onStartTrip).not.toHaveBeenCalled();
  });

  it("cliente: hub narra estado y no muestra Iniciar/Registrar/Completar/falso", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        isClientPortal
        onStartTrip={vi.fn()}
        onDeclareFalseTrip={vi.fn()}
        onQuickCloseTrip={vi.fn()}
      />,
    );

    expect(
      screen.getByText(trackingCopy.section.statusClient),
    ).toBeInTheDocument();
    expect(
      screen.getByText(trackingCopy.hint.clientScheduledTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(trackingCopy.hint.clientScheduledBody),
    ).toBeInTheDocument();
    expect(screen.queryByText(trackingCopy.section.objective)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Despachar/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: trackingCopy.action.quickClose }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: trackingCopy.action.declareFalseTrip,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Despachar/i)).not.toBeInTheDocument();
  });

  it("en programado no oculta Despachar por ausencia de cargas", async () => {
    const user = userEvent.setup();
    const onStartTrip = vi.fn();
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        onStartTrip={onStartTrip}
      />,
    );

    const startButton = screen.getByRole("button", {
      name: trackingCopy.action.start,
    });
    expect(startButton).toBeEnabled();
    await user.click(startButton);
    expect(onStartTrip).toHaveBeenCalledOnce();
  });

  it("en programado con sin_cfdi_efectivo bloquea Iniciar sin cargas activas", async () => {
    const user = userEvent.setup();
    const onStartTrip = vi.fn();
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        cfdiEmissionIntent="sin_cfdi_efectivo"
        canOperateTracking
        onStartTrip={onStartTrip}
      />,
    );

    const startButton = screen.getByRole("button", {
      name: /Despachar/i,
    });
    expect(startButton).toBeDisabled();
    expect(
      screen.getByText(
        cfdiEmissionIntentCopy.cargoGate.ctaStartBlocked,
      ),
    ).toBeInTheDocument();
    await user.click(startButton);
    expect(onStartTrip).not.toHaveBeenCalled();
  });

  it("en programado con emitir_cfdi permite Iniciar sin cargas (D20)", async () => {
    const user = userEvent.setup();
    const onStartTrip = vi.fn();
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        cfdiEmissionIntent="emitir_cfdi"
        canOperateTracking
        onStartTrip={onStartTrip}
      />,
    );

    const startButton = screen.getByRole("button", {
      name: trackingCopy.action.start,
    });
    expect(startButton).toBeEnabled();
    await user.click(startButton);
    expect(onStartTrip).toHaveBeenCalledOnce();
  });

  it("expone un solo CTA de parada en la cabecera (no en el panel)", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onArrive={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole("button", { name: /Registrar llegada/i }),
    ).toHaveLength(1);
  });

  it("con cargo_blocked muta carga desde Operate (F3 / D6, no solo Ver…)", async () => {
    const user = userEvent.setup();
    const onCargoAction = vi.fn();
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };
    const pendingCargo = cargo({
      id: "c1",
      status: CargoStatus.PENDING,
      movements: [
        {
          id: "m1",
          movementType: "pickup",
          stopId: "s1",
          stopIndex: 1,
          completedAt: null,
          weight: null,
          units: null,
          notes: null,
        },
      ],
    });

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[originArrived, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[pendingCargo]}
        onCargoAction={onCargoAction}
      />,
    );

    expect(
      screen.getAllByText(/Completa las cargas/i).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /Ver cargas de la parada/i }),
    ).not.toBeInTheDocument();
    const markPickup = screen.getByRole("button", {
      name: trackingCopy.action.markPickup,
    });
    expect(markPickup.className).toMatch(/bg-primary/);
    await user.click(markPickup);
    expect(onCargoAction).toHaveBeenCalledWith("c1", "pickup", "m1");
  });

  it("cargo_blocked driver no dice Completa las cargas; avisa a patio (D11)", () => {
    const originArrived = {
      ...origin,
      actualArrival: new Date("2026-01-01T09:00:00Z"),
      status: "in_progress" as const,
    };
    const pendingCargo = cargo({
      id: "c1",
      status: CargoStatus.PENDING,
      movements: [
        {
          id: "m1",
          movementType: "pickup",
          stopId: "s1",
          stopIndex: 1,
          completedAt: null,
          weight: null,
          units: null,
          notes: null,
        },
      ],
    });

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[originArrived, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[pendingCargo]}
        canMutateCargo={false}
        isDriverPortal
      />,
    );

    expect(screen.getAllByText(/Operación registra la carga/i).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText(/Completa las cargas/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Avísales/i).length).toBeGreaterThan(0);
  });

  it("leyendas colapsadas por defecto con disparador de ayuda", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /¿Qué significan los estados\?/i,
      }),
    ).toBeInTheDocument();
  });

  it("sin canOperateTracking no muestra CTAs de parada ni evidencia", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking={false}
        onArrive={vi.fn()}
        onRegisterNote={vi.fn()}
        onRegisterIncident={vi.fn()}
        canRegisterEvidence
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Registrar llegada/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Nota/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Incidente/i }),
    ).not.toBeInTheDocument();
  });

  it("al seleccionar otra parada muestra sus cargas vinculadas", async () => {
    const user = userEvent.setup();
    const cargos = [
      cargo({
        id: "c1",
        description: "Alimento",
        movements: [
          {
            id: "m2",
            movementType: "pickup",
            stopId: "s2",
            stopIndex: 2,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            actualDeparture: new Date("2026-01-01T10:00:00Z"),
            status: "completed",
          },
          waypoint,
          destination,
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
      />,
    );

    const masterRows = screen
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-pressed") != null);
    const originRow = masterRows.find((button) =>
      /Parada 1/i.test(button.textContent ?? ""),
    );
    const escalaRow = masterRows.find((button) =>
      /Parada 2/i.test(button.textContent ?? ""),
    );
    expect(originRow).toBeDefined();
    expect(escalaRow).toBeDefined();

    await user.click(originRow!);
    expect(screen.queryByText("Alimento")).not.toBeInTheDocument();

    await user.click(escalaRow!);
    expect(screen.getByText("Alimento")).toBeInTheDocument();
  });

  it("deshabilita acciones de carga antes de registrar llegada en la parada", () => {
    const cargos = [
      cargo({
        id: "c1",
        movements: [
          {
            id: "m1",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
      />,
    );

    expect(screen.getByRole("button", { name: /Recoger aquí/i })).toBeDisabled();
  });

  it("dispara onCargoAction al usar CargoActionInline con parada activa", async () => {
    const user = userEvent.setup();
    const onCargoAction = vi.fn();
    const cargos = [
      cargo({
        id: "c1",
        movements: [
          {
            id: "m1",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        onCargoAction={onCargoAction}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            status: "in_progress",
          },
          waypoint,
          destination,
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Recoger aquí/i }));
    expect(onCargoAction).toHaveBeenCalledWith("c1", "pickup", "m1");
  });

  it("dispara onDepartOrigin desde la parada objetivo", async () => {
    const user = userEvent.setup();
    const onDepartOrigin = vi.fn();

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            status: "in_progress",
          },
          waypoint,
          destination,
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onDepartOrigin={onDepartOrigin}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Salida de origen/i }),
    );
    expect(onDepartOrigin).toHaveBeenCalledOnce();
  });

  it("al seleccionar otra parada el CTA del hub permanece en el objetivo", async () => {
    const user = userEvent.setup();
    const initialStops = [
      {
        ...origin,
        actualArrival: new Date("2026-01-01T09:00:00Z"),
        status: "in_progress" as const,
      },
      waypoint,
      destination,
    ];

    const { rerender } = render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={initialStops}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onDepartOrigin={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Salida de origen/i }),
    ).toBeInTheDocument();

    const destinationRow = screen
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-pressed") != null)
      .find((button) => /Parada 3/i.test(button.textContent ?? ""));
    expect(destinationRow).toBeDefined();
    await user.click(destinationRow!);

    // CTA vive en cabecera: no desaparece al mirar otra parada
    expect(
      screen.getByRole("button", { name: /Salida de origen/i }),
    ).toBeInTheDocument();

    rerender(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            actualDeparture: new Date("2026-01-01T10:00:00Z"),
            status: "completed",
          },
          waypoint,
          destination,
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onArrive={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Registrar llegada/i }),
    ).toBeInTheDocument();
  });

  it("aplica focusRequest para seleccionar la parada indicada sin mover el CTA del hub", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            actualDeparture: new Date("2026-01-01T10:00:00Z"),
            status: "completed",
          },
          waypoint,
          {
            ...destination,
            locationName: "Destino foco",
          },
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onArrive={vi.fn()}
        focusRequest={{ stopId: "s3", nonce: 1 }}
      />,
    );

    expect(
      screen.getByRole("button", { pressed: true }),
    ).toHaveTextContent(/Parada 3.*Destino foco/i);
    // CTA sigue en cabecera del hub (parada objetivo = escala), no desaparece por focus
    expect(
      screen.getByRole("button", { name: /Registrar llegada/i }),
    ).toBeInTheDocument();
  });

  it("expone evidencia Nota/Incidente en el detail de la parada seleccionada", async () => {
    const user = userEvent.setup();
    const onRegisterNote = vi.fn();
    const onRegisterIncident = vi.fn();

    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[
          {
            ...origin,
            actualArrival: new Date("2026-01-01T09:00:00Z"),
            status: "in_progress",
          },
          waypoint,
          destination,
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onRegisterNote={onRegisterNote}
        onRegisterIncident={onRegisterIncident}
        canRegisterEvidence
      />,
    );

    expect(
      screen.getByText(trackingCopy.label.evidenceAtStop),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Nota/i }));
    expect(onRegisterNote).toHaveBeenCalledOnce();
    expect(onRegisterNote.mock.calls[0]?.[0]?.id).toBe("s1");

    await user.click(screen.getByRole("button", { name: /Incidente/i }));
    expect(onRegisterIncident).toHaveBeenCalledOnce();
    expect(onRegisterIncident.mock.calls[0]?.[0]?.id).toBe("s1");
  });
});

describe("TripTrackingNextActionCard (legacy guide)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
  });
  const destination = stop({
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.DESTINATION],
  });

  it("no expone CTAs de parada ni evidencia", () => {
    render(
      <TripTrackingNextActionCard
        tripStatus={TripStatus.IN_PROGRESS}
        stops={[origin, destination]}
        cargos={[]}
      />,
    );

    expect(screen.getByText(trackingCopy.section.objective)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Registrar llegada/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Despachar/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Nota/i }),
    ).not.toBeInTheDocument();
  });

  it("en viaje completado muestra Solo lectura", () => {
    render(
      <TripTrackingNextActionCard
        tripStatus={TripStatus.COMPLETED}
        stops={[origin, destination]}
        cargos={[]}
      />,
    );

    expect(
      screen.getAllByText(trackingCopy.state.readOnly).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(trackingCopy.hint.readOnlyGuide),
    ).toBeInTheDocument();
  });
});

describe("TripTrackingItineraryRail (F4 riel compacto)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
  });
  const waypoint = stop({
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.WAYPOINT],
    locationName: "Escala MTY",
    status: "in_progress",
    actualArrival: new Date("2026-07-12T12:20:00.000Z"),
    estimatedArrival: new Date("2026-07-12T12:00:00.000Z"),
    estimatedDeparture: new Date("2026-07-12T13:00:00.000Z"),
  });
  const destination = stop({
    id: "s3",
    sequenceOrder: 3,
    stopType: [StopType.DESTINATION],
    locationName: "Cliente CDMX",
  });

  it("expone itinerario con plan/real y En espera sin master-detail denso", () => {
    render(
      <TripTrackingItineraryRail
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
      />,
    );

    expect(
      screen.getByRole("region", { name: trackingCopy.section.itinerary }),
    ).toHaveAttribute("data-tracking-section", "rail");
    expect(
      screen.getAllByText(trackingCopy.label.waitingPhase).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/Llegada plan /).length).toBeGreaterThan(0);
    expect(screen.queryByText("Paradas y cargas")).not.toBeInTheDocument();
  });

  it("dispara onSelectStop al elegir una parada del riel", async () => {
    const user = userEvent.setup();
    const onSelectStop = vi.fn();

    render(
      <TripTrackingItineraryRail
        stops={[origin, waypoint, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onSelectStop={onSelectStop}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Parada 2/i }),
    );
    expect(onSelectStop).toHaveBeenCalledWith("s2");
  });
});

describe("TripTrackingStopsCargosMasterDetail (F4 composición)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
  });

  it("puede ocultar ProgressStrip y Qué sigue cuando el tab los eleva", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        progress={{
          stopsTotal: 1,
          stopsCompleted: 0,
          percentComplete: 0,
          distancePlannedKm: null,
          distanceActualKm: null,
          estimatedArrival: null,
        }}
        trafficLight="on_time"
        showProgressStrip={false}
        showObjectiveHub={false}
      />,
    );

    expect(screen.getByText("Paradas y cargas")).toBeInTheDocument();
    expect(screen.queryByText("Qué sigue")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: trackingCopy.section.metrics }),
    ).not.toBeInTheDocument();
  });
});

describe("TripTrackingProgressStrip (línea de contexto / F5.1 + F7.1)", () => {
  it("renderiza 1 status + 1 semáforo con jerarquía distinta + 1 frase", () => {
    render(
      <TripTrackingProgressStrip
        progress={{
          stopsTotal: 2,
          stopsCompleted: 1,
          percentComplete: 50,
          distancePlannedKm: 356.33,
          distanceActualKm: 100,
          estimatedArrival: new Date("2026-07-12T16:21:00.000Z"),
        }}
        tripStatus="in_progress"
        trafficLight="stopped"
        nextStopLabel="Bodega QRO"
        readOnly
      />,
    );

    expect(
      screen.getByRole("group", { name: trackingCopy.section.metrics }),
    ).toBeInTheDocument();
    expect(screen.getByText("En ruta")).toBeInTheDocument();
    const traffic = screen.getByLabelText(
      `${trackingCopy.label.trafficLightAria}: ${trackingCopy.label.trafficLight.stopped}`,
    );
    expect(traffic).toHaveTextContent(trackingCopy.label.trafficLight.stopped);
    expect(screen.queryByText("Va tarde")).not.toBeInTheDocument();
    expect(screen.getByText(/Siguiente: Bodega QRO/)).toBeInTheDocument();
    expect(screen.queryByText(/Parada 2 de 2/)).not.toBeInTheDocument();
    expect(screen.getByText(trackingCopy.state.readOnly)).toBeInTheDocument();
    expect(screen.queryByText(/356\.33 km/)).not.toBeInTheDocument();
  });

  it("acepta frase situacional en sitio sin «Siguiente:» (F7.1)", () => {
    render(
      <TripTrackingProgressStrip
        progress={{
          stopsTotal: 2,
          stopsCompleted: 0,
          percentComplete: 0,
          distancePlannedKm: null,
          distanceActualKm: null,
          estimatedArrival: null,
        }}
        tripStatus="in_progress"
        trafficLight="stopped"
        contextPhrase={`${trackingCopy.label.onSite} · Coca Cola · ${trackingCopy.label.waitingPhase}`}
      />,
    );

    expect(
      screen.getByText(
        `${trackingCopy.label.onSite} · Coca Cola · ${trackingCopy.label.waitingPhase}`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Siguiente:/)).not.toBeInTheDocument();
  });

  it("oculta el chip de semáforo cuando es n/a", () => {
    render(
      <TripTrackingProgressStrip
        progress={{
          stopsTotal: 1,
          stopsCompleted: 0,
          percentComplete: 0,
          distancePlannedKm: null,
          distanceActualKm: null,
          estimatedArrival: null,
        }}
        tripStatus="scheduled"
        trafficLight="n/a"
      />,
    );

    expect(screen.getByText("Programado")).toBeInTheDocument();
    expect(
      screen.queryByText(trackingCopy.label.trafficLight.on_time),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(trackingCopy.label.trafficLight["n/a"]),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(trackingCopy.state.noEta)),
    ).toBeInTheDocument();
  });
});

describe("TripTrackingStopsCargosMasterDetail (F5.3 cabecera compacta)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
    status: "in_progress",
    actualArrival: new Date("2026-07-12T12:20:00.000Z"),
    estimatedArrival: new Date("2026-07-12T12:00:00.000Z"),
  });

  it("con compactDetailHeader no reedita badges/plan-real del riel", () => {
    render(
      <TripTrackingStopsCargosMasterDetail
        {...defaultProps}
        stops={[origin]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        showProgressStrip={false}
        showObjectiveHub={false}
        compactDetailHeader
      />,
    );

    expect(screen.getByText("Paradas y cargas")).toBeInTheDocument();
    // Lista master puede mostrar estado; el detail compacto no repite «En espera»/plan.
    const headings = screen.getAllByRole("heading", { name: /Bodega QRO|Parada 1/i });
    expect(headings.length).toBeGreaterThan(0);
  });
});

describe("TripTrackingNowPanel (layout A Operate)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
  });

  it("compone Qué sigue sin label Ahora; contacto en overflow (PD2/PD5)", async () => {
    const user = userEvent.setup();
    render(
      <TripTrackingNowPanel
        stops={[origin]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking
        onRegisterNote={vi.fn()}
        onRegisterIncident={vi.fn()}
        canRegisterNote
        canRegisterIncident
        contact={{
          driverName: "Ana Pérez",
          vehicleLabel: "U-12 · ABC-123",
          driverPhone: "+525551112233",
        }}
      />,
    );

    expect(
      screen.getByLabelText(trackingCopy.section.operate),
    ).toHaveAttribute("data-tracking-section", "operate");
    expect(screen.queryByText(trackingCopy.section.now)).not.toBeInTheDocument();
    expect(
      screen.queryByText(trackingCopy.hint.openIncidentTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: trackingCopy.action.closeIncident }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(trackingCopy.section.objective)).toBeInTheDocument();
    expect(screen.queryByText("Ana Pérez")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: trackingCopy.action.moreActions }),
    );
    expect(
      await screen.findByText(
        new RegExp(`${trackingCopy.label.operator}:\\s*Ana Pérez`),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`U-12 · ABC-123`))).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: trackingCopy.action.call }),
    ).toHaveAttribute("href", "tel:+525551112233");
    expect(screen.queryByText("Paradas y cargas")).not.toBeInTheDocument();
  });

  it("muestra Celular No capturado en overflow sin Llamar", async () => {
    const user = userEvent.setup();
    render(
      <TripTrackingNowPanel
        stops={[origin]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        onStartTrip={vi.fn()}
        contact={{
          driverName: "Ana Pérez",
          vehicleLabel: "U-12",
        }}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: trackingCopy.action.moreActions }),
    );
    expect(
      await screen.findByText(new RegExp(trackingCopy.label.mobileNotCaptured)),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: trackingCopy.action.call }),
    ).not.toBeInTheDocument();
  });

  it("muestra hint mid-trip PD12 en Operate", () => {
    const onGoToRouteTab = vi.fn();
    render(
      <TripTrackingNowPanel
        stops={[origin]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onGoToRouteTab={onGoToRouteTab}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: trackingCopy.hint.midTripRouteChanges,
      }),
    ).toBeInTheDocument();
  });
});

describe("TripTrackingIncidentStrip (F7.2 / D35)", () => {
  it("muestra franja compacta con Llamar y Cerrar", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <TripTrackingIncidentStrip
        summary="Pinchadura en km 120"
        callPhone="+525551112233"
        canClose
        onClose={onClose}
      />,
    );

    const strip = screen.getByRole("status", {
      name: trackingCopy.hint.openIncidentTitle,
    });
    expect(strip).toHaveAttribute("data-tracking-section", "incident-strip");
    expect(screen.getByText("Pinchadura en km 120")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: trackingCopy.action.callOperator }),
    ).toHaveAttribute("href", "tel:+525551112233");
    await user.click(
      screen.getByRole("button", { name: trackingCopy.action.closeIncident }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("TripTrackingObjectiveHub compact (overflow PD5 / D5)", () => {
  it("pone quick close en ⋯; un solo default (Marcar recogida) above-the-fold", async () => {
    const user = userEvent.setup();
    const onCargoAction = vi.fn();
    const originAtDock = stop({
      id: "s1",
      sequenceOrder: 1,
      stopType: [StopType.ORIGIN],
      locationName: "Bodega QRO",
      status: "in_progress",
      actualArrival: new Date("2026-07-12T10:00:00.000Z"),
    });
    const destination = stop({
      id: "s2",
      sequenceOrder: 2,
      stopType: [StopType.DESTINATION],
      locationName: "Cliente CDMX",
    });
    const pendingCargo = cargo({
      id: "c1",
      status: CargoStatus.PENDING,
      movements: [
        {
          id: "m1",
          movementType: "pickup",
          stopId: "s1",
          stopIndex: 1,
          completedAt: null,
          weight: null,
          units: null,
          notes: null,
        },
      ],
    });

    render(
      <TripTrackingObjectiveHub
        compact
        stops={[originAtDock, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[pendingCargo]}
        canOperateTracking
        canMutateCargo
        onQuickCloseTrip={vi.fn()}
        onCargoAction={onCargoAction}
        onGoToCargos={vi.fn()}
        cfdiEmissionIntent="emitir_cfdi"
      />,
    );

    expect(
      screen.queryByRole("button", { name: trackingCopy.action.quickClose }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Ver cargas/i }),
    ).not.toBeInTheDocument();
    const markPickup = screen.getByRole("button", {
      name: trackingCopy.action.markPickup,
    });
    expect(markPickup).toBeInTheDocument();
    expect(markPickup.className).toMatch(/bg-primary/);
    await user.click(markPickup);
    expect(onCargoAction).toHaveBeenCalledWith("c1", "pickup", "m1");

    await user.click(
      screen.getByRole("button", { name: trackingCopy.action.moreActions }),
    );
    expect(
      await screen.findByRole("menuitem", {
        name: trackingCopy.action.quickClose,
      }),
    ).toBeInTheDocument();
  });

  it("con N cargas pendientes lista mutaciones inline (un solo default)", async () => {
    const user = userEvent.setup();
    const onCargoAction = vi.fn();
    const originAtDock = stop({
      id: "s1",
      sequenceOrder: 1,
      stopType: [StopType.ORIGIN],
      locationName: "Bodega QRO",
      status: "in_progress",
      actualArrival: new Date("2026-07-12T10:00:00.000Z"),
    });
    const destination = stop({
      id: "s2",
      sequenceOrder: 2,
      stopType: [StopType.DESTINATION],
      locationName: "Cliente CDMX",
    });
    const cargos = [
      cargo({
        id: "c1",
        description: "Caja A",
        status: CargoStatus.PENDING,
        movements: [
          {
            id: "m1",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
      cargo({
        id: "c2",
        description: "Caja B",
        status: CargoStatus.PENDING,
        movements: [
          {
            id: "m2",
            movementType: "pickup",
            stopId: "s1",
            stopIndex: 1,
            completedAt: null,
            weight: null,
            units: null,
            notes: null,
          },
        ],
      }),
    ];

    render(
      <TripTrackingObjectiveHub
        compact
        stops={[originAtDock, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={cargos}
        canOperateTracking
        canMutateCargo
        onCargoAction={onCargoAction}
        cfdiEmissionIntent="emitir_cfdi"
      />,
    );

    expect(screen.getByText("Caja A")).toBeInTheDocument();
    expect(screen.getByText("Caja B")).toBeInTheDocument();
    const pickupButtons = screen.getAllByRole("button", {
      name: trackingCopy.action.markPickup,
    });
    expect(pickupButtons).toHaveLength(2);
    expect(pickupButtons[0]!.className).toMatch(/bg-primary/);
    expect(pickupButtons[1]!.className).not.toMatch(/bg-primary/);
    await user.click(pickupButtons[1]!);
    expect(onCargoAction).toHaveBeenCalledWith("c2", "pickup", "m2");
  });

  it("muestra quick close disabled en ⋯ (sin_cfdi sin carga activa)", async () => {
    const user = userEvent.setup();
    const destinationArrived = stop({
      id: "s2",
      sequenceOrder: 2,
      stopType: [StopType.DESTINATION],
      locationName: "Cliente CDMX",
      status: "in_progress",
      actualArrival: new Date("2026-07-12T16:00:00.000Z"),
    });
    const originDone = stop({
      id: "s1",
      sequenceOrder: 1,
      stopType: [StopType.ORIGIN],
      locationName: "Bodega QRO",
      status: "completed",
      actualArrival: new Date("2026-07-12T10:00:00.000Z"),
      actualDeparture: new Date("2026-07-12T10:30:00.000Z"),
    });

    render(
      <TripTrackingObjectiveHub
        compact
        stops={[originDone, destinationArrived]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        canOperateTracking
        onCloseTrip={vi.fn()}
        onQuickCloseTrip={vi.fn()}
        cfdiEmissionIntent="sin_cfdi_efectivo"
      />,
    );

    await user.click(
      screen.getByRole("button", { name: trackingCopy.action.moreActions }),
    );
    const quickClose = await screen.findByRole("menuitem", {
      name: new RegExp(trackingCopy.action.quickClose),
    });
    expect(quickClose).toHaveAttribute("data-disabled");
  });

  it("defiere apertura de QuickClose desde ⋯ (sheet-from-menu-focus)", async () => {
    const user = userEvent.setup();
    const onQuickCloseTrip = vi.fn();
    const deferred: Array<() => void> = [];
    const realSetTimeout = window.setTimeout.bind(window);
    // Solo retiene el tick de openSheetFromMenu(onQuickCloseTrip); el resto
    // (Radix / userEvent) sigue en timers reales para no colgar el click.
    const setTimeoutSpy = vi
      .spyOn(window, "setTimeout")
      .mockImplementation(((
        handler: TimerHandler,
        timeout?: number,
        ...args: unknown[]
      ) => {
        if (timeout === 0 && handler === onQuickCloseTrip) {
          deferred.push(onQuickCloseTrip);
          return 0 as unknown as ReturnType<typeof setTimeout>;
        }
        return realSetTimeout(
          handler as never,
          timeout as never,
          ...(args as never[]),
        );
      }) as typeof setTimeout);

    try {
      const destinationArrived = stop({
        id: "s2",
        sequenceOrder: 2,
        stopType: [StopType.DESTINATION],
        locationName: "Cliente CDMX",
        status: "in_progress",
        actualArrival: new Date("2026-07-12T16:00:00.000Z"),
      });
      const originDone = stop({
        id: "s1",
        sequenceOrder: 1,
        stopType: [StopType.ORIGIN],
        locationName: "Bodega QRO",
        status: "completed",
        actualArrival: new Date("2026-07-12T10:00:00.000Z"),
        actualDeparture: new Date("2026-07-12T10:30:00.000Z"),
      });

      render(
        <TripTrackingObjectiveHub
          compact
          stops={[originDone, destinationArrived]}
          tripStatus={TripStatus.IN_PROGRESS}
          cargos={[]}
          canOperateTracking
          onCloseTrip={vi.fn()}
          onQuickCloseTrip={onQuickCloseTrip}
          cfdiEmissionIntent="emitir_cfdi"
        />,
      );

      await user.click(
        screen.getByRole("button", { name: trackingCopy.action.moreActions }),
      );
      await user.click(
        await screen.findByRole("menuitem", {
          name: trackingCopy.action.quickClose,
        }),
      );
      expect(onQuickCloseTrip).not.toHaveBeenCalled();
      expect(deferred).toHaveLength(1);
      deferred[0]!();
      expect(onQuickCloseTrip).toHaveBeenCalledTimes(1);
    } finally {
      setTimeoutSpy.mockRestore();
    }
  });

  it("restaura microcopy de transición bajo CTA primario (PD3)", () => {
    const origin = stop({
      id: "s1",
      sequenceOrder: 1,
      stopType: [StopType.ORIGIN],
      locationName: "Bodega QRO",
    });
    const destination = stop({
      id: "s2",
      sequenceOrder: 2,
      stopType: [StopType.DESTINATION],
      locationName: "Cliente CDMX",
    });

    render(
      <TripTrackingObjectiveHub
        compact
        stops={[origin, destination]}
        tripStatus={TripStatus.SCHEDULED}
        cargos={[]}
        canOperateTracking
        onStartTrip={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: trackingCopy.action.start }),
    ).toBeInTheDocument();
    expect(screen.getByText(STOP_TRANSITION_COPY.dispatch)).toBeInTheDocument();
  });
});

describe("TripTrackingItineraryRail (F6/F7)", () => {
  const origin = stop({
    id: "s1",
    sequenceOrder: 1,
    stopType: [StopType.ORIGIN],
    locationName: "Bodega QRO",
    status: "in_progress",
    actualArrival: new Date("2026-07-12T10:00:00.000Z"),
  });
  const destination = stop({
    id: "s2",
    sequenceOrder: 2,
    stopType: [StopType.DESTINATION],
    locationName: "Cliente CDMX",
  });

  it("notifica selección; el padre decide Sheet solo si es current", async () => {
    const user = userEvent.setup();
    const onSelectStop = vi.fn();

    render(
      <TripTrackingItineraryRail
        stops={[origin, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
        onSelectStop={onSelectStop}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Parada 2|Cliente CDMX/i }));
    expect(onSelectStop).toHaveBeenCalledWith("s2");
    await user.click(screen.getByRole("button", { name: /Parada 1|Bodega QRO/i }));
    expect(onSelectStop).toHaveBeenCalledWith("s1");
  });

  it("con N≤3 usa modo track (F7.4)", () => {
    const { container } = render(
      <TripTrackingItineraryRail
        stops={[origin, destination]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
      />,
    );
    expect(
      container.querySelector("[data-tracking-rail-mode='track']"),
    ).toBeTruthy();
  });

  it("con N≥4 usa modo scroll (F7.4)", () => {
    const { container } = render(
      <TripTrackingItineraryRail
        stops={[
          origin,
          stop({
            id: "s2w",
            sequenceOrder: 2,
            stopType: [StopType.WAYPOINT],
            locationName: "Escala A",
          }),
          stop({
            id: "s3w",
            sequenceOrder: 3,
            stopType: [StopType.WAYPOINT],
            locationName: "Escala B",
          }),
          stop({
            id: "s4",
            sequenceOrder: 4,
            stopType: [StopType.DESTINATION],
            locationName: "Destino",
          }),
        ]}
        tripStatus={TripStatus.IN_PROGRESS}
        cargos={[]}
      />,
    );
    expect(
      container.querySelector("[data-tracking-rail-mode='scroll']"),
    ).toBeTruthy();
  });
});
