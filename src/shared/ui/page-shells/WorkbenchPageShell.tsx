/**
 * WorkbenchPageShell — ADR-0090
 *
 * Shell para centros de trabajo operativos (entender estado, priorizar, actuar).
 * No ampliar ListPageShell ni fusionar con HubPageShell.
 *
 * Anatomía (orden fijo):
 *   Header → beforeAwareness? → Awareness strip → afterAwareness? → Toolbar → Degraded? → renderContent → Pagination? → Related config?
 */

import { memo, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "@shared/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@shared/ui/tooltip";
import {
  ActiveFilterChips,
  ListingPagination,
  ListingSearchInput,
  ViewModeToggle,
  type ActiveFilterChip,
  type ListingViewMode,
} from "@shared/ui/listing";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Skeleton } from "@shared/ui/skeleton";
import { cn } from "@shared/lib/utils/cn";

// ============================================================================
// TYPES
// ============================================================================

export type WorkbenchBucketTone =
  | "default"
  | "success"
  | "warning"
  | "destructive";

export interface WorkbenchBucket {
  id: string;
  label: string;
  count: number;
  isActive: boolean;
  onClick: () => void;
  tone?: WorkbenchBucketTone;
  /**
   * Meta bajo el conteo (monto, microcopy viva).
   * En el pipe Operate va debajo del número, no bajo el label.
   */
  description?: string;
  /** Si true, `description` usa `font-mono tabular-nums` (montos). */
  descriptionMono?: boolean;
  /** Navegación fuera del workbench (registry, hub, otra bandeja). */
  crossLink?: { href: string; label: string };
}

export interface WorkbenchPageShellPrimaryAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  /**
   * Si es false, la acción no se renderiza.
   * Permite ocultarla por permisos sin condicionales adentro del JSX.
   */
  visible?: boolean;
  disabled?: boolean;
  disabledTitle?: string;
  /** TEC Ola A A1 — ancla estable para spotlight de ayuda. */
  dataHelpAnchor?: string;
}

export interface WorkbenchPageShellToolbar {
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    /** Nombre accesible; si falta, el lector usa el placeholder. */
    ariaLabel?: string;
    className?: string;
  };
  filters?: ReactNode;
  extraActions?: ReactNode;
  onRefresh?: () => Promise<void> | void;
  isRefreshing?: boolean;
  activeFilterChips?: ActiveFilterChip[];
  onClearFilters?: () => void;
  hasFilters?: boolean;
  /** Si está, se renderiza el ViewModeToggle al final del riel (mismo orden que ListPageShell). */
  viewMode?: {
    value: ListingViewMode;
    onChange: (mode: ListingViewMode) => void;
  };
}

export interface WorkbenchPageShellPagination {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
}

export interface WorkbenchPageShellRelatedConfig {
  label: string;
  href: string;
  description?: string;
}

export interface WorkbenchPageShellProps {
  title: string;
  description?: string;
  /** Si es false, oculta título/descripción/CTAs del header (p. ej. inbox embebido en hub). */
  showHeader?: boolean;
  /** Contenido entre header y awareness strip (avisos read-only, copy embebido). */
  beforeAwareness?: ReactNode;
  /** Contenido entre awareness strip y toolbar (p. ej. scorecard hermano). */
  afterAwareness?: ReactNode;
  /** Filtro de alcance (sucursal, período, etc.). */
  scopeFilter?: ReactNode;
  primaryAction?: WorkbenchPageShellPrimaryAction;
  secondaryActions?: ReactNode;
  /**
   * Orden de las acciones del header. `primary-first`: principal · secundarias · «Más»
   * (patrón de Detalle del vehículo). Por defecto, la principal va al final.
   */
  actionsOrder?: "primary-last" | "primary-first";
  /** Menú «Más»: siempre es lo último del header. */
  overflowAction?: ReactNode;

  /** Obligatorio en v1 — franja unida clickable. */
  buckets: WorkbenchBucket[];
  /** Título del scorecard encima del strip (estilo dashboard). */
  bucketsTitle?: string;
  /** Subtítulo bajo bucketsTitle. */
  bucketsDescription?: string;
  bucketsAriaLabel?: string;
  bucketsLoading?: boolean;

  toolbar?: WorkbenchPageShellToolbar;

  /**
   * true = endpoint workbench raíz falló.
   * El shell muestra degraded (Alert + link).
   */
  isDegraded?: boolean;
  degradedMessage?: string;
  degradedHref?: string;
  degradedLinkLabel?: string;

  /** Work surface — la feature decide tabla/cards/cola y empty/error por bucket. */
  renderContent: () => ReactNode;

  pagination?: WorkbenchPageShellPagination;
  onPageChange?: (page: number) => void;

  relatedConfig?: WorkbenchPageShellRelatedConfig;

  className?: string;
}

// ============================================================================
// HELPERS
// ============================================================================

const TONE_CLASS: Record<WorkbenchBucketTone, string> = {
  default: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

function WorkbenchPrimaryActionButton({
  action,
  size,
}: {
  action: WorkbenchPageShellPrimaryAction;
  size?: "sm";
}) {
  const button = (
    <Button
      size={size}
      onClick={action.onClick}
      leftIcon={action.icon}
      disabled={action.disabled}
      data-help-anchor={action.dataHelpAnchor}
    >
      {action.label}
    </Button>
  );

  if (action.disabled && action.disabledTitle) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">{button}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom">{action.disabledTitle}</TooltipContent>
      </Tooltip>
    );
  }

  return button;
}

const TONE_DOT_CLASS: Partial<Record<WorkbenchBucketTone, string>> = {
  warning: "bg-warning",
  destructive: "bg-destructive",
};

function WorkbenchAwarenessStrip({
  buckets,
  bucketsLoading,
  ariaLabel,
  title,
  description,
}: {
  buckets: WorkbenchBucket[];
  bucketsLoading?: boolean;
  ariaLabel: string;
  title?: string;
  description?: string;
}) {
  const { pathname, search } = useLocation();
  const from = `${pathname}${search}`;

  return (
    <section
      className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm"
      aria-label={ariaLabel}
      data-awareness-layout="pipe"
    >
      {title ? (
        <div className="border-b px-5 py-3 sm:px-6">
          <h2 className="text-base font-medium tracking-tight">{title}</h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      ) : null}
      {/* Pipe Operate: una franja flex (FA2). Desktop 1440 = 1 fila; angosto = scroll-x. */}
      <div
        className="flex gap-0.5 overflow-x-auto p-1"
        role="tablist"
        aria-label={ariaLabel}
      >
        {buckets.map((bucket) => {
          const tone = bucket.tone ?? "default";
          const showToneDot =
            bucket.count > 0 &&
            (tone === "warning" || tone === "destructive");
          const cellClass = cn(
            "flex min-w-[7.5rem] flex-1 flex-col gap-0.5 rounded-lg px-3 py-2 text-left transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            bucket.isActive
              ? "bg-primary-50 shadow-[inset_0_-3px_0_0_var(--primary)]"
              : "hover:bg-muted/40",
          );

          const body = (
            <>
              <div className="flex items-center gap-1.5">
                {showToneDot ? (
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full",
                      TONE_DOT_CLASS[tone],
                    )}
                    aria-hidden
                  />
                ) : null}
                <p
                  className={cn(
                    "min-w-0 truncate text-xs font-medium text-muted-foreground",
                    bucket.isActive && "text-primary-700",
                  )}
                >
                  {bucket.label}
                </p>
                {bucket.crossLink ? (
                  <ArrowUpRight
                    className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                ) : null}
              </div>
              {bucketsLoading ? (
                <Skeleton className="h-7 w-12" />
              ) : (
                <p
                  className={cn(
                    "font-mono text-lg font-bold tabular-nums tracking-tight",
                    TONE_CLASS[tone],
                  )}
                >
                  {bucket.count}
                </p>
              )}
              {bucket.description ? (
                <p
                  className={cn(
                    "truncate text-[11px] leading-tight text-muted-foreground",
                    bucket.descriptionMono && "font-mono tabular-nums",
                  )}
                >
                  {bucket.description}
                </p>
              ) : null}
            </>
          );

          if (bucket.crossLink) {
            return (
              <Link
                key={bucket.id}
                to={bucket.crossLink.href}
                state={{ from }}
                className={cellClass}
                aria-label={bucket.crossLink.label}
              >
                {body}
              </Link>
            );
          }

          return (
            <button
              key={bucket.id}
              type="button"
              role="tab"
              aria-selected={bucket.isActive}
              disabled={bucketsLoading}
              className={cn(cellClass, "disabled:opacity-60")}
              onClick={bucket.onClick}
            >
              {body}
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// COMPONENT
// ============================================================================

function WorkbenchPageShellInner({
  title,
  description,
  showHeader = true,
  beforeAwareness,
  afterAwareness,
  scopeFilter,
  primaryAction,
  secondaryActions,
  actionsOrder = "primary-last",
  overflowAction,
  buckets,
  bucketsTitle,
  bucketsDescription,
  bucketsAriaLabel = "Etapas del centro de trabajo",
  bucketsLoading = false,
  toolbar,
  isDegraded = false,
  degradedMessage = "No se pudo cargar el centro de trabajo. Puedes consultar el registro histórico mientras tanto.",
  degradedHref,
  degradedLinkLabel = "Ir al registro",
  renderContent,
  pagination,
  onPageChange,
  relatedConfig,
  className,
}: WorkbenchPageShellProps) {
  const showActionButton = primaryAction && primaryAction.visible !== false;
  const primaryFirst = actionsOrder === "primary-first";
  const primaryButton = showActionButton ? (
    <WorkbenchPrimaryActionButton
      action={primaryAction}
      size={primaryFirst ? "sm" : undefined}
    />
  ) : null;

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      {showHeader ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
              {description ? (
                <p className="text-muted-foreground">{description}</p>
              ) : null}
            </div>
            {scopeFilter}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {primaryFirst ? primaryButton : null}
            {secondaryActions}
            {primaryFirst ? null : primaryButton}
            {overflowAction}
          </div>
        </div>
      ) : null}

      {beforeAwareness}

      {/* Awareness strip — omit when empty (portal client, embedded workbenches). */}
      {buckets.length > 0 ? (
        <WorkbenchAwarenessStrip
          buckets={buckets}
          bucketsLoading={bucketsLoading}
          ariaLabel={bucketsAriaLabel}
          title={bucketsTitle}
          description={bucketsDescription}
        />
      ) : null}

      {afterAwareness}

      {/* Toolbar — una sola fila wrap, igual que ListPageShell.
          El panel de «Filtros» (`Collapsible className="contents"` + `order-last`)
          ocupa la siguiente fila completa; no un segundo riel a la derecha. */}
      {toolbar ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {toolbar.search ? (
              <ListingSearchInput
                value={toolbar.search.value}
                onChange={toolbar.search.onChange}
                placeholder={toolbar.search.placeholder ?? "Buscar..."}
                ariaLabel={toolbar.search.ariaLabel}
                className={toolbar.search.className}
              />
            ) : null}

            {toolbar.filters}

            {toolbar.extraActions}

            {toolbar.hasFilters && toolbar.onClearFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={toolbar.onClearFilters}
              >
                Limpiar filtros
              </Button>
            ) : null}

            {toolbar.onRefresh ? (
              <Button
                variant="outline"
                size="icon"
                onClick={toolbar.onRefresh}
                disabled={toolbar.isRefreshing}
                aria-label="Actualizar"
              >
                <RefreshCw
                  className={cn(
                    "h-4 w-4",
                    toolbar.isRefreshing && "animate-spin",
                  )}
                />
              </Button>
            ) : null}

            {toolbar.viewMode ? (
              <ViewModeToggle
                value={toolbar.viewMode.value}
                onChange={toolbar.viewMode.onChange}
              />
            ) : null}
          </div>

          {toolbar.activeFilterChips &&
          toolbar.activeFilterChips.length > 0 ? (
            <ActiveFilterChips chips={toolbar.activeFilterChips} />
          ) : null}
        </div>
      ) : null}

      {/* Degraded */}
      {isDegraded ? (
        <Alert variant="warning">
          <AlertTitle>Centro de trabajo no disponible</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{degradedMessage}</p>
            {degradedHref ? (
              <p>
                <Link
                  to={degradedHref}
                  className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
                >
                  {degradedLinkLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Work surface */}
      {renderContent()}

      {/* Pagination */}
      {pagination && onPageChange ? (
        <ListingPagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          onPageChange={onPageChange}
        />
      ) : null}

      {/* Related config */}
      {relatedConfig ? (
        <div className="border-t pt-4">
          <Link
            to={relatedConfig.href}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            {relatedConfig.label}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          {relatedConfig.description ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {relatedConfig.description}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export const WorkbenchPageShell = memo(WorkbenchPageShellInner);

export default WorkbenchPageShell;
