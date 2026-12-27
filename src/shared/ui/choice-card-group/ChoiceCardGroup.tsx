import { useId, type ReactNode } from "react";

import { cn } from "@shared/lib/utils/cn";

export interface ChoiceCardOption<T extends string = string> {
  readonly value: T;
  readonly title: string;
  readonly hint?: ReactNode;
  readonly disabled?: boolean;
}

export interface ChoiceCardGroupProps<T extends string = string> {
  readonly name: string;
  readonly value: T | null | undefined;
  readonly onChange: (value: T) => void;
  readonly options: readonly ChoiceCardOption<T>[];
  /** Visible legend text (fieldset). */
  readonly legend: ReactNode;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly columns?: 2 | 3;
  readonly error?: boolean;
  readonly "aria-describedby"?: string;
}

/**
 * Radio group as selectable cards — propose-ds (pedido ubicaciones).
 * Native radios inside fieldset/legend; no new Radix dependency.
 */
export function ChoiceCardGroup<T extends string = string>({
  name,
  value,
  onChange,
  options,
  legend,
  required = false,
  disabled = false,
  className,
  columns = 3,
  error = false,
  "aria-describedby": ariaDescribedBy,
}: ChoiceCardGroupProps<T>) {
  const autoId = useId();
  const groupName = name || autoId;

  return (
    <fieldset
      className={cn("min-w-0 space-y-2", className)}
      disabled={disabled}
      aria-required={required || undefined}
      aria-invalid={error || undefined}
      aria-describedby={ariaDescribedBy}
    >
      <legend className="text-sm font-medium text-foreground">
        {legend}
        {required ? (
          <span className="text-destructive" aria-hidden>
            {" "}
            *
          </span>
        ) : null}
      </legend>
      <div
        className={cn(
          "grid gap-2",
          columns === 2
            ? "grid-cols-2 sm:grid-cols-2"
            : "grid-cols-2 sm:grid-cols-3",
        )}
        role="presentation"
      >
        {options.map((option) => {
          const optionId = `${groupName}-${option.value}`;
          const selected = value === option.value;
          const optionDisabled = disabled || option.disabled;

          return (
            <label
              key={option.value}
              htmlFor={optionId}
              className={cn(
                "flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-sm transition-colors sm:gap-2.5 sm:px-3 sm:py-2.5",
                "has-[:focus-visible]:outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                selected
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:bg-muted/40",
                error && !selected ? "border-destructive/50" : null,
                optionDisabled
                  ? "cursor-not-allowed opacity-60 hover:bg-card"
                  : null,
              )}
            >
              <input
                id={optionId}
                type="radio"
                name={groupName}
                value={option.value}
                checked={selected}
                disabled={optionDisabled}
                required={required}
                onChange={() => onChange(option.value)}
                className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-none"
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block font-semibold text-foreground">
                  {option.title}
                </span>
                {option.hint ? (
                  <span className="block text-xs text-muted-foreground">
                    {option.hint}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
