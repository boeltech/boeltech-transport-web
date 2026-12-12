import type {
  CreateTripCargoFiscalPayload,
  PatchTripCargoFiscalPayload,
} from "@features/trips/domain";
import type { TripCargoFormValues } from "../../pages/create/components/validation";

function emptyToUndefined(value: string | undefined | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * K-13 — vaciar opcional: enviar `null` (API normaliza a "" → persiste null).
 * No omitir el campo o la API conserva el valor anterior.
 */
function emptyToClearable(
  value: string | undefined | null,
): string | null | undefined {
  if (value == null) return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function formFiscalFields(
  values: TripCargoFormValues,
  options?: { clearEmptyOptionals?: boolean },
) {
  const clear = options?.clearEmptyOptionals === true;
  const opt = clear ? emptyToClearable : emptyToUndefined;
  return {
    description: values.description.trim(),
    satProductCode: (values.satProductCode ?? "").trim(),
    satUnitCode: (values.satUnitCode ?? "").trim(),
    units: Number(values.units ?? 0),
    weightInKg: Number(values.weightInKg ?? 0),
    satProductDescription: opt(values.satProductDescription),
    satUnitName: opt(values.satUnitName),
    hazardousMaterial: values.hazardousMaterial ?? false,
    hazardousMaterialCode: opt(values.hazardousMaterialCode),
    packagingType: opt(values.packagingType),
    packagingDescription: opt(values.packagingDescription),
    sectorCofepris: opt(values.sectorCofepris),
    nombreIngredienteActivo: opt(values.nombreIngredienteActivo),
    nomQuimico: opt(values.nomQuimico),
    denominacionGenericaProd: opt(values.denominacionGenericaProd),
    denominacionDistintivaProd: opt(values.denominacionDistintivaProd),
    fabricante: opt(values.fabricante),
    fechaCaducidad: opt(values.fechaCaducidad),
    loteMedicamento: opt(values.loteMedicamento),
    formaFarmaceutica: opt(values.formaFarmaceutica),
    condicionesEspTransp: opt(values.condicionesEspTransp),
    registroSanitarioFolioAutorizacion: opt(
      values.registroSanitarioFolioAutorizacion,
    ),
    permisoImportacion: opt(values.permisoImportacion),
    folioImpoVucem: opt(values.folioImpoVucem),
    numCas: opt(values.numCas),
    razonSocialEmpImp: opt(values.razonSocialEmpImp),
    numRegSanPlagCofepris: opt(values.numRegSanPlagCofepris),
    datosFabricante: opt(values.datosFabricante),
    datosFormulador: opt(values.datosFormulador),
    datosMaquilador: opt(values.datosMaquilador),
    usoAutorizado: opt(values.usoAutorizado),
  };
}

const PATCH_COMPARE_KEYS = [
  "description",
  "satProductCode",
  "satUnitCode",
  "units",
  "weightInKg",
  "satProductDescription",
  "satUnitName",
  "hazardousMaterial",
  "hazardousMaterialCode",
  "packagingType",
  "packagingDescription",
  "sectorCofepris",
  "nombreIngredienteActivo",
  "nomQuimico",
  "denominacionGenericaProd",
  "denominacionDistintivaProd",
  "fabricante",
  "fechaCaducidad",
  "loteMedicamento",
  "formaFarmaceutica",
  "condicionesEspTransp",
  "registroSanitarioFolioAutorizacion",
  "permisoImportacion",
  "folioImpoVucem",
  "numCas",
  "razonSocialEmpImp",
  "numRegSanPlagCofepris",
  "datosFabricante",
  "datosFormulador",
  "datosMaquilador",
  "usoAutorizado",
] as const;

function valuesEqual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" || typeof b === "number") {
    return Number(a ?? 0) === Number(b ?? 0);
  }
  if (typeof a === "boolean" || typeof b === "boolean") {
    return Boolean(a) === Boolean(b);
  }
  return (a ?? "") === (b ?? "");
}

export function formValuesToCreateCargoFiscalPayload(
  values: TripCargoFormValues,
  input: {
    reason: string;
    expectedUpdatedAt: string;
    pickupStopId?: string | null;
    deliveryStopId?: string | null;
  },
): CreateTripCargoFiscalPayload {
  return {
    ...formFiscalFields(values),
    pickupStopId: input.pickupStopId ?? undefined,
    deliveryStopId: input.deliveryStopId ?? undefined,
    reason: input.reason.trim(),
    expectedUpdatedAt: input.expectedUpdatedAt,
  };
}

/**
 * Solo campos fiscales que cambiaron + reason (+ expected_updated_at).
 * No incluye paradas, cliente, moneda, seguro ni notas.
 */
export function formValuesToPatchCargoFiscalPayload(
  values: TripCargoFormValues,
  baseline: TripCargoFormValues,
  input: {
    reason: string;
    expectedUpdatedAt: string;
  },
): PatchTripCargoFiscalPayload | null {
  // K-13: comparar con clear → null para opcional vaciado.
  const next = formFiscalFields(values, { clearEmptyOptionals: true });
  const prev = formFiscalFields(baseline, { clearEmptyOptionals: true });
  const patch: PatchTripCargoFiscalPayload = {
    reason: input.reason.trim(),
    expectedUpdatedAt: input.expectedUpdatedAt,
  };

  let changed = false;
  for (const key of PATCH_COMPARE_KEYS) {
    if (!valuesEqual(next[key], prev[key])) {
      (patch as Record<string, unknown>)[key] = next[key];
      changed = true;
    }
  }

  return changed ? patch : null;
}

/** Entrada `cargo` snake_case para sustitución (paquete). */
export function formValuesToSubstitutionCargoCreate(
  values: TripCargoFormValues,
  input: {
    pickupStopId?: string | null;
    deliveryStopId?: string | null;
  },
): Record<string, unknown> {
  const fields = formFiscalFields(values);
  return {
    description: fields.description,
    sat_product_code: fields.satProductCode,
    sat_unit_code: fields.satUnitCode,
    units: fields.units,
    weight_in_kg: fields.weightInKg,
    ...(fields.satProductDescription
      ? { sat_product_description: fields.satProductDescription }
      : {}),
    ...(fields.satUnitName ? { sat_unit_name: fields.satUnitName } : {}),
    hazardous_material: fields.hazardousMaterial,
    ...(fields.hazardousMaterialCode
      ? { hazardous_material_code: fields.hazardousMaterialCode }
      : {}),
    ...(fields.packagingType ? { packaging_type: fields.packagingType } : {}),
    ...(fields.packagingDescription
      ? { packaging_description: fields.packagingDescription }
      : {}),
    ...(fields.sectorCofepris ? { sector_cofepris: fields.sectorCofepris } : {}),
    ...(fields.nombreIngredienteActivo
      ? { nombre_ingrediente_activo: fields.nombreIngredienteActivo }
      : {}),
    ...(fields.nomQuimico ? { nom_quimico: fields.nomQuimico } : {}),
    ...(fields.denominacionGenericaProd
      ? { denominacion_generica_prod: fields.denominacionGenericaProd }
      : {}),
    ...(fields.denominacionDistintivaProd
      ? { denominacion_distintiva_prod: fields.denominacionDistintivaProd }
      : {}),
    ...(fields.fabricante ? { fabricante: fields.fabricante } : {}),
    ...(fields.fechaCaducidad ? { fecha_caducidad: fields.fechaCaducidad } : {}),
    ...(fields.loteMedicamento
      ? { lote_medicamento: fields.loteMedicamento }
      : {}),
    ...(fields.formaFarmaceutica
      ? { forma_farmaceutica: fields.formaFarmaceutica }
      : {}),
    ...(fields.condicionesEspTransp
      ? { condiciones_esp_transp: fields.condicionesEspTransp }
      : {}),
    ...(fields.registroSanitarioFolioAutorizacion
      ? {
          registro_sanitario_folio_autorizacion:
            fields.registroSanitarioFolioAutorizacion,
        }
      : {}),
    ...(fields.permisoImportacion
      ? { permiso_importacion: fields.permisoImportacion }
      : {}),
    ...(fields.folioImpoVucem
      ? { folio_impo_vucem: fields.folioImpoVucem }
      : {}),
    ...(fields.numCas ? { num_cas: fields.numCas } : {}),
    ...(fields.razonSocialEmpImp
      ? { razon_social_emp_imp: fields.razonSocialEmpImp }
      : {}),
    ...(fields.numRegSanPlagCofepris
      ? { num_reg_san_plag_cofepris: fields.numRegSanPlagCofepris }
      : {}),
    ...(fields.datosFabricante
      ? { datos_fabricante: fields.datosFabricante }
      : {}),
    ...(fields.datosFormulador
      ? { datos_formulador: fields.datosFormulador }
      : {}),
    ...(fields.datosMaquilador
      ? { datos_maquilador: fields.datosMaquilador }
      : {}),
    ...(fields.usoAutorizado ? { uso_autorizado: fields.usoAutorizado } : {}),
    ...(input.pickupStopId ? { pickup_stop_id: input.pickupStopId } : {}),
    ...(input.deliveryStopId ? { delivery_stop_id: input.deliveryStopId } : {}),
  };
}

export function formValuesToSubstitutionCargoPatch(
  values: TripCargoFormValues,
  baseline: TripCargoFormValues,
  cargoId: string,
): Record<string, unknown> | null {
  const patch = formValuesToPatchCargoFiscalPayload(values, baseline, {
    reason: "placeholder",
    expectedUpdatedAt: new Date().toISOString(),
  });
  if (!patch) return null;

  const {
    reason: _reason,
    expectedUpdatedAt: _expected,
    ...fields
  } = patch;

  const snake: Record<string, unknown> = { cargo_id: cargoId };
  const map: Record<string, string> = {
    description: "description",
    satProductCode: "sat_product_code",
    satUnitCode: "sat_unit_code",
    units: "units",
    weightInKg: "weight_in_kg",
    satProductDescription: "sat_product_description",
    satUnitName: "sat_unit_name",
    hazardousMaterial: "hazardous_material",
    hazardousMaterialCode: "hazardous_material_code",
    packagingType: "packaging_type",
    packagingDescription: "packaging_description",
    sectorCofepris: "sector_cofepris",
    nombreIngredienteActivo: "nombre_ingrediente_activo",
    nomQuimico: "nom_quimico",
    denominacionGenericaProd: "denominacion_generica_prod",
    denominacionDistintivaProd: "denominacion_distintiva_prod",
    fabricante: "fabricante",
    fechaCaducidad: "fecha_caducidad",
    loteMedicamento: "lote_medicamento",
    formaFarmaceutica: "forma_farmaceutica",
    condicionesEspTransp: "condiciones_esp_transp",
    registroSanitarioFolioAutorizacion:
      "registro_sanitario_folio_autorizacion",
    permisoImportacion: "permiso_importacion",
    folioImpoVucem: "folio_impo_vucem",
    numCas: "num_cas",
    razonSocialEmpImp: "razon_social_emp_imp",
    numRegSanPlagCofepris: "num_reg_san_plag_cofepris",
    datosFabricante: "datos_fabricante",
    datosFormulador: "datos_formulador",
    datosMaquilador: "datos_maquilador",
    usoAutorizado: "uso_autorizado",
  };

  for (const [camel, snakeKey] of Object.entries(map)) {
    // K-13: incluir null (vaciar); omitir solo undefined.
    if (
      Object.prototype.hasOwnProperty.call(fields, camel) &&
      (fields as Record<string, unknown>)[camel] !== undefined
    ) {
      snake[snakeKey] = (fields as Record<string, unknown>)[camel];
    }
  }

  return snake;
}
