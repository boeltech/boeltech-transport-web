import { CircleAlert } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { DateField } from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { VisitDateRange, VisitRangeErrors } from "../utils/visitFilters";

const copy = monitoringCopy.visits.filters;

export interface VisitDateFieldsProps {
  readonly idPrefix: string;
  readonly value: VisitDateRange;
  readonly errors: VisitRangeErrors | null;
  /** El calendario no ofrece días futuros. */
  readonly today: string;
  readonly onChange: (value: VisitDateRange) => void;
  readonly className?: string;
}

/** «Desde» y «Hasta» de «Personalizado», cada uno con su error debajo. */
export function VisitDateFields({
  idPrefix,
  value,
  errors,
  today,
  onChange,
  className,
}: VisitDateFieldsProps) {
  return (
    <div className={cn("grid gap-3", className)}>
      {(["from", "to"] as const).map((field) => {
        const id = `${idPrefix}-${field}`;
        const error = errors?.[field];
        return (
          <div key={field} className="min-w-0">
            <Label htmlFor={id} className="mb-1 block leading-5 md:text-xs md:leading-4">
              {copy[field]}
            </Label>
            <DateField
              id={id}
              value={value[field]}
              max={today}
              error={error != null}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(date) => onChange({ ...value, [field]: date })}
              className={cn(
                "h-9 bg-card max-md:h-11 max-md:text-base",
                // Con el borde del campo suman 2 px.
                error && "shadow-[inset_0_0_0_1px_var(--destructive)]",
              )}
            />
            {error ? (
              <p
                id={`${id}-error`}
                role="alert"
                className="mt-1 flex gap-1.5 text-[13px] leading-[18px] text-destructive"
              >
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
