import { formatDateTime } from "@shared/utils/dateUtils";
import {
  resolveStampErrorOrigin,
  type InvoiceTimelineEvent,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.detail.timeline;

const asCode = (value: unknown) => (typeof value === "string" ? value : null);

function titleFor(event: InvoiceTimelineEvent): string {
  switch (event.type) {
    case "draft_created":
      return copy.draftCreated;
    case "stamp_attempt": {
      const outcome = String(event.detail?.outcome ?? "");
      if (outcome === "stamped") return copy.stampAttemptStamped;
      if (outcome === "no_response") return copy.stampAttemptNoResponse;
      const origin = resolveStampErrorOrigin({
        code: asCode(event.detail?.sat_code),
        pacCode: asCode(event.detail?.pac_code),
      });
      if (origin === "sat") return copy.stampAttemptRejected;
      return origin === "app" || origin === "plan"
        ? copy.stampAttemptNotSent
        : copy.stampAttemptIncomplete;
    }
    case "stamped":
      return copy.stamped;
    case "email_sent":
      return copy.emailSent;
    case "email_failed":
      return copy.emailFailed;
    case "payment_registered":
      return copy.paymentRegistered;
    case "rep_stamped":
      return copy.repStamped;
    case "cancellation_requested":
      return copy.cancellationRequested;
    case "cancelled":
      return copy.cancelled;
    case "substituted_by":
      return copy.substitutedBy;
    case "substitutes":
      return copy.substitutes;
    default:
      return event.type;
  }
}

/**
 * FA6 / R5 — historial como línea de tiempo (anatomía tl).
 */
export function InvoiceTimelineTab({
  events,
}: {
  events: readonly InvoiceTimelineEvent[] | undefined;
}) {
  const rows = events ?? [];
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{copy.empty}</p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-border pl-4">
      {rows.map((event, index) => {
        const who = event.byName?.trim() || copy.actorUnknown;
        const when = formatDateTime(event.at);
        return (
          <li key={`${event.type}-${event.at}-${index}`} className="relative">
            <span
              className="absolute -left-[1.3125rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary"
              aria-hidden
            />
            <div className="text-sm font-medium">{titleFor(event)}</div>
            <div className="text-xs text-muted-foreground">
              {copy.whoWhen(who, when)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
