import { describe, expect, it } from "vitest";

import { TripStatus } from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";

import {
  classifyInvoicingBlockReason,
  resolveTripQuickActions,
  type TripQuickActionsContext,
} from "./resolveTripQuickActions";

type Overrides = Partial<
  Omit<TripQuickActionsContext, "permissions" | "access">
> & {
  permissions?: Partial<TripQuickActionsContext["permissions"]>;
  access?: Partial<TripQuickActionsContext["access"]>;
};

const ROUTE_REASON =
  "Completa la ruta: faltan coordenadas en una o más paradas (pestaña Ruta).";
const CARGO_REASON =
  "Captura al menos una carga (mercancía) antes de generar la factura (pestaña Carga).";

/** Administrador, viaje En ruta, listo para facturar y sin factura. */
function resolve(overrides: Overrides = {}) {
  const { permissions, access, ...rest } = overrides;
  const actions = resolveTripQuickActions({
    status: TripStatus.IN_PROGRESS,
    isFalseTrip: false,
    isSinFactura: false,
    invoicing: tripInvoicingFixture({ canGenerateInvoice: true }),
    cargoCount: 1,
    routeReady: true,
    hasArrival: false,
    hasDeliveredCargo: false,
    hasReturnedCargo: false,
    falseTripBlockCode: "FALSE_TRIP_NO_ARRIVAL",
    hasDraftSplit: false,
    splitAllowed: true,
    canCreateFreightInvoice: true,
    invoice: null,
    ...rest,
    permissions: {
      updateTrip: true,
      operateTrip: true,
      createInvoice: true,
      updateInvoice: true,
      substituteInvoice: true,
      ...permissions,
    },
    access: {
      canEditStructural: false,
      canReplanPendingStops: true,
      canAppendCargo: true,
      canEditBaseRate: true,
      canReassignFleet: true,
      canCorrectBeforeStamp: false,
      canCreateExpenses: true,
      expenseWindowOpen: false,
      expenseWindowUntilLabel: null,
      ...access,
    },
  });
  return Object.fromEntries(actions.map((action) => [action.id, action]));
}

const stamped = tripInvoicingFixture({
  hasActiveInvoice: true,
  invoiceId: "inv-1",
  invoiceFolio: "F-1204",
  invoiceStatus: "stamped",
});

const withStamped: Overrides = {
  invoicing: stamped,
  splitAllowed: false,
  canCreateFreightInvoice: false,
};

const closedAccess = {
  canReplanPendingStops: false,
  canAppendCargo: false,
  canEditBaseRate: false,
  canReassignFleet: false,
};

/** Textos vigentes del API: tripInvoiceOperationReadiness y tripInvoicingPreStampV2. */
describe("classifyInvoicingBlockReason", () => {
  it.each([
    [
      "Completa la ruta: se necesitan al menos dos paradas listas para Carta Porte (pestaña Ruta).",
      "route",
    ],
    [ROUTE_REASON, "route"],
    [
      "Completa la ruta: faltan distancias entre paradas (pestaña Ruta).",
      "route",
    ],
    [
      "Completa la ruta y los datos de Carta Porte antes de generar la factura (pestaña Ruta).",
      "route",
    ],
    [CARGO_REASON, "cargo"],
    [
      "Programa el viaje para poder generar la factura (pre-emisión fiscal).",
      "other",
    ],
    ["Este viaje no está en un estado que permita generar factura.", "other"],
    [null, null],
  ])("%s → %s", (reason, expected) => {
    expect(classifyInvoicingBlockReason(reason)).toBe(expected);
  });
});

describe("resolveTripQuickActions", () => {
  it("con un motivo desconocido no afirma que la ruta esté lista", () => {
    const { invoice_trip } = resolve({
      cargoCount: 0,
      splitAllowed: false,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: "Texto nuevo del API." }),
    });
    expect(invoice_trip).toMatchObject({
      group: "not_applicable",
      description: "Este viaje no se puede facturar por ahora.",
    });
  });

  it("En ruta sin llegada ni cargas: muestra qué falta y dónde se resuelve", () => {
    const actions = resolve({
      cargoCount: 0,
      splitAllowed: false,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: CARGO_REASON }),
    });

    expect(actions.adjust_trip).toMatchObject({
      group: "available",
      description: "Paradas pendientes, cargas nuevas y tarifa.",
      cta: { target: { kind: "tab", tab: "route" } },
    });
    expect(actions.support_staff).toMatchObject({
      group: "available",
      cta: { target: { kind: "assign_fleet" } },
    });
    expect(actions.false_trip).toMatchObject({
      group: "missing",
      requirements: [
        { done: true },
        { done: true },
        { done: false, text: "registrar la llegada a una parada" },
      ],
      cta: { label: "Registrar llegada", target: { kind: "operate" } },
    });
    for (const id of ["revenue_split", "invoice_trip"]) {
      expect(actions[id]).toMatchObject({
        group: "missing",
        requirements: [
          { done: true, text: "Ruta con datos de Carta Porte" },
          { done: false, text: "al menos una carga" },
        ],
        cta: { target: { kind: "tab", tab: "cargo" } },
      });
    }
    expect(actions.correct_invoice).toMatchObject({
      group: "not_applicable",
      description: "Este viaje todavía no tiene factura.",
    });
  });

  it("Completado sin timbrar: Ajustar abre la corrección; timbrado, solo gastos", () => {
    const completed: Overrides = {
      status: TripStatus.COMPLETED,
      falseTripBlockCode: "FALSE_TRIP_NOT_IN_PROGRESS",
    };
    const window = { expenseWindowOpen: true, expenseWindowUntilLabel: "25 de enero" };

    expect(
      resolve({
        ...completed,
        access: { ...closedAccess, ...window, canCorrectBeforeStamp: true },
      }).adjust_trip,
    ).toMatchObject({
      group: "available",
      description: "Carga en Cargas y flete en Facturación, antes de timbrar.",
      cta: { target: { kind: "tab", tab: "cargo" } },
    });
    expect(
      resolve({
        ...completed,
        ...withStamped,
        access: { ...closedAccess, ...window },
      }).adjust_trip,
    ).toMatchObject({
      group: "available",
      cta: { target: { kind: "tab", tab: "costs" } },
    });
  });

  it("Programado listo: repartir y facturar disponibles; viaje en falso todavía no", () => {
    const actions = resolve({
      status: TripStatus.SCHEDULED,
      falseTripBlockCode: "FALSE_TRIP_NOT_IN_PROGRESS",
      access: { canEditStructural: true },
    });

    expect(actions.adjust_trip!.description).toBe(
      "Ruta, horarios, cargas y tarifa.",
    );
    expect(actions.revenue_split).toMatchObject({
      group: "available",
      cta: { target: { kind: "revenue_split" } },
    });
    expect(actions.invoice_trip).toMatchObject({
      group: "available",
      cta: { target: { kind: "create_invoice" } },
    });
    expect(actions.false_trip!.group).toBe("not_applicable");
  });

  it("Reserva: pide ruta, carga y confirmar; la ruta va primero", () => {
    const { invoice_trip } = resolve({
      status: TripStatus.DRAFT,
      routeReady: false,
      cargoCount: 0,
      splitAllowed: false,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({
        blockReason: "Programa el viaje para poder generar la factura.",
      }),
    });

    expect(invoice_trip!.requirements!.map(({ done }) => done)).toEqual([
      false,
      false,
      false,
    ]);
    expect(invoice_trip!.cta!.target).toEqual({ kind: "tab", tab: "route" });
  });

  it("ruta incompleta: conserva el motivo del API sin nombrar la pestaña", () => {
    const { invoice_trip } = resolve({
      splitAllowed: false,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: ROUTE_REASON }),
    });

    expect(invoice_trip).toMatchObject({
      group: "missing",
      description:
        "Completa la ruta: faltan coordenadas en una o más paradas.",
      cta: { label: "Ir a Ruta" },
    });
  });

  it("ruta incompleta en Completado: no manda a Ruta y remite a soporte", () => {
    const actions = resolve({
      status: TripStatus.COMPLETED,
      splitAllowed: false,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: ROUTE_REASON }),
      access: closedAccess,
    });
    for (const id of ["revenue_split", "invoice_trip"]) {
      expect(actions[id]).toMatchObject({
        group: "missing",
        description:
          "Completa la ruta: faltan coordenadas en una o más paradas. La ruta de un viaje completado no se puede cambiar desde aquí. Escribe a soporte.",
      });
      expect(actions[id]!.cta).toBeUndefined();
    }
  });

  it("Contador en Programado sin cargas: ve qué falta y a quién pedirlo, sin botón", () => {
    const { invoice_trip } = resolve({
      status: TripStatus.SCHEDULED,
      cargoCount: 0,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: CARGO_REASON }),
      permissions: { updateTrip: false, operateTrip: false },
      access: { ...closedAccess, canEditStructural: false },
    });
    expect(invoice_trip).toMatchObject({
      group: "missing",
      description: "Pídelo a un Administrador, Gerente o Despachador.",
      requirements: [{ done: true }, { done: false, text: "al menos una carga" }],
    });
    expect(invoice_trip!.cta).toBeUndefined();
  });

  it("Completado sin cargas: quien corrige antes de timbrar sí va a Cargas", () => {
    const { invoice_trip } = resolve({
      status: TripStatus.COMPLETED,
      cargoCount: 0,
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: CARGO_REASON }),
      permissions: { updateTrip: false },
      access: { ...closedAccess, canCorrectBeforeStamp: true },
    });
    expect(invoice_trip!.cta!.target).toEqual({ kind: "tab", tab: "cargo" });
    expect(invoice_trip!.description).toBeUndefined();
  });

  describe("viaje en falso con la factura de flete vigente", () => {
    const freight = (invoiceStatus: "stamped" | "cancellation_pending") => ({
      ...withStamped,
      status: TripStatus.COMPLETED,
      isFalseTrip: true,
      invoicing: { ...stamped, invoiceStatus },
    });

    it("Gerente: falta cancelarla y la abre desde ahí, sin la guía de facturar", () => {
      const { invoice_trip } = resolve(freight("stamped"));
      expect(invoice_trip).toMatchObject({
        group: "missing",
        requirements: [
          { done: false, text: "cancelar la factura de flete F-1204" },
        ],
        cta: {
          label: "Abrir factura",
          target: { kind: "open_invoice", invoiceId: "inv-1" },
        },
      });
      expect(invoice_trip!.helpArticleId).toBeUndefined();
    });

    it("Contador: mismo pendiente, sin botón", () => {
      const { invoice_trip } = resolve({
        ...freight("stamped"),
        permissions: { substituteInvoice: false },
      });
      expect(invoice_trip).toMatchObject({
        group: "missing",
        description: "Pídelo a un Administrador o Gerente.",
      });
      expect(invoice_trip!.cta).toBeUndefined();
    });

    it("en cancelación: pide esperar al SAT", () => {
      const { invoice_trip } = resolve(freight("cancellation_pending"));
      expect(invoice_trip!.requirements).toEqual([
        {
          done: false,
          text: "esperar a que la factura de flete quede cancelada ante el SAT",
        },
      ]);
      expect(invoice_trip!.cta).toBeUndefined();
    });

    it("solicitud enviándose: no pide cancelarla ni corregirla", () => {
      const input = freight("stamped");
      const { invoice_trip, correct_invoice } = resolve({
        ...input,
        invoicing: { ...input.invoicing, primaryTransportCancellation: "requesting" },
      });
      expect(invoice_trip!.requirements![0]!.text).toMatch(/^esperar a que/);
      expect(correct_invoice!.description).toBe(
        "La cancelación de la factura está en proceso.",
      );
    });

    it("rechazada por el cliente: lo dice y abre la factura", () => {
      const input = freight("cancellation_pending");
      const { invoice_trip, correct_invoice } = resolve({
        ...input,
        invoicing: { ...input.invoicing, primaryTransportCancellation: "rejected" },
      });
      expect(invoice_trip!.description).toMatch(/^El cliente rechazó la cancelación\. La factura F-1204 sigue vigente\./);
      expect(invoice_trip!.cta?.target).toEqual({ kind: "open_invoice", invoiceId: "inv-1" });
      expect(correct_invoice!.description).toBe(invoice_trip!.description);
    });

    it("Despachador: lo hace otra persona", () => {
      const { invoice_trip } = resolve({
        ...freight("stamped"),
        permissions: { createInvoice: false, substituteInvoice: false },
      });
      expect(invoice_trip!.group).toBe("other_role");
    });

    it("ya cancelada: se puede facturar", () => {
      const { invoice_trip } = resolve({
        status: TripStatus.COMPLETED,
        isFalseTrip: true,
        invoicing: tripInvoicingFixture({ canGenerateFalseTripInvoice: true }),
      });
      expect(invoice_trip!.group).toBe("available");
    });
  });

  it("ruta incompleta sin permiso de editarla (Contador): dice a quién pedirlo", () => {
    const { invoice_trip } = resolve({
      canCreateFreightInvoice: false,
      invoicing: tripInvoicingFixture({ blockReason: ROUTE_REASON }),
      permissions: { updateTrip: false, operateTrip: false },
      access: closedAccess,
    });
    expect(invoice_trip!.group).toBe("missing");
    expect(invoice_trip!.description).toContain(
      "Pídelo a un Administrador, Gerente o Despachador.",
    );
    expect(invoice_trip!.cta).toBeUndefined();
  });

  describe("viaje en falso", () => {
    it("se declara cuando la regla del paquete lo permite", () => {
      const { false_trip } = resolve({
        hasArrival: true,
        falseTripBlockCode: null,
      });
      expect(false_trip).toMatchObject({
        group: "available",
        cta: { target: { kind: "declare_false_trip" } },
      });
    });

    it("despachador con factura timbrada: avisa lo que sigue en facturación", () => {
      const { false_trip } = resolve({
        ...withStamped,
        hasArrival: true,
        falseTripBlockCode: null,
        permissions: { substituteInvoice: false },
      });
      expect(false_trip!.group).toBe("available");
      expect(false_trip!.description).toContain("facturación cancela");
    });

    it("con reparto activo pide cancelarlo primero", () => {
      const { false_trip } = resolve({
        hasArrival: true,
        falseTripBlockCode: "SPLIT_INCOMPATIBLE_WITH_FALSE_TRIP",
        invoicing: tripInvoicingFixture({
          hasActiveSplit: true,
          splitLegsTotal: 2,
        }),
      });
      expect(false_trip).toMatchObject({
        group: "missing",
        cta: { target: { kind: "revenue_split" } },
      });
    });

    it.each([
      ["carga entregada", { hasDeliveredCargo: true }],
      [
        "carga devuelta, aunque la regla lo permita",
        { hasReturnedCargo: true, hasArrival: true, falseTripBlockCode: null },
      ],
      ["Sin factura", { isSinFactura: true }],
      ["ya declarado", { isFalseTrip: true }],
      ["completado", { status: TripStatus.COMPLETED }],
      [
        "motivo desconocido de la regla",
        { hasArrival: true, falseTripBlockCode: "OTRO" },
      ],
    ] satisfies [string, Overrides][])("no aplica: %s", (_name, overrides) => {
      expect(resolve(overrides).false_trip!.group).toBe("not_applicable");
    });
  });

  describe("corregir la factura", () => {
    it("Completado con cobros: dice cuánto y lleva a los pagos", () => {
      const actions = resolve({
        ...withStamped,
        status: TripStatus.COMPLETED,
        invoice: {
          canSubstitute: false,
          totalPaidLabel: "$10,000.00",
          hasOpenReplacement: false,
        },
        access: {
          ...closedAccess,
          expenseWindowOpen: true,
          expenseWindowUntilLabel: "12 de diciembre",
        },
      });

      expect(actions.correct_invoice).toMatchObject({
        group: "missing",
        cta: {
          label: "Ver pagos",
          target: { kind: "open_invoice", invoiceId: "inv-1" },
        },
      });
      expect(actions.correct_invoice!.requirements![1]!.text).toContain(
        "$10,000.00",
      );
      expect(actions.adjust_trip!.description).toBe(
        "Solo gastos tardíos, hasta el 12 de diciembre.",
      );
      expect(actions.invoice_trip!.description).toBe(
        "El flete ya está facturado en F-1204.",
      );
      expect(actions.support_staff!.group).toBe("not_applicable");
      expect(actions.revenue_split!.group).toBe("not_applicable");
    });

    it("sin cobros se sustituye; mientras carga no promete nada", () => {
      expect(
        resolve({
          ...withStamped,
          invoice: {
            canSubstitute: true,
            totalPaidLabel: null,
            hasOpenReplacement: false,
          },
        }).correct_invoice!.description,
      ).toBe("Se emite una nueva y se cancela la anterior.");
      expect(resolve(withStamped).correct_invoice!.description).toBe(
        "Ábrela para ver cómo corregirla.",
      );
    });

    it("viaje en falso: abre la factura de flete para cancelarla", () => {
      const { correct_invoice } = resolve({
        ...withStamped,
        isFalseTrip: true,
      });
      expect(correct_invoice!.description).toContain("se cancela");
    });

    it("borrador: facturar y corregir abren el mismo borrador", () => {
      const actions = resolve({
        ...withStamped,
        invoicing: tripInvoicingFixture({
          hasActiveInvoice: true,
          invoiceId: "inv-2",
          invoiceStatus: "draft",
        }),
      });
      const target = { kind: "open_invoice", invoiceId: "inv-2" };
      expect(actions.invoice_trip!.cta!.target).toEqual(target);
      expect(actions.correct_invoice!.cta!.target).toEqual(target);
    });
  });

  describe("por rol", () => {
    it("Despachador: no factura ni corrige, y dice a quién pedirlo", () => {
      const permissions = {
        createInvoice: false,
        updateInvoice: false,
        substituteInvoice: false,
      };
      expect(
        resolve({ canCreateFreightInvoice: false, permissions }).invoice_trip,
      ).toMatchObject({
        group: "other_role",
        description: "Pídelo a un Administrador, Gerente o Contador.",
      });
      expect(
        resolve({ ...withStamped, permissions }).correct_invoice,
      ).toMatchObject({
        group: "other_role",
        description: "Pídelo a un Administrador o Gerente.",
      });
    });

    it("Contador: factura, pero la operación la hace otra persona", () => {
      const actions = resolve({
        permissions: {
          updateTrip: false,
          operateTrip: false,
          substituteInvoice: false,
        },
        access: closedAccess,
      });
      expect(actions.adjust_trip!.group).toBe("other_role");
      expect(actions.support_staff!.group).toBe("other_role");
      expect(actions.false_trip!.group).toBe("other_role");
      expect(actions.revenue_split!.group).toBe("other_role");
      expect(actions.invoice_trip!.group).toBe("available");
    });
  });

  it("viaje cancelado sin factura: nada aplica y nada ofrece botón", () => {
    const actions = resolve({
      status: TripStatus.CANCELLED,
      canCreateFreightInvoice: false,
      splitAllowed: false,
      invoicing: tripInvoicingFixture(),
      access: closedAccess,
    });
    for (const action of Object.values(actions)) {
      expect(action.group).toBe("not_applicable");
      expect(action.cta).toBeUndefined();
    }
  });
});
