import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";

import { formatDate } from "@shared/utils/dateUtils";
import { FinkokEmitterStatuses } from "../../domain";
import { BillingReadinessCard } from "./BillingReadinessCard";
import type {
  CertificateReadiness,
  FinkokEmitterReadiness,
  IdentityReadiness,
  NumberingReadiness,
} from "../utils/billingReadiness";

const READY_IDENTITY: IdentityReadiness = { status: "ready" };
const READY_CERTIFICATE: CertificateReadiness = {
  status: "ready",
  expiresAt: new Date("2028-01-15T00:00:00.000Z"),
  daysRemaining: 500,
  kindIssue: null,
};
const READY_NUMBERING: NumberingReadiness = { status: "ready", serie: "A" };

function finkokReady(): FinkokEmitterReadiness {
  return {
    visible: true,
    status: FinkokEmitterStatuses.READY,
    detail: null,
    rowStatus: "ready",
    blocksReady: false,
    // R-3 / K-8: checkedAt requerido por el tipo.
    checkedAt: null,
  };
}

function finkokNotRegistered(): FinkokEmitterReadiness {
  return {
    visible: true,
    status: FinkokEmitterStatuses.NOT_REGISTERED,
    detail: null,
    rowStatus: "pending",
    blocksReady: true,
    checkedAt: null,
  };
}

function finkokSuspended(): FinkokEmitterReadiness {
  return {
    visible: true,
    status: FinkokEmitterStatuses.SUSPENDED,
    detail: null,
    rowStatus: "pending",
    blocksReady: true,
    checkedAt: null,
  };
}

function renderCard(
  overrides: Partial<Parameters<typeof BillingReadinessCard>[0]> = {},
) {
  return render(
    <MemoryRouter>
      <BillingReadinessCard
        identity={READY_IDENTITY}
        certificate={READY_CERTIFICATE}
        numbering={READY_NUMBERING}
        connection="unknown"
        isCheckingConnection={false}
        provider="finkok"
        canRunDiagnostics
        onTestConnection={vi.fn()}
        {...overrides}
      />
    </MemoryRouter>,
  );
}

describe("BillingReadinessCard", () => {
  it("muestra franja con preparación e identidad/sello/numeración/conexión", () => {
    renderCard();

    expect(screen.getByTestId("billing-readiness-strip")).toBeInTheDocument();
    expect(screen.getByText("Preparación")).toBeInTheDocument();
    expect(screen.getByText("Identidad")).toBeInTheDocument();
    expect(screen.getByText("Sello digital")).toBeInTheDocument();
    expect(screen.getByText("Numeración")).toBeInTheDocument();
    expect(screen.getByText("Conexión")).toBeInTheDocument();
  });

  it("no muestra fila de alta ante el timbrador ni botón Dar de alta", () => {
    renderCard({
      finkokEmitter: finkokNotRegistered(),
      canMutateFinkokEmitter: true,
    });

    expect(
      screen.queryByText("Alta de tu empresa ante el timbrador"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Dar de alta tu empresa/i }),
    ).not.toBeInTheDocument();
  });

  it("muestra RFC ante el timbrador cuando el flag está on", () => {
    renderCard({ finkokEmitter: finkokReady() });

    expect(screen.getByText("RFC ante el timbrador")).toBeInTheDocument();
    expect(screen.getByText("✓ Registrado")).toBeInTheDocument();
  });

  it("oculta el paso RFC cuando no es visible (flag off)", () => {
    renderCard({
      finkokEmitter: {
        visible: false,
        status: FinkokEmitterStatuses.UNAVAILABLE,
        detail: null,
        rowStatus: "unknown",
        blocksReady: false,
        checkedAt: null,
      },
    });

    expect(screen.queryByText("RFC ante el timbrador")).not.toBeInTheDocument();
  });

  it("A3: no declara listo si falta el RFC aunque la conexión esté ok", () => {
    renderCard({
      connection: "ready",
      finkokEmitter: finkokNotRegistered(),
      canMutateFinkokEmitter: true,
    });

    expect(screen.getByText("Falta algo para facturar")).toBeInTheDocument();
    expect(
      screen.queryByText(/Listo para facturar/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Tus datos están completos/),
    ).not.toBeInTheDocument();
  });

  it("declara listo con núcleo + RFC ready + conexión", () => {
    renderCard({
      connection: "ready",
      finkokEmitter: finkokReady(),
      canMutateFinkokEmitter: true,
    });

    expect(screen.getByText(/Listo para facturar/)).toBeInTheDocument();
  });

  it("en suspendido muestra Suspendido en la franja", () => {
    renderCard({
      finkokEmitter: finkokSuspended(),
      canMutateFinkokEmitter: true,
    });

    expect(screen.getByText("Suspendido")).toBeInTheDocument();
    expect(
      screen.getByText("Contacta a soporte Boeltech"),
    ).toBeInTheDocument();
  });

  it("explica que el sello lo carga un admin cuando el rol no puede subirlo", () => {
    renderCard({
      certificate: {
        status: "pending",
        expiresAt: null,
        daysRemaining: null,
        kindIssue: null,
      },
      certificateUploadRestricted: true,
    });

    expect(screen.getByText("Falta cargarlo")).toBeInTheDocument();
    expect(screen.getByText("Lo carga un administrador")).toBeInTheDocument();
  });

  it("muestra No es CSD cuando kind no es CSD", () => {
    renderCard({
      certificate: {
        status: "pending",
        expiresAt: null,
        daysRemaining: null,
        kindIssue: "not_csd",
      },
    });

    expect(screen.getByText("No es CSD")).toBeInTheDocument();
  });

  it("muestra Sin verificar cuando el tipo no está verificado", () => {
    renderCard({
      certificate: {
        status: "pending",
        expiresAt: null,
        daysRemaining: null,
        kindIssue: "unverified",
      },
    });

    expect(screen.getByText("Sin verificar")).toBeInTheDocument();
  });

  it("avisa del vencimiento próximo del sello en la franja", () => {
    const expiresAt = new Date("2026-09-20T12:00:00.000Z");
    // Q-6: fecha civil UTC YMD (sin toISOString → −1 día CDMX).
    const civilYmd = "2026-09-20";
    renderCard({
      certificate: {
        status: "warning",
        expiresAt,
        daysRemaining: 50,
        kindIssue: null,
      },
    });

    expect(screen.getByText("Requiere atención")).toBeInTheDocument();
    expect(screen.getByText("Por vencer")).toBeInTheDocument();
    expect(
      screen.getByText(`hasta ${formatDate(civilYmd)}`),
    ).toBeInTheDocument();
  });

  it("5b: CSD sin vigencia conocida → «Sin verificar» ámbar, Requiere atención con copy propio", () => {
    renderCard({
      connection: "ready",
      certificate: {
        status: "warning",
        expiresAt: null,
        daysRemaining: null,
        kindIssue: null,
        expiryUnverified: true,
      },
    });

    expect(screen.getByText("Requiere atención")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Puedes timbrar; vuelve a cargar el sello para leer su vigencia",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Sin verificar")).toBeInTheDocument();
    expect(screen.getByText("vigencia desconocida")).toBeInTheDocument();
    expect(screen.queryByText("Vigente")).not.toBeInTheDocument();
    expect(screen.queryByText("Por vencer")).not.toBeInTheDocument();
  });

  it("reporta la serie y el folio siguiente sin inventar CTAs", () => {
    renderCard({ nextFolioLabel: "A-51" });

    expect(screen.getByText("✓ Serie A")).toBeInTheDocument();
    expect(screen.getByText("sigue A-51")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("declara listo para facturar con la conexión comprobada (flag off)", () => {
    const { rerender } = renderCard();
    expect(screen.getByText(/Tus datos están completos/)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <BillingReadinessCard
          identity={READY_IDENTITY}
          certificate={READY_CERTIFICATE}
          numbering={READY_NUMBERING}
          connection="ready"
          isCheckingConnection={false}
          provider="finkok"
          canRunDiagnostics
          onTestConnection={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Listo para facturar/)).toBeInTheDocument();
  });
});
