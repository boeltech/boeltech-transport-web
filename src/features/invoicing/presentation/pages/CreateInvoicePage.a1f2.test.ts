/**
 * A1-F2 — criterios de copy del alta/borrador (sin montar la página completa).
 * H-4 (fecha «completado»): ver `resolveInvoiceCreateTripCompletedAt.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { invoicingCopy } from "../copy/invoicingCopy";
import { resolveCartaPorteFixCorrectionKind } from "@features/invoicing/domain";
import { resolveInvoiceCreateTripCompletedAt } from "../utils/resolveInvoiceCreateTripCompletedAt";

const copy = invoicingCopy;

describe("CreateInvoicePage A1-F2 copy / H-3", () => {
  it("títulos y migas del alta", () => {
    expect(copy.create.title).toBe("Nueva factura de flete");
    expect(copy.create.crumbsInvoiceable).toBe("Por facturar");
    expect(copy.create.crumbsCurrent).toBe("Nueva factura");
    expect(copy.create.viewTrip).toBe("Ver viaje");
  });

  it("título y diálogo del borrador", () => {
    expect(copy.edit.titleWithFolio("F", 1218)).toBe("Editar borrador F-1218");
    expect(copy.edit.deleteTitle("F", 1218)).toBe(
      "¿Eliminar el borrador F-1218?",
    );
    expect(copy.edit.deleteBody).toMatch(/No se envió nada al SAT/);
    expect(copy.edit.deleteReturnsToInvoiceable("TR-0986")).toBe(
      "TR-0986 vuelve a Por facturar.",
    );
    expect(copy.edit.deleteCannotUndo).toBe("No se puede deshacer.");
    expect(copy.edit.deleteConfirm).toBe("Eliminar borrador");
    expect(copy.edit.discardChanges).toBe("Descartar cambios");
    expect(copy.edit.draftBadge).toBe("Borrador");
  });

  it("H-3 abre sheet en modo address para domicilio/CP", () => {
    expect(
      resolveCartaPorteFixCorrectionKind("CP31_STOP_DOMICILIO_INCOMPLETE"),
    ).toBe("address");
    expect(resolveCartaPorteFixCorrectionKind("CP31_STOP_RFC_REQUIRED")).toBe(
      "rfc",
    );
  });

  it("Datos de cobro copy alineado al artboard", () => {
    expect(copy.comprobante.title).toBe("Datos de cobro");
    expect(copy.comprobante.description).toMatch(/Del cliente del viaje/);
    expect(copy.comprobante.edit).toBe("Revisar o corregir");
  });

  it("H-4: edición usa actualArrival, no scheduledDeparture", () => {
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "edit",
        editActualArrival: "2026-11-17T18:00:00.000Z",
      }),
    ).toBe("2026-11-17T18:00:00.000Z");
    expect(
      resolveInvoiceCreateTripCompletedAt({
        mode: "edit",
        editActualArrival: null,
      }),
    ).toBeNull();
  });
});
