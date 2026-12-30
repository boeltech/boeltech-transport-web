import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import { Search, X } from "lucide-react";
import { useDebounce } from "@shared/hooks/use-debounce";
import { cn } from "@shared/lib/utils/cn";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  isMapboxCityCandidate,
  LocationSearchResultRow,
  MAPBOX_MIN_QUERY_LENGTH,
  useLocationSearch,
  type LocationSearchResult,
} from "@shared/ui/location";
import { monitoringCopy } from "../copy/monitoringCopy";

const copy = monitoringCopy.geofences.form;
const MIN_QUERY = 2;
/** El servidor contesta con error cuando el mapa no encuentra nada; solo cambia el mensaje. */
const isNoResults = (error: Error) =>
  error.message.startsWith("No se encontraron resultados");

/**
 * Cómo se lee un resultado del mapa en 288 px: nombre arriba y el resto abajo. Sin
 * `mapbox`, para que la fila no use su nota de ciudad, que habla de la ruta de un viaje.
 */
function toRow(result: LocationSearchResult): LocationSearchResult {
  if (!result.mapbox) return result;
  const [label, ...rest] = result.label.split(", ");
  return {
    ...result,
    mapbox: undefined,
    label,
    description: isMapboxCityCandidate(result.mapbox)
      ? [copy.cityOnly, ...rest].join(" · ")
      : rest.join(", "),
  };
}

export interface GeofencePlaceSearchHandle {
  readonly focus: () => void;
}

export interface GeofencePlaceSearchProps {
  readonly ref?: Ref<GeofencePlaceSearchHandle>;
  /** Lugar ya elegido; vacío si no hay. */
  readonly value: string;
  readonly onSelect: (result: LocationSearchResult) => void;
  readonly onClear: () => void;
}

/** «Buscar lugar»: domicilios guardados y direcciones del mapa en una sola lista. */
export function GeofencePlaceSearch({
  ref,
  value,
  onSelect,
  onClear,
}: GeofencePlaceSearchProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeRef = useRef<HTMLLIElement | null>(null);
  const [text, setText] = useState(value);
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const query = text.trim();
  const settledQuery = useDebounce(query, 300);
  const canSearch = isOpen && query.length >= MIN_QUERY;
  const {
    results,
    isFetching,
    internalError,
    mapboxError: mapError,
  } = useLocationSearch({
    q: settledQuery,
    enabled: canSearch && settledQuery.length >= MIN_QUERY,
    ownerTypes: ["client", "branch", "tenant"],
    includeCreate: false,
  });
  const mapboxError = mapError && !isNoResults(mapError) ? mapError : null;
  const isSearching = isFetching || settledQuery !== query;
  const usesMap = settledQuery.length >= MAPBOX_MIN_QUERY_LENGTH;
  const hasFailed = internalError != null && (mapboxError != null || !usesMap);
  const hasPartlyFailed = internalError != null || mapboxError != null;

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);

  const close = () => {
    setIsOpen(false);
    setActiveId(null);
  };
  const pick = (result: LocationSearchResult) => {
    setText(result.label);
    close();
    onSelect(result);
  };
  const clear = () => {
    setText("");
    close();
    onClear();
    inputRef.current?.focus();
  };

  const move = (step: 1 | -1) => {
    if (results.length === 0) return;
    const index = results.findIndex((r) => r.id === activeId);
    const from = index < 0 && step < 0 ? 0 : index;
    setActiveId(
      results[(from + step + results.length) % results.length].id,
    );
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (canSearch) move(event.key === "ArrowDown" ? 1 : -1);
      else setIsOpen(true);
    } else if (event.key === "Enter") {
      // Aquí Enter elige un lugar; nunca guarda.
      event.preventDefault();
      if (!canSearch) return;
      const active = results.find((r) => r.id === activeId);
      const target = active ?? (isSearching ? undefined : results[0]);
      if (target) pick(target);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      close();
    }
  };

  let status: string | null = null;
  if (canSearch) {
    if (isSearching) status = copy.searching;
    else if (hasFailed) status = copy.searchError;
    else if (hasPartlyFailed) status = copy.searchPartialError;
    else if (results.length === 0) status = copy.searchEmpty;
  }
  const hasList = canSearch && results.length > 0;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-input`} className="block text-xs leading-4">
        {copy.search}
      </Label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          ref={inputRef}
          id={`${id}-input`}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={hasList}
          aria-controls={hasList ? `${id}-list` : undefined}
          aria-activedescendant={
            hasList && activeId ? `${id}-${activeId}` : undefined
          }
          aria-describedby={`${id}-help`}
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            setActiveId(null);
            setIsOpen(true);
            if (!next && value) onClear();
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            close();
            // Texto a medias: el lugar elegido no ha cambiado.
            if (value) setText(value);
          }}
          className="h-9 bg-card pl-9 pr-9"
          data-testid="geofence-place-search"
        />
        {text ? (
          <button
            type="button"
            aria-label={copy.searchClear}
            title={copy.searchClear}
            onMouseDown={(event) => event.preventDefault()}
            onClick={clear}
            className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        <div
          className={cn(
            "absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-border bg-popover text-popover-foreground shadow-md",
            !hasList && !status && "hidden",
          )}
          // El foco se queda en el campo al elegir o desplazar la lista.
          onMouseDown={(event) => event.preventDefault()}
        >
          {hasList ? (
            <ul
              id={`${id}-list`}
              role="listbox"
              aria-label={copy.searchResults}
              className="max-h-72 overflow-y-auto p-1"
            >
              {results.map((result) => (
                <li
                  key={result.id}
                  ref={result.id === activeId ? activeRef : undefined}
                  id={`${id}-${result.id}`}
                  role="option"
                  aria-selected={result.id === activeId}
                  onClick={() => pick(result)}
                  className={cn(
                    "cursor-pointer rounded-sm px-2 py-1.5 hover:bg-accent",
                    result.id === activeId && "bg-accent",
                  )}
                >
                  <LocationSearchResultRow result={toRow(result)} />
                </li>
              ))}
            </ul>
          ) : null}
          <p
            role="status"
            className={cn(
              "px-3 py-2 text-xs leading-4 text-muted-foreground",
              hasList && status && "border-t border-border",
              !status && "sr-only",
            )}
          >
            {status}
          </p>
        </div>
      </div>
      <p
        id={`${id}-help`}
        className="text-xs leading-4 text-muted-foreground"
      >
        {copy.searchHelp}
      </p>
    </div>
  );
}
