import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Skeleton } from "@shared/ui/skeleton";
import { monitoringCopy } from "../copy/monitoringCopy";
import {
  countFleetSignals,
  filterFleetUnits,
  groupFleetUnits,
  type FleetFilter,
  type FleetUnit,
} from "../utils/fleetUnits";
import { FleetPanelNotice, type FleetPanelNoticeProps } from "./FleetPanelNotice";
import { FleetPanelRow } from "./FleetPanelRow";
import { FleetUnitActions, FleetUnitDetail } from "./FleetUnitDetail";

const copy = monitoringCopy.fleet;
const SKELETON_ROWS = 6;
/** El tono de Skeleton casi no se distingue sobre `card`. */
const SKELETON_CLASS = "bg-border";
/** Con ficha, la lista conserva 2 filas; lo que falte se desplaza dentro de la ficha. */
const LIST_MIN_HEIGHT = "min-h-[208px]";
/** Desde 900 px de alto, 4 filas de 76 px completas, con o sin dos títulos de grupo. */
const FOUR_ROWS_GROUPED = "[@media(min-height:900px)]:min-h-[360px]";
const FOUR_ROWS_FLAT = "[@media(min-height:900px)]:min-h-[304px]";

export interface FleetPanelProps {
  /** `side`: panel de escritorio y tableta. El resto son las alturas del panel de celular. */
  readonly size: "side" | "peek" | "half" | "full";
  /** `error`: no hay datos que mostrar, solo el aviso. */
  readonly state: "loading" | "ready" | "empty" | "error";
  readonly total: number;
  /** Unidades que coinciden con la búsqueda, sin aplicar el filtro. */
  readonly matches: FleetUnit[];
  readonly search: string;
  readonly filter: FleetFilter;
  readonly selectedId: string | null;
  readonly notice: FleetPanelNoticeProps | null;
  /** Rastreo caído: lista plana, sin grupos ni filtros. */
  readonly trackingDown: boolean;
  /** La consulta que sale al volver a la página aún puede responder. */
  readonly rechecking: boolean;
  readonly nowMs: number;
  readonly onSearchChange: (value: string) => void;
  readonly onFilterChange: (value: FleetFilter) => void;
  readonly onSelect: (vehicleId: string) => void;
  readonly onOpenDetail: (vehicleId: string) => void;
  readonly onCloseDetail: () => void;
}

function FilterChip({
  label,
  count,
  pressed,
  onClick,
}: {
  readonly label: string;
  readonly count: number;
  readonly pressed: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs max-md:h-11 max-md:px-3 max-md:text-sm",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        pressed
          ? "border-foreground bg-secondary font-semibold"
          : "border-input bg-card font-medium hover:bg-accent",
      )}
    >
      {label}{" "}
      <span
        className={cn("tabular-nums", !pressed && "text-muted-foreground")}
      >
        {count}
      </span>
    </button>
  );
}

function PanelMessage({
  title,
  hint,
  action,
  testId,
}: {
  readonly title: ReactNode;
  readonly hint?: string;
  readonly action: ReactNode;
  readonly testId?: string;
}) {
  return (
    <div
      className="flex flex-col items-center gap-2 px-6 py-8 text-center"
      data-testid={testId}
    >
      <h3 className="max-w-full text-sm font-semibold">{title}</h3>
      {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
      <div className="mt-2">{action}</div>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div role="status" aria-label={copy.loadingAria}>
      {/* Lugar del título de grupo: la lista no baja al cargar. */}
      <div className="flex h-7 items-end px-4 pb-1.5">
        <Skeleton className={cn("h-2.5 w-28", SKELETON_CLASS)} />
      </div>
      {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
        <div
          key={i}
          className="flex h-[76px] items-center gap-2.5 border-b border-border px-3.5"
        >
          <Skeleton
            className={cn("mt-3 h-[18px] w-[18px] self-start", SKELETON_CLASS)}
          />
          <div className="flex-1 space-y-2">
            <Skeleton className={cn("h-3 w-1/3", SKELETON_CLASS)} />
            <Skeleton className={cn("h-2.5 w-4/5", SKELETON_CLASS)} />
            <Skeleton className={cn("h-2.5 w-1/2", SKELETON_CLASS)} />
          </div>
          <Skeleton
            className={cn("mt-3.5 h-2.5 w-12 self-start", SKELETON_CLASS)}
          />
        </div>
      ))}
    </div>
  );
}

function UnitGroup({
  title,
  units,
  hiddenId,
  selectedId,
  hint,
  onSelect,
  onOpenDetail,
}: {
  readonly title?: string;
  readonly units: FleetUnit[];
  /** Ya se muestra arriba, en el panel de celular. */
  readonly hiddenId: string | null;
  readonly selectedId: string | null;
  readonly hint?: string;
  readonly onSelect: (vehicleId: string) => void;
  readonly onOpenDetail: (vehicleId: string) => void;
}) {
  if (units.length === 0) return null;
  return (
    <section>
      {title ? (
        <h3 className="flex h-7 items-end gap-1.5 px-4 pb-1 text-xs font-semibold">
          {title}{" "}
          <span className="font-medium tabular-nums text-muted-foreground">
            {units.length}
          </span>
        </h3>
      ) : null}
      <ul>
        {units
          .filter((unit) => unit.id !== hiddenId)
          .map((unit) => (
            <li key={unit.id}>
              <FleetPanelRow
                unit={unit}
                selected={unit.id === selectedId}
                onSelect={onSelect}
                onOpenDetail={onOpenDetail}
              />
            </li>
          ))}
      </ul>
      {hint ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </section>
  );
}

export function FleetPanel({
  size,
  state,
  total,
  matches,
  search,
  filter,
  selectedId,
  notice,
  trackingDown,
  rechecking,
  nowMs,
  onSearchChange,
  onFilterChange,
  onSelect,
  onOpenDetail,
  onCloseDetail,
}: FleetPanelProps) {
  const visible = filterFleetUnits(matches, filter);
  const selected = visible.find((unit) => unit.id === selectedId);
  const groups = groupFleetUnits(visible);
  const isFiltered = search.trim() !== "" || filter !== "all";

  // Sin datos solo queda el aviso: un encabezado vacío no dice nada.
  const heading =
    state === "error" ? null : (
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{copy.panelTitle}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {state === "loading"
            ? copy.context.loading
            : isFiltered
              ? copy.shownOf(visible.length, total)
              : copy.linked(total)}
        </span>
      </div>
    );

  if (size === "peek") {
    if (selected) {
      return (
        <FleetPanelRow
          unit={selected}
          selected
          onSelect={onSelect}
          onOpenDetail={onOpenDetail}
        />
      );
    }
    return (
      <div className="space-y-1 px-4 py-2">
        {heading}
        <p className="truncate text-xs text-muted-foreground">
          {notice
            ? notice.title
            : groups.attention.length > 0
              ? copy.attentionSummary(groups.attention.length)
              : null}
        </p>
      </div>
    );
  }

  const isHalf = size === "half";
  const showsDetail = size === "side" && selected != null;
  const rowProps = {
    hiddenId: isHalf ? (selected?.id ?? null) : null,
    selectedId,
    onSelect,
    onOpenDetail,
  };
  const detail = selected ? (
    <FleetUnitDetail
      unit={selected}
      trackingDown={trackingDown}
      rechecking={rechecking}
      nowMs={nowMs}
      compact={isHalf}
      onClose={onCloseDetail}
    />
  ) : null;

  return (
    <div
      className={cn(
        "min-h-0 flex-1",
        // A media altura se desplaza todo; si no, solo la lista.
        isHalf ? "overflow-y-auto" : "flex flex-col",
      )}
    >
      {notice ? <FleetPanelNotice {...notice} /> : null}
      {isHalf && selected ? (
        <div className="shrink-0">
          <FleetPanelRow
            unit={selected}
            selected
            onSelect={onSelect}
            onOpenDetail={onOpenDetail}
          />
          {detail}
        </div>
      ) : null}

      {heading ? (
        <div className="shrink-0 space-y-2 border-b border-border px-4 py-3">
          {heading}
          {state === "loading" ? (
            <>
              {isHalf ? null : (
                <Skeleton className={cn("h-9 w-full", SKELETON_CLASS)} />
              )}
              <div className="flex gap-1.5">
                <Skeleton
                  className={cn("h-7 w-16 max-md:h-11", SKELETON_CLASS)}
                />
                <Skeleton
                  className={cn("h-7 w-20 max-md:h-11", SKELETON_CLASS)}
                />
              </div>
            </>
          ) : null}
          {state === "ready" || state === "empty" ? (
            <>
              {isHalf ? null : (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    value={search}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={copy.searchPlaceholder}
                    aria-label={copy.searchAria}
                    className="h-9 bg-card pl-9 max-md:h-11 max-md:text-base"
                    data-testid="fleet-panel-search"
                  />
                </div>
              )}
              {trackingDown ? null : (
                <div
                  role="group"
                  aria-label={copy.filtersAria}
                  className="flex flex-wrap gap-1.5"
                >
                  <FilterChip
                    label={copy.filters.all}
                    count={matches.length}
                    pressed={filter === "all"}
                    onClick={() => onFilterChange("all")}
                  />
                  <FilterChip
                    label={copy.filters.offline}
                    count={countFleetSignals(matches).offline}
                    pressed={filter === "offline"}
                    onClick={() => onFilterChange("offline")}
                  />
                </div>
              )}
            </>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          !isHalf && "min-h-0 flex-1 overflow-y-auto",
          showsDetail && LIST_MIN_HEIGHT,
          showsDetail && (trackingDown ? FOUR_ROWS_FLAT : FOUR_ROWS_GROUPED),
        )}
        data-testid="fleet-panel-list"
      >
        {state === "loading" ? <PanelSkeleton /> : null}
        {state === "empty" ? (
          <PanelMessage
            testId="fleet-map-empty"
            title={copy.emptyTitle}
            hint={copy.emptyDescription}
            action={
              <Button asChild variant="outline" className="max-md:h-11">
                <Link to="/vehicles">{copy.emptyCta}</Link>
              </Button>
            }
          />
        ) : null}
        {state === "ready" && visible.length === 0 ? (
          <PanelMessage
            title={
              matches.length === 0 ? (
                <>
                  {copy.noResultsTitle}{" "}
                  {/* Pasa entero al siguiente renglón; solo se corta si no cabe. */}
                  <span className="inline-block max-w-full wrap-anywhere">
                    «{search.trim()}»
                  </span>
                </>
              ) : (
                copy.noOfflineTitle
              )
            }
            hint={matches.length === 0 ? copy.noResultsHint : undefined}
            action={
              <Button
                type="button"
                variant="outline"
                className="max-md:h-11"
                onClick={() =>
                  matches.length === 0
                    ? onSearchChange("")
                    : onFilterChange("all")
                }
              >
                {matches.length === 0 ? copy.clearSearch : copy.showAll}
              </Button>
            }
          />
        ) : null}
        {state === "ready" && visible.length > 0 ? (
          trackingDown ? (
            <UnitGroup units={visible} {...rowProps} />
          ) : (
            <>
              <UnitGroup
                title={copy.groups.attention}
                units={groups.attention}
                {...rowProps}
              />
              <UnitGroup
                title={copy.groups.rest}
                units={groups.rest}
                {...rowProps}
              />
              <UnitGroup
                title={copy.groups.waiting}
                units={groups.waiting}
                hint={copy.waitingHint}
                {...rowProps}
              />
            </>
          )
        ) : null}
      </div>

      {showsDetail ? detail : null}
      {size === "full" && selected ? (
        <FleetUnitActions
          vehicleId={selected.id}
          className="border-t border-border pt-3"
        />
      ) : null}
    </div>
  );
}
