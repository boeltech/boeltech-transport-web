import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import { TripStatus, type Trip } from "@features/trips/domain";
import { tripDetailCopy } from "../../copy";
import { TripBaseRateCard } from "./TripBaseRateCard";

const copy = tripDetailCopy.costs;

const patchBaseRate = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast }),
}));

vi.mock("@features/trips/application", () => ({
  usePatchTripBaseRate: () => ({
    mutateAsync: patchBaseRate,
    isPending: false,
  }),
  useTripChange: () => ({
    engineOn: false,
    dialog: {
      open: false,
      kind: "rate",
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
    trip,
  }: {
    trip?: { changePolicy?: { invoice?: { state?: string } } | null };
  }) =>
    trip?.changePolicy?.invoice?.state === "stamping" ? (
      <div data-testid="trip-change-stamping-banner">Factura en proceso</div>
    ) : null,
}));

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    status: TripStatus.SCHEDULED,
    updatedAt: new Date("2026-05-13T00:00:00.000Z"),
    ...overrides,
  } as Trip;
}

function renderCard(props: {
  readOnly: boolean;
  trip?: Trip | null;
  expenseLines?: ComponentProps<typeof TripBaseRateCard>["expenseLines"];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TripBaseRateCard
          tripId="trip-1"
          baseRate={1500}
          cfdiDocumentIntent="ingreso"
          clientId="cli-1"
          expenseLines={props.expenseLines ?? []}
          readOnly={props.readOnly}
          trip={props.trip}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TripBaseRateCard — D-5 stamping", () => {
  it("con rate blocked (INVOICE_STAMPING): Editar visible deshabilitado + banner", () => {
    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    renderCard({
      readOnly: true,
      trip: makeTrip({
        changePolicy: {
          invoice: {
            id: "inv-1",
            folio: "A-1",
            state: "stamping",
            stampingState: "in_progress",
          },
          types: {
            rate: blocked,
            route_replace: blocked,
            route_replan: blocked,
            schedule: blocked,
            fleet: blocked,
            cargo: blocked,
            route_type: blocked,
          },
        },
      }),
    });

    const edit = screen.getByRole("button", { name: copy.action.edit });
    expect(edit).toBeDisabled();
    expect(
      screen.getByTestId("trip-change-stamping-banner"),
    ).toBeInTheDocument();
  });

  it("F-2: si la tarifa ya estaba en edición, no se desmonta al pasar a blocked visible", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const allowedTrip = makeTrip({
      changePolicy: {
        invoice: {
          id: "inv-1",
          folio: "A-1",
          state: "stamped",
          stampingState: null,
        },
        types: {
          rate: {
            mode: "operational",
            outcome: "allowed",
            requiresReason: false,
            reasonCode: null,
            action: null,
          },
        },
      },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TripBaseRateCard
            tripId="trip-1"
            baseRate={1500}
            cfdiDocumentIntent="ingreso"
            clientId="cli-1"
            expenseLines={[]}
            readOnly={false}
            trip={allowedTrip}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole("button", { name: copy.action.edit }));
    expect(screen.getByRole("textbox")).toBeInTheDocument();

    const blocked = {
      mode: "operational",
      outcome: "blocked" as const,
      requiresReason: false,
      reasonCode: "INVOICE_STAMPING",
      action: null,
    };
    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TripBaseRateCard
            tripId="trip-1"
            baseRate={1500}
            cfdiDocumentIntent="ingreso"
            clientId="cli-1"
            expenseLines={[]}
            readOnly
            trip={makeTrip({
              changePolicy: {
                invoice: {
                  id: "inv-1",
                  folio: "A-1",
                  state: "stamping",
                  stampingState: "in_progress",
                },
                types: {
                  rate: blocked,
                },
              },
            })}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("mutación: readOnly sin motor oculta Editar y banner", () => {
    renderCard({ readOnly: true, trip: makeTrip() });
    expect(
      screen.queryByRole("button", { name: copy.action.edit }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("trip-change-stamping-banner"),
    ).not.toBeInTheDocument();
  });
});

describe("TripBaseRateCard — aviso de margen (HS-48)", () => {
  afterEach(() => {
    patchBaseRate.mockClear();
  });

  it.each([
    ["rejected", 0],
    ["pending", 1],
  ] as const)("gasto %s que se come el margen: %i avisos", async (status, warnings) => {
    toast.mockClear();
    const user = userEvent.setup();
    renderCard({
      readOnly: false,
      trip: null,
      expenseLines: [
        { category: "fuel", description: "Diesel", amount: 1700, status },
      ],
    });
    await user.click(screen.getByRole("button", { name: copy.action.edit }));
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "1800");
    await user.click(screen.getByRole("button", { name: copy.action.saveBaseRate }));
    expect(
      toast.mock.calls.filter(
        ([call]) => call.title === copy.toast.baseRateSavedWithWarning,
      ),
    ).toHaveLength(warnings);
  });
});

describe("TripBaseRateCard — tarifa que no se entiende (QA-70)", () => {
  it("no guarda la tarifa en $0; corregida se guarda", async () => {
    const user = userEvent.setup();
    renderCard({ readOnly: false, trip: null });
    await user.click(screen.getByRole("button", { name: copy.action.edit }));
    const input = screen.getByRole("textbox");
    const save = screen.getByRole("button", { name: copy.action.saveBaseRate });

    await user.clear(input);
    await user.type(input, "1.500,25");
    await user.click(save);
    expect(patchBaseRate).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    expect(input).toHaveValue("1.500,25");

    await user.clear(input);
    await user.type(input, "1,800.50");
    await user.click(save);
    expect(patchBaseRate).toHaveBeenCalledExactlyOnceWith(1800.5);
  });
});
