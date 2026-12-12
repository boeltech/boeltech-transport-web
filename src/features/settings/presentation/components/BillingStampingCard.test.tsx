import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { FinkokEmitterStatuses, PacProviders } from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import { BillingStampingCard } from "./BillingStampingCard";

const copy = billingSettingsCopy.stamping;

describe("BillingStampingCard (A1-F5 H-3)", () => {
  it("con resultado de sesión usa connectionCheckedAt, no finkokEmitter.checkedAt viejo", () => {
    render(
      <BillingStampingCard
        provider={PacProviders.FINKOK}
        connection="ready"
        isCheckingConnection={false}
        canRunDiagnostics
        connectionResult={{
          success: true,
          message: "OK",
          provider: PacProviders.FINKOK,
          environment: "sandbox",
          errorType: null,
        }}
        connectionCheckedAt="2026-12-11T18:30:00.000Z"
        onTestConnection={vi.fn()}
        finkokEmitter={{
          visible: true,
          status: FinkokEmitterStatuses.READY,
          detail: null,
          checkedAt: "2026-01-01T12:00:00.000Z",
          rowStatus: "ready",
          blocksReady: false,
        }}
      />,
    );

    const lastCheck = screen.getByText(copy.lastCheckLabel).closest("div");
    expect(lastCheck?.textContent).toMatch(/correcta/);
    // Hora de la prueba de sesión (18:30Z → 12:30 CDMX), no la vieja de enero.
    expect(lastCheck?.textContent).toMatch(/12:30/);
    expect(lastCheck?.textContent).not.toMatch(/06:00/);
  });

  it("sin checkedAt ni sesión no inventa hora en cada render («Sin comprobar»)", () => {
    const { rerender } = render(
      <BillingStampingCard
        provider={PacProviders.FINKOK}
        connection="pending"
        isCheckingConnection={false}
        canRunDiagnostics
        onTestConnection={vi.fn()}
        finkokEmitter={{
          visible: true,
          status: FinkokEmitterStatuses.NOT_REGISTERED,
          detail: null,
          checkedAt: null,
          rowStatus: "pending",
          blocksReady: true,
        }}
      />,
    );

    expect(screen.getByText(copy.lastCheckUnknown)).toBeInTheDocument();

    rerender(
      <BillingStampingCard
        provider={PacProviders.FINKOK}
        connection="pending"
        isCheckingConnection={false}
        canRunDiagnostics
        onTestConnection={vi.fn()}
        finkokEmitter={{
          visible: true,
          status: FinkokEmitterStatuses.NOT_REGISTERED,
          detail: null,
          checkedAt: null,
          rowStatus: "pending",
          blocksReady: true,
        }}
      />,
    );

    expect(screen.getByText(copy.lastCheckUnknown)).toBeInTheDocument();
  });
});
