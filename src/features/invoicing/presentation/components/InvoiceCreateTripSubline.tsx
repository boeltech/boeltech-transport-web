import { Link } from "react-router-dom";
import { formatDayMonth } from "@shared/utils/dateUtils";
import { invoicingCopy } from "../copy/invoicingCopy";

const copy = invoicingCopy;

export type InvoiceCreateTripSublineProps = {
  tripId: string | null | undefined;
  tripCode: string | null | undefined;
  originCity?: string | null;
  destinationCity?: string | null;
  /** ISO / DATE del cierre o llegada; si falta, se omite el tramo «completado …». */
  completedAt?: string | Date | null;
  tripReturnFrom?: string;
  className?: string;
};

function completedLabel(completedAt: string | Date | null | undefined): string | null {
  if (!completedAt) return null;
  const raw =
    completedAt instanceof Date ? completedAt.toISOString() : completedAt;
  const day = formatDayMonth(raw);
  if (!day || day === "—") return null;
  return copy.create.tripCompleted(day);
}

/**
 * A1-F2 — línea bajo el título: `folio · origen → destino · completado {fecha} · Ver viaje`.
 */
export function InvoiceCreateTripSubline({
  tripId,
  tripCode,
  originCity,
  destinationCity,
  completedAt,
  tripReturnFrom,
  className,
}: InvoiceCreateTripSublineProps) {
  if (!tripCode?.trim()) return null;

  const origin = originCity?.trim() || "—";
  const destination = destinationCity?.trim() || "—";
  const completed = completedLabel(completedAt);

  return (
    <p className={className ?? "text-sm text-muted-foreground"}>
      <span className="font-mono font-medium text-foreground">{tripCode}</span>
      {" · "}
      <span>
        {origin} → {destination}
      </span>
      {completed ? (
        <>
          {" · "}
          <span>{completed}</span>
        </>
      ) : null}
      {tripId ? (
        <>
          {" · "}
          <Link
            to={`/trips/${tripId}`}
            state={tripReturnFrom ? { from: tripReturnFrom } : undefined}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {copy.create.viewTrip}
          </Link>
        </>
      ) : null}
    </p>
  );
}
