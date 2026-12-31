import { apiClient, type ApiSingleResponse } from "@shared/api";
import type {
  CaptureExternalFolioPayload,
  CoexistingSatStatus,
  ExternalComplementDetail,
  VoidExternalFolioPayload,
} from "../domain/externalComplements";
import { mapExternalComplementDetail } from "./platformExternalComplementRead";

const path = (id: string) => `/platform/external-complements/${encodeURIComponent(id)}`;
const SCOPE = { authScope: "platform" } as const;

/** Complementos que alguien hace a mano. Leen owner y support; escribe solo owner. */
export const platformExternalComplementsApi = {
  get: async (id: string): Promise<ExternalComplementDetail> =>
    mapExternalComplementDetail((await apiClient.get<ApiSingleResponse<unknown>>(path(id), SCOPE)).data),

  captureFolio: async (payload: CaptureExternalFolioPayload): Promise<ExternalComplementDetail> => {
    const response = await apiClient.post<ApiSingleResponse<unknown>>(
      `${path(payload.complementId)}/folios`,
      {
        expected_version: payload.expectedVersion,
        uuid: payload.uuid,
        issued_on: payload.issuedOn,
        issued_by_name: payload.issuedByName,
        files_location: payload.filesLocation,
        ...(payload.amountCents === undefined ? {} : { amount_cents: payload.amountCents }),
        confirmed: true,
      },
      SCOPE,
    );
    return mapExternalComplementDetail(response.data);
  },

  /** Consulta en el SAT el del sistema. */
  checkSat: async (id: string): Promise<{ detail: ExternalComplementDetail; sat: CoexistingSatStatus }> => {
    const { data } = await apiClient.post<ApiSingleResponse<{ sat_check?: { result?: string } | null }>>(
      `${path(id)}/check-sat`,
      {},
      SCOPE,
    );
    const detail = mapExternalComplementDetail(data);
    const result = data.sat_check?.result;
    const status = detail.coexistsWith?.status;
    // Si ya se pidió cancelarlo, la API no le pregunta al SAT y manda `not_needed`.
    const cancelling = status === "cancel_requested" || status === "cancel_pending";
    return {
      detail,
      sat:
        status === "cancelled"
          ? "cancelled"
          : cancelling
            ? "in_process"
            : result === "valid" || result === "cancelled" || result === "in_process"
              ? result
              : "unconfirmed",
    };
  },

  voidFolio: async (payload: VoidExternalFolioPayload): Promise<ExternalComplementDetail> => {
    const response = await apiClient.post<ApiSingleResponse<unknown>>(
      `${path(payload.complementId)}/folios/${encodeURIComponent(payload.folioId)}/void`,
      { expected_version: payload.expectedVersion, cause: payload.cause, reason: payload.reason },
      SCOPE,
    );
    return mapExternalComplementDetail(response.data);
  },
};
