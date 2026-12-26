import type { OperationalPlanCatalogItem } from "@shared/commercial/operationalPlanCatalog";
import { landingCopy } from "./landingCopy";

export const FLEET_UNITS_DEFAULT = 10;
export const FLEET_UNITS_MAX = 9999;

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

export function formatPlanPrice(cents: number): string {
  return mxn.format(cents / 100);
}

/** Primer plan cuya banda alcanza; las bandas vienen de menor a mayor. */
export function findPlanForFleet(
  plans: readonly OperationalPlanCatalogItem[],
  fleetUnits: number,
): OperationalPlanCatalogItem | undefined {
  return (
    plans.find((p) => p.bandQMax !== null && fleetUnits <= p.bandQMax) ??
    plans.find((p) => p.bandQMax === null)
  );
}

/** «6–30 unidades» → «6–30 motrices»; «101+ unidades» → «101 motrices o más». */
export function fleetRangeLabel(unitsLabel: string): string {
  return unitsLabel
    .replace(/^(\S+)\+ unidades$/i, "$1 motrices o más")
    .replace(/\bunidades\b/i, "motrices");
}

/** Cupos de un plan. Sin precio por motriz, los cupos se acuerdan. */
export function planFeatures(
  plan: OperationalPlanCatalogItem,
): { label: string; value: string }[] {
  const { features, custom } = landingCopy.pricing;
  const agreed = (value: string) =>
    plan.pricePerMotrizCents === null ? custom : value;
  return [
    { label: features.users, value: agreed(plan.usersBadge) },
    { label: features.branches, value: agreed(plan.branchesBadge) },
    { label: features.stamps, value: plan.stampsBadge },
    {
      label: features.history,
      value: agreed((plan.historyLabel ?? "").replace(/ consultable$/, "")),
    },
  ].filter((feature) => feature.value !== "");
}
