/**
 * Viaje de ejemplo del panel de marca: del viaje al cobro.
 * Decorativo; siempre en claro sobre el panel ink (ver `.auth-funnel-trip`).
 */
import { Badge } from "@shared/ui/badge";
import { cn } from "@shared/lib/utils/cn";
import { authFunnelCopy } from "./authFunnelCopy";

const trip = authFunnelCopy.sampleTrip;

export function AuthFunnelProductPreview({
  className,
}: {
  className?: string;
}) {
  return (
    <div className={cn("auth-funnel-trip mt-auto", className)} aria-hidden>
      <div className="px-5 pt-[18px] pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xl leading-7 font-bold">
          {trip.code}
          <Badge variant="info" tone="soft">
            {trip.status}
          </Badge>
        </div>
        <p className="text-muted-foreground text-sm">{trip.route}</p>
      </div>
      {trip.lines.map((line) => (
        <div
          key={line.label}
          className="flex items-center justify-between gap-3 border-t px-5 py-3 text-[15px] font-medium"
        >
          {line.label}
          <Badge variant={line.variant} tone="soft">
            {line.status}
          </Badge>
        </div>
      ))}
    </div>
  );
}
