import { apiClient, type ApiSingleResponse } from "@shared/api";
import type {
  PlatformOperatorPreferences,
  PlatformProduct,
} from "../domain/productScope";

const BASE = "/platform";

export interface ApiPlatformProduct {
  code: string;
  name: string;
  monogram: string;
  usage_units: string[];
}

export interface ApiPlatformOperatorPreferences {
  product_scope: string | null;
}

export const mapPlatformProduct = (raw: ApiPlatformProduct): PlatformProduct => ({
  code: raw.code,
  name: raw.name,
  monogram: raw.monogram,
  usageUnits: Array.isArray(raw.usage_units) ? raw.usage_units : [],
});

export const mapPlatformOperatorPreferences = (
  raw: ApiPlatformOperatorPreferences,
): PlatformOperatorPreferences => ({
  productScope: raw.product_scope ?? null,
});

export const platformProductsApi = {
  listProducts: async (): Promise<PlatformProduct[]> => {
    const response = await apiClient.get<ApiSingleResponse<ApiPlatformProduct[]>>(
      `${BASE}/products`,
      { authScope: "platform" },
    );
    return response.data.map(mapPlatformProduct);
  },

  getPreferences: async (): Promise<PlatformOperatorPreferences> => {
    const response = await apiClient.get<
      ApiSingleResponse<ApiPlatformOperatorPreferences>
    >(`${BASE}/me/preferences`, { authScope: "platform" });
    return mapPlatformOperatorPreferences(response.data);
  },

  updatePreferences: async (
    prefs: PlatformOperatorPreferences,
  ): Promise<PlatformOperatorPreferences> => {
    const response = await apiClient.put<
      ApiSingleResponse<ApiPlatformOperatorPreferences>
    >(
      `${BASE}/me/preferences`,
      { product_scope: prefs.productScope },
      { authScope: "platform" },
    );
    return mapPlatformOperatorPreferences(response.data);
  },
};
