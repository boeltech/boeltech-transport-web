import { useId } from "react";
import { cn } from "@shared/lib/utils/cn";

export interface AnalysisDimensionOption<TValue extends string> {
  value: TValue;
  label: string;
}

/** Control «Agrupar por» de Análisis (patrón `PaidViewToggle`), con su etiqueta a la vista. */
export function AnalysisDimensionToggle<TValue extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  className,
}: {
  label: string;
  value: TValue;
  options: readonly AnalysisDimensionOption<TValue>[];
  onChange: (value: TValue) => void;
  /** La etiqueta queda solo para lectores de pantalla. */
  hideLabel?: boolean;
  className?: string;
}) {
  const labelId = useId();
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2",
        className,
      )}
    >
      <span
        id={labelId}
        className={
          hideLabel ? "sr-only" : "text-xs font-medium text-muted-foreground"
        }
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex h-12 items-center rounded-lg border bg-muted p-0.5 sm:h-9"
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (!active) onChange(option.value);
              }}
              className={cn(
                "h-full flex-1 rounded-md px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none sm:px-3",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
