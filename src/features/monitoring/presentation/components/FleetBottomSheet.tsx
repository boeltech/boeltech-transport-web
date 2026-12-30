import {
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@shared/lib/utils/cn";
import { monitoringCopy } from "../copy/monitoringCopy";

const SIZES = ["peek", "half", "full"] as const;
export type FleetSheetSize = (typeof SIZES)[number];

const HEIGHT: Record<FleetSheetSize, string> = {
  peek: "h-24",
  half: "h-[45dvh]",
  // Deja 108 px de mapa para no perder de vista la unidad elegida.
  full: "h-[calc(100%-108px)]",
};
const DRAG_THRESHOLD_PX = 30;

export interface FleetBottomSheetProps {
  readonly size: FleetSheetSize;
  readonly onSizeChange: (size: FleetSheetSize) => void;
  readonly children: ReactNode;
  readonly title?: string;
  readonly sizeLabels?: Record<FleetSheetSize, string>;
  /** Zona táctil de la barra al centro, para no tapar los controles de los lados. */
  readonly narrowHandle?: boolean;
}

/** Panel de celular en tres alturas: se arrastra, se toca o se mueve con flechas. */
export function FleetBottomSheet({
  size,
  onSizeChange,
  children,
  title = monitoringCopy.fleet.panelTitle,
  sizeLabels = monitoringCopy.fleet.sheetSize,
  narrowHandle = false,
}: FleetBottomSheetProps) {
  const copy = monitoringCopy.fleet;
  const dragStartRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const index = SIZES.indexOf(size);

  const step = (delta: number) => {
    const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, index + delta))];
    if (next !== size) onSizeChange(next);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(event.key === "ArrowUp" ? 1 : -1);
  };

  const handlePointerUp = (event: PointerEvent) => {
    if (dragStartRef.current == null) return;
    const delta = event.clientY - dragStartRef.current;
    dragStartRef.current = null;
    draggedRef.current = Math.abs(delta) > DRAG_THRESHOLD_PX;
    if (draggedRef.current) step(delta < 0 ? 1 : -1);
  };

  const handleClick = () => {
    // El clic que sigue a un arrastre no cuenta como toque.
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    onSizeChange(SIZES[(index + 1) % SIZES.length]);
  };

  return (
    <aside
      aria-label={title}
      className={cn(
        "relative z-20 flex shrink-0 flex-col overflow-hidden rounded-t-xl border-t border-muted-foreground bg-card",
        HEIGHT[size],
      )}
      data-testid="fleet-bottom-sheet"
      data-size={size}
    >
      <button
        type="button"
        aria-label={`${sizeLabels[size]}. ${copy.sheetHint}`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onPointerDown={(event) => {
          dragStartRef.current = event.clientY;
          draggedRef.current = false;
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartRef.current = null;
        }}
        className={cn(
          "group/handle relative flex h-5 w-full shrink-0 cursor-grab touch-none items-center justify-center outline-none",
          // Área táctil de 44 px sin ocupar más alto.
          "after:absolute after:top-0 after:z-10 after:h-11 after:content-['']",
          narrowHandle
            ? "after:left-1/2 after:w-40 after:-translate-x-1/2"
            : "after:inset-x-0",
        )}
      >
        {/* El foco va en la barra: en el botón lo cortan las esquinas redondas. */}
        <span
          className="h-1 w-9 rounded-full bg-muted-foreground group-focus-visible/handle:outline-2 group-focus-visible/handle:outline-offset-4 group-focus-visible/handle:outline-ring"
          aria-hidden
        />
      </button>
      {children}
    </aside>
  );
}
