import { useState } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import {
  TripStatus,
  type Trip,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import { deepToSnake } from "@shared/api";
import { tripDetailCopy } from "../../copy";
import { cfdiEmissionIntentCopy } from "../../copy/cfdiEmissionIntentCopy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import type { TripCargoFormValues } from "../../pages/create/components/validation";
import { TripDetailCargoTab } from "./TripDetailCargoTab";

const mutateAddAsync = vi.fn();
const mutateUpdateAsync = vi.fn();
const mutateDelete = vi.fn();
const mutateReassignAsync = vi.fn();
const mutateAddMovementAsync = vi.fn();

const { mockUseVehicle, mockHasPermission, mockUseRole, mockLinkedInvoices } =
  vi.hoisted(() => ({
    mockUseVehicle: vi.fn(() => ({
      data: undefined as
        | {
            unitNumber: string;
            brand: string;
            model: string;
            capacities: { loadCapacity: number | null };
          }
        | undefined,
      isLoading: false,
    })),
    mockHasPermission: vi.fn((module: string, action: string) => {
      if (module === "trips" && action === "delete") return true;
      return true;
    }),
    mockUseRole: vi.fn(() => "admin"),
    mockLinkedInvoices: vi.fn(() => ({
      data: [] as Array<{
        id: string;
        status: string;
        billingScope: string;
        serie: string;
        folio: number;
        createdAt: string;
      }>,
      isLoading: false,
    })),
  }));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
  useMediaQuery: () => false,
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: mockHasPermission }),
  useRole: () => mockUseRole(),
}));

vi.mock("@features/vehicles", () => ({
  useVehicle: (...args: unknown[]) => mockUseVehicle(...args),
}));

vi.mock("@features/trips/application", () => ({
  CargoError: class CargoError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
      this.name = "CargoError";
    }
  },
  useAddCargo: () => ({
    mutate: vi.fn(),
    mutateAsync: mutateAddAsync,
    isPending: false,
  }),
  useUpdateCargo: () => ({
    mutate: vi.fn(),
    mutateAsync: mutateUpdateAsync,
    isPending: false,
  }),
  useDeleteCargo: () => ({ mutate: mutateDelete, isPending: false }),
  useAddCargoMovement: () => ({
    mutate: vi.fn(),
    mutateAsync: mutateAddMovementAsync,
    isPending: false,
  }),
  useReassignCargoMovementStop: () => ({
    mutate: vi.fn(),
    mutateAsync: mutateReassignAsync,
    isPending: false,
  }),
  useTripLinkedInvoices: () => mockLinkedInvoices(),
  useCreateCargoFiscal: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  usePatchCargoFiscal: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useTripChange: () => ({
    engineOn: false,
    dialog: {
      open: false,
      kind: "schedule",
      diffs: [],
      preview: null,
      previewFailed: false,
      requiresReason: false,
      reason: "",
      confirming: false,
      reasonError: null,
    },
    run: async (request: {
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    }) => {
      await request.execute({});
      return true;
    },
    confirm: vi.fn(),
    cancel: vi.fn(),
    setReason: vi.fn(),
    invalidate: vi.fn(),
    snapshot: vi.fn(),
  }),
}));

vi.mock("../trip-change", () => ({
  TripChangeConfirmDialog: () => null,
  TripChangeControlBanner: ({
    trip: bannerTrip,
  }: {
    trip?: { changePolicy?: { invoice?: { state?: string } } | null };
  }) =>
    bannerTrip?.changePolicy?.invoice?.state === "stamping" ? (
      <div data-testid="trip-change-stamping-banner">Factura en proceso</div>
    ) : null,
}));

vi.mock("../trip-fiscal/CargoFiscalCorrectionSheet", () => ({
  CargoFiscalCorrectionSheet: ({
    open,
    intent,
  }: {
    open: boolean;
    intent: string;
  }) =>
    open ? <div data-testid="cargo-fiscal-sheet">{intent}</div> : null,
}));

vi.mock("../../pages/create/components/CargoMovementSheet", () => ({
  CargoMovementSheet: ({
    open,
    initialValues,
    editingIndex,
    deliveriesReadOnly,
    allowAddDelivery,
    inProgressFiscalCorrection,
    inProgressCorrectionAllowed,
    availablePickupStops,
    onPickupStopChange,
    vehicleCapacityKg,
    onSubmit,
  }: {
    open: boolean;
    initialValues: { description?: string; satProductCode?: string } | null;
    editingIndex: number | null;
    deliveriesReadOnly?: boolean;
    allowAddDelivery?: boolean;
    inProgressFiscalCorrection?: boolean;
    inProgressCorrectionAllowed?: boolean;
    availablePickupStops?: Array<{ index: number; locationName?: string }>;
    onPickupStopChange?: (stop: {
      index: number;
      address: string;
      city: string;
    }) => void;
    vehicleCapacityKg?: number | null;
    onSubmit: (
      values: TripCargoFormValues,
      editingIndex: number | null,
      options?: { keepOpen?: boolean },
    ) => void | Promise<void>;
  }) => {
    const [draft, setDraft] = useState("");
    return open ? (
      <div data-testid="cargo-movement-sheet">
        <input
          data-testid="sheet-draft"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <span data-testid="sheet-mode">
          {editingIndex !== null ? "edit" : "create"}
        </span>
        <span data-testid="sheet-deliveries-readonly">
          {deliveriesReadOnly ? "readonly" : "editable"}
        </span>
        <span data-testid="sheet-allow-add-delivery">
          {allowAddDelivery ? "allow" : "deny"}
        </span>
        <span data-testid="sheet-in-progress-fiscal">
          {inProgressFiscalCorrection ? "on" : "off"}
        </span>
        <span data-testid="sheet-in-progress-correction-allowed">
          {inProgressCorrectionAllowed ? "on" : "off"}
        </span>
        <span data-testid="sheet-pickup-options">
          {availablePickupStops?.length ?? 0}
        </span>
        <span data-testid="sheet-vehicle-capacity">
          {vehicleCapacityKg == null ? "null" : String(vehicleCapacityKg)}
        </span>
        {onPickupStopChange && (availablePickupStops?.length ?? 0) > 1 ? (
          <button
            type="button"
            data-testid="sheet-change-pickup"
            onClick={() =>
              onPickupStopChange({
                index: 1,
                address: "Escala",
                city: "Querétaro",
              })
            }
          >
            change-pickup
          </button>
        ) : null}
        <span data-testid="sheet-description">
          {initialValues?.description ?? ""}
        </span>
        <span data-testid="sheet-sat">
          {initialValues?.satProductCode ?? ""}
        </span>
        <button
          type="button"
          data-testid="sheet-submit-create"
          onClick={() =>
            void onSubmit(
              {
                description: "Harina y productos de molinos",
                satProductCode: "50221300",
                satProductDescription: "Harina y productos de molinos",
                satUnitCode: "X8A",
                satUnitName: "Pallet de madera",
                currency: "MXN",
                weight: 20000,
                units: 20,
                weightInKg: 20000,
                hazardousMaterial: false,
                requiresHazmat: false,
                isInsured: false,
                sectorRequirements: {},
                movements: [{ stopIndex: 0, movementType: "pickup" }],
              } as TripCargoFormValues,
              null,
            )
          }
        >
          Submit create
        </button>
        <button
          type="button"
          data-testid="sheet-submit-edit"
          onClick={() =>
            void onSubmit(
              {
                description: "Tarimas de acero",
                satProductCode: "50192100",
                satUnitCode: "H87",
                satUnitName: "Pieza",
                currency: "MXN",
                weight: 200,
                units: 4,
                weightInKg: 200,
                hazardousMaterial: false,
                requiresHazmat: false,
                isInsured: false,
                sectorRequirements: {},
                movements: [{ stopIndex: 0, movementType: "pickup" }],
              } as TripCargoFormValues,
              0,
            )
          }
        >
          Submit edit
        </button>
        <button
          type="button"
          data-testid="sheet-submit-edit-with-new-delivery"
          onClick={() =>
            void onSubmit(
              {
                description: "Tarimas de acero",
                satProductCode: "50192100",
                satUnitCode: "H87",
                satUnitName: "Pieza",
                currency: "MXN",
                weight: 200,
                units: 4,
                weightInKg: 200,
                hazardousMaterial: false,
                requiresHazmat: false,
                isInsured: false,
                sectorRequirements: {},
                movements: [
                  { stopIndex: 0, movementType: "pickup" },
                  {
                    stopIndex: 2,
                    movementType: "delivery",
                    weight: 100,
                    units: 2,
                  },
                ],
              } as TripCargoFormValues,
              0,
            )
          }
        >
          Submit edit with delivery
        </button>
        <button
          type="button"
          data-testid="sheet-submit-edit-qty"
          onClick={() =>
            void onSubmit(
              {
                description: "Tarimas de acero",
                satProductCode: "50192100",
                satUnitCode: "H87",
                satUnitName: "Pieza",
                currency: "MXN",
                weight: 200,
                units: 4,
                weightInKg: 200,
                hazardousMaterial: false,
                requiresHazmat: false,
                isInsured: false,
                sectorRequirements: {},
                movements: [
                  { stopIndex: 0, movementType: "pickup" },
                  {
                    stopIndex: 1,
                    movementType: "delivery",
                    weight: 200,
                    units: 4,
                  },
                ],
              } as TripCargoFormValues,
              0,
            )
          }
        >
          Submit edit qty
        </button>
        <button
          type="button"
          data-testid="sheet-submit-edit-inherit-empty-qty"
          onClick={() =>
            void onSubmit(
              {
                description: "Tarimas de acero",
                satProductCode: "50192100",
                satUnitCode: "H87",
                satUnitName: "Pieza",
                currency: "MXN",
                weight: 200,
                units: 4,
                weightInKg: 200,
                hazardousMaterial: false,
                requiresHazmat: false,
                isInsured: false,
                sectorRequirements: {},
                movements: [
                  { stopIndex: 0, movementType: "pickup" },
                  { stopIndex: 1, movementType: "delivery" },
                ],
              } as TripCargoFormValues,
              0,
            )
          }
        >
          Submit edit inherit
        </button>
      </div>
    ) : null;
  },
}));

const copy = tripDetailCopy.cargo;

const pickupStop = {
  id: "st-1",
  stopType: ["pickup"],
  address: "Bodega 1",
  city: "Monterrey",
  state: "NL",
  locationName: "Bodega",
  sequenceOrder: 0,
} as TripStop;

const sampleCargo = {
  id: "cargo-1",
  description: "Tarimas de acero",
  status: "pending",
  weight: 200,
  weightInKg: 200,
  units: 4,
  declaredValue: 1000,
  satProductCode: "50192100",
  satUnitCode: "H87",
  satUnitName: "Pieza",
  aseguraCarga: "Qualitas",
  polizaCarga: "POL-1",
  hazardousMaterial: false,
  requiresHazmat: false,
  movements: [
    {
      id: "mov-pickup-1",
      stopId: "st-1",
      stopIndex: 0,
      movementType: "pickup",
      weight: 200,
      units: 4,
      completedAt: null,
      notes: null,
    },
  ],
  notes: null,
  client: undefined,
  pickedUpAt: null,
  deliveredAt: null,
  volume: null,
} as TripCargo;

describe("TripDetailCargoTab", () => {
  beforeEach(() => {
    mutateAddAsync.mockReset();
    mutateUpdateAsync.mockReset();
    mutateReassignAsync.mockReset();
    mutateAddMovementAsync.mockReset();
    mutateDelete.mockClear();
    mutateAddAsync.mockResolvedValue({});
    mutateUpdateAsync.mockResolvedValue({});
    mutateReassignAsync.mockResolvedValue({});
    mutateAddMovementAsync.mockResolvedValue({});
    mockHasPermission.mockReset();
    mockHasPermission.mockImplementation((module: string, action: string) => {
      if (module === "trips" && action === "delete") return true;
      return true;
    });
    mockUseRole.mockReset();
    mockUseRole.mockReturnValue("admin");
    mockLinkedInvoices.mockReset();
    mockLinkedInvoices.mockReturnValue({ data: [], isLoading: false });
    mockUseVehicle.mockReset();
    mockUseVehicle.mockReturnValue({ data: undefined, isLoading: false });
  });

  it("shows empty without pickup and no add-cargo CTA", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[]}
          orderedStops={[]}
          pickupStops={[]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(copy.state.emptyNoPickupTitle)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.action.addCargo }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.action.goToRoute }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/edición completa/i)).not.toBeInTheDocument();
  });

  it("shows add-cargo CTA when a pickup stop exists", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", { name: copy.action.addCargo }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.state.emptyDescription)).toBeInTheDocument();
    expect(copy.state.emptyDescription).not.toMatch(/timbrar|carta porte|sat/i);
  });

  it("shows sin_cfdi empty advisory when emission intent is sin_cfdi_efectivo", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.SCHEDULED}
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          cfdiEmissionIntent="sin_cfdi_efectivo"
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(cfdiEmissionIntentCopy.cargoGate.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(cfdiEmissionIntentCopy.cargoGate.emptyBody),
    ).toBeInTheDocument();
    expect(
      screen.getByText(cfdiEmissionIntentCopy.cargoGate.emptyHint),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.state.emptyDescription)).not.toBeInTheDocument();
  });

  it.each([
    ["driver", false],
    ["client", true],
    ["dispatcher", true],
  ])("HS-61: valor declarado con rol %s", (role, visible) => {
    mockUseRole.mockReturnValue(role);
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.queryAllByText(copy.label.insuranceValue)).toHaveLength(
      visible ? 1 : 0,
    );
    expect(screen.getByText("POL-1")).toBeInTheDocument();
  });

  it("opens edit sheet from read panel with deliveries editable", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("Tarimas de acero").length).toBeGreaterThan(0);
    expect(screen.queryByText(/50192100/)).not.toBeInTheDocument();
    expect(screen.queryByText(/H87/)).not.toBeInTheDocument();
    // Insurance is on the read panel when insured — not SAT codes
    expect(screen.queryByText(/50192100|ClaveProdServ|CFDI/i)).not.toBeInTheDocument();
    expect(
      screen.getAllByText(copy.format.tableFooterPrimary(1, 4, 200)).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(copy.section.route).length).toBeGreaterThan(0);
    expect(screen.getByText(copy.section.quantities)).toBeInTheDocument();
    expect(screen.getByText(copy.format.weightKg(200))).toBeInTheDocument();
    expect(screen.getAllByText(copy.format.unitsCount(4)).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(copy.hint.list)).toBeInTheDocument();
    expect(screen.getByText(copy.hint.statusInTracking)).toBeInTheDocument();
    expect(screen.getByText(copy.summary.yardHint)).toBeInTheDocument();
    expect(screen.queryByText(copy.section.list)).toBeInTheDocument();
    expect(screen.queryByText(/Por estado/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("trip-cargo-summary-strip")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );

    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-mode")).toHaveTextContent("edit");
    expect(screen.getByTestId("sheet-deliveries-readonly")).toHaveTextContent(
      "editable",
    );
    expect(screen.getByTestId("sheet-description")).toHaveTextContent(
      "Tarimas de acero",
    );
    expect(screen.getByTestId("sheet-sat")).toHaveTextContent("50192100");
  });

  it("submits create cargo with stopId from orderedStops and editable deliveries", async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.addCargo }),
    );
    expect(screen.getByTestId("sheet-deliveries-readonly")).toHaveTextContent(
      "editable",
    );
    await user.click(screen.getByTestId("sheet-submit-create"));

    await waitFor(() => {
      expect(mutateAddAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateAddAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Harina y productos de molinos",
        movements: [
          expect.objectContaining({
            stopIndex: 0,
            movementType: "pickup",
            stopId: "st-1",
          }),
        ],
      }),
    );
  });

  it("C6: POSTs pickup when editing cargo without pickup movement (T-SC2)", async () => {
    const user = userEvent.setup();
    const cargoWithoutPickup: TripCargo = {
      ...sampleCargo,
      id: "cargo-no-pickup",
      movements: [],
    };

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[cargoWithoutPickup]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    await user.click(screen.getByTestId("sheet-submit-edit"));

    await waitFor(() => {
      expect(mutateAddMovementAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateAddMovementAsync).toHaveBeenCalledWith({
      cargoId: "cargo-no-pickup",
      data: {
        stopId: "st-1",
        stopIndex: 0,
        movementType: "pickup",
      },
    });
    expect(mutateReassignAsync).not.toHaveBeenCalled();
    expect(mutateUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it("passes pickup options in edit and PATCHes reassign before PUT update", async () => {
    const user = userEvent.setup();
    const waypointPickup = {
      id: "st-wp",
      stopType: ["waypoint", "pickup"],
      address: "Escala 1",
      city: "Querétaro",
      state: "QUE",
      locationName: "Escala Norte",
      sequenceOrder: 1,
    } as TripStop;
    const destination = {
      id: "st-dest",
      stopType: ["destination", "delivery"],
      address: "CEDIS",
      city: "Monterrey",
      state: "NL",
      locationName: "Destino",
      sequenceOrder: 2,
    } as TripStop;

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop, waypointPickup, destination]}
          pickupStops={[pickupStop, waypointPickup]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );

    expect(screen.getByTestId("sheet-pickup-options")).toHaveTextContent("2");
    await user.click(screen.getByTestId("sheet-change-pickup"));
    await user.click(screen.getByTestId("sheet-submit-edit"));

    await waitFor(() => {
      expect(mutateReassignAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateReassignAsync).toHaveBeenCalledWith({
      cargoId: "cargo-1",
      movementId: "mov-pickup-1",
      data: { stopId: "st-wp", stopIndex: 1 },
    });
    expect(mutateUpdateAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("sheet-in-progress-fiscal")).toHaveTextContent(
      "off",
    );
    const draftUpdate = mutateUpdateAsync.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(draftUpdate.data).toHaveProperty("currency");
    expect(draftUpdate.data).toHaveProperty("declaredValue");
    expect(draftUpdate.data).toHaveProperty("notes");
    expect(draftUpdate.data).toHaveProperty("specialInstructions");
  });

  it("shows meta without captured weight when cargos have zero kg", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[
            {
              ...sampleCargo,
              weight: 0,
              weightInKg: 0,
              units: null,
            },
          ]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(copy.format.tableFooterPrimary(1, 0, 0)),
    ).toBeInTheDocument();
    expect(copy.format.tableFooterPrimary(1, 0, 0)).toContain(
      "sin peso capturado",
    );
  });

  it("shows Operate summary strip and wires vehicleCapacityKg to the sheet", async () => {
    const user = userEvent.setup();
    mockUseVehicle.mockReturnValue({
      data: {
        unitNumber: "ECO-1",
        brand: "Kenworth",
        model: "T680",
        capacities: { loadCapacity: 20 },
      },
      isLoading: false,
    });

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          vehicleId="veh-1"
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("trip-cargo-summary-strip")).toBeInTheDocument();
    expect(screen.getByText(copy.capacity.title)).toBeInTheDocument();
    expect(
      screen.getByText(
        copy.summary.loadedOfCapacityKg(
          (200).toLocaleString("es-MX"),
          (20_000).toLocaleString("es-MX"),
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.summary.percentOfCapacity(1, "ECO-1")),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.hint.appendOnlyBanner)).toBeInTheDocument();
    expect(screen.getByText(copy.summary.yardHint)).toBeInTheDocument();
    expect(screen.getByText(copy.section.detail)).toBeInTheDocument();

    // Header + posible CTA del alert «Falta entrega» (F4) comparten label.
    await user.click(
      screen.getAllByRole("button", { name: copy.action.addCargo })[0]!,
    );
    expect(screen.getByTestId("sheet-vehicle-capacity")).toHaveTextContent(
      "20000",
    );
    expect(
      screen.getByTestId("sheet-in-progress-correction-allowed"),
    ).toHaveTextContent("off");
  });

  it("does not warn about missing delivery when cargo is already delivered", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.COMPLETED}
          cargos={[
            {
              ...sampleCargo,
              status: "delivered",
              deliveredAt: "2026-10-15T18:00:00.000Z",
            },
          ]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText(copy.alert.noDeliveryTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(copy.alert.noDeliveryBody(1)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(copy.state.missingDelivery, { exact: true }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(copy.state.missingDeliveryHistorical),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.hint.statusInTracking)).toBeInTheDocument();
    expect(screen.getAllByText("Entregada").length).toBeGreaterThan(0);
  });

  it("uses readonly over-capacity hint when the trip is completed", () => {
    mockUseVehicle.mockReturnValue({
      data: {
        unitNumber: "ECO-1",
        brand: "Kenworth",
        model: "T680",
        capacities: { loadCapacity: 20 },
      },
      isLoading: false,
    });

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.COMPLETED}
          cargos={[
            {
              ...sampleCargo,
              weight: 25_000,
              weightInKg: 25_000,
            },
          ]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          vehicleId="veh-1"
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(copy.capacity.overCapacityHintReadonly),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(copy.capacity.overCapacityHint),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("trip-cargo-summary-weight")).toBeInTheDocument();
  });

  it("hides Eliminar when trips.delete is denied (Opción A)", () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        !(module === "trips" && action === "delete"),
    );

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", { name: copy.action.editCargo }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.action.removeCargo }),
    ).not.toBeInTheDocument();
  });

  it("denies Agregar entrega in edit when only 1 unload stop", async () => {
    const user = userEvent.setup();
    const destination = {
      id: "st-dest",
      stopType: ["destination"],
      address: "Cliente",
      city: "GDL",
      locationName: "Destino",
      sequenceOrder: 1,
    } as TripStop;

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop, destination]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    expect(screen.getByTestId("sheet-allow-add-delivery")).toHaveTextContent(
      "deny",
    );
  });

  it("PATCHes delivery qty on same-stop edit (F2)", async () => {
    const user = userEvent.setup();
    const destination = {
      id: "st-dest",
      stopType: ["destination", "delivery"],
      address: "CEDIS",
      city: "Monterrey",
      state: "NL",
      locationName: "Destino",
      sequenceOrder: 1,
    } as TripStop;
    const cargoWithEmptyDelivery: TripCargo = {
      ...sampleCargo,
      movements: [
        ...(sampleCargo.movements ?? []),
        {
          id: "mov-delivery-1",
          stopId: "st-dest",
          stopIndex: 1,
          movementType: "delivery",
          weight: null,
          units: null,
          completedAt: null,
          notes: null,
        },
      ],
    };

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[cargoWithEmptyDelivery]}
          orderedStops={[pickupStop, destination]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    await user.click(screen.getByTestId("sheet-submit-edit-qty"));

    await waitFor(() => {
      expect(mutateReassignAsync).toHaveBeenCalledWith({
        cargoId: "cargo-1",
        movementId: "mov-delivery-1",
        data: { weight: 200, units: 4 },
      });
    });
    expect(mutateUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it("D-F7-8: inherits empty single delivery qty and PATCHes on edit", async () => {
    const user = userEvent.setup();
    const destination = {
      id: "st-dest",
      stopType: ["destination", "delivery"],
      address: "CEDIS",
      city: "Monterrey",
      state: "NL",
      locationName: "Destino",
      sequenceOrder: 1,
    } as TripStop;
    const cargoWithEmptyDelivery: TripCargo = {
      ...sampleCargo,
      movements: [
        ...(sampleCargo.movements ?? []),
        {
          id: "mov-delivery-1",
          stopId: "st-dest",
          stopIndex: 1,
          movementType: "delivery",
          weight: null,
          units: null,
          completedAt: null,
          notes: null,
        },
      ],
    };

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[cargoWithEmptyDelivery]}
          orderedStops={[pickupStop, destination]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    await user.click(screen.getByTestId("sheet-submit-edit-inherit-empty-qty"));

    await waitFor(() => {
      expect(mutateReassignAsync).toHaveBeenCalledWith({
        cargoId: "cargo-1",
        movementId: "mov-delivery-1",
        data: { weight: 200, units: 4 },
      });
    });
  });

  it("allows Agregar entrega in edit with ≥2 unload stops and POSTs new delivery", async () => {
    const user = userEvent.setup();
    const waypointDelivery = {
      id: "st-wp",
      stopType: ["waypoint", "delivery"],
      address: "Escala",
      city: "QRO",
      locationName: "Escala",
      sequenceOrder: 1,
    } as TripStop;
    const destination = {
      id: "st-dest",
      stopType: ["destination"],
      address: "Cliente",
      city: "GDL",
      locationName: "Destino",
      sequenceOrder: 2,
    } as TripStop;

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.DRAFT}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop, waypointDelivery, destination]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    expect(screen.getByTestId("sheet-allow-add-delivery")).toHaveTextContent(
      "allow",
    );

    await user.click(
      screen.getByTestId("sheet-submit-edit-with-new-delivery"),
    );

    await waitFor(() => {
      expect(mutateAddMovementAsync).toHaveBeenCalledWith({
        cargoId: "cargo-1",
        data: expect.objectContaining({
          stopId: "st-dest",
          stopIndex: 2,
          movementType: "delivery",
          weight: 100,
          units: 2,
        }),
      });
    });
    expect(mutateUpdateAsync).toHaveBeenCalled();
  });

  it("C2 completed vacío: CTA Agregar carga abre sheet fiscal", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.COMPLETED}
          tripUpdatedAt="2026-01-01T00:00:00.000Z"
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(tripFiscalCopy.postClose.emptyCompleted.title),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: tripFiscalCopy.postClose.emptyCompleted.cta,
      }),
    );
    expect(screen.getByTestId("cargo-fiscal-sheet")).toHaveTextContent(
      "create",
    );
  });

  it("C2 completed con carga: Corregir carga abre sheet fiscal; sin Eliminar", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.COMPLETED}
          tripUpdatedAt="2026-01-01T00:00:00.000Z"
          cargos={[
            {
              ...sampleCargo,
              status: "delivered",
              deliveredAt: "2026-10-15T18:00:00.000Z",
            },
          ]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: copy.action.removeCargo }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: tripFiscalCopy.postClose.correctCargo.title,
      }),
    );
    expect(screen.getByTestId("cargo-fiscal-sheet")).toHaveTextContent("edit");
  });

  it.each(["returned", "cancelled"] as const)(
    "M-5: completado con carga %s: no ofrece Corregir carga (la API responde CARGO_NOT_CORRECTABLE)",
    (status) => {
      render(
        <MemoryRouter>
          <TripDetailCargoTab
            tripId="trip-1"
            tripStatus={TripStatus.COMPLETED}
            tripUpdatedAt="2026-01-01T00:00:00.000Z"
            cargos={[{ ...sampleCargo, status }]}
            orderedStops={[pickupStop]}
            pickupStops={[pickupStop]}
            isLoading={false}
            isError={false}
            canEditStructural={false}
            onRetry={() => undefined}
          />
        </MemoryRouter>,
      );

      expect(
        screen.queryByRole("button", {
          name: tripFiscalCopy.postClose.correctCargo.title,
        }),
      ).not.toBeInTheDocument();
    },
  );

  it("C2 completed sin trips_fiscal_edit: no muestra acciones post-cierre", () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        !(module === "trips_fiscal_edit" && action === "execute"),
    );

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.COMPLETED}
          cargos={[]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", {
        name: tripFiscalCopy.postClose.emptyCompleted.cta,
      }),
    ).not.toBeInTheDocument();
  });

  it("E-2: INVOICE_STAMPING deja Agregar/Editar/Quitar visibles deshabilitados + banner", async () => {
    const user = userEvent.setup();
    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.SCHEDULED}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "stamping",
                  stampingState: "in_progress",
                },
                types: {
                  cargo: blocked,
                  fleet: blocked,
                  schedule: blocked,
                  route_type: blocked,
                  rate: blocked,
                  route_replace: blocked,
                  route_replan: blocked,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByTestId("trip-change-stamping-banner"),
    ).toBeInTheDocument();
    const add = screen.getByRole("button", { name: copy.action.addCargo });
    expect(add).toBeDisabled();
    await user.click(add);
    expect(screen.queryByTestId("cargo-movement-sheet")).not.toBeInTheDocument();

    const edit = screen.getByRole("button", { name: copy.action.editCargo });
    expect(edit).toBeDisabled();
    await user.click(edit);
    expect(screen.queryByTestId("cargo-movement-sheet")).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: copy.action.removeCargo }),
    ).toBeDisabled();
  });

  it("G-2: En Ruta + motor + cargo allowed muestra Corregir carga y Quitar; sin banner de solo alta", async () => {
    const user = userEvent.setup();
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "none",
                  stampingState: null,
                },
                types: {
                  cargo: allowed,
                  fleet: allowed,
                  schedule: allowed,
                  route_type: allowed,
                  rate: allowed,
                  route_replace: {
                    ...allowed,
                    outcome: "blocked",
                    requiresReason: false,
                    reasonCode: "TRIP_STATUS_NOT_ALLOWED",
                  },
                  route_replan: allowed,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText(copy.hint.appendOnlyBanner),
    ).not.toBeInTheDocument();
    const correct = screen.getByRole("button", {
      name: tripChangeCopy.control.correctCargo,
    });
    expect(correct).toBeEnabled();
    expect(
      screen.getByRole("button", { name: tripChangeCopy.control.removeCargo }),
    ).toBeEnabled();

    await user.click(correct);
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-mode")).toHaveTextContent("edit");
    expect(screen.getByTestId("sheet-in-progress-fiscal")).toHaveTextContent(
      "on",
    );
    expect(
      screen.getByTestId("sheet-in-progress-correction-allowed"),
    ).toHaveTextContent("on");
  });

  it("m27: En Ruta + motor, alta enciende la regla de corrección en la hoja", async () => {
    const user = userEvent.setup();
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "none",
                  stampingState: null,
                },
                types: {
                  cargo: allowed,
                  fleet: allowed,
                  schedule: allowed,
                  route_type: allowed,
                  rate: allowed,
                  route_replace: {
                    ...allowed,
                    outcome: "blocked",
                    requiresReason: false,
                    reasonCode: "TRIP_STATUS_NOT_ALLOWED",
                  },
                  route_replan: allowed,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText(copy.hint.appendOnlyBanner),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getAllByRole("button", { name: copy.action.addCargo })[0]!,
    );
    expect(screen.getByTestId("sheet-mode")).toHaveTextContent("create");
    expect(screen.getByTestId("sheet-in-progress-fiscal")).toHaveTextContent(
      "off",
    );
    expect(
      screen.getByTestId("sheet-in-progress-correction-allowed"),
    ).toHaveTextContent("on");
  });

  it("G-2: En Ruta + motor, carga recogida corrige y deja Quitar deshabilitado", () => {
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "none",
                  stampingState: null,
                },
                types: {
                  cargo: allowed,
                  fleet: allowed,
                  schedule: allowed,
                  route_type: allowed,
                  rate: allowed,
                  route_replace: {
                    ...allowed,
                    outcome: "blocked",
                    requiresReason: false,
                    reasonCode: "TRIP_STATUS_NOT_ALLOWED",
                  },
                  route_replan: allowed,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[
            {
              ...sampleCargo,
              status: "in_transit",
              pickedUpAt: "2026-05-28T08:00:00.000Z",
            },
          ]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", {
        name: tripChangeCopy.control.correctCargo,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: tripChangeCopy.blocked.cargoPickedUp,
      }),
    ).toBeDisabled();
  });

  it("M17: En Ruta + INVOICE_STAMPING deja Agregar/Corregir/Quitar visibles y deshabilitados", async () => {
    const user = userEvent.setup();
    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "stamping",
                  stampingState: "in_progress",
                },
                types: {
                  cargo: blocked,
                  fleet: blocked,
                  schedule: blocked,
                  route_type: blocked,
                  rate: blocked,
                  route_replace: {
                    ...blocked,
                    reasonCode: "TRIP_STATUS_NOT_ALLOWED",
                  },
                  route_replan: blocked,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByTestId("trip-change-stamping-banner"),
    ).toBeInTheDocument();
    const add = screen.getByRole("button", { name: copy.action.addCargo });
    expect(add).toBeDisabled();
    await user.click(add);
    expect(screen.queryByTestId("cargo-movement-sheet")).not.toBeInTheDocument();
    expect(mutateAddAsync).not.toHaveBeenCalled();
    expect(mutateUpdateAsync).not.toHaveBeenCalled();
    expect(mutateDelete).not.toHaveBeenCalled();

    const correct = screen.getByRole("button", {
      name: tripChangeCopy.control.correctCargo,
    });
    expect(correct).toBeDisabled();
    await user.click(correct);
    expect(screen.queryByTestId("cargo-movement-sheet")).not.toBeInTheDocument();

    const remove = screen.getByRole("button", {
      name: tripChangeCopy.control.removeCargo,
    });
    expect(remove).toBeDisabled();
    await user.click(remove);
    expect(mutateDelete).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: copy.action.editCargo }),
    ).not.toBeInTheDocument();
  });

  it("M17: En Ruta sin motor sigue en solo alta, sin Corregir carga ni Quitar", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    const addButtons = screen.getAllByRole("button", {
      name: copy.action.addCargo,
    });
    expect(addButtons.length).toBeGreaterThan(0);
    for (const add of addButtons) {
      expect(add).toBeEnabled();
    }
    expect(
      screen.queryByRole("button", { name: tripChangeCopy.control.correctCargo }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tripChangeCopy.control.removeCargo }),
    ).not.toBeInTheDocument();
  });

  it("E-2 mutación: sin motor y canAppendCargo false oculta Agregar carga", () => {
    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo={false}
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: copy.action.addCargo }),
    ).not.toBeInTheDocument();
  });

  it("G-3: editar carga abierta conserva lo tecleado al timbrar y al volver a allowed", async () => {
    const user = userEvent.setup();
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    const allowedTrip = {
      id: "trip-1",
      changePolicy: {
        invoice: {
          id: "inv-1",
          folio: "A-1",
          state: "none",
          stampingState: null,
        },
        types: {
          cargo: allowed,
          fleet: allowed,
          schedule: allowed,
          route_type: allowed,
          rate: allowed,
          route_replace: allowed,
          route_replan: allowed,
        },
      },
      updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    } as Trip;
    const stampingTrip = {
      ...allowedTrip,
      changePolicy: {
        invoice: {
          id: "inv-1",
          folio: "A-1",
          state: "stamping",
          stampingState: "in_progress",
        },
        types: {
          cargo: blocked,
          fleet: blocked,
          schedule: blocked,
          route_type: blocked,
          rate: blocked,
          route_replace: blocked,
          route_replan: blocked,
        },
      },
    } as Trip;

    const ui = (
      nextTrip: Trip,
      flags: { canEditStructural: boolean; canAppendCargo: boolean },
    ) => (
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.SCHEDULED}
          trip={nextTrip}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={flags.canEditStructural}
          canAppendCargo={flags.canAppendCargo}
          onRetry={() => undefined}
        />
      </MemoryRouter>
    );

    const { rerender } = render(
      ui(allowedTrip, { canEditStructural: true, canAppendCargo: true }),
    );
    await user.click(
      screen.getByRole("button", { name: copy.action.editCargo }),
    );
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    await user.type(screen.getByTestId("sheet-draft"), "captura-carga");
    expect(screen.getByTestId("sheet-draft")).toHaveValue("captura-carga");

    rerender(
      ui(stampingTrip, { canEditStructural: false, canAppendCargo: false }),
    );
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-draft")).toHaveValue("captura-carga");
    await user.click(screen.getByTestId("sheet-submit-edit"));
    expect(mutateUpdateAsync).not.toHaveBeenCalled();

    rerender(
      ui(allowedTrip, { canEditStructural: true, canAppendCargo: true }),
    );
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-draft")).toHaveValue("captura-carga");
    expect(screen.getByTestId("sheet-description")).toHaveTextContent(
      "Tarimas de acero",
    );
  });

  it("G-3: agregar carga abierta conserva lo tecleado al timbrar", async () => {
    const user = userEvent.setup();
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    const allowedTrip = {
      id: "trip-1",
      changePolicy: {
        invoice: {
          id: "inv-1",
          folio: "A-1",
          state: "none",
          stampingState: null,
        },
        types: {
          cargo: allowed,
          fleet: allowed,
          schedule: allowed,
          route_type: allowed,
          rate: allowed,
          route_replace: {
            ...allowed,
            outcome: "blocked",
            requiresReason: false,
            reasonCode: "TRIP_STATUS_NOT_ALLOWED",
          },
          route_replan: allowed,
        },
      },
      updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    } as Trip;
    const stampingTrip = {
      ...allowedTrip,
      changePolicy: {
        invoice: {
          id: "inv-1",
          folio: "A-1",
          state: "stamping",
          stampingState: "in_progress",
        },
        types: {
          cargo: blocked,
          fleet: blocked,
          schedule: blocked,
          route_type: blocked,
          rate: blocked,
          route_replace: blocked,
          route_replan: blocked,
        },
      },
    } as Trip;

    const ui = (nextTrip: Trip, canAppendCargo: boolean) => (
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={nextTrip}
          cargos={[sampleCargo]}
          orderedStops={[pickupStop]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo={canAppendCargo}
          onRetry={() => undefined}
        />
      </MemoryRouter>
    );

    const { rerender } = render(ui(allowedTrip, true));
    await user.click(
      screen.getAllByRole("button", { name: copy.action.addCargo })[0]!,
    );
    expect(screen.getByTestId("sheet-mode")).toHaveTextContent("create");
    await user.type(screen.getByTestId("sheet-draft"), "captura-alta");

    rerender(ui(stampingTrip, false));
    expect(screen.getByTestId("cargo-movement-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-draft")).toHaveValue("captura-alta");
    await user.click(screen.getByTestId("sheet-submit-create"));
    expect(mutateAddAsync).not.toHaveBeenCalled();

    rerender(ui(allowedTrip, true));
    expect(screen.getByTestId("sheet-draft")).toHaveValue("captura-alta");
  });

  it("J-2: En Ruta + motor, corregir manda solo campos fiscales y no muta movimientos", async () => {
    const user = userEvent.setup();
    const allowed = {
      mode: "operational",
      outcome: "allowed" as const,
      requiresReason: true,
      reasonCode: null,
      action: null,
    };
    const destination = {
      id: "st-dest",
      stopType: ["destination", "delivery"],
      address: "CEDIS",
      city: "Monterrey",
      state: "NL",
      locationName: "Destino",
      sequenceOrder: 1,
    } as TripStop;
    const secondUnload = {
      id: "st-unload-2",
      stopType: ["waypoint", "delivery"],
      address: "CEDIS 2",
      city: "Saltillo",
      state: "COA",
      locationName: "Descarga 2",
      sequenceOrder: 2,
    } as TripStop;
    const cargoWithPickupOnly: TripCargo = {
      ...sampleCargo,
      notes: "Fragil",
      specialInstructions: "No apilar",
      currency: "MXN",
      movements: [
        {
          id: "mov-pickup-1",
          stopId: "st-1",
          stopIndex: 0,
          movementType: "pickup",
          weight: 200,
          units: 4,
          completedAt: null,
          notes: null,
        },
      ],
    };

    render(
      <MemoryRouter>
        <TripDetailCargoTab
          tripId="trip-1"
          tripStatus={TripStatus.IN_PROGRESS}
          trip={
            {
              id: "trip-1",
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "none",
                  stampingState: null,
                },
                types: {
                  cargo: allowed,
                  fleet: allowed,
                  schedule: allowed,
                  route_type: allowed,
                  rate: allowed,
                  route_replace: {
                    ...allowed,
                    outcome: "blocked",
                    requiresReason: false,
                    reasonCode: "TRIP_STATUS_NOT_ALLOWED",
                  },
                  route_replan: allowed,
                },
              },
              updatedAt: new Date("2026-05-28T07:00:00.000Z"),
            } as Trip
          }
          cargos={[cargoWithPickupOnly]}
          orderedStops={[pickupStop, destination, secondUnload]}
          pickupStops={[pickupStop]}
          isLoading={false}
          isError={false}
          canEditStructural={false}
          canAppendCargo
          onRetry={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", {
        name: tripChangeCopy.control.correctCargo,
      }),
    );
    expect(screen.getByTestId("sheet-in-progress-fiscal")).toHaveTextContent(
      "on",
    );
    await user.click(screen.getByTestId("sheet-submit-edit"));

    await waitFor(() => {
      expect(mutateUpdateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mutateAddMovementAsync).not.toHaveBeenCalled();
    expect(mutateReassignAsync).not.toHaveBeenCalled();

    const updateArg = mutateUpdateAsync.mock.calls[0]?.[0] as {
      cargoId: string;
      data: Record<string, unknown>;
    };
    expect(updateArg.cargoId).toBe("cargo-1");
    const snake = deepToSnake(updateArg.data) as Record<string, unknown>;
    const allowedKeys = new Set([
      "description",
      "sat_product_code",
      "sat_unit_code",
      "units",
      "weight",
      "weight_in_kg",
      "sat_product_description",
      "sat_unit_name",
      "hazardous_material",
      "hazardous_material_code",
      "packaging_type",
      "packaging_description",
      "requires_hazmat",
      "sector_requirements",
      "asegura_carga",
      "poliza_carga",
      "declared_value",
      "sector_cofepris",
      "nombre_ingrediente_activo",
      "nom_quimico",
      "denominacion_generica_prod",
      "denominacion_distintiva_prod",
      "fabricante",
      "fecha_caducidad",
      "lote_medicamento",
      "forma_farmaceutica",
      "condiciones_esp_transp",
      "registro_sanitario_folio_autorizacion",
      "permiso_importacion",
      "folio_impo_vucem",
      "num_cas",
      "razon_social_emp_imp",
      "num_reg_san_plag_cofepris",
      "datos_fabricante",
      "datos_formulador",
      "datos_maquilador",
      "uso_autorizado",
      "fraccion_arancelaria",
      "uuid_comercio_exterior",
      "dimensions",
      "reason",
      "expected_updated_at",
    ]);
    for (const key of Object.keys(snake)) {
      expect(allowedKeys.has(key)).toBe(true);
    }
    expect(snake).toHaveProperty("declared_value");
    expect(snake).not.toHaveProperty("currency");
    expect(snake).not.toHaveProperty("notes");
    expect(snake).not.toHaveProperty("special_instructions");
    expect(snake).not.toHaveProperty("rate");
    expect(snake).not.toHaveProperty("status");
    expect(snake).not.toHaveProperty("client_id");
  });
});
