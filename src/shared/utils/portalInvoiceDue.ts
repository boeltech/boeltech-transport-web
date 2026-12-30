/**
 * W22 (E12 · `Operate-Portal-MisFacturas`): toda factura vencida lleva Vence.
 * PPD → `due_date`; PUE (el API no da `due_date`) → fecha límite de cobro
 * (`pue_collection.deadline`) cuando el API la proyecta. La misma fecha en Mis
 * facturas, en el detalle y en su aviso (HS-76).
 */
export function resolvePortalDueYmd(invoice: {
  readonly dueDate?: string | null;
  readonly pueCollection?: object | null;
}): string | null {
  if (invoice.dueDate) return invoice.dueDate;
  const pue = invoice.pueCollection;
  if (pue && "deadline" in pue && typeof pue.deadline === "string" && pue.deadline) {
    return pue.deadline;
  }
  return null;
}
