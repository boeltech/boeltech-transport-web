import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import { isPlatformOwner } from "../../domain/entities";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import {
  OPS_NAV_ITEMS,
  OPS_PRODUCT_FALLBACK,
  OPS_PRODUCT_NAV,
  OPS_SECONDARY_NAV,
  OPS_TERTIARY_NAV,
  isOpsNavItemActive,
  type OpsNavItem,
} from "./opsNavigation";
import { opsCopy } from "./opsCopy";
import { opsProductCopy } from "./opsProductCopy";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OpsProductScopeSelect } from "./OpsProductScopeSelect";
import { OpsProductSection } from "./patterns/OpsProductSection";
import { OpsButton } from "./ui/OpsButton";

interface PlatformOpsNavProps {
  pathname: string;
  onNavigate?: () => void;
}

function NavLinkItem({
  item,
  pathname,
  onNavigate,
  small = false,
}: {
  item: OpsNavItem;
  pathname: string;
  onNavigate?: () => void;
  small?: boolean;
}) {
  const active = isOpsNavItemActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      to={item.href}
      aria-current={active ? "page" : undefined}
      className="ops-nav-link ops-ring-accent"
      onClick={onNavigate}
    >
      <Icon className={small ? "h-3.5 w-3.5" : "h-4 w-4 shrink-0"} aria-hidden />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

/**
 * Secciones de la consola en dos niveles (X9): transversal + una sección por
 * producto. La usa el riel y el sheet de ancho estrecho.
 */
export function PlatformOpsNav({ pathname, onNavigate }: PlatformOpsNavProps) {
  const { logout, user } = usePlatformAuth();
  const showDesignSystem = isPlatformOwner(user?.platformRole);
  const products = useOpsProductScope()?.products ?? OPS_PRODUCT_FALLBACK;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {onNavigate ? (
        // Sheet de ancho estrecho: el selector de alcance no cabe en la topbar (< sm).
        <OpsProductScopeSelect className="px-2 pt-2 sm:hidden" />
      ) : null}
      <nav
        className="flex flex-col gap-0.5 p-2"
        aria-label={opsProductCopy.nav.transversalAria}
        data-testid="ops-nav-transversal"
      >
        {OPS_NAV_ITEMS.map((item) => (
          <NavLinkItem
            key={item.id}
            item={item}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      {products.map((product) => {
        const items = OPS_PRODUCT_NAV[product.code] ?? [];
        if (items.length === 0) return null;
        return (
          <OpsProductSection
            key={product.code}
            code={product.code}
            name={product.name}
            monogram={product.monogram}
          >
            {items.map((item) => (
              <NavLinkItem
                key={item.id}
                item={item}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </OpsProductSection>
        );
      })}

      <div className="mt-auto space-y-0.5 border-t ops-border p-2">
        {OPS_SECONDARY_NAV.map((item) => (
          <NavLinkItem
            key={item.id}
            item={item}
            pathname={pathname}
            onNavigate={onNavigate}
            small
          />
        ))}
        {showDesignSystem
          ? OPS_TERTIARY_NAV.map((item) => {
              const active = isOpsNavItemActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  to={item.href}
                  aria-current={active ? "page" : undefined}
                  className="ops-nav-link"
                  data-testid="ops-nav-design-system"
                  onClick={onNavigate}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {item.label}
                </Link>
              );
            })
          : null}
        <Link to="/login" className="ops-nav-link" onClick={onNavigate}>
          {opsCopy.nav.erpLink}
        </Link>
        <OpsButton
          variant="ghost"
          size="sm"
          className="ops-nav-link w-full justify-start ops-text-danger"
          onClick={() => {
            onNavigate?.();
            void logout();
          }}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          {opsCopy.nav.logout}
        </OpsButton>
      </div>
    </div>
  );
}
