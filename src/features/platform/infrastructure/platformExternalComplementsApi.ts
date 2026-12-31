import { apiClient, type ApiSingleResponse } from "@shared/api";
import type {
  CaptureExternalFolioPayload,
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
        confirmed: true,
      },
      SCOPE,
    );
    return mapExternalComplementDetail(response.data);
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
