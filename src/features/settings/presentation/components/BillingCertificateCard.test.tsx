import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import type { BillingSettings } from "../../domain";
import type { CertificateReadiness } from "../utils/billingReadiness";
import { BillingCertificateCard } from "./BillingCertificateCard";

vi.mock("../../application/hooks", () => ({
  useUploadCertificate: () => ({ mutate: vi.fn(), isPending: false }),
}));

const baseSettings = {
  certificateConfigured: false,
  certificateExpiry: null,
  certificateKind: null,
} as BillingSettings;

const pendingMissing: CertificateReadiness = {
  status: "pending",
  expiresAt: null,
  daysRemaining: null,
  kindIssue: null,
};

describe("BillingCertificateCard", () => {
  it("muestra el helper PRD §E-b siempre visible", () => {
    render(
      <BillingCertificateCard
        settings={baseSettings}
        readiness={pendingMissing}
        canUpload
        showRestrictionNotice={false}
      />,
    );

    expect(
      screen.getByText(
        "Usa el CSD (.cer y .key) del RFC de tu empresa, no la e.firma / FIEL de trámites.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cargar sello" }),
    ).toBeInTheDocument();
  });

  it("mantiene el helper visible sin permiso de carga", () => {
    render(
      <BillingCertificateCard
        settings={baseSettings}
        readiness={pendingMissing}
        canUpload={false}
        showRestrictionNotice
      />,
    );

    expect(
      screen.getByText(
        "Usa el CSD (.cer y .key) del RFC de tu empresa, no la e.firma / FIEL de trámites.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Solo el administrador puede cargar el sello"),
    ).toBeInTheDocument();
  });

  it("5b: CSD cargado sin vigencia → «Sin verificar» en ámbar (no «Vigente» ni «Sin cargar»)", () => {
    render(
      <BillingCertificateCard
        settings={
          {
            certificateConfigured: true,
            certificateExpiry: null,
            certificateKind: "csd",
          } as BillingSettings
        }
        readiness={{
          status: "warning",
          expiresAt: null,
          daysRemaining: null,
          kindIssue: null,
          expiryUnverified: true,
        }}
        canUpload
        showRestrictionNotice={false}
      />,
    );

    // Insignia + fila Vigencia.
    expect(screen.getAllByText("Sin verificar")).toHaveLength(2);
    expect(screen.queryByText("Vigente")).not.toBeInTheDocument();
    expect(screen.queryByText("Sin cargar")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "No pudimos leer la vigencia del sello. Puedes timbrar; vuelve a cargar el .cer y .key para confirmarla.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Por vencer")).not.toBeInTheDocument();
  });
});
