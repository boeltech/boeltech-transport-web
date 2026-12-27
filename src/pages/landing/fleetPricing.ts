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

export type PlanBand = {
  plan: OperationalPlanCatalogItem;
  from: number;
  /** `null` = sin tope. */
  to: number | null;
  /** «6 a 30», «101 o más». */
  label: string;
};

/** Cada banda empieza donde terminó la anterior. */
export function planBands(
  plans: readonly OperationalPlanCatalogItem[],
): PlanBand[] {
  let from = 1;
  return plans.map((plan) => {
    const to = plan.bandQMax;
    const label = to === null ? `${from} o más` : `${from} a ${to}`;
    const band = { plan, from, to, label };
    if (to !== null) from = to + 1;
    return band;
  });
}

const history = (plan: OperationalPlanCatalogItem) =>
  (plan.historyLabel ?? "").replace(/ consultable$/, "");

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
    { label: features.history, value: agreed(history(plan)) },
  ];
}

/** Los mismos cupos en una frase, para celular. */
export function planSummary(plan: OperationalPlanCatalogItem): string {
  const { summary } = landingCopy.pricing;
  const stamps = summary.stamps(plan.stampsBadge);
  return plan.pricePerMotrizCents === null
    ? `${summary.custom}, ${stamps}`
    : [
        plan.usersLabel,
        plan.branchesLabel,
        stamps,
        summary.history(history(plan)),
      ].join(", ");
}
