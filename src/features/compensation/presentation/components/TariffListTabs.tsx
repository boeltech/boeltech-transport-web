/**
 * Tabs de listado Tarifas / Rutas — soft RouteTabsNav + count (NL6).
 * Activo por `active` (ambos tabs comparten pathname; pathname-first no basta).
 */

import { RouteTabsNav } from "@shared/ui/tabs";
import {
  COMPENSATION_CORRIDORS_HREF,
  COMPENSATION_TEMPLATES_PATH,
} from "../../application/compensationRoutes";
import { compensationCopy } from "../copy/compensationCopy";

const copy = compensationCopy.templates;

interface TariffListTabsProps {
  active: "tariffs" | "routes";
  tariffsCount?: number;
  routesCount?: number;
}

export function TariffListTabs({
  active,
  tariffsCount,
  routesCount,
}: TariffListTabsProps) {
  return (
    <div className="mb-1" data-testid="tariff-list-tabs">
      <RouteTabsNav
        aria-label="Secciones de tarifas"
        isItemActive={(_pathname, item) => item.id === active}
        items={[
          {
            id: "tariffs",
            to: COMPENSATION_TEMPLATES_PATH,
            label: copy.listTabTariffs,
            end: true,
            count: tariffsCount,
          },
          {
            id: "routes",
            to: COMPENSATION_CORRIDORS_HREF,
            label: copy.listTabRoutes,
            count: routesCount,
          },
        ]}
      />
    </div>
  );
}

/** Destino canónico de la pestaña Rutas (TEC C.2). */
export const TARIFF_ROUTES_TAB_HREF = COMPENSATION_CORRIDORS_HREF;

export { COMPENSATION_CORRIDORS_HREF };
