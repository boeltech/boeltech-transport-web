import { useMemo } from "react";
import { useEmployee } from "@features/employees/application";
import { useTrips } from "@features/trips/application";

export interface AdvanceTripOption {
  tripId: string;
  tripCode: string;
}

/** Viajes del operador para ligarlos a un anticipo o a un concepto. */
export function useOperatorTripOptions(
  employeeId: string,
  /** Opción vigente (edit) si no viene en el listado del operador. */
  currentOption: AdvanceTripOption | null = null,
) {
  const { data: employeeResult, isLoading: employeeLoading } = useEmployee(
    employeeId,
    Boolean(employeeId),
  );
  const driverId = employeeResult?.data.driverRole?.driverId ?? null;
  const hasDriver = Boolean(driverId);

  const { data: tripsResult } = useTrips(
    {
      page: 1,
      limit: 100,
      filters: { driverId: driverId ?? undefined },
    },
    { enabled: hasDriver },
  );

  const tripOptions = useMemo(() => {
    const items = tripsResult?.data ?? [];
    const mapped: AdvanceTripOption[] = items.map((trip) => ({
      tripId: trip.id,
      tripCode: trip.tripCode,
    }));
    if (
      currentOption?.tripId &&
      !mapped.some((trip) => trip.tripId === currentOption.tripId)
    ) {
      return [currentOption, ...mapped];
    }
    return mapped;
  }, [tripsResult?.data, currentOption]);

  return { options: tripOptions, hasDriver, isLoading: employeeLoading };
}
