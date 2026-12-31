import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { useDashboardAttention } from "./useDashboardAttention";

const mocks = vi.hoisted(() => ({
  opsDay: undefined as unknown,
  overdueTrips: 1,
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (resource: string) => resource === "trips",
  }),
}));
vi.mock("@features/approvals/application", () => ({
  useApprovalsPendingCountsByType: () => ({}),
}));
vi.mock("@features/trips/application", () => ({
  useInvoiceableWorkbenchSummary: () => ({}),
  useTripOpsDaySummary: () => ({ data: mocks.opsDay }),
  useTripWorkbenchSummary: () => ({
    summary: { overdue: mocks.overdueTrips, draft: 0 },
    isLoading: false,
    hasError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@features/finance/application", () => ({
  FINANCE_COBROS_PATH: "",
  FINANCE_HUB_PATH: "",
  FINANCE_INVOICEABLE_PATH: "",
  useFinanceSummary: () => ({}),
  useRepExceptions: () => ({}),
}));
vi.mock("@features/settlements/application", () => ({
  SETTLEMENTS_LIST_PATH: "",
  useSettlementsNavBadges: () => ({}),
}));
vi.mock("@features/billing", () => ({
  useEntitlement: () => ({ state: "inactive" }),
}));
vi.mock("@features/monitoring/application", () => ({
  useGpsAlertsSummary: () => ({}),
}));
vi.mock("@features/fleet-documents/application", () => ({
  useDocumentExpirySummary: () => ({}),
}));

const rows = () =>
  renderHook(() => useDashboardAttention({ showFinance: false })).result.current
    .rows;
const row = () => rows().find((item) => item.id === "overdue_appointments");
const withOverdue = (count: number) => ({
  overdueAppointments: {
    count,
    oldestDueAt: count ? "2020-01-01T21:30:00.000Z" : null,
    oldestTripId: count ? "trip-9" : null,
  },
});

describe("Inicio · citas vencidas sin llegada", () => {
  beforeEach(() => {
    mocks.opsDay = undefined;
  });

  it("no aparece si la API no lo manda", () => {
    mocks.opsDay = {};
    expect(row()).toBeUndefined();
  });

  it("con cero cuenta como al día", () => {
    mocks.opsDay = withOverdue(0);
    expect(row()).toMatchObject({ kind: "clear" });
  });

  it("va justo debajo de «Viajes con retraso» y dice la más antigua", () => {
    mocks.opsDay = withOverdue(2);
    const ids = rows().map((item) => item.id);
    expect(ids.indexOf("overdue_appointments")).toBe(
      ids.indexOf("overdue_trips") + 1,
    );
    expect(row()).toMatchObject({
      kind: "ok",
      count: 2,
      title: "Citas vencidas sin llegada",
      ctaLabel: "Ver viajes",
      href: "/trips",
      breakdown: "La más antigua venció el 1 ene, 15:30",
      labelDetail: "citas vencidas sin llegada",
    });
  });

  it("con una sola abre ese viaje", () => {
    mocks.opsDay = withOverdue(1);
    expect(row()).toMatchObject({
      href: "/trips/trip-9",
      labelDetail: "cita vencida sin llegada",
    });
  });
});
