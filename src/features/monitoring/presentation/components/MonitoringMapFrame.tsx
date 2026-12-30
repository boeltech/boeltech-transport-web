import type { ReactNode, RefObject } from "react";
import type { Map as MapboxMap } from "mapbox-gl";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";
import { MapControl } from "./MapControl";

export interface MonitoringMapFrameProps {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly mapRef: RefObject<MapboxMap | null>;
  readonly loaded: boolean;
  /** Celular: controles de 44 px y sin botones de zoom. */
  readonly compact: boolean;
  readonly centerLabel: string;
  readonly onCenter: () => void;
  readonly testId: string;
  /** Leyenda. */
  readonly children: ReactNode;
}

/** Contenedor del mapa con su aviso de carga y sus controles. */
export function MonitoringMapFrame({
  containerRef,
  mapRef,
  loaded,
  compact,
  centerLabel,
  onCenter,
  testId,
  children,
}: MonitoringMapFrameProps) {
  const copy = monitoringCopy.fleet;
  const center = (
    <MapControl
      label={centerLabel}
      onClick={onCenter}
      className={compact ? "size-11 rounded-md" : "size-9 rounded-md"}
    >
      <LocateFixed aria-hidden />
    </MapControl>
  );

  return (
    <div className="absolute inset-0" data-testid={testId}>
      <div
        ref={containerRef}
        className={cn(
          "h-full w-full font-sans!",
          // El CSS de Mapbox no está en capas: solo `!` lo sustituye.
          "[&_.mapboxgl-ctrl-attrib]:bg-card! [&_.mapboxgl-ctrl-attrib]:text-foreground!",
          "[&_.mapboxgl-ctrl-attrib_a]:text-foreground! [&_.mapboxgl-ctrl-attrib_a]:underline! [&_.mapbox-improve-map]:font-normal!",
        )}
      />
      {loaded ? null : (
        <p
          role="status"
          className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] text-foreground"
        >
          {copy.mapLoading}
        </p>
      )}
      {compact ? (
        <div className="absolute right-3 top-3 z-10">{center}</div>
      ) : (
        <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
          <div className="flex flex-col">
            <MapControl
              label={copy.zoomIn}
              onClick={() => mapRef.current?.zoomIn()}
              className="size-9 rounded-t-md"
            >
              <Plus aria-hidden />
            </MapControl>
            <MapControl
              label={copy.zoomOut}
              onClick={() => mapRef.current?.zoomOut()}
              className="-mt-px size-9 rounded-b-md"
            >
              <Minus aria-hidden />
            </MapControl>
          </div>
          {center}
        </div>
      )}
      {children}
    </div>
  );
}
