import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@shared/ui/tooltip";

import { TripStatus } from "@features/trips/domain";
import { tripsListCopy, cloneTripCopy } from "../copy";
import { TripActions } from "./TripActions";

const mockHasPermission = vi.fn();
const mockNavigate = vi.fn();
const mockCancelMutate = vi.fn();
let deleteOnSuccess: (() => void) | undefined;

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) =>
      mockHasPermission(module, action),
  }),
}));

vi.mock("@shared/hooks", async () => {
  const actual = await vi.importActual<typeof import("@shared/hooks")>(
    "@shared/hooks",
  );
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("@features/trips/application", () => ({
  useCancelTrip: () => ({ mutate: mockCancelMutate, isPending: false }),
  useDeleteTrip: (options?: { onSuccess?: () => void }) => {
    deleteOnSuccess = options?.onSuccess;
    return {
      mutate: () => {
        deleteOnSuccess?.();
      },
      isPending: false,
    };
  },
  useCloneTrip: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => ({ user: { role: "admin" } }),
}));

vi.mock("@features/vehicles/application", () => ({
  useVehicle: () => ({ data: undefined }),
}));

vi.mock("@features/drivers/application", () => ({
  useDriver: () => ({ data: undefined }),
}));

async function openMoreMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /Más/i }));
  return screen.findByRole("menu");
}

describe("TripActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPermission.mockReturnValue(true);
    deleteOnSuccess = undefined;
    mockNavigate.mockReset();
    mockCancelMutate.mockReset();
  });

  it("does not show Confirmar reserva or Edición completa in the Más menu", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripActions
          variant="detailMenu"
          tripId="trip-1"
          tripCode="TR-001"
          status={TripStatus.DRAFT}
        />
      </MemoryRouter>,
    );

    const menu = await openMoreMenu(user);
    expect(menu).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Confirmar reserva/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /Edición completa/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: cloneTripCopy.action.label }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: /Cancelar viaje/i }),
    ).toBeInTheDocument();
  });

  it("hides Clonar viaje without trips.create", async () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "trips" && action !== "create",
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripActions
          variant="detailMenu"
          tripId="trip-1"
          tripCode="TR-001"
          status={TripStatus.DRAFT}
        />
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    expect(
      screen.queryByRole("menuitem", { name: cloneTripCopy.action.label }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: /Cancelar viaje/i }),
    ).toBeInTheDocument();
  });

  it("opens clone sheet from Más menu", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripActions
          variant="detailMenu"
          tripId="trip-1"
          tripCode="TR-001"
          status={TripStatus.COMPLETED}
        />
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(
      screen.getByRole("menuitem", { name: cloneTripCopy.action.label }),
    );

    expect(
      await screen.findByRole("heading", { name: cloneTripCopy.sheet.title }),
    ).toBeInTheDocument();
  });

  it("offers Repartir flete from Más when revenueSplitMenuItem is provided (D-HF2)", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripActions
          variant="detailMenu"
          tripId="trip-1"
          tripCode="TR-001"
          status={TripStatus.IN_PROGRESS}
          revenueSplitMenuItem={{
            label: "Repartir flete entre clientes…",
            onSelect,
          }}
        />
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(
      screen.getByRole("menuitem", {
        name: "Repartir flete entre clientes…",
      }),
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("warns to declare false trip instead when cancelling after a real arrival", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TooltipProvider delayDuration={0}>
          <TripActions
            variant="detailMenu"
            tripId="trip-1"
            tripCode="TR-001"
            status={TripStatus.IN_PROGRESS}
            hasRealArrival
            canDeclareFalseTrip
            cfdiEmissionIntent="emitir_cfdi"
          />
        </TooltipProvider>
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Cancelar viaje/i }));

    expect(
      screen.getByText(tripsListCopy.dialog.falseTripInsteadTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: tripsListCopy.dialog.falseTripInsteadCta }),
    ).toHaveAttribute("href", "/trips/trip-1?tab=tracking");
    expect(
      screen.getByRole("button", { name: tripsListCopy.dialog.cancelBack }),
    ).toBeInTheDocument();
  });

  it("Sin factura + canRegularize: cancel dialog shows guía (a) + CTA", async () => {
    const user = userEvent.setup();
    const onRegularize = vi.fn();
    render(
      <MemoryRouter>
        <TooltipProvider delayDuration={0}>
          <TripActions
            variant="detailMenu"
            tripId="trip-1"
            tripCode="TR-001"
            status={TripStatus.IN_PROGRESS}
            hasRealArrival
            canDeclareFalseTrip={false}
            cfdiEmissionIntent="sin_cfdi_efectivo"
            canRegularizeSinCfdi
            onRegularizeSinCfdi={onRegularize}
          />
        </TooltipProvider>
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Cancelar viaje/i }));

    expect(
      screen.queryByText(tripsListCopy.dialog.falseTripInsteadTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: tripsListCopy.dialog.falseTripInsteadCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(tripsListCopy.dialog.sinCfdiCancelLossTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tripsListCopy.dialog.sinCfdiCancelLossBody),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(tripsListCopy.dialog.sinCfdiCancelLossBodyNoRegularize),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: tripsListCopy.dialog.sinCfdiCancelRegularizeCta,
      }),
    );
    expect(onRegularize).toHaveBeenCalledTimes(1);
  });

  it("Sin factura + !canRegularize: cancel dialog = pérdida única, sin Con factura", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TooltipProvider delayDuration={0}>
          <TripActions
            variant="detailMenu"
            tripId="trip-1"
            tripCode="TR-001"
            status={TripStatus.IN_PROGRESS}
            hasRealArrival
            canDeclareFalseTrip={false}
            cfdiEmissionIntent="sin_cfdi_efectivo"
            canRegularizeSinCfdi={false}
          />
        </TooltipProvider>
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Cancelar viaje/i }));

    expect(
      screen.getByText(tripsListCopy.dialog.sinCfdiCancelLossTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tripsListCopy.dialog.sinCfdiCancelLossBodyNoRegularize),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(tripsListCopy.dialog.sinCfdiCancelLossBody),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: tripsListCopy.dialog.sinCfdiCancelRegularizeCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: tripsListCopy.dialog.sinCfdiCancelRegularizeCta,
      }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(tripsListCopy.dialog.sinCfdiCancelLossBodyNoRegularize).textContent).not.toMatch(
      /Con factura|Pasar a|regulariz/i,
    );
  });

  it("does not show Confirmar reserva in the table dropdown even with onSchedule", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TripActions
          variant="dropdown"
          tripId="trip-1"
          tripCode="TR-001"
          status={TripStatus.DRAFT}
          onView={vi.fn()}
          onSchedule={vi.fn()}
          onCancel={vi.fn()}
        />
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: /Abrir menú de acciones/i }),
    );
    expect(
      screen.queryByRole("menuitem", { name: /Confirmar reserva/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /^Editar$/i }),
    ).not.toBeInTheDocument();
  });

  it("tras eliminar navega a /trips preservando ?status= de la vista (N02)", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/trips/trip-1",
            state: { from: "/trips?status=in_progress" },
          },
        ]}
      >
        <TooltipProvider delayDuration={0}>
          <TripActions
            variant="detailMenu"
            tripId="trip-1"
            tripCode="TR-001"
            status={TripStatus.DRAFT}
          />
        </TooltipProvider>
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Eliminar/i }));
    await user.click(screen.getByRole("button", { name: /^Confirmar$/i }));

    expect(mockNavigate).toHaveBeenCalledWith("/trips?status=in_progress");
  });

  it("tras eliminar sin from de listado cae a /trips", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/trips/trip-1"]}>
        <TooltipProvider delayDuration={0}>
          <TripActions
            variant="detailMenu"
            tripId="trip-1"
            tripCode="TR-001"
            status={TripStatus.DRAFT}
          />
        </TooltipProvider>
      </MemoryRouter>,
    );

    await openMoreMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Eliminar/i }));
    await user.click(screen.getByRole("button", { name: /^Confirmar$/i }));

    expect(mockNavigate).toHaveBeenCalledWith("/trips");
  });

  describe("W1 — openCancelSignal / tripId reset", () => {
    it("openCancelSignal>0 + cancelable → abre dialog Cancelar viaje", () => {
      render(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-1"
              tripCode="TR-001"
              status={TripStatus.DRAFT}
              openCancelSignal={1}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.getByRole("heading", { name: /Cancelar viaje/i }),
      ).toBeInTheDocument();
    });

    it("signal>0 + cambio tripId → dialog cerrado (sin mutar cancel)", () => {
      const { rerender } = render(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-origen"
              tripCode="TR-ORIG"
              status={TripStatus.IN_PROGRESS}
              openCancelSignal={1}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.getByRole("heading", { name: /Cancelar viaje/i }),
      ).toBeInTheDocument();

      // Simula clon: padre resetea nonce a 0 y cambia id (misma instancia o key).
      rerender(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-clon"
              tripCode="TR-CLON"
              status={TripStatus.DRAFT}
              openCancelSignal={0}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.queryByRole("heading", { name: /Cancelar viaje/i }),
      ).not.toBeInTheDocument();
      expect(mockCancelMutate).not.toHaveBeenCalled();
    });

    it("signal>0 + no cancelable → no abre dialog", () => {
      render(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-1"
              tripCode="TR-001"
              status={TripStatus.COMPLETED}
              openCancelSignal={1}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.queryByRole("heading", { name: /Cancelar viaje/i }),
      ).not.toBeInTheDocument();
      expect(mockCancelMutate).not.toHaveBeenCalled();
    });

    it("nonce stale + paso a draft cancelable (clon) no reabre Cancelar", () => {
      const { rerender } = render(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-origen"
              tripCode="TR-ORIG"
              status={TripStatus.CANCELLED}
              openCancelSignal={1}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.queryByRole("heading", { name: /Cancelar viaje/i }),
      ).not.toBeInTheDocument();

      // Clon draft con mismo nonce stale (padre debería poner 0; defensa local).
      rerender(
        <MemoryRouter>
          <TooltipProvider delayDuration={0}>
            <TripActions
              variant="detailMenu"
              tripId="trip-clon"
              tripCode="TR-CLON"
              status={TripStatus.DRAFT}
              openCancelSignal={1}
            />
          </TooltipProvider>
        </MemoryRouter>,
      );

      expect(
        screen.queryByRole("heading", { name: /Cancelar viaje/i }),
      ).not.toBeInTheDocument();
      expect(mockCancelMutate).not.toHaveBeenCalled();
    });
  });
});
