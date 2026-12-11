import { SettlementsListPage } from "./SettlementsListPage";

/**
 * Entrada de Pagos (TEC-B F2 · D8): siempre el workbench.
 * La portada por día de pago y las rutas de corrida/historial se retiraron.
 */
export default function OperatorPaymentsEntryPage() {
  return <SettlementsListPage />;
}
