import { TriangleAlert } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { monitoringCopy } from "../copy/monitoringCopy";

export interface FleetPanelNoticeProps {
  readonly title: string;
  readonly body?: string;
  readonly onRetry?: () => void;
}

/**
 * Aviso del panel. La acción va en el renglón del título: con el rastreo caído deben caber
 * 4 filas y la ficha entera, y en `DetailAlertCard` ocuparía un renglón propio.
 */
export function FleetPanelNotice({
  title,
  body,
  onRetry,
}: FleetPanelNoticeProps) {
  return (
    <div
      role="alert"
      className="flex shrink-0 items-start gap-2 border-b border-l-4 border-border border-l-warning bg-warning-soft py-2 pl-3 pr-4 text-warning-soft-foreground"
      data-testid="fleet-panel-notice"
    >
      <TriangleAlert
        className={cn("mt-1.5 h-4 w-4 shrink-0", onRetry && "max-md:mt-3.5")}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              "min-w-0 py-1 text-sm font-semibold leading-5",
              onRetry && "max-md:py-3",
            )}
          >
            {title}
          </p>
          {onRetry ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-7 shrink-0 px-2 text-foreground max-md:h-11 max-md:px-3"
            >
              {monitoringCopy.fleet.retry}
            </Button>
          ) : null}
        </div>
        {body ? <p className="text-[13px] leading-[18px]">{body}</p> : null}
      </div>
    </div>
  );
}
