import type { PlatformTodayItem } from "../../domain/today";

/** Destino de la acción (H5). 1A: las acciones de correo del artboard van a la ficha. */
export function todayActionHref(item: PlatformTodayItem): string {
  const sub = `/platform/accounts/${item.account.id}/subscriptions/${item.tenantId}`;
  switch (item.action) {
    case "open_subscription_billing":
      return `${sub}?tab=cobranza`;
    case "open_usage":
      return `${sub}?tab=plan`;
    case "resend_invitation":
      return `${sub}?tab=activacion`;
    case "open_subscription":
      return sub;
    case "open_collections":
      // Factura, complemento o nota por atender: todos salen en ese filtro.
      if (
        item.facts.cfdiId ||
        item.facts.reason === "in_review" ||
        item.facts.cfdiStatus === "in_review"
      ) {
        return `/platform/billing/ar?view=cfdi_attention&tenant_id=${item.tenantId}`;
      }
      return `/platform/billing/ar?view=to_collect&tenant_id=${item.tenantId}`;
    case "register_payment":
      return `/platform/billing/ar?view=to_collect&tenant_id=${item.tenantId}`;
    default:
      return `/platform/accounts/${item.account.id}`;
  }
}

/** Stable list key: CFDI attention is per `cfdiId`; CSD has no CFDI; other queues stay account+invoices. */
export function itemKey(queue: string, item: PlatformTodayItem): string {
  if (item.facts.cfdiId) {
    return `${queue}:cfdi:${item.facts.cfdiId}`;
  }
  if (item.facts.externalComplement) {
    return `${queue}:${item.facts.externalComplement.id}`;
  }
  if (item.facts.reason === "csd_expiring") {
    return `${queue}:csd:${item.tenantId}`;
  }
  return `${queue}:${item.account.id}:${item.tenantId}:${item.facts.invoiceIds?.join(",") ?? ""}`;
}
