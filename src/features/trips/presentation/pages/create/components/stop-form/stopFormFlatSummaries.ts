import type { StopAppointment } from "@features/trips/domain";

import { wizardCopy } from "../../../../copy";
import { appointmentCopy } from "../../../../copy/tripDetail/appointmentCopy";
import { formatAppointment } from "../../../../helpers/stopAppointmentDisplay";

const flat = wizardCopy.route.stopForm.flat;

function joinSummary(parts: Array<string | null | undefined>): string {
  const filled = parts.map((part) => part?.trim()).filter(Boolean) as string[];
  return filled.length > 0 ? filled.join(" · ") : flat.summaryEmpty;
}

export function formatStopArrivalSummary(
  iso: string | null | undefined,
): string | null {
  if (!iso?.trim()) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.toLocaleString("es-MX", { day: "numeric", month: "short" });
  const time = date.toLocaleString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return flat.arrivalSummary(`${day.replace(".", "")}, ${time}`);
}

export function counterpartyFoldSummary(args: {
  name?: string | null;
  rfc?: string | null;
  deliveryName?: string | null;
  deliveryRfc?: string | null;
}): string {
  return joinSummary([
    args.name,
    args.rfc,
    args.deliveryName,
    args.deliveryRfc,
  ]);
}

export function contactFoldSummary(args: {
  contactName?: string | null;
  contactPhone?: string | null;
  estimatedArrival?: string | null;
  /** Se ve con el plegable cerrado: nadie guarda una hora que no vio. */
  appointment?: StopAppointment | null;
}): string {
  return joinSummary([
    args.contactName,
    args.contactPhone,
    formatStopArrivalSummary(args.estimatedArrival),
    args.appointment
      ? appointmentCopy.window(formatAppointment(args.appointment))
      : null,
  ]);
}

export function notesFoldSummary(notes?: string | null): string {
  const text = notes?.trim();
  return text ? text : flat.summaryEmpty;
}

export function counterpartyMissingAtStamp(args: {
  rfc?: string | null;
  name?: string | null;
  deliveryRfc?: string | null;
  deliveryName?: string | null;
  waypointPickup?: boolean;
  waypointDelivery?: boolean;
}): boolean {
  const primaryMissing = !args.rfc?.trim() || !args.name?.trim();
  if (args.waypointPickup && args.waypointDelivery) {
    return (
      primaryMissing ||
      !args.deliveryRfc?.trim() ||
      !args.deliveryName?.trim()
    );
  }
  return primaryMissing;
}
