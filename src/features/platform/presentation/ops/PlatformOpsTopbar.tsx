import { Fragment } from "react";
import { Menu, Search } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { getUserFullName } from "@shared/lib/userHelpers";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { opsCopy } from "./opsCopy";
import { getOpsSectionLabel } from "./opsNavigation";
import { useOpsTopbarTrailValue } from "./OpsTopbarTrail";
import { OpsOperatorMark } from "./patterns/OpsOperatorMark";
import { OpsProductScopeSelect } from "./OpsProductScopeSelect";
import { OpsButton } from "./ui/OpsButton";
import { OpsThemeToggle } from "./ui/OpsThemeToggle";

interface PlatformOpsTopbarProps {
  onOpenCommand: () => void;
  menuOpen?: boolean;
  onOpenMenu?: () => void;
}

/**
 * Topbar Ops (polish ops-ds 0.2 · F-7 y F-V5-1): a la izquierda el título de
 * la sección o la miga de la ficha; a la derecha alcance y «Buscar en Boeltech
 * Ops ⌘K», como en los artboards firmados.
 */
export function PlatformOpsTopbar({
  onOpenCommand,
  menuOpen = false,
  onOpenMenu,
}: PlatformOpsTopbarProps) {
  const { user } = usePlatformAuth();
  const { pathname } = useLocation();
  const trail = useOpsTopbarTrailValue();
  const sectionLabel = getOpsSectionLabel(pathname);

  return (
    <header
      className="ops-bg-elevated ops-border fixed right-0 top-0 z-30 flex h-[var(--ops-topbar-h)] items-center gap-3 border-b px-3 left-0 lg:left-[var(--ops-rail-w)]"
      role="banner"
      data-testid="platform-ops-topbar"
    >
      <OpsButton
        variant="ghost"
        size="sm"
        className="ops-nav-toggle shrink-0"
        aria-label={opsCopy.nav.openMenu}
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
        data-testid="ops-nav-menu"
        onClick={onOpenMenu}
      >
        <Menu className="h-4 w-4" aria-hidden />
      </OpsButton>

      <div className="min-w-0 flex-1" data-testid="ops-topbar-title">
        {trail && trail.length > 0 ? (
          <nav aria-label={opsCopy.topbar.breadcrumbAria} className="min-w-0">
            <ol className="m-0 flex min-w-0 list-none items-center gap-1.5 p-0 ops-type-caption ops-text-muted">
              {trail.map((crumb, i) => {
                const last = i === trail.length - 1;
                return (
                  <Fragment key={`${i}-${crumb.label}`}>
                    {i > 0 ? (
                      <li aria-hidden className="shrink-0">
                        /
                      </li>
                    ) : null}
                    <li className={last ? "min-w-0 truncate" : "hidden shrink-0 truncate sm:block"}>
                      {crumb.href && !last ? (
                        <Link to={crumb.href} className="ops-text-muted no-underline hover:underline">
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="ops-text font-medium" aria-current="page">
                          {crumb.label}
                        </span>
                      )}
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          </nav>
        ) : sectionLabel ? (
          <p className="m-0 truncate ops-type-label ops-text">{sectionLabel}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 ops-type-caption">
        <OpsProductScopeSelect className="hidden sm:block" />
        <OpsButton
          variant="ghost"
          size="sm"
          onClick={onOpenCommand}
          className="ops-topbar-search shrink-0 justify-between gap-2 sm:min-w-[220px]"
          aria-label={opsCopy.cmdk.trigger}
          data-testid="ops-topbar-search"
        >
          <Search className="h-3.5 w-3.5 shrink-0 sm:hidden" aria-hidden />
          <span className="hidden truncate text-left sm:inline">{opsCopy.cmdk.topbarLabel}</span>
          <kbd className="ops-rounded hidden border ops-border px-1.5 py-0.5 ops-type-caption ops-text-muted sm:inline">
            {opsCopy.cmdk.shortcutHint}
          </kbd>
        </OpsButton>
        <OpsThemeToggle />
        <span className="hidden max-w-[10rem] truncate ops-text md:inline">
          {user ? getUserFullName(user) : "—"}
        </span>
        {/* < sm el rol no cabe junto al buscador (V4: desborde a 390 px). */}
        <span className="hidden sm:inline-flex">
          <OpsOperatorMark role={user?.platformRole} />
        </span>
      </div>
    </header>
  );
}
