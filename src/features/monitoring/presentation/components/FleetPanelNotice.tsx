import { TriangleAlert } from "lucide-react";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { monitoringCopy } from "../copy/monitoringCopy";

export interface FleetPanelNoticeProps {
  readonly title: string;
  readonly body?: string;
  readonly onRetry?: () => void;
}

export function FleetPanelNotice({
  title,
  body,
  onRetry,
}: FleetPanelNoticeProps) {
  return (
    <div role="alert" className="shrink-0">
      <DetailAlertCard
        severity="warning"
        icon={<TriangleAlert className="h-4 w-4" aria-hidden />}
        title={title}
        className="rounded-none border-x-0 border-t-0 text-sm text-warning-soft-foreground shadow-none"
        action={
          onRetry ? (
            <Button type="button" size="sm" variant="outline" onClick={onRetry} className="text-foreground max-md:h-11">
              {monitoringCopy.fleet.retry}
            </Button>
          ) : undefined
        }
      >
        {body ? (
          <span className="text-[13px] text-warning-soft-foreground">
            {body}
          </span>
        ) : null}
      </DetailAlertCard>
    </div>
  );
}
