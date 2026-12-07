/**
 * RouteTabsNav — tabs horizontales con navegación por ruta.
 *
 * Misma apariencia que `@shared/ui/tabs` (TabsList / TabsTrigger soft),
 * para secciones multi-página (Configuración, Mi cuenta) sin Radix Tabs.
 * Overflow horizontal vía ScrollArea (mismo thumb fino que el sidebar).
 */

import { memo, useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import { cn } from "@shared/lib/utils/cn";
import { ScrollArea } from "@shared/ui/scroll-area";
import {
  TabCount,
  TabSignalDot,
  tabsListClassName,
  tabsTriggerActiveClassName,
  tabsTriggerClassName,
  tabsTriggerInactiveClassName,
  type TabSignal,
} from "./tabs";

export type RouteTabsNavItem = {
  id: string;
  to: string;
  label: string;
  /** NavLink `end` — match exacto de path. */
  end?: boolean;
  /** Pastilla mono; 0/undefined = sin pastilla (NL6). */
  count?: number;
  /** Total sin filtro: la pastilla dice «count de countOf» cuando difieren. */
  countOf?: number;
  /** Punto 6 px de señal (NL6). */
  signal?: TabSignal;
  /** aria-label del punto; default por signal. */
  signalLabel?: string;
  disabled?: boolean;
  /** Tooltip / title nativo. */
  title?: string;
};

/** Ancho del track en RouteTabsNav. Default `hug` = contenido; `stretch` = min-w-full. */
export type RouteTabsNavTrackFit = "hug" | "stretch";

export type RouteTabsNavProps = {
  items: readonly RouteTabsNavItem[];
  "aria-label": string;
  className?: string;
  /**
   * Ancho del track. Default `"hug"` (w-max al contenido).
   * `"stretch"` reaplica `min-w-full` — escape hatch; no toca `tabsListClassName`.
   */
  trackFit?: RouteTabsNavTrackFit;
  /**
   * Override de activo. Por defecto: path exacto o prefijo `to/`.
   * Con `end: true` en el ítem, solo match exacto.
   */
  isItemActive?: (pathname: string, item: RouteTabsNavItem) => boolean;
};

function defaultIsItemActive(
  pathname: string,
  item: RouteTabsNavItem,
): boolean {
  if (item.end) return pathname === item.to;
  if (pathname === item.to) return true;
  return pathname.startsWith(`${item.to}/`);
}

export const RouteTabsNav = memo(function RouteTabsNav({
  items,
  "aria-label": ariaLabel,
  className,
  trackFit = "hug",
  isItemActive = defaultIsItemActive,
}: RouteTabsNavProps) {
  const { pathname } = useLocation();

  return (
    <ScrollArea
      orientation="horizontal"
      type="hover"
      className={cn("w-full max-w-full", className)}
    >
      <nav
        className={cn(
          tabsListClassName,
          "h-auto min-h-10 w-max justify-start gap-1",
          trackFit === "stretch" && "min-w-full",
        )}
        aria-label={ariaLabel}
      >
        {items.map((item) => {
          const active = !item.disabled && isItemActive(pathname, item);
          return <RouteTab key={item.id} item={item} isActive={active} />;
        })}
      </nav>
    </ScrollArea>
  );
});

type RouteTabProps = {
  item: RouteTabsNavItem;
  isActive: boolean;
};

const RouteTab = memo(function RouteTab({ item, isActive }: RouteTabProps) {
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!isActive) return;
    linkRef.current?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  }, [isActive]);

  const content: ReactNode = (
    <>
      <span>{item.label}</span>
      {item.signal ? (
        <TabSignalDot signal={item.signal} label={item.signalLabel} />
      ) : null}
      {item.count != null && (item.count > 0 || (item.countOf != null && item.countOf !== item.count)) ? (
        <TabCount count={item.count} of={item.countOf} />
      ) : null}
    </>
  );

  if (item.disabled) {
    return (
      <span
        className={cn(
          tabsTriggerClassName,
          "cursor-not-allowed opacity-50",
        )}
        title={item.title}
        aria-disabled="true"
      >
        {content}
      </span>
    );
  }

  // Link (no NavLink): el activo lo decide isItemActive del padre. NavLink
  // pisa aria-current con match de pathname y rompe tabs que comparten path + query.
  return (
    <Link
      ref={linkRef}
      to={item.to}
      title={item.title}
      className={cn(
        tabsTriggerClassName,
        "shrink-0",
        isActive ? tabsTriggerActiveClassName : tabsTriggerInactiveClassName,
      )}
      aria-current={isActive ? "page" : undefined}
    >
      {content}
    </Link>
  );
});
