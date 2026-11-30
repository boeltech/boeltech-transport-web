import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "../opsTokens.css";
import { OpsKpiStrip } from "./OpsKpiStrip";

function OpsShell({ children }: { children: ReactNode }) {
  return (
    <div className="platform-ops" data-ops-shell="true" data-ops-theme="light">
      {children}
    </div>
  );
}

describe("OpsKpiStrip (M6 · Mando acero)", () => {
  it("renders four cells with labels, values and captions", () => {
    render(
      <OpsShell>
        <OpsKpiStrip
          cells={[
            {
              id: "mora",
              label: "Mora abierta",
              value: "$36.6k",
              caption: "4 empresas · cobro pendiente",
              tone: "warn",
            },
            {
              id: "suspended",
              label: "Suspendidos",
              value: 2,
              caption: "Acceso cortado",
              tone: "danger",
            },
            {
              id: "activation",
              label: "Activación",
              value: 3,
              caption: "Admin pendiente",
            },
            {
              id: "trial",
              label: "Trial",
              value: 5,
              caption: "≤ 7 días restantes",
            },
          ]}
        />
      </OpsShell>,
    );

    const strip = screen.getByTestId("ops-kpi-strip");
    expect(strip).toHaveAttribute("role", "group");
    expect(strip).toHaveAttribute("aria-label", "Indicadores");
    expect(screen.getByText("Mora abierta")).toBeInTheDocument();
    expect(screen.getByTestId("ops-kpi-value-mora")).toHaveAttribute(
      "data-tone",
      "warn",
    );
    expect(screen.getByTestId("ops-kpi-value-suspended")).toHaveAttribute(
      "data-tone",
      "danger",
    );
    expect(screen.getByTestId("ops-kpi-value-activation")).not.toHaveAttribute(
      "data-tone",
    );
    expect(screen.getByText("≤ 7 días restantes")).toBeInTheDocument();
  });

  it("muestra OpsHint solo en celdas con definición (POL-07)", () => {
    render(
      <OpsShell>
        <OpsKpiStrip
          cells={[
            { id: "mora", label: "Saldo vencido", value: "$1k", hint: "Cobros vencidos." },
            { id: "activation", label: "Activación", value: 3 },
          ]}
        />
      </OpsShell>,
    );
    const hint = screen.getByRole("button", { name: "Qué es Saldo vencido" });
    expect(hint).toHaveAccessibleDescription("Cobros vencidos.");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText("Saldo vencido")).toBeInTheDocument();
  });

  it("da icono de forma propia a cada tono (POL-04) y deja tinta sin estado", () => {
    render(
      <OpsShell>
        <OpsKpiStrip
          cells={[
            { id: "a", label: "Salud", value: 85, tone: "ok", toneLabel: "En orden" },
            { id: "b", label: "Saldo", value: "$1k", tone: "warn" },
            { id: "c", label: "Suspendidas", value: 2, tone: "danger" },
            { id: "d", label: "Prueba", value: 4 },
          ]}
        />
      </OpsShell>,
    );
    for (const [id, tone] of [["a", "ok"], ["b", "warn"], ["c", "danger"]] as const) {
      const value = screen.getByTestId(`ops-kpi-value-${id}`);
      expect(value).toHaveAttribute("data-ops-status-icon", tone);
      expect(value.querySelector("svg.ops-status-icon")).not.toBeNull();
    }
    expect(screen.getByTestId("ops-kpi-value-a")).toHaveTextContent("85 · En orden");
    const plain = screen.getByTestId("ops-kpi-value-d");
    expect(plain).not.toHaveAttribute("data-ops-status-icon");
    expect(plain.querySelector("svg")).toBeNull();
  });
});
