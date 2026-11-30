import {
  Activity,
  Building2,
  ClipboardList,
  Database,
  LayoutDashboard,
  Package,
  Palette,
  Shield,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { PlatformProduct } from "../../domain/productScope";
import { opsCopy } from "./opsCopy";
import { opsProductCopy } from "./opsProductCopy";

export interface OpsNavItem {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
}

/**
 * Nivel transversal (X9, `multi-product.md` §3): lo que existe para cualquier
 * producto. El alcance (X8) filtra estas vistas; no cambia el chrome.
 */
export const OPS_NAV_ITEMS: OpsNavItem[] = [
  {
    id: "hoy",
    href: "/platform",
    label: opsCopy.nav.hoy,
    icon: LayoutDashboard,
  },
  {
    id: "empresas",
    href: "/platform/tenants",
    label: opsCopy.nav.empresas,
    icon: Building2,
  },
  {
    id: "cobranza",
    href: "/platform/billing/ar",
    label: opsCopy.nav.cobranza,
    icon: Wallet,
  },
  {
    id: "uso",
    href: "/platform/usage",
    label: opsCopy.nav.uso,
    icon: Activity,
  },
  {
    id: "auditoria",
    href: "/platform/audit",
    label: opsCopy.nav.auditoria,
    icon: ClipboardList,
  },
  {
    id: "seguridad",
    href: "/platform/security",
    label: opsCopy.nav.seguridad,
    icon: Shield,
  },
];

/** Manifiesto local: respaldo si GET /platform/products no responde. */
export const OPS_PRODUCT_FALLBACK: PlatformProduct[] = [
  { code: "tlamx", name: "Tlamx", monogram: "tx", usageUnits: ["stamps"] },
];

/**
 * Nivel por producto (X9): una sección por producto con lo que solo tiene
 * sentido para él. Hoy: Tlamx › Planes y addons · Catálogos SAT.
 */
export const OPS_PRODUCT_NAV: Record<string, OpsNavItem[]> = {
  tlamx: [
    {
      id: "tlamx-planes",
      href: "/platform/plans",
      label: opsProductCopy.nav.plansAndAddons,
      icon: Package,
    },
    {
      id: "tlamx-catalogos-sat",
      href: "/platform/catalogs",
      label: opsProductCopy.nav.satCatalogs,
      icon: Database,
    },
  ],
};

/** Seguridad pasó al nivel transversal (artboards V3, X9). */
export const OPS_SECONDARY_NAV: OpsNavItem[] = [];

/** Terciario owner-only (FOUND-D8) — antes de «Ir al ERP» / logout. */
export const OPS_TERTIARY_NAV: OpsNavItem[] = [
  {
    id: "design-system",
    href: "/platform/design-system",
    label: opsCopy.nav.designSystem,
    icon: Palette,
  },
];

export function isOpsNavItemActive(pathname: string, href: string): boolean {
  if (href === "/platform") {
    return pathname === "/platform";
  }
  // PLT-0001 F3: las fichas de cuenta y de suscripción pertenecen a «Cuentas».
  if (href === "/platform/tenants" && pathname.startsWith("/platform/accounts")) {
    return true;
  }
  return pathname.startsWith(href);
}

/**
 * Título de sección de la topbar (F-7): el nombre del ítem del nav que
 * corresponde a la ruta. `null` si la ruta no está en el nav.
 */
export function getOpsSectionLabel(pathname: string): string | null {
  const items = [
    ...OPS_NAV_ITEMS,
    ...Object.values(OPS_PRODUCT_NAV).flat(),
    ...OPS_SECONDARY_NAV,
    ...OPS_TERTIARY_NAV,
  ];
  return items.find((item) => isOpsNavItemActive(pathname, item.href))?.label ?? null;
}
