import { describe, expect, it } from "vitest";
import type { TripCargoFormValues } from "../../pages/create/components/validation";
import {
  formValuesToCreateCargoFiscalPayload,
  formValuesToPatchCargoFiscalPayload,
} from "./cargoFiscalFormBridge";

function baseValues(
  overrides: Partial<TripCargoFormValues> = {},
): TripCargoFormValues {
  return {
    description: "Bebidas",
    satProductCode: "50202306",
    satProductDescription: "Refrescos",
    satUnitCode: "XPK",
    satUnitName: "Tarima",
    units: 18,
    weightInKg: 12400,
    currency: "MXN",
    isInsured: false,
    hazardousMaterial: false,
    requiresHazmat: false,
    hazardousMaterialCode: "",
    packagingType: "",
    packagingDescription: "",
    sectorRequirements: {},
    sectorCofepris: "",
    nombreIngredienteActivo: "",
    nomQuimico: "",
    denominacionGenericaProd: "",
    denominacionDistintivaProd: "",
    fabricante: "",
    fechaCaducidad: "",
    loteMedicamento: "",
    formaFarmaceutica: "",
    condicionesEspTransp: "",
    registroSanitarioFolioAutorizacion: "",
    permisoImportacion: "",
    folioImpoVucem: "",
    numCas: "",
    razonSocialEmpImp: "",
    numRegSanPlagCofepris: "",
    datosFabricante: "",
    datosFormulador: "",
    datosMaquilador: "",
    usoAutorizado: "",
    movements: [],
    notes: "no debe ir al API fiscal",
    specialInstructions: "",
    ...overrides,
  };
}

describe("cargoFiscalFormBridge", () => {
  it("create payload solo campos fiscales (+ paradas/motivo)", () => {
    const payload = formValuesToCreateCargoFiscalPayload(baseValues(), {
      reason: "No se capturó la carga",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      pickupStopId: "pickup-1",
      deliveryStopId: "delivery-1",
    });
    expect(payload).toMatchObject({
      description: "Bebidas",
      satProductCode: "50202306",
      units: 18,
      weightInKg: 12400,
      pickupStopId: "pickup-1",
      deliveryStopId: "delivery-1",
      reason: "No se capturó la carga",
    });
    expect(payload).not.toHaveProperty("notes");
    expect(payload).not.toHaveProperty("currency");
  });

  it("patch solo envía campos cambiados", () => {
    const baseline = baseValues();
    const next = baseValues({ weightInKg: 13000, units: 20 });
    const patch = formValuesToPatchCargoFiscalPayload(next, baseline, {
      reason: "Peso corregido",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(patch).toEqual({
      reason: "Peso corregido",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      weightInKg: 13000,
      units: 20,
    });
  });

  it("patch null si no hay cambios fiscales", () => {
    const values = baseValues();
    expect(
      formValuesToPatchCargoFiscalPayload(values, values, {
        reason: "sin cambios",
        expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).toBeNull();
  });

  it("K-13: vaciar opcional envía null (no omite el campo)", () => {
    const baseline = baseValues({ packagingType: "XPK", packagingDescription: "Caja" });
    const next = baseValues({ packagingType: "", packagingDescription: "" });
    const patch = formValuesToPatchCargoFiscalPayload(next, baseline, {
      reason: "Sin empaque",
      expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(patch).toMatchObject({
      packagingType: null,
      packagingDescription: null,
    });
  });
});
