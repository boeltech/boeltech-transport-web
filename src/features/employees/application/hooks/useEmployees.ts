import { useQuery, useMutation, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import {
  fetchEmployees,
  fetchEmployee,
  createEmployee,
  updateEmployee,
  terminateEmployee,
  getAvailableForDriver,
  getEmployeeBasic,
  type EmployeeListParams,
} from "../../infrastructure/employeeRepository";
import {
  fetchEmployeeAddresses,
  fetchEmployeeAddressById,
  pickEmployeePersonalAddress,
} from "../../infrastructure/employeeAddressRepository";
import {
  mapPaginatedEmployees,
  mapEmployee,
  mapApiToEmployeeForSelection,
  mapApiToEmployeeList,
} from "../../infrastructure/mappers";
import type {
  EmployeeListItem,
  Employee,
  EmployeeForSelection,
  CreateEmployeeDTO,
  UpdateEmployeeDTO,
  TerminateEmployeeDTO,
  EmployeeSearchParams,
} from "../../domain/entities";
import type { MappedPaginatedResult, MappedSingleResult } from "@shared/api";
import { compensationQueryKeys } from "@features/compensation/domain";
import { settlementsQueryKeys } from "@features/settlements/domain";
import { employeeQueryKeys } from "../../domain";

export { employeeQueryKeys };

// ============================================================================
// LIST HOOK
// ============================================================================

export function useEmployees(
  params: EmployeeListParams = {},
  options?: Omit<
    UseQueryOptions<MappedPaginatedResult<EmployeeListItem>>,
    "queryKey" | "queryFn"
  >,
) {
  return useQuery<MappedPaginatedResult<EmployeeListItem>>({
    queryKey: employeeQueryKeys.list(params),
    queryFn: async () => {
      const raw = await fetchEmployees(params);
      return mapPaginatedEmployees(raw);
    },
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

// ============================================================================
// DETAIL HOOK
// ============================================================================

export function useEmployee(id: string, enabled = true) {
  return useQuery<MappedSingleResult<Employee>>({
    queryKey: employeeQueryKeys.detail(id),
    queryFn: async () => {
      const raw = await fetchEmployee(id);
      const mapped = mapEmployee(raw);
      let personalAddress = mapped.data.personalAddress;
      try {
        const addresses = await fetchEmployeeAddresses(id);
        const selectedAddress = pickEmployeePersonalAddress(addresses);
        if (selectedAddress?.id) {
          try {
            personalAddress = await fetchEmployeeAddressById(
              id,
              selectedAddress.id,
            );
          } catch {
            // Fallback al item de listado si falla el detalle.
            personalAddress = selectedAddress;
          }
        } else {
          personalAddress = null;
        }
      } catch {
        personalAddress = null;
      }
      return {
        data: { ...mapped.data, personalAddress },
        message: mapped.message,
      };
    },
    enabled: enabled && !!id,
    staleTime: 5 * 60 * 1000,
  });
}

// ============================================================================
// DRIVER SELECTION HOOKS (legacy)
// ============================================================================

export function useAvailableEmployeesForDriver(
  search?: string,
  enabled = true,
  /** Coincidencia exacta con el puesto en BD (ej. `Conductor` del catálogo). */
  position?: string,
) {
  return useQuery<EmployeeForSelection[]>({
    queryKey: employeeQueryKeys.availableForDriver(search, position),
    queryFn: async () => {
      const params: EmployeeSearchParams = {};
      if (search?.trim()) params.search = search.trim();
      if (position) params.position = position;
      const raw = await getAvailableForDriver(params);
      return mapApiToEmployeeList(raw);
    },
    enabled,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

export function useEmployeeBasic(employeeId: string, enabled = true) {
  return useQuery<EmployeeForSelection>({
    queryKey: employeeQueryKeys.basic(employeeId),
    queryFn: async () => {
      const raw = await getEmployeeBasic(employeeId);
      return mapApiToEmployeeForSelection(raw);
    },
    enabled: enabled && !!employeeId,
    staleTime: 5 * 60 * 1000,
  });
}

// ============================================================================
// CREATE MUTATION
// ============================================================================

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateEmployeeDTO) => {
      const raw = await createEmployee(data);
      return mapEmployee(raw);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: employeeQueryKeys.availableForDriver(),
      });
    },
  });
}

// ============================================================================
// UPDATE MUTATION
// ============================================================================

export function useUpdateEmployee(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: UpdateEmployeeDTO) => {
      const raw = await updateEmployee(id, data);
      return mapEmployee(raw);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.lists() });
      queryClient.setQueryData(employeeQueryKeys.detail(id), result);
      // F1+F5: basic() alimenta create liquidación (salaryType, compensationFrequency)
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.basic(id) });
      // F4: salaryType/frequency afectan workbench y asignaciones vigentes
      queryClient.invalidateQueries({
        queryKey: compensationQueryKeys.assignments(),
      });
      queryClient.invalidateQueries({
        queryKey: settlementsQueryKeys.workbench(),
      });
      // F3 readiness: sueldo/CLABE/ritmo afectan Operadores (no_clabe / ready)
      queryClient.invalidateQueries({
        queryKey: settlementsQueryKeys.operators(),
      });
      // QA-64: el sueldo y el ritmo definen en qué corte entra («Próximo pago»)
      queryClient.invalidateQueries({
        queryKey: settlementsQueryKeys.payRuns(),
      });
    },
  });
}

// ============================================================================
// TERMINATE MUTATION
// ============================================================================

export function useTerminateEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: TerminateEmployeeDTO;
    }) => {
      await terminateEmployee(id, data);
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.detail(id) });
      // F5: basic() puede estar cacheado para este empleado
      queryClient.invalidateQueries({ queryKey: employeeQueryKeys.basic(id) });
      queryClient.invalidateQueries({
        queryKey: employeeQueryKeys.availableForDriver(),
      });
      // Paridad con update: baja afecta Operadores / workbench / asignaciones
      queryClient.invalidateQueries({
        queryKey: compensationQueryKeys.assignments(),
      });
      queryClient.invalidateQueries({
        queryKey: settlementsQueryKeys.workbench(),
      });
      queryClient.invalidateQueries({
        queryKey: settlementsQueryKeys.operators(),
      });
    },
  });
}
