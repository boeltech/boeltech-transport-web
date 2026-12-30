/**
 * Vehicle React Query Hooks
 * Clean Architecture - Application Layer
 *
 * Hooks de React Query para el módulo de vehículos.
 * Conecta la UI con la infraestructura (vehiclesApi).
 *
 * Ubicación: src/features/vehicles/application/hooks/useVehicles.ts
 *
 * REGLA: Los hooks solo orquestan queries/mutations.
 *        La lógica de negocio vive en el dominio.
 *        La comunicación HTTP vive en infraestructura.
 */

import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { isVehicleStartableStatus } from "@boeltech/cfdi-domain/reglas/trip-resource-sync";
import { validateVehicleForCartaPorteStamp } from "@boeltech/cfdi-domain";
import { branchVehicleQueryKeys } from "@features/branches/domain";
import { invalidateFleetDocumentSurfaces } from "@features/fleet-documents/application";
import { invalidateNotificationsQueries } from "@features/notifications/application/invalidateNotificationsQueries";
import { vehiclesApi } from "../../infrastructure";
import {
  vehicleQueryKeys,
  VEHICLE_STATUS_LABELS,
  isTripAssignableVehicleType,
  type VehicleQueryParams,
  type VehicleStatusType,
  type VehicleDocumentation,
  type VehicleListItem,
  type Vehicle,
  type AssignableVehicleItem,
  type CreateVehiclePayload,
  type UpdateVehiclePayload,
  type DeactivateVehiclePayload,
  type RestoreVehicleResult,
} from "@features/vehicles/domain";
import { isExpired } from "@shared/utils/dateUtils";

/** H-U03-Q02: padrones de vehículos por sucursal (origen / destino / prefijo). */
function invalidateBranchVehicleSurfaces(
  queryClient: QueryClient,
  ...branchIds: Array<string | null | undefined>
): void {
  const unique = new Set(
    branchIds.filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  if (unique.size === 0) {
    void queryClient.invalidateQueries({
      queryKey: branchVehicleQueryKeys.all,
    });
    return;
  }
  for (const branchId of unique) {
    void queryClient.invalidateQueries({
      queryKey: branchVehicleQueryKeys.byBranch(branchId),
    });
  }
}

const UTILITY_NOT_ASSIGNABLE_REASON =
  "El utilitario no se asigna a viajes; úsalo solo como apoyo.";

// ============================================================================
// MUTATION CALLBACKS
// ============================================================================

interface MutationCallbacks<TData = unknown, TError = Error> {
  onSuccess?: (data: TData) => void;
  onError?: (error: TError) => void;
}

// ============================================================================
// QUERIES
// ============================================================================

/**
 * Hook para obtener lista de vehículos con filtros y paginación
 */
export const useVehicles = (params?: VehicleQueryParams) => {
  return useQuery({
    queryKey: vehicleQueryKeys.list(params),
    queryFn: () => vehiclesApi.getAll(params),
    staleTime: 30_000,
    placeholderData: (previousData) => previousData,
  });
};

/**
 * Hook para obtener el detalle de un vehículo
 *
 * @param id - ID del vehículo
 * @param options - Opciones adicionales de React Query (ej: enabled)
 *
 * @example
 * // Uso básico
 * const { data: vehicle } = useVehicle(vehicleId);
 *
 * @example
 * // Con enabled condicional (útil en formularios)
 * const { data: vehicleDetail, isLoading } = useVehicle(selectedVehicleId, {
 *   enabled: !!selectedVehicleId,
 * });
 */
export const useVehicle = (
  id: string,
  options?: Omit<UseQueryOptions<Vehicle, Error>, "queryKey" | "queryFn">,
) => {
  return useQuery({
    queryKey: vehicleQueryKeys.detail(id),
    queryFn: async () => {
      const result = await vehiclesApi.getById(id);
      if (!result.data) {
        throw new Error(result.message ?? "No se encontró el vehículo");
      }
      return result.data;
    },
    enabled: !!id && (options?.enabled ?? true),
    staleTime: 30_000,
    ...options,
  });
};

/**
 * Hook para obtener vehículos clasificados por asignabilidad.
 * Retorna TODOS los vehículos activos + disponibles, clasificados como
 * asignables o bloqueados (documentación faltante/incompleta o vencida).
 *
 * Los bloqueados se muestran en el select pero deshabilitados con la razón.
 *
 * Consumido por: TripForm (select de vehículo al crear/editar viaje)
 */
export function useAssignableVehicles(
  options?: Omit<
    UseQueryOptions<AssignableVehicleItem[], Error>,
    "queryKey" | "queryFn"
  >,
) {
  return useQuery({
    queryKey: vehicleQueryKeys.assignable(),
    queryFn: async (): Promise<AssignableVehicleItem[]> => {
      // Reutiliza GET /vehicles con filtros
      const result = await vehiclesApi.getAll({
        filters: {
          isActive: true,
        },
        limit: 100,
      });
      return result.data.map(classifyVehicleForAssignment);
    },
    staleTime: 30_000,
    refetchOnMount: true,
    ...options,
  });
}

// ============================================================================
// ASSIGNABILITY CLASSIFIER
// ============================================================================

/**
 * Clasifica un vehículo como asignable o bloqueado.
 * Paridad ADR-0066 / API `getAssignmentBlockReason` (D1–D4):
 * - Soft (`expiredDocsOverridable`): solo docs con fecha y `isExpired` (hoy = vencido).
 * - Hard (sin `expiredDocsOverridable`): no registrado + sin vigencia (póliza/núm OK, fecha vacía).
 *   El toggle `allowExpiredDocs` NUNCA libera hard blocks.
 * Badge: «Seguro vencido» / «Permiso SCT vencido» solo con fecha; sin fecha → «Sin vigencia…».
 * Si el listado no trae póliza o número SCT pero sí vigencia, no se bloquea solo por ese campo
 * (compatibilidad con APIs que omiten esos campos en GET /vehicles).
 */
function hasDocText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

type VehicleDocBlock = Pick<
  AssignableVehicleItem,
  "canBeAssigned" | "blockReason" | "expiredDocsOverridable"
>;

/**
 * Hard + soft documentation gates (ADR-0066).
 * Returns a block payload or `null` when docs are OK to continue.
 */
export function classifyVehicleDocumentationBlock(
  vehicle: VehicleDocumentation,
): VehicleDocBlock | null {
  const hasInsurancePolicy = hasDocText(vehicle.insurancePolicy);
  const hasInsuranceExpiry = hasDocText(vehicle.insuranceExpiry);
  const hasSctNumber = hasDocText(vehicle.sctPermitNumber);
  const hasSctExpiry = hasDocText(vehicle.sctPermitExpiry);

  // ── Hard — no registrado / sin vigencia (toggle NUNCA libera) ───────────
  if (!hasInsurancePolicy && !hasInsuranceExpiry) {
    return {
      canBeAssigned: false,
      blockReason: "Seguro no registrado",
    };
  }

  if (hasInsurancePolicy && !hasInsuranceExpiry) {
    return {
      canBeAssigned: false,
      blockReason: "Sin vigencia de seguro",
    };
  }

  if (!hasSctNumber && !hasSctExpiry) {
    return {
      canBeAssigned: false,
      blockReason: "Permiso SCT no registrado",
    };
  }

  if (hasSctNumber && !hasSctExpiry) {
    return {
      canBeAssigned: false,
      blockReason: "Sin vigencia de permiso SCT",
    };
  }

  // ── Soft — fechas vencidas (liberable con allowExpiredDocs) ─────────────
  if (hasInsuranceExpiry && isExpired(vehicle.insuranceExpiry)) {
    return {
      canBeAssigned: false,
      blockReason: "Seguro vencido",
      expiredDocsOverridable: true,
    };
  }

  if (hasSctExpiry && isExpired(vehicle.sctPermitExpiry)) {
    return {
      canBeAssigned: false,
      blockReason: "Permiso SCT vencido",
      expiredDocsOverridable: true,
    };
  }

  return null;
}

function isFleetCommitVehicleStatus(status: string): boolean {
  return status === "reserved" || status === "on_trip";
}

export function classifyVehicleForAssignment(
  vehicle: VehicleListItem,
): AssignableVehicleItem {
  if (!isTripAssignableVehicleType(vehicle.type)) {
    return {
      ...vehicle,
      canBeAssigned: false,
      blockReason: UTILITY_NOT_ASSIGNABLE_REASON,
    };
  }

  if (!isVehicleStartableStatus(vehicle.status)) {
    // reserved/on_trip: evaluate docs before status-only block so soft-busy cannot
    // promote expired/hard-doc units without allowExpiredDocs (parity with drivers).
    // Product priority: «Con documentación vencida» over «En otro viaje».
    if (isFleetCommitVehicleStatus(vehicle.status)) {
      const docBlock = classifyVehicleDocumentationBlock(vehicle);
      if (docBlock) {
        return { ...vehicle, ...docBlock };
      }
    }
    return {
      ...vehicle,
      canBeAssigned: false,
      blockReason: VEHICLE_STATUS_LABELS[vehicle.status] ?? "No disponible",
    };
  }

  const docBlock = classifyVehicleDocumentationBlock(vehicle);
  if (docBlock) {
    return { ...vehicle, ...docBlock };
  }

  // Vigencia sin póliza/número en listado: se permite (API puede omitir esos campos).

  // ── Autotransporte CP stamp-ready (SoT paquete; remolques = viaje ADR-0077) ─
  const stampResult = validateVehicleForCartaPorteStamp({
    tripId: vehicle.id,
    sat_tipo_permiso_code: vehicle.satTipoPermisoCode,
    sct_permit_number: vehicle.sctPermitNumber,
    sat_config_autotransporte_code: vehicle.satConfigAutotransporteCode,
    license_plate: vehicle.licensePlate,
    insurance_company: vehicle.insuranceCompany,
    insurance_policy: vehicle.insurancePolicy,
    peso_bruto_vehicular: vehicle.pesoBrutoVehicular,
    year: vehicle.year,
    // Remolques se validan en la asignación al viaje, no en el maestro.
    remolques: [],
  });

  if (!stampResult.ok) {
    const REMOLQUE_CODES = new Set([
      "CP31_REMOLQUES_REQUIRED",
      "CP31_REMOLQUE_POSITION_INVALID",
      "CP31_REMOLQUE_SUBTIPO_REQUIRED",
      "CP31_REMOLQUE_PLATE_INVALID",
      "CP31_REMOLQUES_LIMIT_EXCEEDED",
      "CP31_REMOLQUES_POSITION_DUPLICATE",
    ]);
    const nonRemolqueErrors = stampResult.error.filter(
      (e) => !REMOLQUE_CODES.has(e.code),
    );
    if (nonRemolqueErrors.length > 0) {
      const first = nonRemolqueErrors[0];
      return {
        ...vehicle,
        canBeAssigned: false,
        blockReason:
          first?.message ??
          "Datos Autotransporte incompletos para Carta Porte 3.1",
      };
    }
  }

  return { ...vehicle, canBeAssigned: true };
}

// ============================================================================
// MUTATIONS
// ============================================================================

export const useCreateVehicle = (
  callbacks?: MutationCallbacks<{ id: string; unitNumber: string }>,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateVehiclePayload) => vehiclesApi.create(data),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: vehicleQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.assignable(),
      });
      invalidateFleetDocumentSurfaces(queryClient);
      if (variables.branchId) {
        invalidateBranchVehicleSurfaces(queryClient, variables.branchId);
      }
      callbacks?.onSuccess?.(data.data);
    },
    onError: (error: Error) => {
      callbacks?.onError?.(error);
    },
  });
};

export const useUpdateVehicle = (callbacks?: MutationCallbacks) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateVehiclePayload }) =>
      vehiclesApi.update(id, data),
    onSuccess: (vehicle, variables) => {
      const previous = queryClient.getQueryData<Vehicle>(
        vehicleQueryKeys.detail(variables.id),
      );
      queryClient.invalidateQueries({ queryKey: vehicleQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.detail(vehicle.data.id),
      });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.assignable(),
      });
      invalidateNotificationsQueries(queryClient);
      invalidateFleetDocumentSurfaces(queryClient);
      if (variables.data.branchId !== undefined) {
        invalidateBranchVehicleSurfaces(
          queryClient,
          previous?.branchId,
          variables.data.branchId,
          vehicle.data.branchId,
        );
      }
      callbacks?.onSuccess?.(vehicle);
    },
    onError: (error: Error) => {
      callbacks?.onError?.(error);
    },
  });
};

export const useUpdateVehicleStatus = (callbacks?: MutationCallbacks) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: VehicleStatusType }) =>
      vehiclesApi.updateStatus(id, status),
    onSuccess: (vehicle) => {
      queryClient.invalidateQueries({ queryKey: vehicleQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.detail(vehicle.data.id),
      });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.assignable(),
      });
      callbacks?.onSuccess?.(vehicle);
    },
    onError: (error: Error) => {
      callbacks?.onError?.(error);
    },
  });
};

/** Dar de baja (baja lógica con motivo). */
export const useDeleteVehicle = (callbacks?: MutationCallbacks<void>) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: DeactivateVehiclePayload;
    }) => vehiclesApi.delete(id, payload),
    onSuccess: (_result, { id }) => {
      const previous = queryClient.getQueryData<Vehicle>(
        vehicleQueryKeys.detail(id),
      );
      queryClient.invalidateQueries({ queryKey: vehicleQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.detail(id),
      });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.assignable(),
      });
      invalidateNotificationsQueries(queryClient);
      invalidateFleetDocumentSurfaces(queryClient);
      invalidateBranchVehicleSurfaces(queryClient, previous?.branchId);
      callbacks?.onSuccess?.(undefined);
    },
    onError: (error: Error) => {
      callbacks?.onError?.(error);
    },
  });
};

export const useRestoreVehicle = (
  callbacks?: MutationCallbacks<RestoreVehicleResult>,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => vehiclesApi.restore(id),
    onSuccess: (result, id) => {
      queryClient.invalidateQueries({ queryKey: vehicleQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.detail(id),
      });
      queryClient.invalidateQueries({
        queryKey: vehicleQueryKeys.assignable(),
      });
      invalidateNotificationsQueries(queryClient);
      invalidateFleetDocumentSurfaces(queryClient);
      const warningBranchIds = result.warnings.map((w) => w.previousBranchId);
      invalidateBranchVehicleSurfaces(
        queryClient,
        result.vehicle.branchId,
        ...warningBranchIds,
      );
      callbacks?.onSuccess?.(result);
    },
    onError: (error: Error) => {
      callbacks?.onError?.(error);
    },
  });
};
