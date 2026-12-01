import type { TripListItem } from "@features/trips/domain";

export type InvoiceableClientGroup = {
  readonly key: string;
  readonly clientName: string;
  readonly trips: TripListItem[];
  readonly totalBaseRate: number;
};

/** Key estable para EntityListTable.getGroupKey (FA4). */
export function invoiceableClientGroupKey(trip: TripListItem): string {
  return trip.client?.id ?? `sin-cliente:${trip.id}`;
}

/**
 * Agrupa la cola Por facturar por cliente (FA4).
 * Fallback `sin-cliente` cuando no hay client.
 */
export function groupInvoiceableByClient(
  trips: TripListItem[],
): InvoiceableClientGroup[] {
  const byKey = new Map<string, TripListItem[]>();

  for (const trip of trips) {
    const key = invoiceableClientGroupKey(trip);
    const bucket = byKey.get(key);
    if (bucket) bucket.push(trip);
    else byKey.set(key, [trip]);
  }

  const groups: InvoiceableClientGroup[] = [];
  for (const [key, groupTrips] of byKey.entries()) {
    const first = groupTrips[0]!;
    groups.push({
      key,
      clientName: first.client?.legalName?.trim() || "Sin cliente",
      trips: groupTrips,
      totalBaseRate: groupTrips.reduce((sum, t) => sum + (t.baseRate ?? 0), 0),
    });
  }

  groups.sort((a, b) => a.clientName.localeCompare(b.clientName, "es"));
  return groups;
}
