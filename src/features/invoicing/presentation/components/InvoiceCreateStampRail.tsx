import { CheckCircle2, MinusCircle } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy.stampRail;

/**
 * FA5 — panel informativo «Al timbrar» del riel de alta/borrador.
 */
export function InvoiceCreateStampRail({
  tripCode,
  className,
}: {
  tripCode?: string | null;
  className?: string;
}) {
  const items = [
    { ok: true as const, text: copy.sentToSat },
    { ok: true as const, text: copy.tripInvoiced(tripCode?.trim() ?? "") },
    { ok: false as const, text: copy.noEmail },
  ];

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-sm",
        className,
      )}
      aria-label={copy.title}
    >
      <p className="mb-3 text-sm font-semibold">{copy.title}</p>
      <ul className="space-y-3">
        {items.map((item) => {
          const Icon = item.ok ? CheckCircle2 : MinusCircle;
          return (
            <li key={item.text} className="flex items-start gap-2">
              <Icon
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  item.ok ? "text-success" : "text-muted-foreground",
                )}
                aria-hidden
              />
              <p className="text-sm text-muted-foreground">{item.text}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
