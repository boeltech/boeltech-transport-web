import {
  buildFinanceAnalysisHref,
  FINANCE_HUB_PATH,
  type MarginAnalysisDimension,
} from "@features/finance/application";
import { DASHBOARD_PATH } from "@shared/utils/reportsWayfinding";
import { reportsCopy } from "../copy/reportsCopy";

export type ReportsLinkId = keyof typeof reportsCopy.links.items;

export interface ReportsLinkDefinition {
  id: ReportsLinkId;
  title: string;
  description: string;
  href: string;
}

function marginHref(dimension: MarginAnalysisDimension): string {
  return buildFinanceAnalysisHref("margin", {
    preserveFrom: new URLSearchParams({ dimension }),
  });
}

function link(id: ReportsLinkId, href: string): ReportsLinkDefinition {
  return { id, href, ...reportsCopy.links.items[id] };
}

/** Requieren `finance.read`, igual que sus rutas. */
const FINANCE_LINKS: readonly ReportsLinkDefinition[] = [
  link("performance", buildFinanceAnalysisHref("performance")),
  link("margin", buildFinanceAnalysisHref("margin")),
  link("costPerKm", marginHref("vehicle")),
  link("frequentRoutes", marginHref("route")),
  link("expenses", buildFinanceAnalysisHref("expenses")),
  link("receivables", FINANCE_HUB_PATH),
];

/** Inicio lo abre cualquier usuario con sesión. */
const HOME_LINK = link("home", DASHBOARD_PATH);

export function getReportsLinks(access: {
  canReadFinance: boolean;
}): readonly ReportsLinkDefinition[] {
  return access.canReadFinance ? [...FINANCE_LINKS, HOME_LINK] : [HOME_LINK];
}
