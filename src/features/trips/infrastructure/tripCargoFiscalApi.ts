import { apiClient } from "@shared/api";
import type {
  CreateTripCargoFiscalPayload,
  CreateTripCargoFiscalResult,
  PatchTripAmountFiscalPayload,
  PatchTripAmountFiscalResult,
  PatchTripCargoFiscalPayload,
  PatchTripCargoFiscalResult,
} from "@features/trips/domain/tripCargoFiscal.types";
import type { ApiCargoResponse, ApiTripResponse } from "./api/api-types";
import { mapCargoResponse, mapTripResponse } from "./api/mappers";

const TRIPS_ENDPOINT = "/trips";

type CargoFiscalApiData = {
  cargo: ApiCargoResponse;
  change_id?: string;
  changeId?: string;
};

type AmountFiscalApiData = {
  trip: ApiTripResponse;
  draft?: {
    id: string;
    folio: string;
    before_total?: number;
    beforeTotal?: number;
    after_total?: number;
    afterTotal?: number;
  } | null;
  change_id?: string;
  changeId?: string;
};

function omitUndefined<T extends Record<string, unknown>>(
  value: T,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) out[key] = entry;
  }
  return out;
}

function toCreateBody(payload: CreateTripCargoFiscalPayload) {
  return omitUndefined({
    description: payload.description,
    sat_product_code: payload.satProductCode,
    sat_unit_code: payload.satUnitCode,
    units: payload.units,
    weight_in_kg: payload.weightInKg,
    sat_product_description: payload.satProductDescription,
    sat_unit_name: payload.satUnitName,
    hazardous_material: payload.hazardousMaterial,
    hazardous_material_code: payload.hazardousMaterialCode,
    packaging_type: payload.packagingType,
    packaging_description: payload.packagingDescription,
    sector_cofepris: payload.sectorCofepris,
    nombre_ingrediente_activo: payload.nombreIngredienteActivo,
    nom_quimico: payload.nomQuimico,
    denominacion_generica_prod: payload.denominacionGenericaProd,
    denominacion_distintiva_prod: payload.denominacionDistintivaProd,
    fabricante: payload.fabricante,
    fecha_caducidad: payload.fechaCaducidad,
    lote_medicamento: payload.loteMedicamento,
    forma_farmaceutica: payload.formaFarmaceutica,
    condiciones_esp_transp: payload.condicionesEspTransp,
    registro_sanitario_folio_autorizacion:
      payload.registroSanitarioFolioAutorizacion,
    permiso_importacion: payload.permisoImportacion,
    folio_impo_vucem: payload.folioImpoVucem,
    num_cas: payload.numCas,
    razon_social_emp_imp: payload.razonSocialEmpImp,
    num_reg_san_plag_cofepris: payload.numRegSanPlagCofepris,
    datos_fabricante: payload.datosFabricante,
    datos_formulador: payload.datosFormulador,
    datos_maquilador: payload.datosMaquilador,
    uso_autorizado: payload.usoAutorizado,
    pickup_stop_id: payload.pickupStopId,
    delivery_stop_id: payload.deliveryStopId,
    reason: payload.reason,
    expected_updated_at: payload.expectedUpdatedAt,
  });
}

function toPatchCargoBody(payload: PatchTripCargoFiscalPayload) {
  return omitUndefined({
    description: payload.description,
    sat_product_code: payload.satProductCode,
    sat_unit_code: payload.satUnitCode,
    units: payload.units,
    weight_in_kg: payload.weightInKg,
    sat_product_description: payload.satProductDescription,
    sat_unit_name: payload.satUnitName,
    hazardous_material: payload.hazardousMaterial,
    hazardous_material_code: payload.hazardousMaterialCode,
    packaging_type: payload.packagingType,
    packaging_description: payload.packagingDescription,
    sector_cofepris: payload.sectorCofepris,
    nombre_ingrediente_activo: payload.nombreIngredienteActivo,
    nom_quimico: payload.nomQuimico,
    denominacion_generica_prod: payload.denominacionGenericaProd,
    denominacion_distintiva_prod: payload.denominacionDistintivaProd,
    fabricante: payload.fabricante,
    fecha_caducidad: payload.fechaCaducidad,
    lote_medicamento: payload.loteMedicamento,
    forma_farmaceutica: payload.formaFarmaceutica,
    condiciones_esp_transp: payload.condicionesEspTransp,
    registro_sanitario_folio_autorizacion:
      payload.registroSanitarioFolioAutorizacion,
    permiso_importacion: payload.permisoImportacion,
    folio_impo_vucem: payload.folioImpoVucem,
    num_cas: payload.numCas,
    razon_social_emp_imp: payload.razonSocialEmpImp,
    num_reg_san_plag_cofepris: payload.numRegSanPlagCofepris,
    datos_fabricante: payload.datosFabricante,
    datos_formulador: payload.datosFormulador,
    datos_maquilador: payload.datosMaquilador,
    uso_autorizado: payload.usoAutorizado,
    reason: payload.reason,
    expected_updated_at: payload.expectedUpdatedAt,
  });
}

function toAmountBody(payload: PatchTripAmountFiscalPayload) {
  return omitUndefined({
    base_rate: payload.baseRate,
    reason: payload.reason,
    expected_updated_at: payload.expectedUpdatedAt,
  });
}

export const tripCargoFiscalApi = {
  async create(
    tripId: string,
    payload: CreateTripCargoFiscalPayload,
  ): Promise<CreateTripCargoFiscalResult> {
    const response = await apiClient.post<{
      data: CargoFiscalApiData;
      message?: string;
    }>(`${TRIPS_ENDPOINT}/${tripId}/cargos/fiscal`, toCreateBody(payload));

    const mapped = mapCargoResponse({ data: response.data.cargo });
    return {
      cargo: mapped.data,
      changeId: response.data.changeId ?? response.data.change_id ?? "",
      message: mapped.message ?? response.message ?? "Carga fiscal creada",
    };
  },

  async patch(
    tripId: string,
    cargoId: string,
    payload: PatchTripCargoFiscalPayload,
  ): Promise<PatchTripCargoFiscalResult> {
    const response = await apiClient.patch<{
      data: CargoFiscalApiData;
      message?: string;
    }>(
      `${TRIPS_ENDPOINT}/${tripId}/cargos/${cargoId}/fiscal`,
      toPatchCargoBody(payload),
    );

    const mapped = mapCargoResponse({ data: response.data.cargo });
    return {
      cargo: mapped.data,
      changeId: response.data.changeId ?? response.data.change_id ?? "",
      message: mapped.message ?? response.message ?? "Carga fiscal actualizada",
    };
  },

  async patchAmount(
    tripId: string,
    payload: PatchTripAmountFiscalPayload,
  ): Promise<PatchTripAmountFiscalResult> {
    const response = await apiClient.patch<{
      data: AmountFiscalApiData;
      message?: string;
    }>(`${TRIPS_ENDPOINT}/${tripId}/amount/fiscal`, toAmountBody(payload));

    const mapped = mapTripResponse({ data: response.data.trip });
    const draftRaw = response.data.draft ?? null;
    return {
      trip: mapped.data,
      draft: draftRaw
        ? {
            id: draftRaw.id,
            folio: draftRaw.folio,
            beforeTotal: Number(
              draftRaw.beforeTotal ?? draftRaw.before_total ?? 0,
            ),
            afterTotal: Number(draftRaw.afterTotal ?? draftRaw.after_total ?? 0),
          }
        : null,
      changeId: response.data.changeId ?? response.data.change_id ?? "",
      message:
        mapped.message ?? response.message ?? "Flete fiscal actualizado",
    };
  },
};
