import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TripStatus, type Trip } from "@features/trips/domain";
import { mockToast } from "@/test/mocks/toast";
import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripBaseRateCard } from "./TripBaseRateCard";

const copy = tripDetailCopy.costs;
const SAVE_ERROR_MESSAGE = "No se pudo persistir la tarifa";

const { patchMutateAsync, pendingRequest } = vi.hoisted(() => ({
  patchMutateAsync: vi.fn(),
  pendingRequest: {
    current: null as null | {
      expectedUpdatedAt: string;
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    },
  },
}));

vi.mock("@features/trips/application", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");

  return {
    usePatchTripBaseRate: (
      _tripId: string,
      options?: {
        onError?: (
          error: unknown,
          variables: unknown,
          onMutateResult: unknown,
          context: unknown,
        ) => unknown;
      },
    ) => ({
      mutateAsync: async (variables: unknown) => {
        try {
          return await patchMutateAsync(variables);
        } catch (error) {
          await options?.onError?.(error, variables, undefined, undefined);
          throw error;
        }
      },
      isPending: false,
    }),
    useTripChange: () => {
      const [dialog, setDialog] = useState({
        open: false,
        kind: "rate" as const,
        diffs: [] as Array<{ label: string; before: string; after: string }>,
        preview: null,
        previewFailed: false,
        requiresReason: false,
        reason: "",
        confirming: false,
        reasonError: null,
      });
      return {
        engineOn: true,
        dialog,
        run: async (request: {
          diffs: Array<{ label: string; before: string; after: string }>;
          expectedUpdatedAt: string;
          execute: (meta: Record<string, unknown>) => Promise<unknown>;
        }) => {
          pendingRequest.current = request;
          setDialog((prev) => ({
            ...prev,
            open: true,
            diffs: request.diffs,
          }));
          return false;
        },
        confirm: async () => {
          const pending = pendingRequest.current;
          if (!pending) return false;
          await pending.execute({
            expectedUpdatedAt: pending.expectedUpdatedAt,
          });
          pendingRequest.current = null;
          setDialog((prev) => ({ ...prev, open: false, diffs: [] }));
          return true;
        },
        cancel: () => setDialog((prev) => ({ ...prev, open: false })),
        setReason: (reason: string) =>
          setDialog((prev) => ({ ...prev, reason })),
        invalidate: vi.fn(),
        snapshot: vi.fn(),
      };
    },
  };
});

vi.mock("../trip-change", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../trip-change")>();
  return {
    ...actual,
    TripChangeControlBanner: () => null,
  };
});

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock(),
);

function engineOnTrip(): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "VJ-001",
    status: TripStatus.IN_PROGRESS,
    updatedAt: new Date("2026-11-20T07:00:00.000Z"),
    changePolicy: {
      invoice: {
        id: "inv-1",
        folio: "A-79",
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
  } as Trip;
}

function concurrentError() {
  return Object.assign(new Error("concurrent"), {
    code: "TRIP_CHANGED_CONCURRENTLY",
  });
}

function noticesWithTitle(title: string) {
  return mockToast.toast.mock.calls.filter(([options]) => options.title === title);
}

async function dirtySaveAndConfirm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: copy.action.edit }));
  const rateInput = screen.getByRole("textbox");
  await user.clear(rateInput);
  await user.type(rateInput, "1800");
  await user.click(screen.getByRole("button", { name: copy.action.saveBaseRate }));
  await user.click(
    screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
  );
}

describe("TripBaseRateCard · menor 10 un aviso al confirmar con 409", () => {
  beforeEach(() => {
    patchMutateAsync.mockReset();
    pendingRequest.current = null;
    mockToast.toast.mockClear();
  });

  it("409 TRIP_CHANGED_CONCURRENTLY al confirmar muestra un solo toast concurrente", async () => {
    patchMutateAsync.mockRejectedValue(concurrentError());
    const user = userEvent.setup();
    render(
      <TripBaseRateCard
        tripId="trip-1"
        baseRate={1500}
        cfdiDocumentIntent="ingreso"
        clientId="cli-1"
        expenseLines={[]}
        readOnly={false}
        trip={engineOnTrip()}
      />,
    );

    await dirtySaveAndConfirm(user);

    await waitFor(() => {
      expect(noticesWithTitle(tripChangeCopy.dialog.concurrentConflict).length)
        .toBeGreaterThan(0);
    });

    expect(noticesWithTitle(tripChangeCopy.dialog.concurrentConflict)).toHaveLength(
      1,
    );
    expect(noticesWithTitle(copy.toast.baseRateSaveError)).toHaveLength(0);
    expect(mockToast.toast).toHaveBeenCalledTimes(1);
  });

  it("un error de guardado distinto de 409 muestra un solo baseRateSaveError", async () => {
    patchMutateAsync.mockRejectedValue(new Error(SAVE_ERROR_MESSAGE));
    const user = userEvent.setup();
    render(
      <TripBaseRateCard
        tripId="trip-1"
        baseRate={1500}
        cfdiDocumentIntent="ingreso"
        clientId="cli-1"
        expenseLines={[]}
        readOnly={false}
        trip={engineOnTrip()}
      />,
    );

    await dirtySaveAndConfirm(user);

    await waitFor(() => {
      expect(noticesWithTitle(copy.toast.baseRateSaveError).length).toBeGreaterThan(
        0,
      );
    });

    expect(noticesWithTitle(copy.toast.baseRateSaveError)).toHaveLength(1);
    expect(
      noticesWithTitle(tripChangeCopy.dialog.concurrentConflict),
    ).toHaveLength(0);
    expect(noticesWithTitle(copy.toast.baseRateSaveError)[0]?.[0]?.description).toContain(
      SAVE_ERROR_MESSAGE,
    );
    expect(mockToast.toast).toHaveBeenCalledTimes(1);
  });
});
