import { describe, expect, it } from "vitest";

import {
  TripStatus,
  type TripCargo,
  type TripLinkedInvoice,
  type TripStop,
} from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";

import {
  buildTripQuickActionsPanel,
  type TripQuickActionsPanelInput,
  type TripQuickActionsQuery,
} from "./buildTripQuickActionsPanel";

const success = <T>(data: T): TripQuickActionsQuery<T> => ({
  data,
  isSuccess: true,
  isError: false,
  isFetching: false,
  isPaused: false,
});
const loading = {
  data: undefined,
  isSuccess: false,
  isError: false,
  isFetching: true,
  isPaused: false,
};
const failed = { ...loading, isError: true, isFetching: false };

const cargo = (status: string) => ({ status }) as TripCargo;
const arrivedStop = {
  id: "stop-1",
  sequenceOrder: 1,
  actualArrival: new Date("2026-12-20T12:00:00.000Z"),
} as TripStop;

type Overrides = Partial<
  Omit<TripQuickActionsPanelInput, "trip" | "permissions" | "access">
> & {
  trip?: Partial<TripQuickActionsPanelInput["trip"]>;
  permissions?: Partial<TripQuickActionsPanelInput["permissions"]>;
  access?: Partial<TripQuickActionsPanelInput["access"]>;
};

/** Administrador, viaje En ruta con llegada registrada y sin factura. */
function build({ trip, permissions, access, ...rest }: Overrides = {}) {
  const panel = buildTripQuickActionsPanel({
    cargos: success([cargo("in_transit")]),
    linkedInvoices: loading,
    revenueSplit: loading,
    routeReady: true,
    canCreateFreightInvoice: true,
    invoice: null,
    ...rest,
    trip: {
      status: TripStatus.IN_PROGRESS,
      stops: [arrivedStop],
      operationalOutcome: "standard",
      cfdiEmissionIntent: "emitir_cfdi",
      invoicing: tripInvoicingFixture({ canGenerateInvoice: true }),
      ...trip,
    },
    permissions: {
      updateTrip: true,
      operateTrip: true,
      createInvoice: true,
      updateInvoice: true,
      substituteInvoice: true,
      readCosts: true,
      executeFiscalEdit: true,
      ...permissions,
    },
    access: {
      canEditStructural: false,
      canReplanPendingStops: true,
      canAppendCargo: true,
      canEditBaseRate: true,
      canReassignFleet: true,
      canCreateExpenses: true,
      expenseWindowOpen: false,
      expenseWindowClosesAt: null,
      ...access,
    },
  });
  return {
    ...panel,
    byId: Object.fromEntries(panel.actions.map((a) => [a.id, a])),
  };
}

describe("buildTripQuickActionsPanel", () => {
  describe("cargas", () => {
    it("con las cargas confirmadas ofrece el viaje en falso", () => {
      const { state, byId } = build();
      expect(state).toBe("ready");
      expect(byId.false_trip!.group).toBe("available");
    });

    it.each([
      ["cargando", loading, "loading"],
      ["con error", failed, "error"],
      ["reintentando", { ...failed, isFetching: true }, "loading"],
      [
        "con error al actualizar",
        { ...failed, data: [cargo("in_transit")] },
        "error",
      ],
    ] as const)("%s: no ofrece ninguna acción", (_name, cargos, state) => {
      expect(build({ cargos })).toMatchObject({ state, actions: [] });
    });

    it("En ruta, con cargas guardadas y la consulta en curso, no ofrece nada", () => {
      const saved = success([cargo("in_transit")]);
      expect(build({ cargos: { ...saved, isFetching: true } })).toMatchObject({
        state: "loading",
        actions: [],
      });
      expect(build({ cargos: { ...saved, isPaused: true } })).toMatchObject({
        state: "error",
        actions: [],
      });
    });

    it("fuera de En ruta, las cargas guardadas bastan mientras se actualizan", () => {
      expect(
        build({
          trip: { status: TripStatus.SCHEDULED },
          cargos: { ...success([cargo("pending")]), isFetching: true },
        }).state,
      ).toBe("ready");
    });

    it("con una entregada nunca ofrece el viaje en falso", () => {
      const { byId } = build({
        cargos: success([cargo("in_transit"), cargo("delivered")]),
      });
      expect(byId.false_trip).toMatchObject({
        group: "not_applicable",
        description: "Ya se entregó una carga de este viaje.",
      });
    });

    it.each([
      ["pendiente", true],
      ["ya planeado", false],
    ])(
      "con una devuelta y el retorno %s no es viaje en falso",
      (_name, returnReplanRequired) => {
        const trip = { status: TripStatus.IN_PROGRESS, returnReplanRequired };
        const { byId } = build({
          cargos: success([cargo("in_transit"), cargo("returned")]),
          trip,
        });
        expect(byId.false_trip).toMatchObject({
          group: "not_applicable",
          description:
            "Hay una carga devuelta. El viaje se cierra normal y se cobra el flete.",
        });
        expect(byId.false_trip!.cta).toBeUndefined();
      },
    );

    it("un viaje cancelado no espera las cargas", () => {
      expect(
        build({ cargos: failed, trip: { status: TripStatus.CANCELLED } }).state,
      ).toBe("ready");
    });
  });

  describe("Completado sin timbrar, con el plazo de gastos cerrado", () => {
    const completed: Overrides = {
      trip: { status: TripStatus.COMPLETED },
      access: {
        canReplanPendingStops: false,
        canAppendCargo: false,
        canEditBaseRate: false,
        canReassignFleet: false,
      },
    };

    it.each([
      ["cargando", loading, "loading"],
      ["con error", failed, "error"],
    ] as const)(
      "facturas %s: no dice que cerró el plazo",
      (_name, linkedInvoices, state) => {
        expect(build({ ...completed, linkedInvoices })).toMatchObject({
          state,
          actions: [],
        });
      },
    );

    it("sin facturas ofrece corregir antes de timbrar", () => {
      const { byId } = build({ ...completed, linkedInvoices: success([]) });
      expect(byId.adjust_trip).toMatchObject({
        group: "available",
        description: "Carga en Cargas y flete en Facturación, antes de timbrar.",
      });
    });

    it("con factura timbrada ya no ofrece la corrección", () => {
      const { byId } = build({
        ...completed,
        linkedInvoices: success([
          {
            id: "inv-1",
            serie: "F",
            folio: 1,
            status: "stamped",
            billingScope: "primary_transport",
            createdAt: "2026-12-01T00:00:00.000Z",
          } as TripLinkedInvoice,
        ]),
      });
      expect(byId.adjust_trip!.group).toBe("not_applicable");
    });

    it("quien no puede corregir no espera las facturas", () => {
      expect(
        build({
          ...completed,
          linkedInvoices: failed,
          permissions: { executeFiscalEdit: false },
        }).state,
      ).toBe("ready");
    });

    it("con reparto activo no promete corregir el flete", () => {
      const { byId } = build({
        ...completed,
        trip: {
          status: TripStatus.COMPLETED,
          invoicing: tripInvoicingFixture({
            hasActiveSplit: true,
            splitLegsTotal: 2,
          }),
        },
        linkedInvoices: success([]),
        revenueSplit: success({ status: "active" }),
      });
      expect(byId.adjust_trip!.description).toBe(
        "Solo la carga, antes de timbrar.",
      );
    });
  });

  describe("reparto activo", () => {
    const split: Overrides = {
      trip: {
        invoicing: tripInvoicingFixture({
          hasActiveSplit: true,
          splitLegsTotal: 2,
          canGenerateSplitShareInvoice: true,
        }),
      },
    };

    it("espera las partes antes de hablar de facturar", () => {
      expect(build(split).state).toBe("loading");
      expect(build({ ...split, revenueSplit: failed }).state).toBe("error");
    });

    it("no las espera quien no factura", () => {
      expect(
        build({ ...split, permissions: { createInvoice: false } }).state,
      ).toBe("ready");
    });
  });

  describe("sin acceso a Costos (Despachador)", () => {
    const permissions = { readCosts: false };

    it("En ruta no ofrece la tarifa", () => {
      expect(build({ permissions }).byId.adjust_trip!.description).toBe(
        "Paradas pendientes y cargas nuevas.",
      );
    });

    it("Programado tampoco", () => {
      expect(
        build({
          permissions,
          trip: { status: TripStatus.SCHEDULED },
          access: { canEditStructural: true },
        }).byId.adjust_trip!.description,
      ).toBe("Ruta, horarios y cargas.");
    });
  });
});
