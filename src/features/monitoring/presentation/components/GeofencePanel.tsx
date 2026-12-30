import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Skeleton } from "@shared/ui/skeleton";
import type { Geofence } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { FleetSheetSize } from "./FleetBottomSheet";
import { FleetPanelNotice, type FleetPanelNoticeProps } from "./FleetPanelNotice";
import { GeofencePanelRow } from "./GeofencePanelRow";

const copy = monitoringCopy.geofences;
const SKELETON_ROWS = 8;
const HINT_CLASS =
  "shrink-0 border-b border-border px-4 py-2.5 text-xs leading-4 text-muted-foreground";

export interface GeofencePanelProps {
  /** `side`: panel de escritorio y tableta. El resto son las alturas del panel de celular. */
  readonly size: "side" | FleetSheetSize;
  /** `error`: no hay lista que mostrar, solo el aviso. */
  readonly state: "loading" | "ready" | "error";
  readonly total: number;
  /** Geocercas que coinciden con la búsqueda. */
  readonly matches: readonly Geofence[];
  readonly search: string;
  readonly selectedId: string | null;
  readonly notice: FleetPanelNoticeProps | null;
  /** Puede crear y cambiar, aunque en celular solo consulte. */
  readonly canEdit: boolean;
  readonly hasNoVehicles: boolean;
  /** Primer bloque de la lista: se desplaza con ella. */
  readonly offer?: ReactNode;
  /** Ficha de la elegida, o el aviso de que ya no existe. */
  readonly detail: ReactNode;
  readonly onSearchChange: (value: string) => void;
  readonly onSelect: (geofenceId: string) => void;
  readonly onOpenDetail: (geofenceId: string) => void;
  /** «Nueva geocerca» del estado vacío. */
  readonly onCreate?: () => void;
  readonly createDisabled?: boolean;
}

function PanelMessage({
  title,
  hint,
  action,
  testId,
}: {
  readonly title: ReactNode;
  readonly hint?: string;
  readonly action?: ReactNode;
  readonly testId: string;
}) {
  return (
    <div
      className="flex flex-col items-center gap-2 px-6 py-8 text-center"
      data-testid={testId}
    >
      <h2 className="max-w-full text-sm font-semibold">{title}</h2>
      {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div role="status" aria-label={copy.loadingAria}>
      {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
        <div
          key={i}
          className="flex h-14 items-center gap-3 border-b border-border px-3.5"
        >
          <Skeleton className="size-[18px] shrink-0 bg-border" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/2 bg-border" />
            <Skeleton className="h-2.5 w-1/3 bg-border" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function GeofencePanel({
  size,
  state,
  total,
  matches,
  search,
  selectedId,
  notice,
  canEdit,
  hasNoVehicles,
  offer = null,
  detail,
  onSearchChange,
  onSelect,
  onOpenDetail,
  onCreate,
  createDisabled = false,
}: GeofencePanelProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const isMobile = size !== "side";
  const hasOffer = offer != null;
  const isSelectedListed = matches.some((g) => g.id === selectedId);

  // La ficha reduce la lista: la fila elegida no debe quedar fuera de la vista. Se mueve solo
  // la lista; `scrollIntoView` movería también el panel de celular y escondería la ficha.
  useEffect(() => {
    const list = listRef.current;
    const row = Array.from(
      list?.querySelectorAll<HTMLElement>("[data-geofence-row]") ?? [],
    ).find((el) => el.dataset.geofenceRow === selectedId);
    if (!list || !row) return;
    const frame = list.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if (isMobile || box.top < frame.top) list.scrollTop += box.top - frame.top;
    else if (box.bottom > frame.bottom) {
      list.scrollTop += box.bottom - frame.bottom;
    }
  }, [selectedId, isSelectedListed, isMobile, size, hasOffer]);

  const row = (geofence: Geofence) => (
    <GeofencePanelRow
      geofence={geofence}
      selected={geofence.id === selectedId}
      onSelect={onSelect}
      onOpenDetail={onOpenDetail}
    />
  );
  const selected = matches.find((g) => g.id === selectedId);
  if (size === "peek" && selected) return row(selected);

  const isDetailFirst = size === "half";
  const searchBox =
    state === "error" ? null : (
      <div
        className={cn(
          "shrink-0 border-b border-border px-4 py-3",
          // Libra la zona táctil de la barra que cambia la altura.
          isMobile && !notice && !(isDetailFirst && detail) && "pt-6",
        )}
      >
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
            data-testid="geofence-search"
          />
        </div>
      </div>
    );
  if (size === "peek") {
    return notice ? <FleetPanelNotice {...notice} /> : searchBox;
  }

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        isDetailFirst && "overflow-y-auto",
      )}
    >
      {notice ? <FleetPanelNotice {...notice} /> : null}
      {isDetailFirst ? detail : null}
      {searchBox}
      {canEdit && isMobile ? (
        <p className={HINT_CLASS}>{copy.mobileReadOnly}</p>
      ) : null}
      {canEdit && hasNoVehicles ? (
        <p className={HINT_CLASS} data-testid="geofence-no-vehicles">
          {copy.noVehicles}{" "}
          <Link
            to="/vehicles"
            className="font-medium text-primary underline underline-offset-2 max-md:inline-flex max-md:h-11 max-md:items-center"
          >
            {monitoringCopy.fleet.emptyCta}
          </Link>
        </p>
      ) : null}

      <div
        ref={listRef}
        className={cn(
          "flex-1 overflow-y-auto",
          // Al menos dos filas; en una pantalla baja se desplaza el panel entero.
          isDetailFirst ? "min-h-28 shrink-0 basis-28" : "min-h-28",
        )}
        data-testid="geofence-list"
      >
        {offer}
        {state === "loading" ? <PanelSkeleton /> : null}
        {state === "ready" && total === 0 ? (
          <PanelMessage
            testId="geofences-empty"
            title={canEdit ? copy.emptyTitle : copy.emptyReadOnlyTitle}
            hint={canEdit ? copy.emptyBody : copy.emptyReadOnlyBody}
            action={
              onCreate ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={createDisabled}
                  onClick={onCreate}
                >
                  {copy.create}
                </Button>
              ) : null
            }
          />
        ) : null}
        {state === "ready" && total > 0 && matches.length === 0 ? (
          <PanelMessage
            testId="geofences-no-results"
            title={
              <>
                {copy.noResults}{" "}
                {/* Pasa entero al siguiente renglón; solo se corta si no cabe. */}
                <span className="inline-block max-w-full wrap-anywhere">
                  “{search.trim()}”
                </span>
              </>
            }
            action={
              <Button
                type="button"
                variant="outline"
                className="max-md:h-11"
                onClick={() => onSearchChange("")}
              >
                {monitoringCopy.fleet.clearSearch}
              </Button>
            }
          />
        ) : null}
        {state === "ready" && matches.length > 0 ? (
          <ul>
            {matches.map((geofence) => (
              <li key={geofence.id}>{row(geofence)}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {isDetailFirst ? null : detail}
    </div>
  );
}
