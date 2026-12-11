import { Loader2 } from "lucide-react";
import { useId } from "react";

import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";

import {
  STOP_TRANSITION_COPY,
  type StopTransitionAction,
} from "./transitionCopy";

export type StopActionInlineProps = {
  label: string;
  action: StopTransitionAction;
  onClick: () => void;
  pending?: boolean;
  disabled?: boolean;
  variant?: "default" | "outline";
  /** `lg` en el hub operativo (única CTA de parada del tab). */
  size?: "sm" | "default" | "lg";
  /**
   * Microcopy de transición bajo el botón (PD3 / CA8).
   * Default `true` en CTA primario Operate.
   */
  showTransition?: boolean;
  /** Visible + title/aria cuando el CTA está deshabilitado. */
  disabledReason?: string;
  className?: string;
  /** E2E — suite Playwright ola 1+ */
  dataTestId?: string;
};

export function StopActionInline({
  label,
  action,
  onClick,
  pending = false,
  disabled = false,
  variant = "outline",
  size = "sm",
  showTransition = true,
  disabledReason,
  className,
  dataTestId,
}: StopActionInlineProps) {
  const transitionId = useId();
  const reasonId = useId();
  const transitionText = STOP_TRANSITION_COPY[action];
  const isProminent = size === "lg" || size === "default";
  const isDisabled = disabled || pending;
  const showReason = isDisabled && Boolean(disabledReason);
  const describedBy = [
    showTransition ? transitionId : null,
    showReason ? reasonId : null,
  ]
    .filter(Boolean)
    .join(" ") || undefined;
  const resolvedTestId =
    dataTestId ??
    (
      {
        dispatch: "trip-tracking-start-cta",
        start: "trip-tracking-start-cta",
        arrive: "trip-tracking-arrive-cta",
        depart: "trip-tracking-depart-cta",
        departOrigin: "trip-tracking-depart-cta",
        close: "trip-tracking-finish-cta",
      } as Partial<Record<StopTransitionAction, string>>
    )[action];

  return (
    <div className={cn("space-y-0.5", className)}>
      <Button
        type="button"
        size={size}
        variant={variant}
        className={cn(
          "w-full justify-start whitespace-normal text-left sm:w-auto",
          isProminent
            ? "h-auto min-h-10 py-2.5 text-sm"
            : "h-auto min-h-8 py-1.5 text-xs",
        )}
        disabled={isDisabled}
        onClick={onClick}
        title={showReason ? disabledReason : undefined}
        aria-label={
          showReason ? `${label}. ${disabledReason}` : undefined
        }
        aria-describedby={describedBy}
        data-testid={resolvedTestId}
      >
        {pending ? (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : null}
        <span className="font-medium">{label}</span>
      </Button>
      {showTransition ? (
        <p id={transitionId} className="text-xs text-muted-foreground">
          {transitionText}
        </p>
      ) : null}
      {showReason ? (
        <p id={reasonId} className="text-xs text-muted-foreground">
          {disabledReason}
        </p>
      ) : null}
    </div>
  );
}
