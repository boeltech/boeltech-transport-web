import { describe, expect, it } from "vitest";
import {
  createFleetGroupMarkerElement,
  createFleetMarkerElement,
  paintFleetMarker,
} from "./FleetMapMarker";

function glyph(el: HTMLElement) {
  return el.querySelector("[data-fleet-marker-glyph]");
}

describe("createFleetMarkerElement", () => {
  it("sin movimiento informado (mini-mapa del viaje): camión girado al rumbo", () => {
    const el = createFleetMarkerElement({
      status: "online",
      courseDeg: 90,
      label: "U-001",
    });

    expect(el).toHaveAttribute("aria-label", "U-001");
    expect(glyph(el)).toHaveAttribute("data-fleet-marker-glyph", "truck");
    expect(el.innerHTML).toContain("rotate(90 14 14)");
  });

  it("en línea con movimiento desconocido: camión sin girar", () => {
    const el = createFleetMarkerElement({
      status: "online",
      movementStatus: null,
      courseDeg: 90,
      label: "U-002",
    });

    expect(glyph(el)).toHaveAttribute("data-fleet-marker-glyph", "truck");
    expect(el.innerHTML).not.toContain("rotate(");
  });

  it("detenida: cuadro de pausa sin rumbo", () => {
    const el = createFleetMarkerElement({
      status: "online",
      movementStatus: "stopped",
      courseDeg: 90,
      label: "U-003",
    });

    expect(glyph(el)).toHaveAttribute("data-fleet-marker-glyph", "stopped");
    expect(el.innerHTML).not.toContain("rotate(");
  });

  it.each(["stale", "offline"] as const)(
    "%s: nunca muestra el rumbo aunque la API lo mande",
    (status) => {
      const el = createFleetMarkerElement({
        status,
        movementStatus: "moving",
        courseDeg: 180,
        label: "U-004",
      });

      expect(glyph(el)).toHaveAttribute("data-fleet-marker-glyph", status);
      expect(el.innerHTML).not.toContain("rotate(");
    },
  );

  it("insignia solo con alertas sin leer", () => {
    const params = { status: "online", courseDeg: 0, label: "U-005" } as const;
    const badge = '[data-fleet-marker-badge="unread"]';

    expect(
      createFleetMarkerElement({ ...params, unreadAlertCount: 2 }).querySelector(
        badge,
      ),
    ).toBeTruthy();
    expect(createFleetMarkerElement(params).querySelector(badge)).toBeNull();
  });

  it("la seleccionada siempre muestra su número, como texto", () => {
    const el = createFleetMarkerElement({
      status: "online",
      courseDeg: 0,
      label: "U-006",
      tag: "<b>U-006</b>",
      selected: true,
    });

    const tag = el.querySelector('[data-fleet-marker-tag="always"]');
    expect(tag).toHaveTextContent("<b>U-006</b>");
    expect(tag?.querySelector("b")).toBeNull();
  });

  it("usa tokens del DS, sin hex", () => {
    const el = createFleetMarkerElement({
      status: "stale",
      courseDeg: null,
      label: "U-007",
      unreadAlertCount: 1,
      selected: true,
    });

    expect(el.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it("repintar conserva el elemento y el área táctil de 44 px", () => {
    const el = createFleetMarkerElement({
      status: "online",
      courseDeg: 0,
      label: "U-008",
    });
    paintFleetMarker(el, {
      status: "offline",
      courseDeg: 0,
      label: "U-008, Sin señal",
      touch: true,
    });

    expect(el).toHaveAttribute("aria-label", "U-008, Sin señal");
    expect(el.style.width).toBe("44px");
    expect(el.querySelectorAll("svg")).toHaveLength(1);
  });
});

describe("createFleetGroupMarkerElement", () => {
  it("muestra el número y el punto si alguna unidad tiene alerta", () => {
    const params = { count: 4, label: "Grupo de 4 unidades", tag: "4 unidades" };
    const withAlert = createFleetGroupMarkerElement({ ...params, hasAlert: true });
    const without = createFleetGroupMarkerElement({ ...params, hasAlert: false });

    expect(withAlert.querySelector("text")).toHaveTextContent("4");
    expect(withAlert.querySelector("[data-fleet-marker-badge]")).toBeTruthy();
    expect(without.querySelector("[data-fleet-marker-badge]")).toBeNull();
  });
});
