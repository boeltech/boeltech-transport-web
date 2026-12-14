import type { TripCorrectionFormEntry } from "../validation/substitutionCorrectionsSchema";

export function cargoPatchId(
  cargo: TripCorrectionFormEntry["cargo"],
): string | null {
  if (!cargo || typeof cargo !== "object") return null;
  const id = (cargo as { cargo_id?: unknown }).cargo_id;
  return typeof id === "string" ? id : null;
}

export function mergeSubstitutionCargoEntry(
  tripCorrections: TripCorrectionFormEntry[],
  entry: TripCorrectionFormEntry,
): TripCorrectionFormEntry[] {
  const patchId = cargoPatchId(entry.cargo);
  return [
    ...tripCorrections.filter((item) => {
      if (item.trip_id !== entry.trip_id) return true;
      if (!item.cargo) return true;
      if (!patchId) return true; // altas: no reemplazan
      return cargoPatchId(item.cargo) !== patchId;
    }),
    entry,
  ];
}
