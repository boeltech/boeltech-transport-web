import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

import type { StopTimeKind } from "@features/trips/domain";
import { cn } from "@shared/lib/utils/cn";

import { stopTimesCopy as copy } from "../../copy/tripDetail/stopTimesCopy";
import { formatStopClock } from "../../helpers/stopTimeDisplay";

/** Aviso ámbar de horas: borde izquierdo de 4 px y triángulo. */
export function StopTimeNotice({
  children,
  className,
  role,
}: {
  children: ReactNode;
  className?: string;
  role?: "note" | "alert";
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex gap-2 rounded-r-md border-l-4 border-l-warning bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground [&_button]:text-inherit",
        className,
      )}
      data-stop-time-notice=""
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** «Llegada por revisar: 10:15. La mandó el conductor, pero…» */
export function StopTimeUnderReviewNotice({
  kind,
  reportedAt,
  detail,
  action,
  className,
}: {
  kind: StopTimeKind;
  reportedAt: Date;
  detail?: string | null;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <StopTimeNotice className={className}>
      <span className="font-semibold tabular-nums">
        {copy.underReviewAt(kind, formatStopClock(reportedAt))}
      </span>
      {detail ? <span> {detail}</span> : null}
      {action}
    </StopTimeNotice>
  );
}
