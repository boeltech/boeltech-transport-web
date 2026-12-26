/**
 * Orden de los pagos de una factura para numerar y calcular saldos.
 * Manda la parcialidad ya asignada; los que aún no tienen número van después,
 * como los entrega el api (orden de registro). La fecha del pago no cuenta:
 * un pago registrado tarde no mueve lo ya timbrado.
 */
export function sortByRepInstallment<
  T extends { repNumParcialidad: number | null },
>(payments: readonly T[]): T[] {
  return [...payments].sort((a, b) => {
    if (a.repNumParcialidad == null || b.repNumParcialidad == null) {
      return (
        Number(a.repNumParcialidad == null) -
        Number(b.repNumParcialidad == null)
      );
    }
    return a.repNumParcialidad - b.repNumParcialidad;
  });
}
