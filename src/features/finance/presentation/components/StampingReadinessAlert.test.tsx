import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { StampingReadiness } from "@features/invoicing";
import { StampingReadinessAlert } from "./StampingReadinessAlert";
import { financeCopy } from "../copy";

const { mockHasPermission, mockHasRole, mockUseStampingReadiness } = vi.hoisted(
  () => ({
    mockHasPermission: vi.fn(),
    mockHasRole: vi.fn(),
    mockUseStampingReadiness: vi.fn(),
  }),
);

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
    hasRole: mockHasRole,
  }),
}));

vi.mock("@features/invoicing", () => ({
  useStampingReadiness: (...args: unknown[]) =>
    mockUseStampingReadiness(...args),
}));

const copy = financeCopy.invoices.readiness;

function readiness(
  overrides: {
    preparation?: Partial<StampingReadiness["preparation"]>;
    stamps?: StampingReadiness["stamps"];
    canStamp?: boolean;
    blockReasons?: string[];
  } = {},
): StampingReadiness {
  return {
    preparation: {
      identity: "ready",
      certificate: "ready",
      certificateDaysRemaining: 200,
      numbering: "ready",
      finkokEmitter: "ready",
      pacPing: "ok",
      ...overrides.preparation,
    },
    stamps:
      overrides.stamps === undefined
        ? {
            included: 420,
            used: 10,
            overage: 0,
            prepaidRemaining: 0,
            periodEnd: "2026-12-31",
            blocksStamping: false,
          }
        : overrides.stamps,
    canStamp: overrides.canStamp ?? true,
    blockReasons: overrides.blockReasons ?? [],
  };
}

function renderAlert() {
  return render(
    <MemoryRouter>
      <StampingReadinessAlert />
    </MemoryRouter>,
  );
}

describe("StampingReadinessAlert FA11", () => {
  beforeEach(() => {
    mockHasPermission.mockImplementation(
      (module: string) => module === "billing" || module === "settings",
    );
    mockHasRole.mockImplementation((role: string) => role === "admin");
    mockUseStampingReadiness.mockReturnValue({
      data: readiness(),
      isLoading: false,
      isError: false,
    });
  });

  it("gerente sin billing:read ve «Pide a un administrador» si stamps=null y no puede timbrar", () => {
    mockHasRole.mockReturnValue(false);
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "settings" && action === "update",
    );
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        canStamp: false,
        stamps: null,
        blockReasons: ["unknown"],
      }),
      isLoading: false,
      isError: false,
    });

    renderAlert();

    expect(screen.getByText(copy.cannotStampTitle)).toBeInTheDocument();
    expect(screen.getByText(copy.askAdmin)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: copy.goBillingSettings }),
    ).not.toBeInTheDocument();
  });

  it("sello vencido: admin CTA · no admin pide administrador", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        canStamp: false,
        preparation: { certificate: "expired", certificateDaysRemaining: -5 },
      }),
      isLoading: false,
      isError: false,
    });

    const { rerender } = renderAlert();
    expect(
      screen.getByRole("link", { name: copy.loadCertificate }),
    ).toHaveAttribute("href", "/settings/billing");

    mockHasRole.mockReturnValue(false);
    rerender(
      <MemoryRouter>
        <StampingReadinessAlert />
      </MemoryRouter>,
    );
    expect(screen.getByText(copy.askAdmin)).toBeInTheDocument();
  });

  it("sello por vencer: aviso textOnly para no admin", () => {
    mockHasRole.mockReturnValue(false);
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        preparation: {
          certificate: "expiring",
          certificateDaysRemaining: 40,
        },
      }),
      isLoading: false,
      isError: false,
    });

    renderAlert();

    expect(
      screen.getByText(copy.certificateExpiringTitle(40)),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.askAdmin)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
