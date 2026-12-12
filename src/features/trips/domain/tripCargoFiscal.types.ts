import type { TripCargo } from "./entities";

/** Body POST /trips/:tripId/cargos/fiscal (snake_case → camel en API client). */
export interface CreateTripCargoFiscalPayload {
  readonly description: string;
  readonly satProductCode: string;
  readonly satUnitCode: string;
  readonly units: number;
  readonly weightInKg: number;
  readonly satProductDescription?: string | null;
  readonly satUnitName?: string | null;
  readonly hazardousMaterial?: boolean | null;
  readonly hazardousMaterialCode?: string | null;
  readonly packagingType?: string | null;
  readonly packagingDescription?: string | null;
  readonly sectorCofepris?: string | null;
  readonly nombreIngredienteActivo?: string | null;
  readonly nomQuimico?: string | null;
  readonly denominacionGenericaProd?: string | null;
  readonly denominacionDistintivaProd?: string | null;
  readonly fabricante?: string | null;
  readonly fechaCaducidad?: string | null;
  readonly loteMedicamento?: string | null;
  readonly formaFarmaceutica?: string | null;
  readonly condicionesEspTransp?: string | null;
  readonly registroSanitarioFolioAutorizacion?: string | null;
  readonly permisoImportacion?: string | null;
  readonly folioImpoVucem?: string | null;
  readonly numCas?: string | null;
  readonly razonSocialEmpImp?: string | null;
  readonly numRegSanPlagCofepris?: string | null;
  readonly datosFabricante?: string | null;
  readonly datosFormulador?: string | null;
  readonly datosMaquilador?: string | null;
  readonly usoAutorizado?: string | null;
  readonly pickupStopId?: string | null;
  readonly deliveryStopId?: string | null;
  readonly reason: string;
  readonly expectedUpdatedAt?: string | null;
}

/** Body PATCH /trips/:tripId/cargos/:cargoId/fiscal — solo campos cambiados. */
export type PatchTripCargoFiscalPayload = {
  readonly reason: string;
  readonly expectedUpdatedAt?: string | null;
} & Partial<
  Omit<
    CreateTripCargoFiscalPayload,
    "reason" | "expectedUpdatedAt" | "pickupStopId" | "deliveryStopId"
  >
>;

export interface CreateTripCargoFiscalResult {
  readonly cargo: TripCargo;
  readonly changeId: string;
  readonly message: string;
}

export interface PatchTripCargoFiscalResult {
  readonly cargo: TripCargo;
  readonly changeId: string;
  readonly message: string;
}

/** Body PATCH /trips/:tripId/amount/fiscal. */
export interface PatchTripAmountFiscalPayload {
  readonly baseRate: number;
  readonly reason: string;
  readonly expectedUpdatedAt?: string | null;
}

export interface PatchTripAmountFiscalDraftInfo {
  readonly id: string;
  readonly folio: string;
  readonly beforeTotal: number;
  readonly afterTotal: number;
}

export interface PatchTripAmountFiscalResult {
  readonly trip: import("./entities").Trip;
  readonly draft: PatchTripAmountFiscalDraftInfo | null;
  readonly changeId: string;
  readonly message: string;
}
