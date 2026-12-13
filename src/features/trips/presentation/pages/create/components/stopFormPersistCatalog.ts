/**
 * Orden Opción A: persistir parada (PUT/buffer) primero; catálogo cliente después.
 * Idempotencia por UUID de sesión / vínculo unificado ya presente.
 */

import { isUnifiedAddressId } from "@features/trips/domain";

import type { StopFormData } from "./stopDialogAddressMapper";

export function resolveUnifiedCatalogId(
  ...candidates: Array<string | null | undefined>
): string | undefined {
  for (const candidate of candidates) {
    if (isUnifiedAddressId(candidate)) return candidate!.trim();
  }
  return undefined;
}

export function withUnifiedCatalogIds(
  data: StopFormData,
  catalogId: string,
  clientId?: string,
): StopFormData {
  return {
    ...data,
    clientId: clientId || data.clientId,
    clientAddressId: catalogId,
    sourceAddressId: catalogId,
    addressId: catalogId,
  };
}

/** Quita ids no-UUID de vínculo a catálogo antes del PUT. */
export function stripNonUuidCatalogIds(data: StopFormData): StopFormData {
  return {
    ...data,
    sourceAddressId: isUnifiedAddressId(data.sourceAddressId)
      ? data.sourceAddressId!.trim()
      : "",
    clientAddressId: isUnifiedAddressId(data.clientAddressId)
      ? data.clientAddressId!.trim()
      : "",
  };
}

export type SubmitStopThenCreateCatalogResult = {
  sessionCreatedId: string | null;
  created: boolean;
  /** Fallo de catálogo tras persist OK (no relanza; el PUT ya pasó). */
  createError?: unknown;
};

/**
 * Ejecuta `onSubmit` (PUT stops / buffer) y solo si OK crea en catálogo.
 * Si `onSubmit` lanza, no llama `createCatalog`.
 * Si `createCatalog` falla, no relanza: `createError` + `created: false`.
 */
export async function submitStopThenCreateCatalog(params: {
  payload: StopFormData;
  sessionCreatedId: string | null;
  wantsCreate: boolean;
  createClientId: string;
  onSubmit: (payload: StopFormData) => void | Promise<void>;
  createCatalog: () => Promise<{ id: string }>;
}): Promise<SubmitStopThenCreateCatalogResult> {
  const existing =
    resolveUnifiedCatalogId(
      params.sessionCreatedId,
      params.payload.sourceAddressId,
      params.payload.clientAddressId,
    ) ?? null;

  const submitPayload = existing
    ? withUnifiedCatalogIds(
        params.payload,
        existing,
        params.createClientId || params.payload.clientId,
      )
    : stripNonUuidCatalogIds(params.payload);

  await params.onSubmit(submitPayload);

  if (!params.wantsCreate || existing || !params.createClientId) {
    return { sessionCreatedId: existing, created: false };
  }

  try {
    const created = await params.createCatalog();
    return { sessionCreatedId: created.id, created: true };
  } catch (error) {
    return { sessionCreatedId: existing, created: false, createError: error };
  }
}
