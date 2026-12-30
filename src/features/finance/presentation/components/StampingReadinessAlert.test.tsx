import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { StampingReadiness } from "@features/invoicing";
import {
  isStampsBagLow,
  stampsRemainingInBag,
} from "@features/invoicing/domain";
import { mapStampingReadiness } from "@features/invoicing/infrastructure/mappers";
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
    testMode?: boolean;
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
    testMode: overrides.testMode,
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

  describe("HS-47: bloqueo por plan sin cantidades", () => {
    const alertFor = (blockReasons: string[], canStamp = false) => {
      mockUseStampingReadiness.mockReturnValue({
        data: readiness({ canStamp, stamps: null, blockReasons }),
        isLoading: false,
        isError: false,
      });
      return renderAlert();
    };

    it.each([
      ["STAMP_QUOTA_EXCEEDED", "Se acabaron los timbres de tu prueba"],
      ["TRIAL_ENDED", "Tu prueba llegó a su fecha de fin"],
      [
        "SUBSCRIPTION_INACTIVE",
        "No puedes timbrar: tu empresa no tiene un plan activo",
      ],
    ])("%s: dice la causa y lleva a Tu plan", (code, title) => {
      alertFor(["STAMP_QUOTA_BLOCKED", code]);
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: copy.viewPlan })).toHaveAttribute(
        "href",
        "/settings/subscription",
      );
    });

    it("sin billing:read pide a un administrador", () => {
      mockHasPermission.mockReturnValue(false);
      alertFor(["STAMP_QUOTA_BLOCKED", "TRIAL_ENDED"]);
      expect(screen.getByText(copy.askAdmin)).toBeInTheDocument();
      expect(screen.queryByRole("link")).toBeNull();
    });

    it("API anterior, sin la causa: texto que ya existía", () => {
      alertFor(["STAMP_QUOTA_BLOCKED"]);
      expect(screen.getByText(copy.stampsBlockedTitle)).toBeInTheDocument();
      expect(screen.getByText(copy.stampsBlockedBody)).toBeInTheDocument();
    });

    it("cliente, sin motivo de plan: sin aviso", () => {
      mockHasPermission.mockReturnValue(false);
      expect(alertFor([], true).container).toBeEmptyDOMElement();
    });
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

  it("W18: bolsa del mes agotada avisa en ámbar sin bloquear (Ver consumo)", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        stamps: {
          included: 210,
          used: 215,
          overage: 5,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
      isLoading: false,
      isError: false,
    });

    const { container } = renderAlert();

    expect(screen.getByText(copy.stampsExhaustedTitle(210))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: copy.viewUsage })).toHaveAttribute(
      "href",
      "/settings/subscription",
    );
    expect(container.querySelector("[role='alert']")?.className).toMatch(
      /warning/,
    );
  });

  it("W18: pocos timbres → «Te quedan N de M» en ámbar", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        stamps: {
          included: 420,
          used: 382,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
      isLoading: false,
      isError: false,
    });

    renderAlert();
    expect(screen.getByText(copy.stampsRemaining(38, 420))).toBeInTheDocument();
  });

  it("W18: bolsa con margen + modo de prueba → aviso de modo de prueba, sin CTA", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({ testMode: true }),
      isLoading: false,
      isError: false,
    });

    renderAlert();
    expect(screen.getByText(copy.testModeTitle)).toBeInTheDocument();
    expect(screen.getByText(copy.testModeBody)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("W18: timbres bajos ganan sobre modo de prueba (un solo aviso)", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        testMode: true,
        stamps: {
          included: 210,
          used: 210,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
      }),
      isLoading: false,
      isError: false,
    });

    renderAlert();
    expect(screen.getByText(copy.stampsExhaustedTitle(210))).toBeInTheDocument();
    expect(screen.queryByText(copy.testModeTitle)).not.toBeInTheDocument();
  });

  it("W18: bolsa con margen y sin modo de prueba → sin aviso", () => {
    const { container } = renderAlert();
    expect(container).toBeEmptyDOMElement();
  });
});

// W18 (QA E6 r4, fusionado): la bolsa y el modo de prueba «avisan sin bloquear»,
// pero no ocultan un bloqueo real (`blocks_stamping` u otro `can_stamp=false`).
describe("StampingReadinessAlert W18 · la bolsa / modo prueba no ocultan un bloqueo real", () => {
  const exhaustedBlocked = {
    included: 210,
    used: 210,
    overage: 0,
    prepaidRemaining: 0,
    periodEnd: "2026-12-31",
    blocksStamping: true,
  };

  beforeEach(() => {
    mockHasPermission.mockImplementation(
      (module: string) => module === "billing" || module === "settings",
    );
    mockHasRole.mockImplementation((role: string) => role === "admin");
  });

  function renderWith(data: StampingReadiness) {
    mockUseStampingReadiness.mockReturnValue({
      data,
      isLoading: false,
      isError: false,
    });
    return renderAlert();
  }

  it("blocks_stamping + bolsa en 0 + modo prueba → rojo «No puedes timbrar» (no ámbar)", () => {
    const { container } = renderWith(
      readiness({
        canStamp: false,
        blockReasons: ["stamps_quota"],
        stamps: exhaustedBlocked,
        testMode: true,
      }),
    );
    expect(screen.getByText(copy.stampsBlockedTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(copy.stampsExhaustedTitle(210)),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(copy.testModeTitle)).not.toBeInTheDocument();
    expect(container.querySelector("[role='alert']")?.className).toMatch(
      /destructive/,
    );
  });

  it("otro bloqueo (PAC sin conexión) con bolsa baja y modo prueba → gana el bloqueo", () => {
    renderWith(
      readiness({
        canStamp: false,
        blockReasons: ["pac_ping_fail"],
        preparation: { pacPing: "fail" },
        stamps: { ...exhaustedBlocked, used: 205, blocksStamping: false },
        testMode: true,
      }),
    );
    expect(screen.getByText(copy.pacFailTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(copy.stampsRemaining(5, 210)),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(copy.testModeTitle)).not.toBeInTheDocument();
  });

  it("dominio: isStampsBagLow es false cuando bloquea; restante = included − used (≥ 0, sin prepago)", () => {
    expect(isStampsBagLow(exhaustedBlocked)).toBe(false);
    expect(
      isStampsBagLow({ ...exhaustedBlocked, blocksStamping: false }),
    ).toBe(true);
    expect(
      stampsRemainingInBag({
        ...exhaustedBlocked,
        used: 230,
        prepaidRemaining: 500,
      }),
    ).toBe(0);
    // Umbral 10 % o 40 (el mayor): 420 → 42.
    const base = { ...exhaustedBlocked, included: 420, blocksStamping: false };
    expect(isStampsBagLow({ ...base, used: 378 })).toBe(true); // quedan 42
    expect(isStampsBagLow({ ...base, used: 377 })).toBe(false); // quedan 43
  });

  it("mapper: blocks_stamping y test_mode del API llegan al dominio", () => {
    const mapped = mapStampingReadiness({
      preparation: {
        identity: "ready",
        certificate: "ready",
        certificate_days_remaining: 100,
        numbering: "ready",
        finkok_emitter: "ready",
        pac_ping: "ok",
      },
      stamps: {
        included: 210,
        used: 210,
        overage: 0,
        prepaid_remaining: 0,
        period_end: "2026-12-31T06:00:00.000Z",
        blocks_stamping: true,
      },
      can_stamp: false,
      block_reasons: ["stamps_quota"],
      test_mode: true,
    });
    expect(mapped.stamps?.blocksStamping).toBe(true);
    expect(mapped.canStamp).toBe(false);
    expect(mapped.testMode).toBe(true);
    expect(mapStampingReadiness({ can_stamp: true }).testMode).toBe(false);
  });
});

// 5b (decisión CEO 2026-12-05): CSD sin vigencia conocida → «Sin verificar» en ámbar.
describe("StampingReadinessAlert 5b · sello sin verificar", () => {
  beforeEach(() => {
    mockHasPermission.mockImplementation(
      (module: string) => module === "billing" || module === "settings",
    );
    mockHasRole.mockImplementation((role: string) => role === "admin");
  });

  const unverified = () =>
    readiness({
      preparation: { certificate: "unverified", certificateDaysRemaining: null },
    });

  it("aviso ámbar sin bloquear; admin con CTA a Datos para facturar", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: unverified(),
      isLoading: false,
      isError: false,
    });
    const { container } = renderAlert();
    expect(
      screen.getByText(copy.certificateUnverifiedTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.reviewCertificate }),
    ).toHaveAttribute("href", "/settings/billing");
    expect(container.querySelector("[role='alert']")?.className).toMatch(
      /warning/,
    );
  });

  it("no admin: solo texto, sin CTA ni «Pide a un administrador»", () => {
    mockHasRole.mockReturnValue(false);
    mockUseStampingReadiness.mockReturnValue({
      data: unverified(),
      isLoading: false,
      isError: false,
    });
    renderAlert();
    expect(
      screen.getByText(copy.certificateUnverifiedTitle),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText(copy.askAdmin)).not.toBeInTheDocument();
  });

  it("un bloqueo real gana al aviso de sello sin verificar", () => {
    mockUseStampingReadiness.mockReturnValue({
      data: readiness({
        canStamp: false,
        blockReasons: ["NUMBERING_PENDING"],
        preparation: {
          certificate: "unverified",
          certificateDaysRemaining: null,
          numbering: "pending",
        },
      }),
      isLoading: false,
      isError: false,
    });
    renderAlert();
    expect(screen.getByText(copy.numberingPendingTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(copy.certificateUnverifiedTitle),
    ).not.toBeInTheDocument();
  });

  it("mapper: certificate «unverified» del API llega al dominio", () => {
    const mapped = mapStampingReadiness({
      preparation: { certificate: "unverified", certificate_days_remaining: null },
      can_stamp: true,
      block_reasons: [],
    });
    expect(mapped.preparation.certificate).toBe("unverified");
    expect(mapped.preparation.certificateDaysRemaining).toBeNull();
    expect(mapped.canStamp).toBe(true);
  });
});
