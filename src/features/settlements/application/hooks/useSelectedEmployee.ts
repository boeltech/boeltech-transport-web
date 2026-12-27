import { useEmployee, useEmployeeBasic } from "@features/employees/application";
import type { Employee } from "@features/employees/domain";

export type SelectedEmployee = Pick<
  Employee,
  "employeeNumber" | "firstName" | "lastName" | "salaryType" | "isActive"
>;

/**
 * Operador elegido, también si ya fue dado de baja: `/basic` solo da activos, así que quien no
 * aparece ahí se busca en su expediente.
 */
export function useSelectedEmployee(employeeId: string): SelectedEmployee | null {
  const basic = useEmployeeBasic(employeeId, Boolean(employeeId));
  const detail = useEmployee(employeeId, Boolean(employeeId) && basic.isError);
  if (!employeeId) return null;
  if (basic.data) {
    const { employeeNumber, firstName, lastName, salaryType = null } = basic.data;
    return { employeeNumber, firstName, lastName, salaryType, isActive: true };
  }
  if (!basic.isError || !detail.data) return null;
  const { employeeNumber, firstName, lastName, salaryType, isActive } = detail.data.data;
  return { employeeNumber, firstName, lastName, salaryType, isActive };
}
