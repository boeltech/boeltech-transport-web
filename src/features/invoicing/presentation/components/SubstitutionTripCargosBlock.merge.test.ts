import { describe, expect, it } from "vitest";

import type { TripCargoFormValues } from "@features/trips/presentation/pages/create/components/validation";
import { formValuesToSubstitutionCargoPatch } from "@features/trips/presentation/components/trip-fiscal/cargoFiscalFormBridge";

import { mergeSubstitutionCargoEntry } from "./SubstitutionTripCargosBlock";
import type { TripCorrectionFormEntry } from "../validation/substitutionCorrectionsSchema";

function baseValues(
  overrides: Partial<TripCargoFormValues> = {},
): TripCargoFormValues {
  return {
    description: "Alimento para perros y gatos",
    satProductCode: "50202306",
    satProductDescription: "",
    satUnitCode: "H87",
    satUnitName: "",
    units: 10,
    weightInKg: 10000,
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
    notes: "",
    specialInstructions: "",
    ...overrides,
  };
}

describe("L-1 mergeSubstitutionCargoEntry — dos ediciones de campos distintos", () => {
  it("conserva peso de la 1.ª edición al cambiar solo cantidad en la 2.ª", () => {
    const original = baseValues();
    const afterWeight = baseValues({ weightInKg: 9800 });
    const afterUnits = baseValues({ weightInKg: 9800, units: 12 });

    // 1.ª edición: peso vs original
    const firstPatch = formValuesToSubstitutionCargoPatch(
      afterWeight,
      original,
      "cargo-1",
    );
    expect(firstPatch).toMatchObject({
      cargo_id: "cargo-1",
      weight_in_kg: 9800,
    });
    expect(firstPatch).not.toHaveProperty("units");

    const afterFirst: TripCorrectionFormEntry[] = mergeSubstitutionCargoEntry(
      [],
      {
        trip_id: "trip-1",
        reason: "Ajuste de peso",
        cargo: firstPatch as TripCorrectionFormEntry["cargo"],
      },
    );

    // 2.ª edición: form precargado con 9800, diff vs original (no vs corregido)
    const secondPatch = formValuesToSubstitutionCargoPatch(
      afterUnits,
      original,
      "cargo-1",
    );
    expect(secondPatch).toMatchObject({
      cargo_id: "cargo-1",
      weight_in_kg: 9800,
      units: 12,
    });

    const afterSecond = mergeSubstitutionCargoEntry(afterFirst, {
      trip_id: "trip-1",
      reason: "Ajuste de cantidad",
      cargo: secondPatch as TripCorrectionFormEntry["cargo"],
    });

    expect(afterSecond).toHaveLength(1);
    const cargo = afterSecond[0]?.cargo as Record<string, unknown>;
    expect(cargo.weight_in_kg).toBe(9800);
    expect(cargo.units).toBe(12);
    expect(afterSecond[0]?.reason).toBe("Ajuste de cantidad");
  });
});
